# FSC Code Classifier

Full-stack prototype for the SalesPatriot on-site assignment. Given a company (name + optional website, email domain, capabilities PDF, or free-text notes), returns the 4-digit Federal Supply Classification codes that describe what the company sells.

Built with Next.js 16 + TypeScript + Tailwind. LLM calls go through OpenRouter to Claude Sonnet 4.5. Scraping is handled by Jina Reader (free managed reader that handles SPAs, anti-bot, expired certs). No database — FSC code data is a committed JSON file.

## Setup

```bash
cp .env.example .env.local       # then fill in OPENROUTER_API_KEY
npm install
npm run dev                      # http://localhost:3000
```

Requires Node ≥ 20.

## How it works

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
              │  profile (LLM)  │    Claude → structured JSON:
              └────────┬────────┘    { summary, products, services,
                       ▼                industries, materials, keywords,
              ┌─────────────────┐       sicCodes, naicsCodes }
              │    shortlist    │    lexical scoring → top 50 FSC candidates
              └────────┬────────┘
                       ▼
              ┌─────────────────┐
              │ classify (LLM)  │    Claude picks applicable codes with
              └────────┬────────┘    confidence + reasoning, filtered
                       ▼                against the 639-code set
              ┌─────────────────┐
              │    validate     │    drop any hallucinated codes
              └────────┬────────┘
                       ▼
                  UI: grouped by FSC group,
                  confidence, reasoning,
                  + debug inspection panels
```

### Key files

| File | Role |
| --- | --- |
| `data/fsc-codes.json` | 639 active 4-digit FSC codes with group + includes/excludes |
| `data/psc-manual.xlsx` | Source spreadsheet (GSA PSC Manual, Apr 2025) — filtered + cleaned by `scripts/build-fsc-data.mjs` |
| `lib/openrouter.ts` | Claude Sonnet client (OpenAI-compatible SDK over OpenRouter) + Zod-validated `chatJSON` helper |
| `lib/fsc.ts` | Loads FSC data, exposes a known-code `Set` for hallucination-safety filtering |
| `lib/scrape.ts` | Jina Reader scrape with homepage priority + retry, subpage crawl, 404 filter, in-process 5-min cache |
| `lib/pdf.ts` | `pdf-parse` v2 wrapper (`PDFParse` class API) |
| `lib/profile.ts` | Profile LLM prompt + schema; NAICS/SIC extraction with ~30-code whitelist for keyword expansion |
| `lib/shortlist.ts` | Lexical scoring of FSC codes against profile keywords |
| `lib/classify.ts` | Classify LLM prompt + schema; self-contradiction rule (codes whose reasoning says "uses rather than sells" are omitted, not demoted) |
| `lib/search-fsc.ts` | Manual search across code + title + description + includes |
| `app/api/classify/route.ts` | POST endpoint for classification (multipart form-data) |
| `app/api/search/route.ts` | GET endpoint for manual search |
| `app/page.tsx` | Classifier UI with debug toggle |
| `app/search/page.tsx` | Manual FSC search |

## Design choices and tradeoffs

**No embeddings.** Chose lexical shortlist over semantic embeddings to keep the prototype portable. Embeddings would need either a local model (~100MB of ONNX binaries, 25MB model download at first run — fragile on the interviewer's machine) or a separate embedding API key. The LLM-written `keywords[]` field in the profile already handles most of what embeddings would give us (synonym expansion). Lexical search is deterministic, fast, and has zero install surface.

**No database.** Everything is stateless request-scoped. FSC data is a 295KB JSON in `data/`. Good enough for a 639-row reference dataset.

**NAICS-driven classification.** NAICS codes are the strongest single signal in a capabilities statement. Both H&R Parts and LSDP include them, and they map directly to FSC groups. The profile prompt extracts NAICS codes into a dedicated field and also expands a whitelist of ~30 common manufacturing NAICS codes into their product keywords (e.g. NAICS 332722 → "bolts, nuts, screws, rivets, washers"). Generic codes like 332710 "Machine Shops" are deliberately left unexpanded — the classify step interprets them with Claude's broader knowledge.

**Two LLM calls rather than one.** The profile step normalizes wildly different inputs (URL vs PDF vs notes) into a consistent structured shape; the classify step works on that uniform input. This modularity also makes it easy to inspect each stage in debug mode.

**Homepage gets priority in scrape.** Homepages usually carry the SIC/NAICS and overall positioning. Subpages (capabilities, products, quality) are bonus. The scraper fetches the homepage first with a retry, then fans out subpages in parallel. If Jina rate-limits and only the homepage survives, the classifier still has the critical signal.

**Self-contradiction rule in classify.** Earlier iterations had the LLM including codes like "Welding Equipment" for LSDP with reasoning "they use welding equipment rather than sell it" — technically honest but wrong per the task. The prompt now forbids self-contradicting picks entirely rather than demoting to "low".

**Debug mode off by default.** Confidence badges, profile JSON, scraped text, and "considered but not picked" candidates are all hidden behind a `Debug` toggle in the header. A non-technical user gets a clean code list; a power user can flip Debug on to see everything.

## Test companies

```
1. H & R Parts Co     https://www.hrpartsco.com
   → expect aerospace codes in groups 15/16 (1560, 1680, 1620, 1650, 1660)

2. Loos & Co          https://loosco.com
   → expect wire rope / cable / rigging codes (1640, 4010, 4030, 3940, 9505, 9525)

3. Lone Star Downhole (Capabilities Statement PDF)
   → expect fastener codes via NAICS 332722 (5305/5310)
     + rubber-fabricated (9320)
```

## Demo script (≈2 min)

1. **Set the scene:** "This app takes a company's public presence and returns the FSC codes that should drive SalesPatriot's solicitation matching."
2. **Classify Loos & Co** (cleanest result): show 8 codes grouped across Group 16 / 40 / 39 / 95, each with one-sentence evidence.
3. **Flip Debug on:** walk through the profile JSON (what the LLM understood), then open "Considered but not picked" to show the 40+ candidates the classifier *rejected* — the hallucination-guard story.
4. **Classify LSDP** with the PDF: show how the NAICS codes in the capabilities statement drive the fastener classification.
5. **Search page:** type "wire rope" → show FSC 4010 with includes/excludes; demonstrates the same FSC data is reusable outside of classification.

## Known limitations and next steps

- **Jina free-tier rate limits.** Heavy demo usage (rapid reclassification) can briefly exhaust free-tier Jina credits, reducing subpage coverage. In-process cache mitigates re-runs of the same URL within 5 min. A paid Jina key or Firecrawl would remove this entirely.
- **NAICS whitelist is curated, not exhaustive.** ~30 manufacturing codes are hand-mapped; everything else relies on Claude's general knowledge in the classify step. A production version would derive a NAICS↔PSC co-occurrence table from FPDS contract data instead.
- **"Low" confidence picks are noisy.** Despite the self-contradiction rule, the LLM occasionally includes marginal codes at low confidence. Tightening the prompt further, or dropping low-confidence by default in non-debug mode, is a one-line change.
- **No streaming.** Classify latency is 10–25s end-to-end. Streaming the reasoning as it's generated (Vercel AI SDK) would improve perceived responsiveness.
- **No multi-company batch.** CSV upload + bulk classification is a natural extension.
