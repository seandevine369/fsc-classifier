// Scrape strategy:
// 1. Fetch homepage via Jina Reader (handles SPAs, anti-bot, expired certs)
// 2. Extract same-domain links from the markdown output + fan out to a fixed
//    list of common subpaths (capabilities, about, products, services, ...)
// 3. Fetch up to N "interesting" subpages in parallel via Jina
// 4. Dedupe (drop pages whose content is near-identical to the homepage) and
//    concatenate under labelled headers
// 5. If Jina is unreachable, fall back to direct HTML + regex strip

const TIMEOUT_MS = 20_000;
const MAX_CHARS = 30_000;
const MAX_SUBPAGES = 5;
const MAX_SUBPAGE_CANDIDATES = 6;   // cap candidate list to stay under Jina free-tier limits
const CACHE_TTL_MS = 5 * 60_000;    // in-process cache per URL, saves repeat Jina hits

const COMMON_SUBPATHS = [
  "about", "about-us", "aboutus",
  "capabilities", "capability",
  "products", "product", "product-line",
  "services", "service",
  "manufacturing", "manufacturing-capabilities",
  "quality", "certifications",
  "industries",
];

const LINK_KEYWORDS = /(capabilit|about|product|service|manufact|qualit|industries|equipment|what-we-do|materials)/i;

export type ScrapeResult = {
  url: string;
  text: string;
  source: "jina" | "direct" | "empty";
  pagesFetched: number;
  error?: string;
};

const jinaCache = new Map<string, { text: string | null; at: number }>();

async function fetchViaJina(url: string, opts: { retries?: number } = {}): Promise<string | null> {
  const cached = jinaCache.get(url);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.text;

  const attempts = 1 + (opts.retries ?? 0);
  let result: string | null = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(`https://r.jina.ai/${url}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        // Note: Jina 403s browser-like UAs — rely on default Node fetch UA.
      });
      if (!res.ok) continue;
      const text = await res.text();
      if (text.trim().length < 200) continue;
      // Jina always returns 200 but embeds the upstream error in markdown if the
      // page was 4xx/5xx. Drop those so they don't pollute downstream context.
      if (/Target URL returned error [45]\d\d/i.test(text)) continue;
      if (/^\s*(404|403|500)[\s:]/m.test(text) && /page not found|forbidden|server error/i.test(text)) continue;
      result = text;
      break;
    } catch {
      // network/timeout — retry if allowed
    }
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, 800));
  }
  jinaCache.set(url, { text: result, at: Date.now() });
  return result;
}

async function fetchDirectHtml(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractLinks(markdown: string, baseUrl: string): string[] {
  const base = new URL(baseUrl);
  const hits = new Set<string>();
  // Markdown links: [text](url)
  const re = /\((https?:\/\/[^\s)]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markdown))) {
    try {
      const u = new URL(m[1]);
      if (u.hostname !== base.hostname) continue;
      u.hash = "";
      u.search = "";
      hits.add(u.toString());
    } catch {}
  }
  return [...hits];
}

function shingles(s: string, n = 4): Set<string> {
  const toks = s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + n <= toks.length; i++) out.add(toks.slice(i, i + n).join(" "));
  return out;
}

// Quick near-duplicate check — if 70%+ of the sub-page's shingles appear in
// homepage text, consider it a duplicate (e.g., boilerplate nav echoed).
function isNearDuplicate(subText: string, homeText: string): boolean {
  const sub = shingles(subText);
  const home = shingles(homeText);
  if (sub.size === 0) return true;
  let overlap = 0;
  for (const s of sub) if (home.has(s)) overlap++;
  return overlap / sub.size > 0.7;
}

export async function scrape(rawUrl: string): Promise<ScrapeResult> {
  const normalizedUrl = rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`;
  let base: URL;
  try {
    base = new URL(normalizedUrl);
  } catch {
    return { url: normalizedUrl, text: "", source: "empty", pagesFetched: 0, error: "invalid URL" };
  }
  const origin = base.origin;

  // 1. Homepage via Jina — highest priority, one retry on failure. This is the
  // page that usually carries SIC/NAICS and the company overview; if we drop it
  // we lose critical signal, so pay the retry cost.
  const homeText = await fetchViaJina(normalizedUrl, { retries: 1 });
  if (!homeText) {
    // Fall back to direct HTML scrape (with cert ignore not possible in Node fetch
    // without extra config; this at least handles generic cases).
    const html = await fetchDirectHtml(normalizedUrl);
    if (html) {
      const text = stripHtml(html);
      if (text.length > 200) {
        return { url: normalizedUrl, text: text.slice(0, MAX_CHARS), source: "direct", pagesFetched: 1 };
      }
    }
    return { url: normalizedUrl, text: "", source: "empty", pagesFetched: 0, error: "no content" };
  }

  // 2. Build candidate subpage URLs: discovered from markdown + common paths
  const discovered = extractLinks(homeText, normalizedUrl).filter((u) => LINK_KEYWORDS.test(u));
  const common = COMMON_SUBPATHS.flatMap((p) => [`${origin}/${p}`, `${origin}/${p}.html`]);
  // Prioritise links that were actually discovered on the homepage — those are
  // much more likely to be real pages than blind "common" guesses.
  const candidates = [...new Set([...discovered, ...common])]
    .filter((u) => u !== normalizedUrl && u !== `${normalizedUrl}/`)
    .slice(0, MAX_SUBPAGE_CANDIDATES);

  // 3. Fetch candidates in parallel
  const subResults = await Promise.all(candidates.map((c) => fetchViaJina(c).then((t) => ({ url: c, text: t }))));

  // 4. Keep meaningful, non-duplicate subpages (up to MAX_SUBPAGES)
  const kept: Array<{ url: string; text: string }> = [];
  for (const s of subResults) {
    if (!s.text) continue;
    if (isNearDuplicate(s.text, homeText)) continue;
    kept.push(s);
    if (kept.length >= MAX_SUBPAGES) break;
  }

  // 5. Assemble: labelled sections, capped at MAX_CHARS.
  const parts = [`## ${normalizedUrl}\n${homeText}`];
  for (const s of kept) parts.push(`## ${s.url}\n${s.text}`);
  const combined = parts.join("\n\n").slice(0, MAX_CHARS);

  return {
    url: normalizedUrl,
    text: combined,
    source: "jina",
    pagesFetched: 1 + kept.length,
  };
}
