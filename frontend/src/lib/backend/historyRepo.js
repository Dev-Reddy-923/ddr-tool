import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";

function getSupabase() {
  const stripSurroundingQuotes = (v) => {
    if (typeof v !== "string") return v;
    const trimmed = v.trim();
    // Handles values like: "eyJhbGci..." coming from some .env parsers.
    return trimmed.replace(/^["']|["']$/g, "");
  };

  const supabaseUrl = stripSurroundingQuotes(process.env.SUPABASE_URL);
  const supabaseServiceRoleKey = stripSurroundingQuotes(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars");
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { persistSession: false },
  });
}

export async function saveGenerateEmailHistory({ doc }) {
  const supabase = getSupabase();
  const insert = await supabase.from("ddr_reviews").insert(doc).select();
  return insert?.data?.[0] || null;
}

export async function getHistory() {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("ddr_reviews")
    .select("id, region, week, total_entries, flags, timestamp")
    .order("timestamp", { ascending: false })
    .limit(100);

  if (error) throw error;

  // Match FastAPI's DDRReviewHistory response shape:
  // total_flags = len(flags)
  return (data || []).map((r) => {
    const flags = Array.isArray(r.flags) ? r.flags : [];
    return {
      id: r.id,
      region: r.region,
      week: r.week,
      total_entries: r.total_entries ?? 0,
      total_flags: flags.length,
      timestamp:
        typeof r.timestamp === "string" ? r.timestamp : new Date(r.timestamp).toISOString(),
    };
  });
}

export async function getReviewDetail(reviewId) {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("ddr_reviews")
    .select("*")
    .eq("id", reviewId)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

export async function deleteReview(reviewId) {
  const supabase = getSupabase();
  const { data, error } = await supabase.from("ddr_reviews").delete().eq("id", reviewId);
  if (error) throw error;
  return { deleted: Array.isArray(data) ? data.length > 0 : true };
}

export function createHistoryId() {
  return randomUUID();
}

