// Smoke test the full pipeline: scrape/pdf -> profile -> shortlist -> classify.
// Run: npx tsx --env-file=.env.local scripts/smoke-classify.ts
import { readFile } from "node:fs/promises";
import { scrape } from "../lib/scrape.ts";
import { extractPdfText } from "../lib/pdf.ts";
import { buildProfile } from "../lib/profile.ts";
import { shortlist } from "../lib/shortlist.ts";
import { classify } from "../lib/classify.ts";

const LSDP_PDF = "/Users/seandevine/Developer/salespatriot/SalesPatriot_interview_task_fsc/LSDP Capabilites Statement.pdf";

type Case = { name: string; url?: string; pdfPath?: string };

const cases: Case[] = [
  { name: "H & R PARTS CO INC", url: "https://www.hrpartsco.com" },
  { name: "LOOS & CO INC", url: "https://loosco.com" },
  { name: "Lone Star Downhole Products", pdfPath: LSDP_PDF },
];

async function run(c: Case) {
  console.log(`\n================ ${c.name} ================`);
  let scrapedText: string | undefined;
  let pdfText: string | undefined;

  if (c.url) {
    const r = await scrape(c.url);
    console.log(`[scrape] ${r.source} ${r.text.length}`);
    scrapedText = r.text;
  }
  if (c.pdfPath) {
    const buf = await readFile(c.pdfPath);
    pdfText = await extractPdfText(buf);
    console.log(`[pdf] ${pdfText.length}`);
  }

  const profile = await buildProfile({ name: c.name, url: c.url, scrapedText, pdfText });
  console.log(`[profile] summary: ${profile.summary.slice(0, 140)}…`);

  const candidates = shortlist(profile, 50);
  console.log(`[shortlist] ${candidates.length} candidates (top 5):`);
  for (const h of candidates.slice(0, 5)) {
    console.log(`  ${h.code.code} (${h.score.toFixed(1)}) ${h.code.title}`);
  }

  const t0 = Date.now();
  const codes = await classify({ profile, candidates });
  console.log(`[classify] ${codes.length} codes in ${Date.now() - t0}ms`);
  for (const c of codes) {
    console.log(`  ${c.code} [${c.confidence}] ${c.title}`);
    console.log(`    ${c.reasoning}`);
  }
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
