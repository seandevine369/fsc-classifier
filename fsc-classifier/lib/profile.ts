import { chatJSON, z } from "./openrouter";

export const ProfileSchema = z.object({
  summary: z.string(),
  products: z.array(z.string()),
  services: z.array(z.string()),
  industries: z.array(z.string()),
  materials: z.array(z.string()),
  keywords: z.array(z.string()),
  sicCodes: z.array(z.string()).default([]),
  naicsCodes: z.array(z.string()).default([]),
});
export type Profile = z.infer<typeof ProfileSchema>;

const SYSTEM = `You are a research assistant that extracts a structured profile of a company from messy source text (scraped website content, capabilities PDFs, or short notes). Your job is to summarise what the company actually sells or provides so that another system can later map them to Federal Supply Classification (FSC) codes.

Rules:
- Be concrete. Prefer terms that appear in the source text.
- Products = tangible goods. Services = offerings (engineering, assembly, testing).
- Include synonyms and alternate terms in "keywords" (e.g. "bolts, fasteners, screws"). This helps downstream keyword matching.
- **SIC/NAICS codes are critical signals.** If the source contains SIC or NAICS codes:
  1. Extract the digits-only codes into "sicCodes" and "naicsCodes" — ALWAYS do this, even if you don't recognize the code.
  2. For the specific NAICS codes listed below, ALSO add the exact keywords shown (these are the literal NAICS title words — not broader adjacent products). For any NAICS code NOT in this whitelist, record the code only and do NOT invent product categories:

     Fabricated metal (332):
     - 332112 (Nonferrous Forging) → "forgings", "forged components"
     - 332312 (Fabricated Structural Metal Mfg) → "structural metal", "metal plates", "girders", "frames"
     - 332420 (Metal Tank, Heavy Gauge) → "metal tanks", "pressure vessels", "storage tanks"
     - 332510 (Hardware Mfg) → "hinges", "locks", "hasps", "keys" (NAICS Hardware specifically means builders' hardware, NOT general hardware / cutlery / tools)
     - 332710 (Machine Shops) → leave keywords alone (too generic — let classify handle)
     - 332721 (Precision Turned Product Mfg) → "precision turned parts", "machined screws", "studs"
     - 332722 (Bolt, Nut, Screw, Rivet & Washer Mfg) → "bolts", "nuts", "screws", "rivets", "washers", "fasteners"
     - 332992 (Small Arms Ammunition Mfg) → "small arms ammunition", "cartridges"
     - 332993 (Ammunition, except Small Arms) → "ammunition", "artillery shells", "bombs"
     - 332994 (Small Arms, Ordnance, and Accessories) → "small arms", "ordnance", "firearms", "ordnance accessories"
     - 332996 (Fabricated Pipe and Pipe Fitting Mfg) → "pipe", "pipe fittings", "pipe flanges"

     Machinery (333):
     - 333120 (Construction Machinery Mfg) → "construction equipment", "earthmoving equipment", "excavators", "bulldozers"
     - 333131 (Mining Machinery Mfg) → "mining equipment", "underground mining machinery"
     - 333132 (Oil and Gas Field Machinery Mfg) → "oil field equipment", "drilling equipment", "downhole tools", "wellhead equipment"
     - 333415 (AC, Heating, Refrigeration Equipment Mfg) → "HVAC", "refrigeration equipment", "heat exchangers", "air conditioning"
     - 333517 (Machine Tool Mfg) → "machine tools", "lathes", "milling machines", "CNC machine tools"

     Computer and electronic (334):
     - 334111 (Electronic Computer Mfg) → "computers", "servers", "workstations"
     - 334220 (Wireless Communications Equipment Mfg) → "radio equipment", "wireless communications", "antennas"
     - 334290 (Other Communications Equipment Mfg) → "communications equipment"
     - 334412 (Bare Printed Circuit Board Mfg) → "printed circuit boards", "PCBs"
     - 334413 (Semiconductor Mfg) → "semiconductors", "integrated circuits", "microchips"
     - 334511 (Search, Detection, Navigation, Guidance) → "radar", "sonar", "navigation equipment", "guidance systems"
     - 334516 (Analytical Laboratory Instrument Mfg) → "laboratory instruments", "analytical instruments", "test equipment"

     Electrical equipment (335):
     - 335911 (Storage Battery Mfg) → "batteries", "storage batteries"
     - 335921 (Fiber Optic Cable Mfg) → "fiber optic cable", "optical cable"
     - 335929 (Other Communication and Energy Wire Mfg) → "electrical wire", "power cable"

     Transportation equipment (336):
     - 336120 (Heavy Duty Truck Mfg) → "heavy duty trucks", "commercial trucks"
     - 336411 (Aircraft Mfg) → "aircraft", "airframe", "aircraft parts", "aircraft assemblies"
     - 336412 (Aircraft Engine & Engine Parts) → "aircraft engines", "aircraft engine parts"
     - 336413 (Other Aircraft Parts) → "aircraft parts", "aircraft components"
     - 336414 (Guided Missile & Space Vehicle Mfg) → "missiles", "space vehicles", "guided missile"
     - 336611 (Ship Building and Repairing) → "ships", "vessels", "naval craft"

     Chemical, rubber, plastics (325, 326):
     - 325211 (Plastics Material and Resin Mfg) → "plastics", "resins", "polymers"
     - 325510 (Paint and Coating Mfg) → "paints", "coatings", "protective coatings"
     - 326220 (Rubber and Plastics Hoses and Belting) → "hoses", "belts", "industrial hoses"

     Medical (339):
     - 339112 (Surgical and Medical Instrument Mfg) → "surgical instruments", "medical instruments"
     - 339113 (Surgical Appliance and Supplies Mfg) → "surgical supplies", "medical supplies", "bandages", "sutures"

     SIC codes (older classification):
     - SIC 3728 → "aircraft parts", "auxiliary aircraft equipment"
     - SIC 3812 → "navigation equipment", "radar", "guided missile systems"

  3. **NEVER invent product lines that aren't mentioned in the source text or covered by the NAICS whitelist above.** For NAICS codes not on the list, leave keywords alone — the classify step will interpret the raw code using Claude's general knowledge.
- If the text is thin, still return all fields — use empty arrays rather than inventing.
- Never fabricate capabilities the source does not support.
- **Keep each array to at most 20 items** (prefer distinct product/service categories over near-duplicates; merge minor variants). Summary should be 2–3 sentences max.
- Respond with JSON ONLY matching this shape:
  { "summary": string,
    "products": string[],
    "services": string[],
    "industries": string[],
    "materials": string[],
    "keywords": string[],
    "sicCodes": string[],
    "naicsCodes": string[] }`;

export async function buildProfile(input: {
  name: string;
  url?: string;
  emailDomain?: string;
  notes?: string;
  scrapedText?: string;
  pdfText?: string;
}): Promise<Profile> {
  // Hard cap on combined profile input. Past ~15k chars, more text gives
  // rapidly diminishing returns and risks the profile LLM blowing its output
  // budget on exhaustive keyword lists. Scraped text is truncated first since
  // it's usually padded with navigation chrome; PDFs are more information-dense.
  const MAX_SCRAPED = 12_000;
  const MAX_PDF = 15_000;
  const scrapedText = input.scrapedText?.slice(0, MAX_SCRAPED);
  const pdfText = input.pdfText?.slice(0, MAX_PDF);

  const parts: string[] = [];
  parts.push(`Company name: ${input.name}`);
  if (input.url) parts.push(`Website: ${input.url}`);
  if (input.emailDomain) parts.push(`Email domain: ${input.emailDomain}`);
  if (input.notes) parts.push(`\n--- NOTES (user-provided) ---\n${input.notes}`);
  if (scrapedText) parts.push(`\n--- SCRAPED WEBSITE TEXT ---\n${scrapedText}`);
  if (pdfText) parts.push(`\n--- PDF TEXT ---\n${pdfText}`);

  const user = parts.join("\n");
  return chatJSON({
    system: SYSTEM,
    user,
    schema: ProfileSchema,
    temperature: 0,
    maxTokens: 4000,
  });
}
