# FSC Code Classifier

Full-stack prototype for the SalesPatriot on-site assignment. Given a company (name + optional website, email domain, capabilities PDF, or free-text notes), proposes the Federal Supply Classification industry groups that apply, lets the user confirm them, then drills into the specific 4-digit codes. Save codes to your profile and see matching dummy solicitations on a second page.

Built with Next.js 16 + TypeScript + Tailwind. LLM calls go through OpenRouter to Claude Sonnet 4.5. Scraping is handled by Jina Reader (free managed reader that handles SPAs, anti-bot, and expired certs). No database — everything is a committed JSON file or `localStorage`.

## Setup

```bash
cp .env.example .env.local       # then fill in OPENROUTER_API_KEY
npm install
npm run dev                      # http://localhost:3000
```

Requires Node ≥ 20.

Optional scripts:

```bash
npm run build-fsc        # regenerate data/fsc-codes.json from data/psc-manual.xlsx
npm run build-contracts  # regenerate data/dummy-contracts.json (deterministic, seeded)
```

## The app

Three pages, sharing a `My codes` profile stored in `localStorage`:

1. **`/`** — Classify. Two-stage flow: identify industry groups → confirm → pick 4-digit codes within selected groups.
2. **`/search`** — Manual FSC lookup. Keyword search across title/description/includes, with an industry-group filter dropdown for browsing.
3. **`/contracts`** — Dummy federal solicitations filtered by the codes in your profile. Sort by deadline / value / posted. Click to expand.

A `Debug` toggle in the header reveals confidence badges, the extracted profile JSON, raw scraped text, shortlist scores, and the "considered but not picked" candidate list.

## How classification works

```
  form input (name / url / email / notes / pdf)
        │
        ▼
  ┌─────────────────┐   ┌─────────────┐
  │  scrape (Jina)  │   │  pdf-parse  │    ← parallel, either or both
  └────────┬────────┘   └──────┬──────┘
           └───────────┬───────┘
                       ▼
              ┌─────────────────┐
              │  profile (LLM)  │   Claude → { summary, products, services,
              └────────┬────────┘   industries, materials, keywords,
                       ▼            sicCodes, naicsCodes }
       ┌───────────────────────────────┐
       │  STAGE 1 — classifyGroups     │   Claude picks from 76 FSC groups
       │  (2-digit, high-level)        │   with confidence + 1-sentence evidence
       └──────────────┬────────────────┘
                      ▼
          ☑ user confirms groups  (unchecks any that don't apply)
                      │
                      ▼
       ┌───────────────────────────────┐
       │  shortlist                    │   Lexical scoring over FSC codes
       │  (filtered to chosen groups)  │   in the selected groups only
       └──────────────┬────────────────┘
                      ▼
       ┌───────────────────────────────┐
       │  STAGE 2 — classify (LLM)     │   Claude picks codes from the
       │                               │   shortlist, with confidence + reasoning
       └──────────────┬────────────────┘
                      ▼
              ┌──────────────┐
              │   validate   │   Filter against the 639-code Set
              └──────┬───────┘   (hallucination guard)
                     ▼
           UI: codes grouped by FSC group
               + "related codes" expansion per group
               + save to My codes / see matching contracts
```

**Why two stages?** Classifying at the group level first is significantly more stable across runs (groups are broad, LLM judgment is confident). It also gives the user control — wrong-group mistakes get caught before they turn into wrong-code suggestions. Once the user confirms the groups, the code-level classifier only sees candidates from those groups, so weapons codes can't leak into a rubber-products company's results.

## Key files

| File | Role |
| --- | --- |
| `data/fsc-codes.json` | 639 active 4-digit FSC codes with group + includes/excludes |
| `data/psc-manual.xlsx` | Source spreadsheet (GSA PSC Manual, Apr 2025) |
| `data/dummy-contracts.json` | 255 seeded dummy federal solicitations tagged by FSC code |
| `lib/openrouter.ts` | Claude Sonnet client + `chatJSON` with Zod validation + retry-on-truncation |
| `lib/fsc.ts` | Loads FSC codes, exposes known-code `Set` |
| `lib/scrape.ts` | Jina Reader: homepage priority + retry, subpage crawl, 4xx filter, 5-min cache |
| `lib/pdf.ts` | pdf-parse v2 wrapper |
| `lib/profile.ts` | Profile LLM — structured JSON with curated ~30-code NAICS→keyword whitelist |
| `lib/classify-groups.ts` | Stage 1 — picks FSC groups from the 76-group catalog |
| `lib/shortlist.ts` | Lexical scoring: title matches weighted 5x, stopwords drop generic filler |
| `lib/classify.ts` | Stage 2 — picks specific codes from a group-filtered shortlist |
| `lib/search-fsc.ts` | Manual search (weighted title/description/includes) + group list |
| `lib/contracts.ts` | Loads dummy contracts, filters by FSC codes |
| `lib/my-codes.tsx` | `MyCodesProvider` + `useMyCodes()` — localStorage-backed saved codes |
| `app/api/classify/route.ts` | Stage 1 endpoint — accepts form, returns profile + groups |
| `app/api/classify/codes/route.ts` | Stage 2 endpoint — accepts profile + groupCodes, returns codes |
| `app/api/search/route.ts` | GET keyword/group search |
| `app/api/contracts/route.ts` | GET contracts filtered by codes |
| `app/page.tsx` | 3-stage classify UI (form → groups → codes) |
| `app/search/page.tsx` | Manual search with group filter |
| `app/contracts/page.tsx` | Contracts filtered by saved codes |
| `app/components/Header.tsx` | Shared nav with active-route indicator and "My codes" count |
| `app/components/ClassifyingState.tsx` | Animated staged progress while Stage 1 runs |
| `app/components/StarButton.tsx` | Bookmark toggle, shared between classify/search results |
| `scripts/build-fsc-data.mjs` | Parses PSC XLSX → fsc-codes.json (active, 4-digit, cleaned) |
| `scripts/build-dummy-contracts.mjs` | Deterministic generator for dummy-contracts.json |

## Design choices and tradeoffs

**Two-stage classify (groups → codes).** Groups are far more stable across runs than individual codes and match the way a human would narrow down a classification. The user confirms groups before the code-level classifier runs, which both improves accuracy (no speculative codes in wrong groups) and provides a natural UX checkpoint.

**No embeddings.** Chose lexical shortlist over semantic embeddings to keep the prototype portable. Embeddings would need either a local model (~100MB ONNX + 25MB model download on first run — fragile on someone else's machine) or a separate embedding API key. The LLM-written `keywords[]` field in the profile handles most synonym expansion that embeddings would give us. Lexical is deterministic, fast, and has zero install surface.

**Lexical shortlist is field-weighted.** Title matches are worth 5×, description 2×, includes 1.5×, group title 0.5×. A flat scoring had specific words like "bolts" getting buried under generic words like "components" that appear in dozens of unrelated code descriptions. An expanded stopword list strips generic manufacturing filler ("precision", "machined", "components", "systems", …) from the query side for the same reason.

**Homepage priority in scrape.** Homepages usually carry the SIC/NAICS and the broadest positioning. Subpages (capabilities, products, quality) are bonus. The scraper fetches the homepage first with a retry; subpages fan out in parallel. If Jina rate-limits and only the homepage survives, the classifier still has the critical signal.

**NAICS as first-class signal.** NAICS codes map reliably to FSC groups. The profile prompt extracts them into a dedicated field and expands a curated whitelist (~30 common manufacturing codes) into plain-English product keywords — e.g. NAICS 332722 → `bolts, nuts, screws, rivets, washers`. Generic codes (332710 "Machine Shops") are deliberately left unexpanded so Claude's runtime knowledge handles them instead of fabricated keyword lists. This is the single biggest accuracy lever for capabilities-statement PDFs.

**Self-contradiction rule in classify.** The prompt forbids including a code whose reasoning contains hedges like "uses rather than sells", "no direct evidence", "doesn't explicitly state", "could produce / might produce". Those codes are *omitted* rather than demoted to low confidence, which was the failure mode in earlier iterations.

**Token-limit robustness.** Profile input is hard-capped to ~27k chars (12k scraped + 15k PDF); arrays are capped at 20 items. `chatJSON` retries once on mid-response truncation with a larger budget + "be more concise" instruction. If a response still gets cut off, the error says so explicitly instead of surfacing raw truncated JSON.

**Debug mode off by default.** The technical surface (confidence badges, profile JSON, scraped text, shortlist scores, considered-not-picked candidates) is all hidden behind a `Debug` toggle in the header. A non-technical viewer gets a clean code list; a power user can flip Debug on to inspect every stage.

## Test companies

```
1. H & R Parts Co     https://www.hrpartsco.com
   Stage 1: Group 15 + 16 (Aerospace). Stage 2: 1560, 1680, 1650, 1620, 1660.

2. Loos & Co          https://loosco.com
   Stage 1: Group 16, 39, 40, 52, 95. Stage 2: 1640, 4010, 4030, 3940, 9505,
   9525, 5210 — wire rope / cable / rigging / measuring.

3. Lone Star Downhole  (Capabilities Statement PDF)
   Stage 1: Group 53 (Hardware) + maybe 34 (Metalworking) + 95.
   Stage 2: 5305 Screws, 5306 Bolts, 5307 Studs, 5310 Nuts/Washers, 5320 Rivets,
   5340 Hardware, 9320 Rubber Fabricated.
```

## Demo script (≈2 min)

1. **Set the scene:** "This app takes a company's public presence and proposes the FSC codes that drive SalesPatriot's solicitation matching."
2. **Classify LSDP** with the PDF — fastest demo of the 2-stage flow. Stage 1 proposes Group 53 (Hardware). Stage 2 returns the full fastener family with reasoning that cites NAICS 332722.
3. **Show the "Related codes in this group"** expansion — LLM rejected these but they're still in the same group, so the user can override if they disagree.
4. **Flip Debug on:** open the extracted profile, highlight the NAICS whitelist at work (`bolts, nuts, screws, …` keywords). Open the scraped text to show the capabilities PDF content that fed into it.
5. **Save codes → Contracts page:** star a few codes, navigate to `/contracts`. Show matching solicitations grouped by urgency. Sort by value to see the big-ticket ones.
6. **Search page:** pick industry group "15 — Aerospace Craft and Structural Components" to browse without typing. Or type "wire rope" for keyword search.

## Known limitations and next steps

- **Jina free-tier rate limits.** Heavy demo usage (rapid reclassification) can briefly exhaust free-tier Jina credits, reducing subpage coverage. In-process 5-min cache mitigates re-runs of the same URL. A paid Jina key or Firecrawl would remove this entirely.
- **NAICS whitelist is curated, not exhaustive.** ~30 manufacturing codes are hand-mapped; everything else relies on Claude's general knowledge at classify time. Production would derive NAICS↔PSC co-occurrence from FPDS contract data instead.
- **Contract filter UI is a stub.** Agency / set-aside / value-range chips are displayed but not wired up — real filtering would add meaningful UI without changing the architecture.
- **No streaming.** Stage 1 takes 10–20s, stage 2 another 10–15s. Streaming reasoning as it's generated would improve perceived responsiveness.
- **No multi-company batch.** CSV upload + bulk classification is a natural extension.
- **Contracts are dummy.** Real integration would hit SAM.gov / FPDS directly.
