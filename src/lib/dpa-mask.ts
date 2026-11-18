/**
 * Public Directory Geographic Parsing & Normalization Utilities
 */

function matchMunicipalityText(raw?: string): string | null {
  if (!raw || !raw.trim()) return null;
  const lower = raw.toLowerCase();

  // 1. Davao del Sur's 10 LGUs first
  const davsurMunis = [
    { key: 'digos', name: 'Digos City' },
    { key: 'bansalan', name: 'Bansalan' },
    { key: 'santa cruz', name: 'Sta. Cruz' },
    { key: 'sta. cruz', name: 'Sta. Cruz' },
    { key: 'sta cruz', name: 'Sta. Cruz' },
    { key: 'padada', name: 'Padada' },
    { key: 'matanao', name: 'Matanao' },
    { key: 'hagonoy', name: 'Hagonoy' },
    { key: 'malalag', name: 'Malalag' },
    { key: 'sulop', name: 'Sulop' },
    { key: 'kiblawan', name: 'Kiblawan' },
    { key: 'magsaysay', name: 'Magsaysay' },
  ];

  for (const m of davsurMunis) {
    if (lower.includes(m.key)) {
      return m.name;
    }
  }

  // 2. Explicit outside-Davao del Sur cities/municipalities
  if (
    lower.includes('davao city') ||
    /(^|[\s,])(buhangin|talomo|toril|agdao|calinan|bunawan|tugbok|matina|lanang|sasa|mintal|tibungco|obrero|ecoland|panacan|cabantian|catalunan)\b/i.test(lower)
  ) {
    return 'Davao City';
  }
  if (lower.includes('tagum')) return 'Tagum City';
  if (lower.includes('panabo')) return 'Panabo City';
  if (lower.includes('mati city') || /\bmati\b/.test(lower)) return 'Mati City';
  if (lower.includes('samal')) return 'IGACOS (Samal)';
  if (lower.includes('malita')) return 'Malita';
  if (lower.includes('santa maria') || lower.includes('sta. maria') || lower.includes('sta maria')) {
    return 'Sta. Maria';
  }
  if (lower.includes('don marcelino')) return 'Don Marcelino';
  if (lower.includes('jose abad santos')) return 'Jose Abad Santos';
  if (lower.includes('sarangani')) return 'Sarangani';
  if (lower.includes('general santos') || lower.includes('gensan')) return 'General Santos City';

  return null;
}

/**
 * Extracts the standardized municipality/city name from an address and optional context string.
 * Falls back to 'Regional / Davao City' when outside Davao del Sur's 10 LGUs or unspecified.
 */
export function extractMunicipality(address?: string, fallbackContext?: string): string {
  const fromAddress = matchMunicipalityText(address);
  if (fromAddress) return fromAddress;

  const fromFallback = matchMunicipalityText(fallbackContext);
  if (fromFallback) return fromFallback;

  return 'Regional / Davao City';
}

export function normalizeMunicipalityKey(val: string): string {
  const trimmed = val.trim().toLowerCase();
  if (trimmed === 'santa cruz' || trimmed === 'sta. cruz' || trimmed === 'sta cruz') {
    return 'sta. cruz';
  }
  return trimmed;
}

export function matchesMunicipalityFilter(
  recordMunicipality: string,
  recordAddress: string,
  selectedMunicipality: string
): boolean {
  if (!selectedMunicipality || selectedMunicipality === 'all') return true;
  const normSelected = normalizeMunicipalityKey(selectedMunicipality);
  const normRecordMuni = normalizeMunicipalityKey(recordMunicipality);
  if (normRecordMuni === normSelected) return true;

  const lowerAddr = (recordAddress || '').toLowerCase();
  if (normSelected === 'sta. cruz') {
    return (
      lowerAddr.includes('santa cruz') ||
      lowerAddr.includes('sta. cruz') ||
      lowerAddr.includes('sta cruz')
    );
  }
  return lowerAddr.includes(normSelected);
}
