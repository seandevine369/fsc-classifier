// Parses data/psc-manual.xlsx (GSA Product & Service Code Manual, April 2025)
// into data/fsc-codes.json — active 4-digit FSC product codes with group metadata.
// Run: npm run build-fsc
import * as XLSX from "xlsx";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const SRC = join(ROOT, "data/psc-manual.xlsx");
const OUT = join(ROOT, "data/fsc-codes.json");

const titleCase = (s) =>
  !s ? s : s.trim().split(/\s+/).map(w => /\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" ");

const clean = (v) => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s.length ? s : null;
};

const parseParent = (p) => {
  if (!p) return [null, null];
  const m = /^\s*(\d{1,2})\s*-\s*(.+?)\s*$/.exec(String(p));
  return m ? [m[1].padStart(2, "0"), titleCase(m[2])] : [null, null];
};

const wb = XLSX.read(readFileSync(SRC));
const sheet = wb.Sheets["PSC for 042025"] ?? wb.Sheets[wb.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true });
const [, ...data] = rows;

const out = [];
for (const r of data) {
  const rawCode = r[0];
  if (rawCode === null || rawCode === undefined) continue;
  const code = typeof rawCode === "number" ? String(Math.trunc(rawCode)) : String(rawCode).trim();
  if (!/^\d{4}$/.test(code)) continue;       // FSC = 4-digit numeric only
  if (r[3] !== null && r[3] !== undefined && r[3] !== "") continue; // skip retired (END DATE set)
  const [groupCode, groupTitle] = parseParent(r[8]);
  const rec = {
    code,
    title: titleCase(clean(r[1])),
    description: clean(r[4]),
    includes: clean(r[5]),
    excludes: clean(r[6]),
    notes: clean(r[7]),
    groupCode,
    groupTitle,
  };
  // strip nulls
  for (const k of Object.keys(rec)) if (rec[k] == null) delete rec[k];
  out.push(rec);
}

out.sort((a, b) => a.code.localeCompare(b.code));
writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(`Wrote ${out.length} FSC codes to ${OUT}`);
