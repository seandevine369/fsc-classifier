import { FSC_CODES, type FscCode } from "./fsc";
import type { Profile } from "./profile";

export type ShortlistHit = { code: FscCode; score: number };

// Generic manufacturing / sales words that appear in dozens of FSC entries.
// Left in, they swamp specific signals (e.g. "bolts", "wire rope") with noise
// from unrelated codes whose descriptions happen to mention "components" or
// "precision". Strip them from the query-side tokens.
const STOPWORDS = new Set([
  "and", "the", "for", "with", "from", "into", "that", "this", "have", "are", "our",
  "all", "any", "not", "but", "inc", "co", "corp", "llc", "ltd", "other", "general",
  "products", "services", "solutions", "systems", "manufacturing", "industrial",
  "company", "companies", "business", "contract", "custom",
  "parts", "components", "equipment", "machinery", "materials", "supplies",
  "assemblies", "assembly", "hardware", "precision", "commercial", "military",
  "quality", "fabrication", "machined", "machining", "tolerances", "tolerance",
  "process", "processes", "design", "designed", "specialized", "specialty",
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

// Per-code haystacks split by field so we can weight title matches much higher
// than includes matches. Excludes are intentionally omitted — matching inside
// an EXCLUDES block is a *negative* signal ("this is NOT screws"), not a hit.
const HAYSTACKS = FSC_CODES.map((c) => ({
  code: c,
  title: normalize(c.title ?? ""),
  description: normalize(c.description ?? ""),
  includes: normalize(c.includes ?? ""),
  groupTitle: normalize(c.groupTitle ?? ""),
}));

// Field weights — title match is far more decisive than a passing mention in
// an includes list. These multiply the per-source-term weight.
const FIELD_WEIGHT = {
  title: 5,
  description: 2,
  includes: 1.5,
  groupTitle: 0.5,
};

export function shortlist(
  profile: Profile,
  topN = 50,
  groupCodes?: string[],
): ShortlistHit[] {
  // Source-side weights — what the profile is telling us. Industries are the
  // strongest group-level cue; products are the strongest code-level cue.
  const weighted: Array<[string, number]> = [];
  for (const p of profile.products) weighted.push([p, 2]);
  for (const s of profile.services) weighted.push([s, 1]);
  for (const i of profile.industries) weighted.push([i, 2]);
  for (const m of profile.materials) weighted.push([m, 1]);
  for (const k of profile.keywords) weighted.push([k, 1]);

  const termWeights = new Map<string, number>();
  for (const [raw, w] of weighted) {
    for (const t of tokens(raw)) {
      // Cumulative weight is fine — redundant mentions across products +
      // keywords reinforce a term.
      termWeights.set(t, (termWeights.get(t) ?? 0) + w);
    }
  }
  if (termWeights.size === 0) return [];

  const groupFilter = groupCodes && groupCodes.length > 0 ? new Set(groupCodes) : null;

  const hits: ShortlistHit[] = [];
  for (const h of HAYSTACKS) {
    if (groupFilter && h.code.groupCode && !groupFilter.has(h.code.groupCode)) continue;
    let score = 0;
    for (const [term, weight] of termWeights) {
      // Take the STRONGEST field match for this term (not sum across fields):
      // a term appearing in both title and includes shouldn't double-count.
      let fieldScore = 0;
      if (h.title.includes(term)) fieldScore = FIELD_WEIGHT.title;
      else if (h.description.includes(term)) fieldScore = FIELD_WEIGHT.description;
      else if (h.includes.includes(term)) fieldScore = FIELD_WEIGHT.includes;
      else if (h.groupTitle.includes(term)) fieldScore = FIELD_WEIGHT.groupTitle;
      score += fieldScore * weight;
    }
    if (score > 0) hits.push({ code: h.code, score });
  }

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, topN);
}
