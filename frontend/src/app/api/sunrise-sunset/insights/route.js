import { NextResponse } from "next/server";
import { analyzeSunriseSunset } from "@/lib/backend/sunriseSunsetInsights";

export async function POST(req) {
  try {
    const body = await req.json();
    const entries = body?.entries || [];
    const station_filter = body?.station_filter || null;
    const kpi_filter = body?.kpi_filter || null;
    const date_start = body?.date_start || null;
    const date_end = body?.date_end || null;

    const result = analyzeSunriseSunset(entries, station_filter, kpi_filter, date_start, date_end);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { detail: `Sunrise/Sunset insights generation failed: ${String(e?.message || e)}` },
      { status: 500 }
    );
  }
}

