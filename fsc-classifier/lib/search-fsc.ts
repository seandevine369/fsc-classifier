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

export function searchFsc(rawQuery: string, limit = 40, groupCode?: string): SearchHit[] {
  const q = normalize(rawQuery);
  const pool = groupCode ? HAYSTACKS.filter((h) => h.code.groupCode === groupCode) : HAYSTACKS;

  // No query — just return the group's codes (sorted by code).
  if (!q) {
    if (!groupCode) return [];
    return pool
      .map((h) => ({ code: h.code, score: 0 }))
      .sort((a, b) => a.code.code.localeCompare(b.code.code))
      .slice(0, limit);
  }

  // Exact 4-digit code → single deterministic hit if it exists.
  if (/^\d{4}$/.test(q)) {
    const exact = pool.find((h) => h.code.code === q);
    if (exact) return [{ code: exact.code, score: 1000 }];
  }

  const terms = q.split(/\s+/).filter((t) => t.length >= 2);
  if (terms.length === 0) {
    if (groupCode) {
      return pool.map((h) => ({ code: h.code, score: 0 })).slice(0, limit);
    }
    return [];
  }

  const hits: SearchHit[] = [];
  for (const h of pool) {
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

// All active FSC groups (for the industry-filter dropdown on the search page).
export type FscGroup = { code: string; title: string; codeCount: number };
const groupMap = new Map<string, FscGroup>();
for (const c of FSC_CODES) {
  if (!c.groupCode) continue;
  const existing = groupMap.get(c.groupCode);
  if (existing) existing.codeCount++;
  else groupMap.set(c.groupCode, { code: c.groupCode, title: c.groupTitle ?? "Other", codeCount: 1 });
}
export const FSC_GROUPS: FscGroup[] = [...groupMap.values()].sort((a, b) => a.code.localeCompare(b.code));
