const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function isExcelSerialDateLike(dateStr) {
  if (dateStr === null || dateStr === undefined) return false;
  const str = String(dateStr).trim();
  if (!str) return false;
  // Matches the Python behavior: numeric-ish and within a broad Excel serial range,
  // and avoids common delimiters.
  if (str.includes("-") || str.includes("/")) return false;
  const numVal = parseFloat(str);
  return !Number.isNaN(numVal) && numVal > 40000 && numVal < 60000;
}

function excelSerialToUTCDate(numVal) {
  // Python used: excel_epoch = datetime(1899, 12, 30)
  // JavaScript UTC: Dec 30, 1899.
  const excelEpoch = Date.UTC(1899, 11, 30);
  const ms = excelEpoch + numVal * 24 * 60 * 60 * 1000;
  return new Date(ms);
}

// Format date to short format like 'Feb 2' (matches backend template style).
export function formatDateShort(dateStr) {
  if (!dateStr) return "";
  const str = String(dateStr).trim();
  try {
    if (isExcelSerialDateLike(str)) {
      const numVal = parseFloat(str);
      const dt = excelSerialToUTCDate(numVal);
      const month = MONTHS[dt.getUTCMonth()];
      const day = dt.getUTCDate();
      return `${month} ${day}`.replace(" 0", " ");
    }

    const s = str;
    // Try supported string formats similar to Python's list.
    // Supports:
    //  - YYYY-MM-DD
    //  - MM-DD-YYYY / MM/DD/YYYY
    //  - DD-MM-YYYY
    //  - MM-DD-YY / MM/DD/YY
    if (s.includes("-")) {
      const parts = s.split("-");
      if (parts.length === 3) {
        const p0 = parseInt(parts[0], 10);
        const p1 = parseInt(parts[1], 10);
        const p2 = parseInt(parts[2], 10);

        // If it's YYYY-... treat p0 as year.
        if (parts[0].length === 4) {
          const dt = new Date(Date.UTC(p0, p1 - 1, p2));
          return `${MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`.replace(" 0", " ");
        }

        // Decide whether first part is day or month based on 12/31 constraints.
        let month, day, year;
        if (p0 > 12) {
          // DD-MM-YYYY
          day = p0;
          month = p1;
          year = p2;
        } else if (p2 > 31) {
          // MM-DD-YYYY
          month = p0;
          day = p1;
          year = p2;
        } else {
          // MM-DD-YY
          month = p0;
          day = p1;
          year = p2 + (p2 > 50 ? 1900 : 2000);
        }

        const dt = new Date(Date.UTC(year, month - 1, day));
        return `${MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`.replace(" 0", " ");
      }
    }

    if (s.includes("/")) {
      const parts = s.split("/");
      if (parts.length === 3) {
        const p0 = parseInt(parts[0], 10);
        const p1 = parseInt(parts[1], 10);
        const p2 = parseInt(parts[2], 10);
        // Treat MM/DD/YYYY and MM/DD/YY first (Python prefers these variants).
        let month = p0;
        let day = p1;
        let year = p2;
        if (parts[2].length === 2) year = p2 + (p2 > 50 ? 1900 : 2000);
        const dt = new Date(Date.UTC(year, month - 1, day));
        return `${MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`.replace(" 0", " ");
      }
    }

    // Fallback: return original string.
    return str;
  } catch {
    return str;
  }
}

// Format date to full format like 'MM/DD/YYYY' (not strictly required by the current UI)
// but kept for parity with backend.
export function formatDateFull(dateStr) {
  if (!dateStr) return "";
  const str = String(dateStr).trim();
  try {
    if (isExcelSerialDateLike(str)) {
      const numVal = parseFloat(str);
      const dt = excelSerialToUTCDate(numVal);
      const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(dt.getUTCDate()).padStart(2, "0");
      const yyyy = dt.getUTCFullYear();
      return `${mm}/${dd}/${yyyy}`;
    }

    // Try common formats.
    // YYYY-MM-DD
    if (str.includes("-") && str.split("-")[0].length === 4) {
      const [yyyy, mm, dd] = str.split("-");
      return `${mm}/${dd}/${yyyy}`;
    }
    // MM-DD-YYYY or MM/DD/YYYY
    if (str.includes("-") || str.includes("/")) {
      const sep = str.includes("-") ? "-" : "/";
      const [a, b, c] = str.split(sep);
      // Assume MM/DD when ambiguous (mirrors UI/previous behavior).
      const mm = String(parseInt(a, 10)).padStart(2, "0");
      const dd = String(parseInt(b, 10)).padStart(2, "0");
      let yyyy = c;
      if (String(c).length === 2) {
        const y = parseInt(c, 10);
        yyyy = String(y + (y > 50 ? 1900 : 2000));
      }
      return `${mm}/${dd}/${yyyy}`;
    }

    return str;
  } catch {
    return str;
  }
}

