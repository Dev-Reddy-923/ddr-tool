function parseImpactValueNumber(impactValue) {
  if (!impactValue) return null;
  const numbers = String(impactValue).match(/[\d.]+/g);
  if (!numbers || numbers.length === 0) return null;
  const n = parseFloat(numbers[0]);
  return Number.isNaN(n) ? null : n;
}

function impactUnitFromKpi(kpiFilter) {
  const v = String(kpiFilter || "").toUpperCase();
  if (v.includes("SPLH")) return "parcels/hour";
  if (v.includes("SORT COST") || v.includes("HOUR")) return "hours";
  if (v.includes("EDD") || v.includes("ON-TIME")) return "parcels";
  if (v.includes("FDA")) return "parcels";
  if (v.includes("MISS")) return "parcels";
  return "entries";
}

export function analyzeKpiInsights(entries, kpiFilter = null, stationFilter = null) {
  let filtered = Array.isArray(entries) ? entries.slice() : [];

  if (stationFilter && stationFilter !== "all") {
    filtered = filtered.filter(
      (e) => e.station && String(e.station).toUpperCase() === String(stationFilter).toUpperCase()
    );
  }

  const allStations = Array.from(
    new Set(filtered.map((e) => e.station).filter((s) => s && String(s).trim()))
  ).sort();

  const allKpis = {};
  for (const entry of filtered) {
    const kpi = entry.kpi_impacted;
    if (kpi && String(kpi).strip?.call) {
      // no-op (kept for parity; JS strip is not needed)
    }
    if (kpi && String(kpi).trim()) {
      const kpiNormalized = String(kpi).strip ? String(kpi).strip().toUpperCase() : String(kpi).trim().toUpperCase();
      if (!allKpis[kpiNormalized]) allKpis[kpiNormalized] = String(kpi).trim();
    }
  }

  const availableKpis = Object.values(allKpis);

  const summary = {
    total_entries: filtered.length,
    total_stations: new Set(filtered.map((e) => e.station).filter(Boolean)).size,
    date_range: {
      start: Math.min(
        ...filtered
          .map((e) => e.date)
          .filter(Boolean)
          .map((d) => new Date(d).getTime())
      ),
      end: Math.max(
        ...filtered
          .map((e) => e.date)
          .filter(Boolean)
          .map((d) => new Date(d).getTime())
      ),
    },
    kpi_distribution: {},
  };

  // If there are no dates, set start/end to empty strings.
  const dateTimes = filtered.map((e) => e.date).filter(Boolean).map((d) => new Date(d).getTime());
  if (dateTimes.length === 0) {
    summary.date_range = { start: "", end: "" };
  } else {
    // Keep raw date strings (python returns as-is). We'll use min/max string values.
    const dateStrings = filtered.map((e) => e.date).filter(Boolean);
    summary.date_range = {
      start: dateStrings.reduce((min, v) => (String(v) < String(min) ? v : min), dateStrings[0] ?? ""),
      end: dateStrings.reduce((max, v) => (String(v) > String(max) ? v : max), dateStrings[0] ?? ""),
    };
  }

  for (const entry of filtered) {
    const kpi = entry.kpi_impacted;
    if (kpi && String(kpi).trim()) {
      const kpiKey = String(kpi).trim();
      summary.kpi_distribution[kpiKey] = (summary.kpi_distribution[kpiKey] || 0) + 1;
    }
  }

  if (!kpiFilter) {
    return {
      available_kpis: availableKpis,
      available_stations: allStations,
      selected_kpi: null,
      selected_station: stationFilter,
      insights: null,
      summary,
    };
  }

  const kpiEntries = filtered.filter((e) => e.kpi_impacted && String(e.kpi_impacted).toUpperCase().includes(String(kpiFilter).toUpperCase()));

  if (kpiEntries.length === 0) {
    return {
      available_kpis: availableKpis,
      available_stations: allStations,
      selected_kpi: kpiFilter,
      selected_station: stationFilter,
      insights: null,
      summary,
    };
  }

  const categoryData = {};
  for (const entry of kpiEntries) {
    const category = entry.issue_category || "Uncategorized";
    if (!categoryData[category]) {
      categoryData[category] = {
        count: 0,
        impacts: [],
        stations: new Set(),
        issues: [],
      };
    }
    categoryData[category].count += 1;
    categoryData[category].stations.add(entry.station || "Unknown");
    if (entry.issue_description) categoryData[category].issues.push(String(entry.issue_description).slice(0, 100));

    const impactVal = parseImpactValueNumber(entry.impact_value);
    if (impactVal !== null) categoryData[category].impacts.push(impactVal);
  }

  const impactUnit = impactUnitFromKpi(kpiFilter);

  const totalCount = kpiEntries.length;
  const totalImpact = Object.values(categoryData).reduce((sum, d) => sum + (d.impacts.length ? d.impacts.reduce((a, b) => a + b, 0) : d.count), 0);

  const topContributors = Object.entries(categoryData)
    .sort((a, b) => b[1].count - a[1].count)
    .map(([category, data]) => {
      const catImpact = data.impacts.length ? data.impacts.reduce((a, b) => a + b, 0) : data.count;
      return {
        category,
        count: data.count,
        total_impact: catImpact,
        impact_unit: impactUnit,
        percentage: totalCount > 0 ? Math.round((data.count / totalCount) * 1000) / 10 : 0,
        stations: Array.from(data.stations).slice(0, 5),
        sample_issues: data.issues.slice(0, 3),
      };
    });

  const stationData = {};
  for (const entry of kpiEntries) {
    const station = entry.station || "Unknown";
    if (!stationData[station]) stationData[station] = { count: 0, impacts: [], issues: [] };
    stationData[station].count += 1;
    if (entry.issue_description) stationData[station].issues.push(String(entry.issue_description).slice(0, 50));
    const impactVal = parseImpactValueNumber(entry.impact_value);
    if (impactVal !== null) stationData[station].impacts.push(impactVal);
  }

  const stationBreakdown = Object.entries(stationData)
    .sort((a, b) => b[1].count - a[1].count)
    .map(([station, data]) => ({
      station,
      count: data.count,
      total_impact: data.impacts.length ? data.impacts.reduce((a, b) => a + b, 0) : data.count,
      top_issues: Array.from(new Set(data.issues)).slice(0, 3),
    }));

  const trendByWeek = {};
  for (const entry of kpiEntries) {
    const w = entry.week || "Unknown";
    trendByWeek[w] = (trendByWeek[w] || 0) + 1;
  }

  const rootCauseData = {};
  for (const entry of kpiEntries) {
    const cause = entry.root_cause || "Not specified";
    const cleaned = String(cause).trim();
    if (cleaned && !["", "N/A", "-"].includes(cleaned)) rootCauseData[cleaned] = (rootCauseData[cleaned] || 0) + 1;
  }
  const rootCauses = Object.entries(rootCauseData)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([cause, count]) => ({ cause, count }));

  const insights = {
    kpi: kpiFilter,
    total_entries: kpiEntries.length,
    total_impact: totalImpact > 0 ? totalImpact : kpiEntries.length,
    impact_unit: impactUnit,
    top_contributors: topContributors.slice(0, 10),
    station_breakdown: stationBreakdown.slice(0, 10),
    trend_by_week: trendByWeek,
    root_causes: rootCauses,
  };

  return {
    available_kpis: availableKpis,
    available_stations: allStations,
    selected_kpi: kpiFilter,
    selected_station: stationFilter,
    insights,
    summary,
  };
}

