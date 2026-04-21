import { NextRequest, NextResponse } from "next/server";
import { filterByCodes, enrichContract } from "@/lib/contracts";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const codesParam = req.nextUrl.searchParams.get("codes") ?? "";
  const codes = codesParam.split(",").map((c) => c.trim()).filter(Boolean);

  const contracts = filterByCodes(codes).map(enrichContract);

  return NextResponse.json({
    codes,
    count: contracts.length,
    contracts,
  });
}
