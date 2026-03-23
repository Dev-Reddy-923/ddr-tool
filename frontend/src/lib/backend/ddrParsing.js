const COLUMN_MAP = {
  date: ["date", "date (mm-dd-yyyy)", "date(mm-dd-yyyy)"],
  week: ["week", "wk"],
  station: ["station", "site", "location"],
  shift: ["shift", "shift type"],
  issue_category: ["issue category", "category", "issue type"],
  issue_description: ["issue description", "description", "issue", "details"],
  kpi_impacted: [
    "kpi impacted",
    "kpi",
    "kpi affected",
    "impacted kpi",
    "kpi impacted 1",
    "kpi impacted2",
  ],
  impact_units: ["impact units", "units", "unit"],
  impact_value: ["impact value", "value", "impact"],
  root_cause: ["root cause", "cause", "reason"],
  evidence_link: [
    "evidence link",
    "evidence",
    "evidence link (progression/vrid/horasphere/others)",
    "proof",
    "link",
  ],
  owner: ["owner", "responsible", "assigned to"],
  corrective_action: ["corrective action", "action", "resolution", "fix"],
  eta: ["eta", "expected", "target date", "due date"],
  status: ["status", "state", "progress"],
  notes: ["notes", "comments", "remarks", "additional notes"],
};

function normalizeHeaders(headers) {
  const normalized = {};
  for (const col of headers) {
    const key = String(col ?? "").toLowerCase().trim();
    normalized[key] = col;
  }
  return normalized;
}

function normalizeColumns(headers) {
  const dfColumnsLower = normalizeHeaders(headers);
  const normalizedColumns = {};

  for (const stdName of Object.keys(COLUMN_MAP)) {
    const variants = COLUMN_MAP[stdName] || [];
    for (const variant of variants) {
      const maybeCol = dfColumnsLower[String(variant).toLowerCase().trim()];
      if (maybeCol !== undefined) {
        normalizedColumns[stdName] = maybeCol;
        break;
      }
    }
  }

  return normalizedColumns;
}

function splitRow(line, delimiter) {
  // Minimal CSV/TSV splitting; assumes your pasted/exported DDR text is not quoted with delimiters.
  // This matches the current app behavior (simple read_csv).
  const parts = String(line ?? "").split(delimiter);
  return parts;
}

function parseDelimitedText(text, delimiter) {
  const lines = String(text ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) return { headers: [], rows: [] };

  const headers = splitRow(lines[0], delimiter).map((h) => String(h).trim());
  const rows = lines.slice(1).map((line) => splitRow(line, delimiter));
  return { headers, rows };
}

export function parseTextToEntries(text) {
  if (!String(text ?? "").trim()) {
    return { entries: [], parse_errors: ["Empty input"] };
  }

  // Try tab first, then comma (parity with FastAPI)
  let delimiter = "\t";
  let parsed = parseDelimitedText(text, delimiter);

  if (parsed.headers.length < 3) {
    delimiter = ",";
    parsed = parseDelimitedText(text, delimiter);
  }

  const { headers, rows } = parsed;
  const normalizedColumns = normalizeColumns(headers);

  const entries = [];
  const parse_errors = [];

  for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
    try {
      const row = rows[rowIdx];
      const entryData = {};

      // Build a map of header -> cell by position.
      const cellByHeader = {};
      for (let i = 0; i < headers.length; i++) {
        cellByHeader[headers[i]] = row[i] ?? "";
      }

      for (const [stdName, actualCol] of Object.entries(normalizedColumns)) {
        const raw = cellByHeader[actualCol];
        const value = raw === undefined || raw === null ? "" : String(raw);
        const trimmed = value.trim();
        entryData[stdName] = trimmed === "" ? "" : trimmed;
      }

      // Skip completely empty rows
      const isAllEmpty = Object.values(entryData).every(
        (v) => v === "" || v === null || v === undefined
      );
      if (isAllEmpty) continue;

      entries.push(entryData);
    } catch (e) {
      // Python uses "Row {idx + 2}" because header is row 1 in the sheet.
      parse_errors.push(`Row ${rowIdx + 2}: ${String(e?.message || e)}`);
    }
  }

  return { entries, parse_errors };
}

