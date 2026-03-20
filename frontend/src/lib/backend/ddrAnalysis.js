import { formatDateShort } from "./dateFormat";
import { extractIdentifiers } from "./identifiers";

function normalizeText(s) {
  return String(s ?? "");
}

function isMissingValue(v) {
  const s = normalizeText(v).trim();
  if (!s) return true;
  const lower = s.toLowerCase();
  return ["n/a", "-", "none"].includes(lower);
}

function textIncludesAny(haystack, needles) {
  const h = normalizeText(haystack).toLowerCase();
  return needles.some((kw) => h.includes(kw));
}

export function analyzeDdrEntriesDetailed(entries, region, week) {
  const flags = [];
  const stationData = {}; // station -> list of {date, date_short, description, issues, identifiers, ...}
  const patternCounts = {};

  for (let idx = 0; idx < (entries || []).length; idx++) {
    const entry = entries[idx] || {};
    const station = entry.station || "Unknown";
    if (!stationData[station]) stationData[station] = [];

    const entryIssues = [];
    const dateShort = formatDateShort(entry.date);
    const desc = entry.issue_description || "";
    const descLower = desc.toLowerCase();

    // Extract identifiers for context
    const identifiers = extractIdentifiers(`${desc} ${entry.evidence_link || ""}`);
    const contextParts = [];
    if (identifiers.vrids?.length) contextParts.push(`VRID ${identifiers.vrids[0]}`);
    if (identifiers.bols?.length) contextParts.push(`BOL ${identifiers.bols[0]}`);
    if (identifiers.parcels?.length) contextParts.push(`${identifiers.parcels[0]} pkgs`);
    const contextStr = contextParts.length ? contextParts.join(", ") : null;

    // Missing planned vs actual timestamps (late/delay/arrival related)
    if (textIncludesAny(descLower, ["late", "delay", "arrived", "arrival"])) {
      const hasPlanned = textIncludesAny(descLower, ["planned", "scheduled", "expected", "eta"]);
      if (!hasPlanned) {
        const issue = "Planned vs. actual arrival timestamps not captured";
        entryIssues.push(issue);
        flags.push({
          entry_index: idx,
          station,
          date: dateShort,
          flag_type: "missing_timestamp",
          severity: "warning",
          message: issue,
          context: contextStr,
        });
        patternCounts["Missing planned vs actual timestamps"] =
          (patternCounts["Missing planned vs actual timestamps"] || 0) + 1;
      }
    }

    // Status missing
    if (isMissingValue(entry.status)) {
      entryIssues.push("Status is missing");
      flags.push({
        entry_index: idx,
        station,
        date: dateShort,
        flag_type: "missing_field",
        severity: "error",
        field: "status",
        message: "Status is missing",
        context: contextStr,
      });
      patternCounts["Missing status"] = (patternCounts["Missing status"] || 0) + 1;
    }

    // Owner missing
    if (isMissingValue(entry.owner)) {
      entryIssues.push("Owner field is blank");
      flags.push({
        entry_index: idx,
        station,
        date: dateShort,
        flag_type: "missing_field",
        severity: "warning",
        field: "owner",
        message: "Owner field is blank",
        context: contextStr,
      });
      patternCounts["Missing owner"] = (patternCounts["Missing owner"] || 0) + 1;
    }

    // Corrective action missing
    if (isMissingValue(entry.corrective_action)) {
      entryIssues.push("Corrective action field is blank");
      flags.push({
        entry_index: idx,
        station,
        date: dateShort,
        flag_type: "missing_field",
        severity: "warning",
        field: "corrective_action",
        message: "Corrective action field is blank",
        context: contextStr,
      });
      patternCounts["Missing corrective action"] =
        (patternCounts["Missing corrective action"] || 0) + 1;
    }

    // Evidence gap checks
    const evidence = entry.evidence_link || "";
    const evidenceLower = evidence.toLowerCase();
    const hasStrongEvidence = textIncludesAny(evidenceLower, ["vrid", "bol", "ticket", "screenshot", "photo"]);

    if (isMissingValue(evidence)) {
      entryIssues.push("Evidence link missing (no VRID/BOL/ticket)");
      flags.push({
        entry_index: idx,
        station,
        date: dateShort,
        flag_type: "evidence_gap",
        severity: "warning",
        field: "evidence_link",
        message: "Evidence link missing (no VRID/BOL/ticket)",
        context: contextStr,
      });
      patternCounts["Missing evidence"] = (patternCounts["Missing evidence"] || 0) + 1;
    } else if (!hasStrongEvidence) {
      const evidencePartial = textIncludesAny(evidenceLower, ["email", "verbal", "tbd", "pending"]);
      if (evidencePartial) {
        const issue = `Evidence is partial: '${evidence.slice(0, 50)}' – consider adding VRID/BOL`;
        entryIssues.push(issue);
        flags.push({
          entry_index: idx,
          station,
          date: dateShort,
          flag_type: "evidence_gap",
          severity: "warning",
          field: "evidence_link",
          message: `Weak evidence: ${evidence.slice(0, 50)}`,
          context: contextStr,
        });
        patternCounts["Weak evidence"] = (patternCounts["Weak evidence"] || 0) + 1;
      }
    }

    // KPI alignment checks
    const kpi = entry.kpi_impacted || "";
    const kpiLower = kpi.toLowerCase();

    if (textIncludesAny(descLower, ["late truck", "late trailer", "late amz", "late mc", "late amazon"])) {
      if (kpiLower.includes("sort cost") && !kpiLower.includes("edd") && !kpiLower.includes("on-time")) {
        const issue = `KPI is '${kpi}' but late freight typically impacts EDD/On-Time. Confirm if Sort Cost hours are the intended metric.`;
        entryIssues.push(issue);
        flags.push({
          entry_index: idx,
          station,
          date: dateShort,
          flag_type: "kpi_mismatch",
          severity: "warning",
          message: issue,
          context: contextStr,
        });
        patternCounts["KPI alignment needs review"] =
          (patternCounts["KPI alignment needs review"] || 0) + 1;
      }
    }

    // Label/scanner issues
    if (textIncludesAny(descLower, ["label", "scanner", "sticker", "barcode"])) {
      if (!kpiLower.includes("miss") && !kpiLower.includes("sort")) {
        const issue = `KPI is '${kpi}' – label/scanner issues may be better tracked as Miss-Sorts unless EDD impact is confirmed`;
        entryIssues.push(issue);
        flags.push({
          entry_index: idx,
          station,
          date: dateShort,
          flag_type: "kpi_mismatch",
          severity: "warning",
          message: issue,
          context: contextStr,
        });
        patternCounts["KPI alignment needs review"] =
          (patternCounts["KPI alignment needs review"] || 0) + 1;
      }
    }

    // Impact value / unit mismatch
    const impactVal = entry.impact_value || "";
    const impactUnits = entry.impact_units || "";

    if (impactVal.includes("%") && impactUnits.toLowerCase().includes("parcel")) {
      const issue = `Impact is '${impactVal}' but unit is '${impactUnits}' – needs parcel count + denominator clarity`;
      entryIssues.push(issue);
      flags.push({
        entry_index: idx,
        station,
        date: dateShort,
        flag_type: "unit_mismatch",
        severity: "warning",
        message: issue,
        context: contextStr,
      });
      patternCounts["Impact value/unit inconsistency"] =
        (patternCounts["Impact value/unit inconsistency"] || 0) + 1;
    }

    // Ambiguous impact values
    const hasAmbiguousFormat = impactVal.includes("/") || impactVal.includes("-") && impactVal.replace("-", "", 1).includes("-");
    if (hasAmbiguousFormat) {
      const anyAlpha = Array.from(impactVal).some((c) => /[a-zA-Z]/.test(c));
      if (!anyAlpha) {
        const issue = `Impact value '${impactVal}' is ambiguous – clarify if this is hours, parcels, or multiple entries`;
        entryIssues.push(issue);
        flags.push({
          entry_index: idx,
          station,
          date: dateShort,
          flag_type: "format_issue",
          severity: "warning",
          message: issue,
          context: contextStr,
        });
      }
    }

    // Store for grouping
    if (entryIssues.length) {
      stationData[station].push({
        date: entry.date,
        date_short: dateShort,
        description: desc,
        issues: entryIssues,
        identifiers,
        kpi,
        impact_value: impactVal,
        impact_units: impactUnits,
        evidence,
        entry,
      });
    }
  }

  // Build station observations grouping style
  const stationObservations = {};
  for (const station of Object.keys(stationData)) {
    const entriesData = stationData[station] || [];
    if (!entriesData.length) continue;

    const observations = [];

    const lateEntries = entriesData.filter((e) =>
      textIncludesAny(e.description, ["late", "delay", "arrived"])
    );
    const missingEntries = entriesData.filter((e) => String(e.description).toLowerCase().includes("missing"));
    const otherEntries = entriesData.filter((e) => !lateEntries.includes(e) && !missingEntries.includes(e));

    if (lateEntries.length) {
      if (lateEntries.length > 1) {
        const dates = lateEntries.map((e) => e.date_short);
        observations.push(
          `Multiple late truck/freight entries (${dates.slice(0, 5).join(", ")}${lateEntries.length > 5 ? "..." : ""}):`
        );
      }
      for (const e of lateEntries.slice(0, 5)) {
        let header = `${e.date_short} – ${e.description.slice(0, 60)}${e.description.length > 60 ? "..." : ""}`;
        if (e.identifiers?.vrids?.length) header += ` (VRID ${e.identifiers.vrids[0]})`;
        else if (e.identifiers?.bols?.length) header += ` (BOL ${e.identifiers.bols[0]})`;
        else if (e.identifiers?.parcels?.length) header += ` (${e.identifiers.parcels[0]} pkgs)`;
        observations.push(header);
        for (const issue of e.issues) observations.push(`  • ${issue}`);
      }
    }

    if (missingEntries.length) {
      if (missingEntries.length > 1) {
        const dates = missingEntries.map((e) => e.date_short);
        observations.push(
          `Multiple 'missing freight' entries (${dates.slice(0, 5).join(", ")}${missingEntries.length > 5 ? "..." : ""}):`
        );
      }
      for (const e of missingEntries.slice(0, 5)) {
        const header = `${e.date_short} – ${e.description.slice(0, 60)}${e.description.length > 60 ? "..." : ""}`;
        observations.push(header);
        for (const issue of e.issues) observations.push(`  • ${issue}`);
      }
    }

    // Other entries
    for (const e of otherEntries.slice(0, 5)) {
      let header = `${e.date_short} – ${e.description.slice(0, 60)}${e.description.length > 60 ? "..." : ""}`;
      if (e.identifiers?.vrids?.length) header += ` (VRID ${e.identifiers.vrids[0]})`;
      observations.push(header);
      for (const issue of e.issues) observations.push(`  • ${issue}`);
    }

    stationObservations[station] = observations;
  }

  const commonPatterns = Object.entries(patternCounts)
    .sort((a, b) => b[1] - a[1])
    .filter(([, count]) => count >= 2)
    .map(([pattern, count]) => `${pattern}: ${count} instances`);

  return {
    flags,
    station_observations: stationObservations,
    common_patterns: commonPatterns,
    id: undefined,
    region,
    week,
    total_entries: Array.isArray(entries) ? entries.length : 0,
  };
}

