import { NextRequest, NextResponse } from "next/server";
import { searchFsc, FSC_GROUPS } from "@/lib/search-fsc";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const group = req.nextUrl.searchParams.get("group") ?? "";
  const limitStr = req.nextUrl.searchParams.get("limit") ?? "40";
  const limit = Math.min(200, Math.max(1, parseInt(limitStr, 10) || 40));

  const hits = searchFsc(q, limit, group || undefined);
  return NextResponse.json({
    query: q,
    group: group || null,
    count: hits.length,
    results: hits.map(({ code, score }) => ({ ...code, score })),
    groups: FSC_GROUPS,
  });
}
