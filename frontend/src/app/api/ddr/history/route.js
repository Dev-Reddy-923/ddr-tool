import { NextResponse } from "next/server";
import { getHistory } from "@/lib/backend/historyRepo";

export async function GET() {
  try {
    const history = await getHistory();
    return NextResponse.json(history);
  } catch (e) {
    return NextResponse.json(
      { detail: `Failed to get review history: ${String(e?.message || e)}` },
      { status: 500 }
    );
  }
}

