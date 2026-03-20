import { formatDateShort } from "./dateFormat";
import { extractIdentifiers } from "./identifiers";

const REGION_NAMES = {
  SP: "South Prairies",
  NP: "North Prairies",
  BC: "British Columbia",
};

export function templateEmail(region, week, stationObservationsText) {
  const regionName = REGION_NAMES[region] || region;
  return `Hi,

Hope you're doing well. I've completed a data quality review of the ${regionName} DDR entries for ${week}. Below is a summary of key observations and targeted recommendations by station.

${stationObservationsText}

If you're aligned, could you please ask the SMs/Sups to update these entries, so the DDR is clean and consistent before MD/Finance visibility. Thanks for your continued support.`;
}

async function generateEmailWithOpenAI({ region, week, observationsText }) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  // Lazy import so unit/build doesn’t fail without the env var.
  const { OpenAI } = await import("openai");

  const model = process.env.OPENAI_MODEL || "gpt-5.2";
  const systemMessage =
    "You are an operations analyst writing DDR data quality review emails. Your tone is professional, warm, and collaborative. You write detailed, specific observations with dates, VRIDs, and parcel counts. You never sound like an auditor.";

  const regionName = REGION_NAMES[region] || region;

  const prompt = `Write an email reviewing DDR data quality for ${regionName} DDR entries for ${week}.

CRITICAL: Write in this EXACT style and tone (this is how I write my emails):

1. OPENER: Start with "Hi [Name]," then "Hope you're doing well." followed by "I've completed a data quality review of the ${regionName} DDR entries for ${week}. Below is a summary of key observations and targeted recommendations by station."

2. STATION SECTIONS: For each station, use this format:
   **STATION_NAME:**
   Brief summary of issues, then date-specific entries with bullets:
   
   "Feb 2 – Issue description (VRID/BOL/pkgs if available)
     • First observation
     • Second observation"
   
   When multiple similar entries exist, group them:
   "Feb 3 / Feb 5 / Feb 6 – Late MC trucks
     • Planned vs actual arrival times are missing
     • Status and corrective action fields are blank"
   
3. CLOSING: "If you're aligned, could you please ask the SMs/Sups to update these entries, so the DDR is clean and consistent. Thanks for your continued support."
Here are the APPROVED observations to include (user has reviewed and approved these):
${observationsText}

IMPORTANT:
- ONLY include the observations listed above - the user has already reviewed and approved these
- Be specific with dates, VRIDs, BOLs, parcel counts when available
- Keep the tone professional, warm, and collaborative
- Do NOT sound like an auditor

Write the email body only (no subject line):`;

  const client = new OpenAI({ apiKey });
  const response = await client.chat.completions.create({
    model,
    messages: [
      { role: "system", content: systemMessage },
      { role: "user", content: prompt },
    ],
    temperature: 0.2,
  });

  return response.choices?.[0]?.message?.content || null;
}

function buildObservationsTextForApprovedEntries({ approvedEntries }) {
  // approvedEntries: list of entries with .station, .date, .issue_description, .evidence_link, .approved_flags[]
  const byStation = {};
  for (const entry of approvedEntries) {
    const station = entry.station || "Unknown";
    if (!byStation[station]) byStation[station] = [];
    byStation[station].push(entry);
  }

  let observationsText = "";
  for (const [station, entries] of Object.entries(byStation)) {
    observationsText += `\n**${station}:**\n`;
    for (const entry of entries) {
      const dateShort = entry.date ? formatDateShort(entry.date) : "";
      const desc = entry.issue_description || "";

      const identifiers = extractIdentifiers(`${desc} ${entry.evidence_link || ""}`);
      const contextParts = [];
      if (identifiers.vrids?.length) contextParts.push(`VRID ${identifiers.vrids[0]}`);
      if (identifiers.bols?.length) contextParts.push(`BOL ${identifiers.bols[0]}`);
      if (identifiers.parcels?.length) contextParts.push(`${identifiers.parcels[0]} pkgs`);

      const context = contextParts.length ? ` (${contextParts.join(", ")})` : "";
      const clipped = desc.length > 80 ? `${desc.slice(0, 80)}...` : desc;

      observationsText += `\n${dateShort} – ${clipped}${context}\n`;
      for (const flag of entry.approved_flags || []) {
        observationsText += `  • ${flag}\n`;
      }
    }
  }

  return observationsText;
}

export async function generateEmailFromApproved({ region, week, approvedEntries }) {
  const observationsText = buildObservationsTextForApprovedEntries({ approvedEntries });
  const template = templateEmail(region, week, observationsText);

  try {
    const email = await generateEmailWithOpenAI({
      region,
      week,
      observationsText,
    });
    return email || template;
  } catch {
    return template;
  }
}

