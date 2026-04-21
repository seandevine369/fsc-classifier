import { chatJSON, z } from "./openrouter";
import { FSC_GROUPS } from "./search-fsc";
import type { Profile } from "./profile";

export const ClassifiedGroupSchema = z.object({
  code: z.string(),
  title: z.string(),
  confidence: z.enum(["high", "medium", "low"]),
  evidence: z.string(),
});
export const ClassifyGroupsResultSchema = z.object({
  groups: z.array(ClassifiedGroupSchema),
});
export type ClassifiedGroup = z.infer<typeof ClassifiedGroupSchema>;

const SYSTEM = `You are an expert in the U.S. Federal Supply Classification system.

Given a structured company profile, identify which FSC GROUPS (2-digit top-level categories) describe what the company sells or manufactures. You will see the full list of 76 FSC groups and must pick from them only.

Rules:
- ONLY pick groups from the provided list. Use the 2-digit code exactly as shown.
- Pick based on what the company ACTIVELY SELLS or MANUFACTURES, not what they use, consume, or pass through their supply chain.
- Confidence:
  - "high" — profile directly evidences products in this group; a NAICS code maps here; or an industry category is unambiguous
  - "medium" — clear industry fit, likely applicable
  - "low" — plausible but tangential; include sparingly
- Evidence: ONE concise sentence citing specific evidence from the profile. If a NAICS or SIC code drove the pick, name it.
- Prefer specificity over breadth. Pick fewer strong groups over many weak ones.
- If no group clearly applies, return { "groups": [] }.
- Return JSON only:
  { "groups": [ { "code": "53", "title": "...", "confidence": "high", "evidence": "..." } ] }`;

const GROUP_CATALOG = FSC_GROUPS
  .map((g) => `${g.code} | ${g.title} (${g.codeCount} codes)`)
  .join("\n");

export async function classifyGroups(profile: Profile): Promise<ClassifiedGroup[]> {
  const user = `COMPANY PROFILE:
${JSON.stringify(profile, null, 2)}

FSC GROUP CATALOG (pick from these — 76 groups total):
${GROUP_CATALOG}

Return the groups that apply.`;

  const result = await chatJSON({
    system: SYSTEM,
    user,
    schema: ClassifyGroupsResultSchema,
    temperature: 0,
    maxTokens: 2000,
  });
  // Defensive filter against hallucinated group codes.
  const knownGroupCodes = new Set(FSC_GROUPS.map((g) => g.code));
  return result.groups.filter((g) => knownGroupCodes.has(g.code));
}
