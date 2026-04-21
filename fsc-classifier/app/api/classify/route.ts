// Stage 1 of the classify flow: extract the company profile + propose the
// FSC GROUPS that apply. The user then confirms/adjusts groups before we
// call Stage 2 (/api/classify/codes) to drill into specific codes.
import { NextRequest, NextResponse } from "next/server";
import { scrape } from "@/lib/scrape";
import { extractPdfText } from "@/lib/pdf";
import { buildProfile } from "@/lib/profile";
import { classifyGroups } from "@/lib/classify-groups";

export const runtime = "nodejs";
export const maxDuration = 60;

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

    const [scrapeRes, pdfRes] = await Promise.all([
      url
        ? scrape(url).catch((e) => ({ url, text: "", source: "empty" as const, pagesFetched: 0, error: String(e) }))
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

    if (url && !hasScrape) {
      console.warn(`[/api/classify] scrape failed for ${url}:`, scrapeRes?.error);
    }
    if (pdf instanceof File && pdf.size > 0 && !hasPdf) {
      console.warn(`[/api/classify] pdf extraction failed (${pdf.size} bytes):`, pdfRes?.error);
    }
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

    const groups = await classifyGroups(profile);

    return NextResponse.json({
      profile,
      groups,
      sources: {
        scrape: scrapeRes
          ? {
              url: scrapeRes.url,
              source: scrapeRes.source,
              length: scrapeRes.text.length,
              pagesFetched: scrapeRes.pagesFetched,
              error: scrapeRes.error,
              text: scrapeRes.text,
            }
          : null,
        pdf: pdfRes ? { length: pdfRes.text.length, error: pdfRes.error, text: pdfRes.text } : null,
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[/api/classify]", e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
