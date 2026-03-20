import { NextResponse } from "next/server";
import { analyzeKpiInsights } from "@/lib/backend/ddrInsights";

export async function POST(req) {
  try {
    const body = await req.json();
    const entries = body?.entries || [];
    const kpi_filter = body?.kpi_filter || null;
    const station_filter = body?.station_filter || null;

    const result = analyzeKpiInsights(entries, kpi_filter, station_filter);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { detail: `Insights generation failed: ${String(e?.message || e)}` },
      { status: 500 }
    );
  }
}

