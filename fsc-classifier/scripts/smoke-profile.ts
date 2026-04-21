// Test lib/profile.ts against all 3 test companies end-to-end.
// Run: npx tsx --env-file=.env.local scripts/smoke-profile.ts
import { readFile } from "node:fs/promises";
import { scrape } from "../lib/scrape.ts";
import { extractPdfText } from "../lib/pdf.ts";
import { buildProfile } from "../lib/profile.ts";

const LSDP_PDF = "/Users/seandevine/Developer/salespatriot/SalesPatriot_interview_task_fsc/LSDP Capabilites Statement.pdf";

type Case =
  | { name: string; url: string }
  | { name: string; pdfPath: string };

const cases: Case[] = [
  { name: "H & R PARTS CO INC", url: "https://www.hrpartsco.com" },
  { name: "LOOS & CO INC", url: "https://loosco.com" },
  { name: "Lone Star Downhole Products", pdfPath: LSDP_PDF },
];

async function run(c: Case) {
  console.log(`\n================ ${c.name} ================`);
  let scrapedText: string | undefined;
  let pdfText: string | undefined;
  let url: string | undefined;
  if ("url" in c) {
    url = c.url;
    const r = await scrape(c.url);
    console.log(`[scrape] source=${r.source} len=${r.text.length}`);
    scrapedText = r.text;
  } else {
    const buf = await readFile(c.pdfPath);
    pdfText = await extractPdfText(buf);
    console.log(`[pdf] len=${pdfText.length}`);
  }

  const t0 = Date.now();
  const profile = await buildProfile({ name: c.name, url, scrapedText, pdfText });
  console.log(`[profile] ${Date.now() - t0}ms`);
  console.log(JSON.stringify(profile, null, 2));
}

async function main() {
  for (const c of cases) {
    try {
      await run(c);
    } catch (e) {
      console.error(`[${c.name}] ERROR`, e);
    }
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
