// Stage 2 of the classify flow: given the profile + the FSC groups the user
// confirmed, shortlist codes within those groups, have the LLM pick the ones
// that apply, and return them alongside the "close match" candidates the LLM
// did not pick (so the UI can offer a "View more" expansion).
import { NextRequest, NextResponse } from "next/server";
import { ProfileSchema } from "@/lib/profile";
import { shortlist } from "@/lib/shortlist";
import { classify } from "@/lib/classify";
import { getByCode } from "@/lib/fsc";
import { z } from "zod";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  profile: ProfileSchema,
  groupCodes: z.array(z.string()).min(1),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = Body.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: `Invalid request body: ${parsed.error.message}` },
        { status: 400 },
      );
    }

    const { profile, groupCodes } = parsed.data;
    const candidates = shortlist(profile, 60, groupCodes);
    if (candidates.length === 0) {
      return NextResponse.json({ codes: [], closeMatches: [], candidateCount: 0 });
    }

    const rawCodes = await classify({ profile, candidates });
    const pickedSet = new Set(rawCodes.map((c) => c.code));
    const scoreByCode = new Map(candidates.map((h) => [h.code.code, Math.round(h.score * 10) / 10]));

    const codes = rawCodes.map((c) => {
      const full = getByCode(c.code);
      return {
        ...c,
        description: full?.description,
        includes: full?.includes,
        excludes: full?.excludes,
        groupCode: full?.groupCode,
        groupTitle: full?.groupTitle,
        shortlistScore: scoreByCode.get(c.code) ?? 0,
      };
    });

    // "Close matches" = candidates within the same selected groups that the
    // classifier judged didn't apply. Expose them so the UI can offer a
    // "view more" expansion per group.
    const closeMatches = candidates
      .filter((h) => !pickedSet.has(h.code.code))
      .map((h) => ({
        code: h.code.code,
        title: h.code.title,
        description: h.code.description,
        includes: h.code.includes,
        groupCode: h.code.groupCode,
        groupTitle: h.code.groupTitle,
        score: Math.round(h.score * 10) / 10,
      }));

    return NextResponse.json({ codes, closeMatches, candidateCount: candidates.length });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[/api/classify/codes]", e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
