import { chatJSON, z } from "./openrouter";
import { isKnownCode, type FscCode } from "./fsc";
import type { Profile } from "./profile";
import type { ShortlistHit } from "./shortlist";

export const ClassifiedCodeSchema = z.object({
  code: z.string(),
  title: z.string(),
  confidence: z.enum(["high", "medium", "low"]),
  reasoning: z.string(),
});
export const ClassifyResultSchema = z.object({
  codes: z.array(ClassifiedCodeSchema),
});
export type ClassifiedCode = z.infer<typeof ClassifiedCodeSchema>;
export type ClassifyResult = z.infer<typeof ClassifyResultSchema>;

const SYSTEM = `You are an expert in the U.S. Federal Supply Classification (FSC) system. You will be given a structured profile of a company and a CANDIDATE LIST of FSC codes. Your job: pick every code from the candidate list that applies to what this company sells or provides, and no others.

Rules:
- ONLY pick codes from the provided candidate list. Never invent a code.
- Pick the codes that describe what the company *sells or manufactures*, not merely what they *use*. (A company that makes aircraft parts sells aircraft parts; they do not "sell" the steel they purchase as raw material; they do not "sell" the welding equipment they operate.)
- **SELF-CONTRADICTION RULE (strict):** A code must be OMITTED (not low-confidence, not included at all) if your reasoning would contain any of these hedges:
    * "uses rather than sells" / "use this equipment rather than manufacture"
    * "likely use rather than manufacture"
    * "operates but does not manufacture"
    * "fabricates parts from X rather than sells X"
    * "no direct evidence" / "no direct mention" / "not directly evidenced"
    * "not explicitly stated" / "doesn't explicitly state" / "profile doesn't state"
    * "could produce" / "could include" / "might produce" / "typically produce" WITHOUT a concrete citation from the profile
    * "though profile doesn't..." / "though not specifically mentioned" / "though no explicit..."
  If you find yourself typing any of those, the code does not belong in the output. Return only codes you can defend with a positive, confident sentence citing evidence already in the profile.
- Use the INCLUDES/EXCLUDES in the candidate list to decide boundary cases.
- **Treat SIC and NAICS codes as strong signals** — they directly indicate what the company manufactures. Examples:
  - NAICS 332722 (Bolt/Nut/Screw/Rivet/Washer Mfg) → fastener-family FSC codes in 5305–5340 are likely applicable
  - NAICS 336411 (Aircraft Mfg) → FSC group 15 (airframe) / 16 (aircraft components) / 17 (launching & landing)
  - NAICS 332710 (Machine Shops) → precision machined parts across many groups; look at what INDUSTRY the shop serves to narrow down
  - SIC 3728 → aviation parts
  If a candidate code obviously matches an extracted NAICS/SIC code, give it at least "medium" confidence.
- Confidence:
  - "high" — profile directly evidences a product/service matching this code, OR an extracted NAICS code maps directly to this FSC group
  - "medium" — reasonable fit based on industry / adjacent products
  - "low" — plausible but thin evidence; include sparingly. If you find yourself writing "could include" or "might produce" with no direct evidence, either mark "low" or omit.
- Reasoning: ONE concise sentence citing specific evidence from the profile. If a NAICS/SIC code drove the pick, mention it (e.g., "NAICS 332722 indicates bolt/nut/screw manufacturing").
- Prefer specificity over breadth. If a company makes aircraft parts, pick the aircraft parts codes, not every code tangentially related to aerospace.
- Return JSON: { "codes": [ { "code": "1005", "title": "Guns, Through 30MM", "confidence": "high|medium|low", "reasoning": "…" } ] }
- If no candidate applies, return {"codes": []}.`;

function renderCandidate(hit: ShortlistHit): string {
  const c = hit.code;
  const parts = [`${c.code} | ${c.title}`];
  if (c.description && c.description.toLowerCase() !== c.title.toLowerCase()) {
    parts.push(`  description: ${c.description}`);
  }
  if (c.includes) parts.push(`  includes: ${c.includes}`);
  if (c.excludes) parts.push(`  excludes: ${c.excludes}`);
  return parts.join("\n");
}

export async function classify(opts: {
  profile: Profile;
  candidates: ShortlistHit[];
}): Promise<ClassifiedCode[]> {
  if (opts.candidates.length === 0) return [];

  const candidateBlock = opts.candidates.map(renderCandidate).join("\n\n");
  const profileBlock = JSON.stringify(opts.profile, null, 2);

  const user = `COMPANY PROFILE:
${profileBlock}

CANDIDATE LIST (${opts.candidates.length} codes — pick only from these):
${candidateBlock}

Return the codes that apply, with confidence + reasoning.`;

  const result = await chatJSON({
    system: SYSTEM,
    user,
    schema: ClassifyResultSchema,
    temperature: 0,
    maxTokens: 4000,
  });

  // Defensive filter: drop anything the LLM invented (not in our set)
  return result.codes.filter((c) => isKnownCode(c.code));
}

// Helper: group results by FSC group for the UI.
export function groupClassifiedCodes(
  codes: ClassifiedCode[],
  getByCode: (code: string) => FscCode | undefined,
): Array<{ groupCode: string; groupTitle: string; codes: Array<ClassifiedCode & { description?: string }> }> {
  const byGroup = new Map<string, { groupCode: string; groupTitle: string; codes: Array<ClassifiedCode & { description?: string }> }>();
  for (const c of codes) {
    const full = getByCode(c.code);
    const groupCode = full?.groupCode ?? "??";
    const groupTitle = full?.groupTitle ?? "Other";
    if (!byGroup.has(groupCode)) {
      byGroup.set(groupCode, { groupCode, groupTitle, codes: [] });
    }
    byGroup.get(groupCode)!.codes.push({ ...c, description: full?.description });
  }
  return [...byGroup.values()].sort((a, b) => a.groupCode.localeCompare(b.groupCode));
}
