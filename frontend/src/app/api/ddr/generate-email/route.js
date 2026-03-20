import { NextResponse } from "next/server";
import { generateEmailFromApproved } from "@/lib/backend/emailGeneration";
import {
  createHistoryId,
  saveGenerateEmailHistory,
} from "@/lib/backend/historyRepo";

export async function POST(req) {
  try {
    const body = await req.json();
    const region = body?.region;
    const week = body?.week;
    const approved_entries = body?.approved_entries || [];

    if (!region || !week) {
      return NextResponse.json({ detail: "Missing region or week" }, { status: 400 });
    }

    const email = await generateEmailFromApproved({
      region,
      week,
      approvedEntries: approved_entries,
    });

    const doc = {
      id: createHistoryId(),
      region,
      week,
      total_entries: approved_entries.length,
      flags: [],
      station_observations: {},
      common_patterns: [],
      generated_email: email,
      timestamp: new Date().toISOString(),
    };

    await saveGenerateEmailHistory({ doc });
    return NextResponse.json({ email });
  } catch (e) {
    return NextResponse.json(
      { detail: `Email generation failed: ${String(e?.message || e)}` },
      { status: 500 }
    );
  }
}

