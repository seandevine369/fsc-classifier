import { FSC_CODES, type FscCode } from "./fsc";

export type SearchHit = { code: FscCode; score: number };

const normalize = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

// Haystacks precomputed once per code: title (weight 3), description (2),
// includes (2), groupTitle (1). Excludes are intentionally omitted — matching
// inside an EXCLUDES block is a negative signal, not a positive one.
type Haystack = { code: FscCode; title: string; description: string; includes: string; groupTitle: string };

const HAYSTACKS: Haystack[] = FSC_CODES.map((c) => ({
  code: c,
  title: normalize(c.title ?? ""),
  description: normalize(c.description ?? ""),
  includes: normalize(c.includes ?? ""),
  groupTitle: normalize(c.groupTitle ?? ""),
}));

export function searchFsc(rawQuery: string, limit = 40): SearchHit[] {
  const q = normalize(rawQuery);
  if (!q) return [];

  // Exact 4-digit code → single deterministic hit if it exists.
  if (/^\d{4}$/.test(q)) {
    const exact = HAYSTACKS.find((h) => h.code.code === q);
    if (exact) return [{ code: exact.code, score: 1000 }];
  }

  const terms = q.split(/\s+/).filter((t) => t.length >= 2);
  if (terms.length === 0) return [];

  const hits: SearchHit[] = [];
  for (const h of HAYSTACKS) {
    let score = 0;
    let allPresent = true;
    for (const t of terms) {
      let termScore = 0;
      if (h.title.includes(t)) termScore += 3;
      if (h.description.includes(t)) termScore += 2;
      if (h.includes.includes(t)) termScore += 2;
      if (h.groupTitle.includes(t)) termScore += 1;
      if (h.code.code === t) termScore += 5;
      if (termScore === 0) {
        allPresent = false;
        break;
      }
      score += termScore;
    }
    if (allPresent) hits.push({ code: h.code, score });
  }

  hits.sort((a, b) => b.score - a.score || a.code.code.localeCompare(b.code.code));
  return hits.slice(0, limit);
}
