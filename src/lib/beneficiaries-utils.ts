export const CANONICAL_LGU_DISTRICTS: Record<string, '1st' | '2nd'> = {
  'Digos City': '1st',
  Bansalan: '1st',
  'Sta. Cruz': '1st',
  Matanao: '1st',
  Hagonoy: '1st',
  Magsaysay: '1st',
  Padada: '2nd',
  Malalag: '2nd',
  Kiblawan: '2nd',
  Sulop: '2nd',
};

const MUNICIPALITY_ALIASES: Record<string, string> = {
  digos: 'Digos City',
  'digos city': 'Digos City',
  'city of digos': 'Digos City',
  bansalan: 'Bansalan',
  hagonoy: 'Hagonoy',
  kiblawan: 'Kiblawan',
  magsaysay: 'Magsaysay',
  malalag: 'Malalag',
  matanao: 'Matanao',
  padada: 'Padada',
  sulop: 'Sulop',
  'sta cruz': 'Sta. Cruz',
  'sta. cruz': 'Sta. Cruz',
  'santa cruz': 'Sta. Cruz',
};

/**
 * Normalizes municipality names from Excel spreadsheets (e.g. "Digos", "Santa Cruz")
 * into canonical Davao del Sur LGU labels ("Digos City", "Sta. Cruz").
 */
export function canonicalizeDavSurMunicipality(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!cleaned) return '';

  const key = cleaned.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ');
  const compactKey = cleaned.toLowerCase();
  return MUNICIPALITY_ALIASES[compactKey] || MUNICIPALITY_ALIASES[key] || cleaned;
}

export function resolveDistrictForMunicipality(municipality: string): '1st' | '2nd' {
  const canonical = canonicalizeDavSurMunicipality(municipality);
  return CANONICAL_LGU_DISTRICTS[canonical] || '1st';
}

export interface BarangayBeneficiaryRow {
  sourceNo?: number | null;
  municipality: string;
  district: '1st' | '2nd';
  barangay: string;
  beneficiariesTrained: number;
}

export interface MunicipalityBeneficiarySummary {
  municipality: string;
  district: '1st' | '2nd';
  totalBeneficiaries: number;
  barangayCount: number;
  reachedCount: number;
  zeroCount: number;
  avgPerBarangay: number;
  topBarangay: string;
  topBarangayCount: number;
}

export interface BeneficiariesDatasetResponse {
  activeStatus?: string;
  availableStatuses?: string[];
  summary: {
    totalBeneficiaries: number;
    totalBarangays: number;
    barangaysReached: number;
    barangaysZero: number;
    coveragePercent: number;
    lguCount: number;
    topMunicipality: string;
    topMunicipalityCount: number;
    lastUpdatedAt: string | null;
  };
  byDistrict: {
    district: '1st' | '2nd';
    label: string;
    totalBeneficiaries: number;
    barangayCount: number;
    reachedCount: number;
  }[];
  byMunicipality: MunicipalityBeneficiarySummary[];
  barangays: BarangayBeneficiaryRow[];
}
