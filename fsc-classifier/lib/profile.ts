import { chatJSON, z } from "./openrouter";

export const ProfileSchema = z.object({
  summary: z.string(),
  products: z.array(z.string()),
  services: z.array(z.string()),
  industries: z.array(z.string()),
  materials: z.array(z.string()),
  keywords: z.array(z.string()),
});
export type Profile = z.infer<typeof ProfileSchema>;

const SYSTEM = `You are a research assistant that extracts a structured profile of a company from messy source text (scraped website content, capabilities PDFs, or short notes). Your job is to summarise what the company actually sells or provides so that another system can later map them to Federal Supply Classification (FSC) codes.

Rules:
- Be concrete. Prefer terms that appear in the source text.
- Products = tangible goods. Services = offerings (engineering, assembly, testing).
- Include synonyms and alternate terms in "keywords" (e.g. "bolts, fasteners, screws"). This helps downstream keyword matching.
- If the text is thin, still return all fields — use empty arrays rather than inventing.
- Never fabricate capabilities the source does not support.
- Respond with JSON ONLY matching this shape:
  { "summary": string,
    "products": string[],
    "services": string[],
    "industries": string[],
    "materials": string[],
    "keywords": string[] }`;

export async function buildProfile(input: {
  name: string;
  url?: string;
  emailDomain?: string;
  notes?: string;
  scrapedText?: string;
  pdfText?: string;
}): Promise<Profile> {
  const parts: string[] = [];
  parts.push(`Company name: ${input.name}`);
  if (input.url) parts.push(`Website: ${input.url}`);
  if (input.emailDomain) parts.push(`Email domain: ${input.emailDomain}`);
  if (input.notes) parts.push(`\n--- NOTES (user-provided) ---\n${input.notes}`);
  if (input.scrapedText) parts.push(`\n--- SCRAPED WEBSITE TEXT ---\n${input.scrapedText}`);
  if (input.pdfText) parts.push(`\n--- PDF TEXT ---\n${input.pdfText}`);

  const user = parts.join("\n");
  return chatJSON({
    system: SYSTEM,
    user,
    schema: ProfileSchema,
    temperature: 0.1,
    maxTokens: 1500,
  });
}
