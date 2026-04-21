// Smoke test: scrape all 3 test companies + extract LSDP PDF.
// Run: npx tsx --env-file=.env.local scripts/smoke-fetch.ts
import { readFile } from "node:fs/promises";
import { scrape } from "../lib/scrape.ts";
import { extractPdfText } from "../lib/pdf.ts";

const LSDP_PDF = "/Users/seandevine/Developer/salespatriot/SalesPatriot_interview_task_fsc/LSDP Capabilites Statement.pdf";

async function main() {
  for (const url of ["https://www.hrpartsco.com", "https://loosco.com"]) {
    console.log(`\n=== SCRAPE ${url} ===`);
    const r = await scrape(url);
    console.log(`source=${r.source} len=${r.text.length}${r.error ? ` error=${r.error}` : ""}`);
    console.log("preview:", r.text.slice(0, 400).replace(/\s+/g, " "));
  }

  console.log(`\n=== PDF ${LSDP_PDF} ===`);
  const buf = await readFile(LSDP_PDF);
  const txt = await extractPdfText(buf);
  console.log(`len=${txt.length}`);
  console.log("preview:", txt.slice(0, 400).replace(/\s+/g, " "));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
