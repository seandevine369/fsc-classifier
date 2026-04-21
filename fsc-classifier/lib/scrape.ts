// Jina Reader handles SPAs, anti-bot, expired certs, and cleans to markdown.
// Docs: https://jina.ai/reader — GET https://r.jina.ai/{url} → text/markdown
// Free tier; no API key required.

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
const TIMEOUT_MS = 20_000;
const MAX_CHARS = 20_000;

export type ScrapeResult = {
  url: string;
  text: string;
  source: "jina" | "direct" | "empty";
  error?: string;
};

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await p;
  } finally {
    clearTimeout(t);
  }
}

async function fetchText(url: string, init?: RequestInit): Promise<string | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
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

export async function scrape(rawUrl: string): Promise<ScrapeResult> {
  const url = rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`;

  // Try Jina Reader first — handles SPA, anti-bot, cert issues.
  // Note: Jina 403s browser-like UAs; use default fetch UA.
  const jinaUrl = `https://r.jina.ai/${url}`;
  const jinaText = await fetchText(jinaUrl);
  if (jinaText && jinaText.trim().length > 200) {
    return { url, text: jinaText.slice(0, MAX_CHARS), source: "jina" };
  }

  // Fallback: direct fetch + HTML strip.
  const directHtml = await fetchText(url, { headers: { "User-Agent": UA } });
  if (directHtml) {
    const text = stripHtml(directHtml);
    if (text.length > 200) {
      return { url, text: text.slice(0, MAX_CHARS), source: "direct" };
    }
  }

  return {
    url,
    text: "",
    source: "empty",
    error: "no usable content from jina or direct fetch",
  };
}
