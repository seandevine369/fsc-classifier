import { FSC_CODES, type FscCode } from "./fsc";
import type { Profile } from "./profile";

export type ShortlistHit = { code: FscCode; score: number };

const STOPWORDS = new Set([
  "and", "the", "for", "with", "from", "into", "that", "this", "have", "are", "our",
  "all", "any", "not", "but", "inc", "co", "corp", "llc", "ltd", "other", "general",
  "products", "services", "solutions", "systems", "manufacturing", "industrial",
  "company", "companies", "business", "contract", "custom",
]);

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function tokens(s: string): Set<string> {
  const out = new Set<string>();
  const n = normalize(s);
  if (!n) return out;
  out.add(n); // keep phrase
  for (const w of n.split(/\s+/)) {
    if (w.length >= 3 && !STOPWORDS.has(w)) out.add(w);
  }
  return out;
}

// Build the FSC haystack text once at module load: title + description + includes.
// We skip EXCLUDES — those are negative signals, matching a term inside EXCLUDES
// should not count as a hit.
const HAYSTACKS: Map<string, string> = new Map(
  FSC_CODES.map((c) => [
    c.code,
    normalize([c.title, c.description, c.includes].filter(Boolean).join(" ")),
  ]),
);

export function shortlist(profile: Profile, topN = 50): ShortlistHit[] {
  // Gather all query terms from the profile. Industries are boosted (x2)
  // since they're the strongest signal about which FSC groups to look at.
  const weighted: Array<[string, number]> = [];
  for (const p of profile.products) weighted.push([p, 1.5]);
  for (const s of profile.services) weighted.push([s, 1]);
  for (const i of profile.industries) weighted.push([i, 2]);
  for (const m of profile.materials) weighted.push([m, 1]);
  for (const k of profile.keywords) weighted.push([k, 1]);

  const termWeights = new Map<string, number>();
  for (const [raw, w] of weighted) {
    for (const t of tokens(raw)) {
      termWeights.set(t, (termWeights.get(t) ?? 0) + w);
    }
  }
  if (termWeights.size === 0) return [];

  const hits: ShortlistHit[] = [];
  for (const code of FSC_CODES) {
    const hay = HAYSTACKS.get(code.code) ?? "";
    if (!hay) continue;
    let score = 0;
    for (const [term, weight] of termWeights) {
      if (hay.includes(term)) score += weight;
    }
    if (score > 0) hits.push({ code, score });
  }

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, topN);
}
