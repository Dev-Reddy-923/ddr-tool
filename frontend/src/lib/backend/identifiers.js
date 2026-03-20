// Extract identifiers (VRIDs, BOLs, package counts, times, percentages) from free-text.
export function extractIdentifiers(text) {
  const identifiers = {};
  if (!text) return identifiers;

  // VRIDs:
  //  - "VRID: 113NXYQ5L"
  //  - or a compact pattern like "1161ZGNFC"
  const vridRegex =
    /VRID[:\s]*([A-Z0-9]+)|([0-9]{3}[A-Z0-9]{5,})/gi;
  const vridMatches = [...text.matchAll(vridRegex)];
  const vrids = vridMatches
    .map((m) => m[1] || m[2])
    .filter(Boolean);
  if (vrids.length) identifiers.vrids = vrids;

  // BOLs
  const bolRegex = /BOL[:\s#]*(\d+)/gi;
  const bolMatches = [...text.matchAll(bolRegex)].map((m) => m[1]);
  if (bolMatches.length) identifiers.bols = bolMatches;

  // Package counts
  const pkgRegex = /(\d{2,})\s*(?:pkgs?|parcels?|packages?)/gi;
  const pkgMatches = [...text.matchAll(pkgRegex)].map((m) => m[1]);
  if (pkgMatches.length) identifiers.parcels = pkgMatches;

  // Arrival times (e.g., 9:00 AM or 12:30)
  const timeRegex = /(\d{1,2}:\d{2}\s*(?:AM|PM)?)\b/gi;
  const timeMatches = [...text.matchAll(timeRegex)].map((m) => m[1]);
  if (timeMatches.length) identifiers.times = timeMatches;

  // Percentages
  const pctRegex = /(\d+(?:\.\d+)?)\s*%/gi;
  const pctMatches = [...text.matchAll(pctRegex)].map((m) => m[1]);
  if (pctMatches.length) identifiers.percentages = pctMatches;

  return identifiers;
}

