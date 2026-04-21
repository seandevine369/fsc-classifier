import { NextRequest, NextResponse } from "next/server";
import { scrape } from "@/lib/scrape";
import { extractPdfText } from "@/lib/pdf";
import { buildProfile } from "@/lib/profile";
import { shortlist } from "@/lib/shortlist";
import { classify } from "@/lib/classify";
import { getByCode } from "@/lib/fsc";

export const runtime = "nodejs";          // pdf-parse needs Node, not Edge
export const maxDuration = 60;            // allow slow LLM calls

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const name = String(form.get("name") ?? "").trim();
    const url = String(form.get("url") ?? "").trim() || undefined;
    const emailDomain = String(form.get("emailDomain") ?? "").trim() || undefined;
    const notes = String(form.get("notes") ?? "").trim() || undefined;
    const pdf = form.get("pdf");

    if (!name) {
      return NextResponse.json({ error: "Company name is required" }, { status: 400 });
    }

    // Enrich — optional sources run in parallel, errors don't kill the request.
    const [scrapeRes, pdfRes] = await Promise.all([
      url
        ? scrape(url).catch((e) => ({ url, text: "", source: "empty" as const, error: String(e) }))
        : Promise.resolve(null),
      pdf instanceof File && pdf.size > 0
        ? pdf.arrayBuffer().then(async (ab) => {
            try {
              return { text: await extractPdfText(new Uint8Array(ab)), error: null as string | null };
            } catch (e) {
              return { text: "", error: String(e) };
            }
          })
        : Promise.resolve(null),
    ]);

    const hasScrape = !!scrapeRes?.text;
    const hasPdf = !!pdfRes?.text;
    const hasNotes = !!notes;

    // Log any silent failures so we can see them server-side.
    if (url && !hasScrape) {
      console.warn(`[/api/classify] scrape failed for ${url}:`, scrapeRes?.error);
    }
    if (pdf instanceof File && pdf.size > 0 && !hasPdf) {
      console.warn(`[/api/classify] pdf extraction failed (file ${pdf.size} bytes):`, pdfRes?.error);
    }

    // Only fail the whole request if NOTHING usable came in (no scraped text,
    // no PDF text, no notes, and no URL/domain that could still guide the LLM).
    if (!hasScrape && !hasPdf && !hasNotes && !url && !emailDomain) {
      return NextResponse.json(
        {
          error: pdfRes?.error
            ? `PDF parse failed: ${pdfRes.error}`
            : "Couldn't extract any usable text. Provide a website, PDF, or notes.",
        },
        { status: 400 },
      );
    }

    const profile = await buildProfile({
      name,
      url,
      emailDomain,
      notes,
      scrapedText: scrapeRes?.text || undefined,
      pdfText: pdfRes?.text || undefined,
    });

    const candidates = shortlist(profile, 50);
    const rawCodes = await classify({ profile, candidates });

    const pickedSet = new Set(rawCodes.map((c) => c.code));
    const consideredButNotPicked = candidates
      .filter((h) => !pickedSet.has(h.code.code))
      .map((h) => ({
        code: h.code.code,
        title: h.code.title,
        groupCode: h.code.groupCode,
        groupTitle: h.code.groupTitle,
        score: Math.round(h.score * 10) / 10,
      }));

    // Enrich each code with group info + description for the UI.
    const codes = rawCodes.map((c) => {
      const full = getByCode(c.code);
      return {
        ...c,
        description: full?.description,
        includes: full?.includes,
        groupCode: full?.groupCode,
        groupTitle: full?.groupTitle,
      };
    });

    return NextResponse.json({
      profile,
      codes,
      consideredButNotPicked,
      sources: {
        scrape: scrapeRes
          ? { url: scrapeRes.url, source: scrapeRes.source, length: scrapeRes.text.length, error: scrapeRes.error, text: scrapeRes.text }
          : null,
        pdf: pdfRes ? { length: pdfRes.text.length, error: pdfRes.error, text: pdfRes.text } : null,
      },
      candidateCount: candidates.length,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[/api/classify]", e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
