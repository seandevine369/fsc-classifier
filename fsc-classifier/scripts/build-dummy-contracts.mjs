// Generates a realistic-looking set of dummy federal solicitations indexed
// by FSC code. Output: data/dummy-contracts.json
// Run: npm run build-contracts
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const FSC_JSON = join(ROOT, "data/fsc-codes.json");
const OUT = join(ROOT, "data/dummy-contracts.json");

// --- Pull in real FSC codes ---
const FSC = JSON.parse(readFileSync(FSC_JSON, "utf8"));
const byCode = new Map(FSC.map((c) => [c.code, c]));

// --- Reference pools ---
const AGENCIES = [
  { name: "DLA Aviation", prefix: "SPE4A5" },
  { name: "DLA Troop Support", prefix: "SPE1C1" },
  { name: "DLA Land and Maritime", prefix: "SPE7LX" },
  { name: "U.S. Air Force", prefix: "FA8601" },
  { name: "U.S. Navy — NAVSUP", prefix: "N00383" },
  { name: "U.S. Navy — NAVAIR", prefix: "N00019" },
  { name: "U.S. Army — TACOM", prefix: "W56HZV" },
  { name: "U.S. Army — ACC-APG", prefix: "W91CRB" },
  { name: "USMC — MCLB Albany", prefix: "M67004" },
  { name: "U.S. Coast Guard", prefix: "70Z03" },
  { name: "NASA — Johnson Space Center", prefix: "80JSC0" },
  { name: "GSA — Federal Acquisition Service", prefix: "47QSMD" },
  { name: "Department of Veterans Affairs", prefix: "36C24E" },
  { name: "Department of Homeland Security", prefix: "70RSAT" },
];

const SET_ASIDES = [
  "Small Business Set-Aside",
  "Full and Open Competition",
  "8(a) Competitive",
  "Service-Disabled Veteran-Owned Small Business",
  "HUBZone Set-Aside",
  "Women-Owned Small Business",
  "Sole Source",
];

const LOCATIONS = [
  "Wright-Patterson AFB, OH",
  "Tinker AFB, OK",
  "Hill AFB, UT",
  "Robins AFB, GA",
  "Warner Robins, GA",
  "Philadelphia, PA",
  "Mechanicsburg, PA",
  "Norfolk, VA",
  "Jacksonville, FL",
  "Corpus Christi, TX",
  "Tobyhanna, PA",
  "Rock Island, IL",
  "Redstone Arsenal, AL",
  "Red River Army Depot, TX",
  "Aberdeen Proving Ground, MD",
  "Albany, GA",
  "Yorktown, VA",
  "Crane, IN",
  "China Lake, CA",
  "Port Hueneme, CA",
];

// Curated ~55 popular FSC codes spread across diverse groups. These are what
// the dummy contract set will be indexed by (plus some secondary codes per
// contract for cross-coding).
const FEATURED_CODES = [
  // Weapons / Ammo
  "1005", "1010", "1095", "1305", "1315", "1325", "1385",
  // Aerospace
  "1510", "1520", "1540", "1560", "1610", "1620", "1630", "1640", "1650", "1660", "1680",
  // Ships, ground vehicles
  "1905", "2010", "2310", "2320", "2510", "2540",
  // Engines
  "2805", "2810", "2815", "2840",
  // Machinery
  "3010", "3040", "3416", "3441", "3820",
  // Rope, chain, cable
  "3940", "4010", "4020", "4030",
  // Fasteners, hardware, plumbing
  "4710", "4720", "4730", "4810", "4820",
  "5305", "5306", "5307", "5310", "5315", "5320", "5340", "5360",
  // Electrical / electronics
  "5905", "5910", "5930", "5935", "5945", "5961",
  "6110", "6115", "6130", "6145", "6150",
  // Medical / chemical
  "6505", "6515", "6520", "6550", "6810",
  // Misc / raw materials
  "8415", "8470", "9320", "9505", "9525", "9535", "9540",
];

// Filter to only those that actually exist in our FSC data.
const REAL_FEATURED = FEATURED_CODES.filter((c) => byCode.has(c));

// Title templates — grouped by FSC prefix. Fallback uses the code title.
const TITLE_TEMPLATES = [
  "Procurement of {title}",
  "{title} — Spare Parts",
  "{title} — Repair and Overhaul",
  "Supply of {title} for Naval Operations",
  "{title} — IDIQ",
  "Requirements Contract for {title}",
  "{title} — Depot-Level Maintenance",
  "{title} — Forecasted Demand FY26",
  "{title} for Fleet Sustainment",
  "{title} — Replacement Program",
];

const DESC_TEMPLATES = [
  "This solicitation seeks qualified vendors to supply {title} meeting the applicable specifications and performance requirements. Deliveries will be scheduled over a 12-month ordering period with options to extend.",
  "The {agency} requires a reliable source for {title}. Offerors must demonstrate past performance on similar contracts and the ability to meet quality and on-time delivery standards.",
  "Firm-fixed-price IDIQ for {title}. Minimum guarantee applies; maximum ceiling as specified in Section B. Delivery to CONUS locations per task order.",
  "Brand-name-or-equal procurement for {title} used in field maintenance applications. Offerors proposing equal products must provide technical data packages.",
  "Commercial-item acquisition under FAR Part 12 for {title}. Evaluation will be based on best value with technical capability, past performance, and price.",
  "The Government intends to award a sole-source contract for {title} to the approved source identified in the diminishing-manufacturing-sources package, pending market research.",
];

// Deterministic PRNG so output is reproducible across runs.
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20260421);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const pickN = (arr, n) => {
  const copy = [...arr];
  const out = [];
  for (let i = 0; i < n && copy.length; i++) {
    const idx = Math.floor(rand() * copy.length);
    out.push(copy.splice(idx, 1)[0]);
  }
  return out;
};
const randInt = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

// Log-uniform value between $5K and $5M.
function randValue() {
  const logLo = Math.log(5000);
  const logHi = Math.log(5_000_000);
  const v = Math.exp(logLo + rand() * (logHi - logLo));
  // round to nearest $500
  return Math.round(v / 500) * 500;
}

// Date N days from today (today = 2026-04-21 per the session clock).
const BASE_DATE = new Date("2026-04-21T00:00:00Z");
function dateOffset(days) {
  const d = new Date(BASE_DATE);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Build per-code pool of neighbours inside the same FSC group, for cross-coding.
function neighbours(code) {
  const full = byCode.get(code);
  if (!full?.groupCode) return [];
  return FSC.filter((c) => c.groupCode === full.groupCode && c.code !== code).map((c) => c.code);
}

function solNumber(agencyPrefix) {
  const year = 24 + Math.floor(rand() * 3); // FY24-26
  const seq = String(randInt(1, 9999)).padStart(4, "0");
  return `${agencyPrefix}-${year}-R-${seq}`;
}

function titleCase(s) {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

function generateContract(id, primaryCode) {
  const primary = byCode.get(primaryCode);
  if (!primary) return null;
  const agency = pick(AGENCIES);
  const title = titleCase(primary.title);

  // 1–3 FSC codes: primary plus 0–2 neighbours from same group
  const crossCount = randInt(0, 2);
  const crossCodes = pickN(neighbours(primaryCode), crossCount);
  const fscCodes = [primaryCode, ...crossCodes];

  const daysOut = randInt(5, 75);
  const postedDaysAgo = randInt(1, 30);

  const description = pick(DESC_TEMPLATES)
    .replaceAll("{title}", title.toLowerCase())
    .replaceAll("{agency}", agency.name);

  return {
    id,
    solicitationNumber: solNumber(agency.prefix),
    title: pick(TITLE_TEMPLATES).replaceAll("{title}", title),
    description,
    agency: agency.name,
    fscCodes,
    value: randValue(),
    postedDate: dateOffset(-postedDaysAgo),
    responseDate: dateOffset(daysOut),
    setAside: pick(SET_ASIDES),
    location: pick(LOCATIONS),
  };
}

// --- Generate ---
const contracts = [];
let id = 1;
for (const code of REAL_FEATURED) {
  // 2–5 contracts per featured code
  const n = randInt(2, 5);
  for (let i = 0; i < n; i++) {
    const c = generateContract(`C${String(id).padStart(4, "0")}`, code);
    if (c) {
      contracts.push(c);
      id++;
    }
  }
}

// Shuffle so the JSON isn't pre-sorted by code.
for (let i = contracts.length - 1; i > 0; i--) {
  const j = Math.floor(rand() * (i + 1));
  [contracts[i], contracts[j]] = [contracts[j], contracts[i]];
}

writeFileSync(OUT, JSON.stringify(contracts, null, 2));

// Stats
const codeCounts = {};
for (const c of contracts) for (const fsc of c.fscCodes) codeCounts[fsc] = (codeCounts[fsc] ?? 0) + 1;
const covered = Object.keys(codeCounts).length;
console.log(`Wrote ${contracts.length} contracts to ${OUT}`);
console.log(`Unique FSC codes covered: ${covered}`);
console.log(`Featured codes (primary): ${REAL_FEATURED.length}`);
console.log(`Total featured + cross-coded: ${covered}`);
