import { NextResponse } from "next/server";
import { parseTextToEntries } from "@/lib/backend/ddrParsing";

export async function POST(req) {
  try {
    const body = await req.json();
    const text = body?.text || "";
    const { entries, parse_errors } = parseTextToEntries(text);
    return NextResponse.json({ entries, parse_errors });
  } catch (e) {
    return NextResponse.json(
      { detail: `Failed to parse text: ${String(e?.message || e)}` },
      { status: 400 }
    );
  }
}

