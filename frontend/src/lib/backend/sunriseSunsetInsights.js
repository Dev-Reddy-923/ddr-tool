function parsePercentage(val) {
  if (!val) return null;
  try {
    const cleaned = String(val).replace("%", "").trim();
    if (!cleaned) return null;
    const n = parseFloat(cleaned);
    return Number.isNaN(n) ? null : n;
  } catch {
    return null;
  }
}

function parseNumber(val) {
  if (!val) return null;
  try {
    const cleaned = String(val)
      .replace(/[^\d.]/g, "")
      .split(" ")[0];
    if (!cleaned) return null;
    const n = parseFloat(cleaned);
    return Number.isNaN(n) ? null : n;
  } catch {
    return null;
  }
}

export function analyzeSunriseSunset(
  entries,
  stationFilter = null,
  kpiFilter = null,
  dateStart = null,
  dateEnd = null
) {
  let filtered = Array.isArray(entries) ? entries.slice() : [];

  if (stationFilter && stationFilter !== "all") {
    filtered = filtered.filter(
      (e) => e.station && String(e.station).toUpperCase() === String(stationFilter).toUpperCase()
    );
  }

  const allStations = Array.from(new Set(filtered.map((e) => e.station).filter(Boolean))).sort();
  const allDates = Array.from(new Set(filtered.map((e) => e.date).filter(Boolean))).sort();

  const availableKpis = ["FDA", "RDP", "EDD", "CSAT"];

  const totalEntries = filtered.length;
  const totalVolume = filtered.reduce((sum, e) => sum + (parseNumber(e.total_volume) || 0), 0);
  const avgSorters =
    totalEntries > 0 ? filtered.reduce((sum, e) => sum + (parseNumber(e.sorters) || 0), 0) / totalEntries : 0;

  const fdaValues = filtered.map((e) => parsePercentage(e.fda)).filter((v) => v !== null);
  const rdpValues = filtered.map((e) => parsePercentage(e.rdp)).filter((v) => v !== null);
  const eddValues = filtered.map((e) => parsePercentage(e.edd)).filter((v) => v !== null);
  const csatValues = filtered.map((e) => parsePercentage(e.csat)).filter((v) => v !== null);

  const avg = (arr) => (arr && arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);

  const summary = {
    total_entries: totalEntries,
    total_stations: allStations.length,
    total_volume: totalVolume,
    avg_sorters: Math.round(avgSorters * 10) / 10,
    kpi_averages: {
      FDA: fdaValues.length ? Math.round(avg(fdaValues) * 10) / 10 : null,
      RDP: rdpValues.length ? Math.round(avg(rdpValues) * 10) / 10 : null,
      EDD: eddValues.length ? Math.round(avg(eddValues) * 10) / 10 : null,
      CSAT: csatValues.length ? Math.round(avg(csatValues) * 100) / 100 : null,
    },
    date_range: {
      start: allDates.length ? allDates[0] : "",
      end: allDates.length ? allDates[allDates.length - 1] : "",
    },
  };

  const kpiTrends = { FDA: [], RDP: [], EDD: [], CSAT: [] };
  const dateGrouped = {};
  for (const entry of filtered) {
    if (!entry.date) continue;
    if (!dateGrouped[entry.date]) dateGrouped[entry.date] = [];
    dateGrouped[entry.date].push(entry);
  }

  for (const date of allDates) {
    const dateEntries = dateGrouped[date] || [];
    const fdaDay = dateEntries.map((e) => parsePercentage(e.fda)).filter((v) => v !== null);
    const rdpDay = dateEntries.map((e) => parsePercentage(e.rdp)).filter((v) => v !== null);
    const eddDay = dateEntries.map((e) => parsePercentage(e.edd)).filter((v) => v !== null);
    const csatDay = dateEntries.map((e) => parsePercentage(e.csat)).filter((v) => v !== null);

    if (fdaDay.length) kpiTrends.FDA.push({ date, value: Math.round((fdaDay.reduce((a, b) => a + b, 0) / fdaDay.length) * 10) / 10, count: fdaDay.length });
    if (rdpDay.length) kpiTrends.RDP.push({ date, value: Math.round((rdpDay.reduce((a, b) => a + b, 0) / rdpDay.length) * 10) / 10, count: rdpDay.length });
    if (eddDay.length) kpiTrends.EDD.push({ date, value: Math.round((eddDay.reduce((a, b) => a + b, 0) / eddDay.length) * 10) / 10, count: eddDay.length });
    if (csatDay.length) kpiTrends.CSAT.push({ date, value: Math.round((csatDay.reduce((a, b) => a + b, 0) / csatDay.length) * 100) / 100, count: csatDay.length });
  }

  const stationPerformance = [];
  const stationGrouped = {};
  for (const e of filtered) {
    if (!e.station) continue;
    if (!stationGrouped[e.station]) stationGrouped[e.station] = [];
    stationGrouped[e.station].push(e);
  }

  for (const [station, stationEntries] of Object.entries(stationGrouped)) {
    const fdaSt = stationEntries.map((e) => parsePercentage(e.fda)).filter((v) => v !== null);
    const rdpSt = stationEntries.map((e) => parsePercentage(e.rdp)).filter((v) => v !== null);
    const eddSt = stationEntries.map((e) => parsePercentage(e.edd)).filter((v) => v !== null);
    const csatSt = stationEntries.map((e) => parsePercentage(e.csat)).filter((v) => v !== null);
    const volSt = stationEntries.map((e) => parseNumber(e.total_volume)).filter((v) => v !== null);

    stationPerformance.push({
      station,
      entries: stationEntries.length,
      avg_volume: volSt.length ? Math.round((volSt.reduce((a, b) => a + b, 0) / volSt.length) * 1) : null,
      total_volume: volSt.length ? volSt.reduce((a, b) => a + b, 0) : 0,
      avg_fda: fdaSt.length ? Math.round((fdaSt.reduce((a, b) => a + b, 0) / fdaSt.length) * 10) / 10 : null,
      avg_rdp: rdpSt.length ? Math.round((rdpSt.reduce((a, b) => a + b, 0) / rdpSt.length) * 10) / 10 : null,
      avg_edd: eddSt.length ? Math.round((eddSt.reduce((a, b) => a + b, 0) / eddSt.length) * 10) / 10 : null,
      avg_csat: csatSt.length ? Math.round((csatSt.reduce((a, b) => a + b, 0) / csatSt.length) * 100) / 100 : null,
    });
  }

  stationPerformance.sort((a, b) => (b.total_volume || 0) - (a.total_volume || 0));

  const volumeTrends = [];
  for (const date of allDates) {
    const dateEntries = dateGrouped[date] || [];
    const volDay = dateEntries.map((e) => parseNumber(e.total_volume)).filter((v) => v !== null);
    if (volDay.length) {
      volumeTrends.push({
        date,
        total_volume: volDay.reduce((a, b) => a + b, 0),
        avg_volume: Math.round(volDay.reduce((a, b) => a + b, 0) / volDay.length),
        stations_reporting: volDay.length,
      });
    }
  }

  const alerts = [];
  for (const entry of filtered) {
    const fdaVal = parsePercentage(entry.fda);
    if (fdaVal !== null && fdaVal < 95) {
      alerts.push({
        type: "FDA_LOW",
        station: entry.station,
        date: entry.date,
        value: fdaVal,
        message: `FDA below target at ${fdaVal}%`,
        severity: fdaVal < 90 ? "high" : "medium",
      });
    }

    const rdpVal = parsePercentage(entry.rdp);
    if (rdpVal !== null && rdpVal < 95) {
      alerts.push({
        type: "RDP_LOW",
        station: entry.station,
        date: entry.date,
        value: rdpVal,
        message: `RDP below target at ${rdpVal}%`,
        severity: rdpVal < 90 ? "high" : "medium",
      });
    }

    const eddVal = parsePercentage(entry.edd);
    if (eddVal !== null && eddVal < 95) {
      alerts.push({
        type: "EDD_LOW",
        station: entry.station,
        date: entry.date,
        value: eddVal,
        message: `EDD below target at ${eddVal}%`,
        severity: eddVal < 90 ? "high" : "medium",
      });
    }

    if (entry.notes && String(entry.notes).toLowerCase().match(/delay|late|risk|issue/)) {
      alerts.push({
        type: "OPERATIONAL",
        station: entry.station,
        date: entry.date,
        value: null,
        message: String(entry.notes).slice(0, 100),
        severity: "medium",
      });
    }
  }

  const severityOrder = { high: 0, medium: 1, low: 2 };
  alerts.sort((a, b) => (severityOrder[a.severity] ?? 2) - (severityOrder[b.severity] ?? 2));

  return {
    available_stations: allStations,
    available_kpis: availableKpis,
    date_range: summary.date_range,
    summary,
    kpi_trends: kpiTrends,
    station_performance: stationPerformance,
    volume_trends: volumeTrends,
    alerts: alerts.slice(0, 50),
  };
}

