import { NextRequest, NextResponse } from "next/server";
import { searchFsc } from "@/lib/search-fsc";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const limitStr = req.nextUrl.searchParams.get("limit") ?? "40";
  const limit = Math.min(200, Math.max(1, parseInt(limitStr, 10) || 40));

  const hits = searchFsc(q, limit);
  return NextResponse.json({
    query: q,
    count: hits.length,
    results: hits.map(({ code, score }) => ({ ...code, score })),
  });
}
