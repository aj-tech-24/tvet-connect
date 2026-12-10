'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  PublicAssessmentCenter,
  GroupedAssessmentCenter,
  CenterQualification,
  PublicTrainingProgram,
  PublicPractitioner,
} from '@/lib/types';
import { extractMunicipality } from '@/lib/dpa-mask';
import { extractExactCoordsFromAddressOrUrl } from '@/lib/plus-code';

export const DAVSUR_MUNICIPALITIES = [
  'Digos City',
  'Bansalan',
  'Hagonoy',
  'Kiblawan',
  'Magsaysay',
  'Malalag',
  'Matanao',
  'Padada',
  'Sta. Cruz',
  'Sulop',
] as const;

export const NC_LEVELS_LIST = ['NC I', 'NC II', 'NC III', 'TM I'] as const;

export const SECTORS_LIST = [
  'Metals & Welding',
  'Automotive',
  'Tourism & Cookery',
  'Health & Caregiving',
  'Agriculture',
  'Construction',
  'Information Technology',
] as const;

export const MUNICIPALITY_COORDINATES: Record<string, [number, number]> = {
  'Digos City': [6.7497, 125.3572],
  Bansalan: [6.7858, 125.2142],
  'Sta. Cruz': [6.8358, 125.4126],
  'Santa Cruz': [6.8358, 125.4126],
  Padada: [6.6406, 125.3464],
  Matanao: [6.6942, 125.2492],
  Hagonoy: [6.6872, 125.3108],
  Malalag: [6.5936, 125.4014],
  Sulop: [6.5978, 125.3442],
  Kiblawan: [6.5658, 125.2486],
  Magsaysay: [6.7647, 125.1844],
  'Davao City': [7.0731, 125.6128],
  'Regional / Davao City': [7.0731, 125.6128],
  'Tagum City': [7.4478, 125.8078],
  'Panabo City': [7.3081, 125.6842],
  'IGACOS (Samal)': [7.075, 125.7085],
  'Mati City': [6.9551, 126.2166],
  Malita: [6.4125, 125.6085],
  'Sta. Maria': [6.5528, 125.4708],
  'Don Marcelino': [6.2167, 125.6833],
  'Jose Abad Santos': [5.9167, 125.65],
};

// Ordered street, avenue, barangay, and district gazetteer for Davao del Sur & Region XI
const STREET_AND_BARANGAY_GAZETTEER: {
  pattern: RegExp;
  coords: [number, number];
  muniGuard?: string;
}[] = [
  // Digos City streets, avenues, and barangays
  { pattern: /\bsacred heart\b/i, coords: [6.7521, 125.3536], muniGuard: 'Digos City' },
  { pattern: /\btres de mayo\b/i, coords: [6.7642, 125.3448], muniGuard: 'Digos City' },
  { pattern: /\bmatti\b/i, coords: [6.7708, 125.3292], muniGuard: 'Digos City' },
  { pattern: /\brizal\s*ave/i, coords: [6.7497, 125.3572], muniGuard: 'Digos City' },
  { pattern: /\broxas\b/i, coords: [6.7484, 125.3545], muniGuard: 'Digos City' },
  { pattern: /\bestrada\b/i, coords: [6.747, 125.3558], muniGuard: 'Digos City' },
  { pattern: /\bquezon\s*ave/i, coords: [6.7488, 125.3589], muniGuard: 'Digos City' },
  { pattern: /\blapu[-\s]?lapu\b/i, coords: [6.7458, 125.3592], muniGuard: 'Digos City' },
  { pattern: /\bsan jose\b/i, coords: [6.7365, 125.3512], muniGuard: 'Digos City' },
  { pattern: /\bsan miguel\b|\bodaca\b/i, coords: [6.7556, 125.3504], muniGuard: 'Digos City' },
  { pattern: /\baplaya\b/i, coords: [6.7358, 125.3735], muniGuard: 'Digos City' },
  { pattern: /\bdawis\b/i, coords: [6.7294, 125.3728], muniGuard: 'Digos City' },
  { pattern: /\bcogon\b/i, coords: [6.7245, 125.3585], muniGuard: 'Digos City' },
  { pattern: /\bigpit\b/i, coords: [6.7185, 125.3518], muniGuard: 'Digos City' },
  { pattern: /\bkiagot\b/i, coords: [6.7615, 125.3625], muniGuard: 'Digos City' },
  { pattern: /\bsinawilan\b/i, coords: [6.7575, 125.3775], muniGuard: 'Digos City' },
  { pattern: /\btiguman\b/i, coords: [6.7745, 125.3612], muniGuard: 'Digos City' },
  { pattern: /\bruparan\b/i, coords: [6.7668, 125.3185], muniGuard: 'Digos City' },
  { pattern: /\bdulangan\b/i, coords: [6.7832, 125.3415], muniGuard: 'Digos City' },
  { pattern: /\bzone\s*(1|i)\b/i, coords: [6.7453, 125.3621], muniGuard: 'Digos City' },
  { pattern: /\bzone\s*(2|ii)\b/i, coords: [6.7482, 125.3584], muniGuard: 'Digos City' },
  { pattern: /\bzone\s*(3|iii)\b/i, coords: [6.7518, 125.3549], muniGuard: 'Digos City' },

  // Sta. Cruz barangays along national highway
  { pattern: /\binawayan\b/i, coords: [6.9615, 125.4855], muniGuard: 'Sta. Cruz' },
  { pattern: /\bdarong\b/i, coords: [6.9325, 125.4745], muniGuard: 'Sta. Cruz' },
  { pattern: /\bastorga\b/i, coords: [6.892, 125.4485], muniGuard: 'Sta. Cruz' },
  { pattern: /\bcoronon\b/i, coords: [6.8665, 125.432], muniGuard: 'Sta. Cruz' },
  { pattern: /\btuban\b/i, coords: [6.809, 125.394], muniGuard: 'Sta. Cruz' },

  // Bansalan, Hagonoy, Padada, Matanao, Malalag, Sulop, Kiblawan, Magsaysay barangays
  { pattern: /\bdarapuay\b/i, coords: [6.7745, 125.228], muniGuard: 'Bansalan' },
  { pattern: /\bkinuskusan\b/i, coords: [6.801, 125.195], muniGuard: 'Bansalan' },
  { pattern: /\bguihing\b/i, coords: [6.6945, 125.3485], muniGuard: 'Hagonoy' },
  { pattern: /\bsinayawan\b/i, coords: [6.678, 125.319], muniGuard: 'Hagonoy' },
  { pattern: /\balmendras\b/i, coords: [6.6425, 125.3478], muniGuard: 'Padada' },
  { pattern: /\bquirino\b/i, coords: [6.6388, 125.3452], muniGuard: 'Padada' },

  // Davao City streets, avenues, and districts
  { pattern: /\bdumanlas\b/i, coords: [7.0982, 125.6208] },
  { pattern: /\bcabantian\b/i, coords: [7.1365, 125.6235] },
  { pattern: /\bbuhangin\b/i, coords: [7.1105, 125.6248] },
  { pattern: /\becoland\b/i, coords: [7.0542, 125.5968] },
  { pattern: /\bmatina\b|\bmcarthur\b/i, coords: [7.0585, 125.5865] },
  { pattern: /\bma-?a\b/i, coords: [7.0785, 125.5885] },
  { pattern: /\bbajada\b|\bj\.?\s*p\.?\s*laurel\b/i, coords: [7.0908, 125.6138] },
  { pattern: /\bobrero\b|\biñigo\b|\binigo\b|\bsobrecary\b/i, coords: [7.0818, 125.6152] },
  { pattern: /\bclaveria\b|\bc\.?\s*m\.?\s*recto\b/i, coords: [7.0694, 125.6114] },
  { pattern: /\bponciano\b|\bsan pedro\b|\bilustre\b|\bpichon\b|\bmagallanes\b/i, coords: [7.0668, 125.6085] },
  { pattern: /\bbolton\b/i, coords: [7.0648, 125.6095], muniGuard: 'Davao City' },
  { pattern: /\bquirino\b/i, coords: [7.0738, 125.6102], muniGuard: 'Davao City' },
  { pattern: /\bagdao\b|\br\.?\s*castillo\b/i, coords: [7.0865, 125.6285] },
  { pattern: /\blanang\b/i, coords: [7.1038, 125.6365] },
  { pattern: /\bsasa\b/i, coords: [7.1185, 125.6542] },
  { pattern: /\bpanacan\b/i, coords: [7.1525, 125.6592] },
  { pattern: /\btibungco\b/i, coords: [7.1855, 125.6552] },
  { pattern: /\bbunawan\b/i, coords: [7.2345, 125.6458] },
  { pattern: /\btoril\b/i, coords: [7.0185, 125.4985] },
  { pattern: /\btalomo\b|\bulas\b|\bbangkal\b/i, coords: [7.0512, 125.5528] },
  { pattern: /\bcatalunan\b/i, coords: [7.0715, 125.5345] },
  { pattern: /\bmintal\b|\btugbok\b/i, coords: [7.0895, 125.5045] },
  { pattern: /\bcalinan\b/i, coords: [7.1865, 125.4535] },
];

function hashCoordinateJitter(seed: string): [number, number] {
  let h1 = 2166136261;
  let h2 = 16777619;
  for (let i = 0; i < seed.length; i++) {
    const code = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 16777619);
    h2 = Math.imul(h2 ^ (code + i), 2166136261);
  }
  const latOffset = (((h1 >>> 0) % 200) - 100) * 0.000014; // ±0.0014° (~150m)
  const lngOffset = (((h2 >>> 0) % 200) - 100) * 0.000014;
  return [latOffset, lngOffset];
}

export function resolveAddressCoordinates(
  address: string,
  institutionName: string,
  municipality: string,
  dbLat?: number | string | null,
  dbLng?: number | string | null
): [number, number] {
  const parsedLat = dbLat !== null && dbLat !== undefined && dbLat !== '' ? Number(dbLat) : NaN;
  const parsedLng = dbLng !== null && dbLng !== undefined && dbLng !== '' ? Number(dbLng) : NaN;

  if (
    !Number.isNaN(parsedLat) &&
    !Number.isNaN(parsedLng) &&
    parsedLat >= 5.3 &&
    parsedLat <= 7.8 &&
    parsedLng >= 125.0 &&
    parsedLng <= 126.3
  ) {
    return [parsedLat, parsedLng];
  }

  const combined = `${address || ''} ${institutionName || ''}`;
  const normalizedMuni =
    municipality === 'Regional / Davao City' ? 'Davao City' : municipality;

  for (const entry of STREET_AND_BARANGAY_GAZETTEER) {
    if (entry.muniGuard && entry.muniGuard !== normalizedMuni) continue;
    if (entry.pattern.test(combined)) {
      const [jLat, jLng] = hashCoordinateJitter(`${address}|${institutionName}`);
      return [entry.coords[0] + jLat, entry.coords[1] + jLng];
    }
  }

  const base =
    MUNICIPALITY_COORDINATES[municipality] ||
    MUNICIPALITY_COORDINATES[normalizedMuni] ||
    MUNICIPALITY_COORDINATES['Digos City'];
  const [jLat, jLng] = hashCoordinateJitter(`${address}|${institutionName}`);
  return [base[0] + jLat * 1.6, base[1] + jLng * 1.6];
}

export interface DirectoryCourseEntry {
  title: string;
  ncLevel: string;
  sector: string;
  regNo?: string;
  status?: string;
  duration?: string;
  validUntil?: string;
}

export interface UnifiedDirectoryItem {
  id: string;
  name: string;
  subtitle: string;
  institutionName?: string;
  category: 'assessment' | 'training' | 'assessor' | 'cbtvet';
  categoryLabel: 'Assessment Center' | 'Training Center' | 'Assessor' | 'CBTVET Center';
  drawerBadge: 'Assessment Center' | 'Training Center' | 'Certified Assessor' | 'CBTVET Center';
  locationContext: string;
  municipality: string;
  region: string;
  district?: string;
  streetAddress?: string;
  address: string;
  phone?: string;
  telephone?: string;
  manager?: string;
  affiliation?: string;
  designation?: string;
  latitude?: number;
  longitude?: number;
  sector: string;
  roleType?: string;
  accreditationNo?: string;
  chips: string[];
  courses: DirectoryCourseEntry[];
  status: 'Active' | 'Expiring Soon' | 'Expired';
  /** Pre-computed normalized lowercase text for O(1)-allocation filtering */
  searchCorpus: string;
  /** Pre-computed lowercase sector + qualification corpus */
  sectorCorpus: string;
}

export interface DirectoryCounts {
  centers: number;
  trainingCenters: number;
  programs: number;
  assessors: number;
  all: number;
}

const PRESERVED_ACRONYMS = new Set([
  'TESDA',
  'TVET',
  'PTC',
  'DSSC',
  'CJC',
  'UM',
  'USEP',
  'STI',
  'AMA',
  'ACLC',
  'NC',
  'I',
  'II',
  'III',
  'IV',
  'TM',
  'WTR',
  'RTP',
  'NTTC',
  'SMAW',
  'GMAW',
  'GTAW',
  'FCAW',
  'EIM',
  'CSS',
  'BPP',
  'FBS',
  'EPAS',
  'RAC',
  'DOMRAC',
  'HVC',
  'ICT',
  'IT',
  'LGU',
  'TVI',
  'HEI',
]);

const LOWERCASE_CONNECTORS = new Set([
  'of',
  'and',
  'in',
  'for',
  'the',
  'at',
  'on',
  'to',
  'de',
  'del',
  'ng',
  'sa',
]);

const titleCaseMemo = new Map<string, string>();
const searchNormMemo = new Map<string, string>();
const MAX_MEMO_SIZE = 4096;

function toAcronymAwareTitleCase(input: string): string {
  const cached = titleCaseMemo.get(input);
  if (cached !== undefined) return cached;

  const letters = input.replace(/[^a-zA-Z]/g, '');
  if (!letters) return input;

  const upperCount = (letters.match(/[A-Z]/g) || []).length;
  const isHeavyUppercase = letters.length > 4 && upperCount / letters.length > 0.6;

  // Always fix corporate suffix casing, broken hyphen spacing ("Agro- Industrial"), and missing dot spaces ("Sto.nino")
  let normalized = input
    .replace(/\s*,\s*/g, ', ')
    .replace(/(\S)-\s+([A-Za-zÀ-ÖØ-öø-ÿ])/g, '$1-$2')
    .replace(/([A-Za-zÀ-ÖØ-öø-ÿ])\s+-([A-Za-zÀ-ÖØ-öø-ÿ])/g, '$1-$2')
    .replace(
      /\b(Sto|Sta|Brgy|Pob|St|Ave|Ext|Rd|Blvd)\.\s*([A-Za-zÀ-ÖØ-öø-ÿ])/gi,
      (_, abbr: string, next: string) =>
        `${abbr.charAt(0).toUpperCase()}${abbr.slice(1).toLowerCase()}. ${next.toUpperCase()}`
    )
    .replace(/\s+/g, ' ')
    .trim();

  if (isHeavyUppercase) {
    normalized = normalized
      .split(' ')
      .map((word, wordIdx) => {
        // Handle hyphenated segments like PTC-DIGOS
        return word
          .split('-')
          .map((seg, segIdx) => {
            const match = seg.match(
              /^([^A-Za-zÀ-ÖØ-öø-ÿ0-9]*)([A-Za-zÀ-ÖØ-öø-ÿ0-9'.]+)([^A-Za-zÀ-ÖØ-öø-ÿ0-9]*)$/
            );
            if (!match) return seg;
            const [, prefix, core, suffix] = match;
            const upperCore = core.toUpperCase();
            const lowerCore = core.toLowerCase();

            if (upperCore === 'INC' || upperCore === 'INC.') {
              return `${prefix}Inc.${suffix === '.' ? '' : suffix}`;
            }
            if (upperCore === 'CORP' || upperCore === 'CORP.') {
              return `${prefix}Corp.${suffix === '.' ? '' : suffix}`;
            }
            if (PRESERVED_ACRONYMS.has(upperCore)) {
              return `${prefix}${upperCore}${suffix}`;
            }
            if (
              wordIdx > 0 &&
              segIdx === 0 &&
              !prefix.includes('(') &&
              LOWERCASE_CONNECTORS.has(lowerCore)
            ) {
              return `${prefix}${lowerCore}${suffix}`;
            }
            return `${prefix}${lowerCore.charAt(0).toUpperCase()}${lowerCore.slice(1)}${suffix}`;
          })
          .join('-');
      })
      .join(' ');
  }

  // Final cleanup for corporate suffixes and Davao del Sur naming
  const result = normalized
    .replace(/,\s*INC\.?/gi, ', Inc.')
    .replace(/\bINC\.?$/i, 'Inc.')
    .replace(/,\s*CORP\.?/gi, ', Corp.')
    .replace(/\bSta\s+Cruz\b/gi, 'Sta. Cruz')
    .replace(/\s+,/g, ',');

  if (titleCaseMemo.size >= MAX_MEMO_SIZE) {
    titleCaseMemo.clear();
  }
  titleCaseMemo.set(input, result);
  return result;
}

export function sanitizeAccreditationNo(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^(n\/a|na|none|null|undefined|-+|confidential|placeholder|verified)$/i.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

export function formatInstitutionName(raw?: string | null): string {
  if (!raw) return '';
  return toAcronymAwareTitleCase(raw);
}

export function formatQualificationTitle(raw?: string | null): string {
  if (!raw) return '';
  return toAcronymAwareTitleCase(raw);
}

export function formatAddressText(raw?: string | null): string {
  if (!raw) return '';
  return toAcronymAwareTitleCase(raw);
}

export function extractNcLevel(title: string): string {
  if (/NC\s*III\b/i.test(title)) return 'NC III';
  if (/NC\s*II\b/i.test(title)) return 'NC II';
  if (/NC\s*I\b/i.test(title)) return 'NC I';
  if (/TM\s*I\b/i.test(title) || /Trainers Methodology/i.test(title)) return 'TM I';
  return 'Others';
}

export function detectSector(text: string): string {
  const lower = text.toLowerCase();
  if (/(weld|smaw|gmaw|gtaw|metal|pipefit|machin)/i.test(lower)) {
    return 'Metals & Welding';
  }
  if (/(driv|auto|diesel|motorcycle|engine|land transport)/i.test(lower)) {
    return 'Automotive';
  }
  if (/(cook|bread|pastry|food|beverage|bartend|housekeep|tourism|hospitality|hotel)/i.test(lower)) {
    return 'Tourism & Cookery';
  }
  if (/(care|health|nurs|emergency|pharmacy|dental|medical|hilot)/i.test(lower)) {
    return 'Health & Caregiving';
  }
  if (/(agri|crop|organic|animal|poultry|farm|horticult|fishery|forestry)/i.test(lower)) {
    return 'Agriculture';
  }
  if (/(electric|carpent|mason|plumb|heavy equipment|construction|eim)/i.test(lower)) {
    return 'Construction';
  }
  if (/(computer|program|contact center|hardware|css|ict|information technology)/i.test(lower)) {
    return 'Information Technology';
  }
  return 'Other Sectors';
}

export function normalizeSearchText(text: string): string {
  const cached = searchNormMemo.get(text);
  if (cached !== undefined) return cached;
  const res = text
    .toLowerCase()
    .replace(/[&\-/(),.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (searchNormMemo.size >= MAX_MEMO_SIZE) {
    searchNormMemo.clear();
  }
  searchNormMemo.set(text, res);
  return res;
}

export function parseSearchQueryTokens(rawTerm: string): string[] {
  const trimmed = rawTerm.trim();
  if (!trimmed) return [];
  return normalizeSearchText(trimmed)
    .split(' ')
    .filter((t) => t.length > 0 && t !== 'and');
}

export function matchesPrecomputedCorpus(
  precomputedCorpus: string,
  tokens: string[]
): boolean {
  if (tokens.length === 0) return true;
  for (let i = 0; i < tokens.length; i++) {
    if (!precomputedCorpus.includes(tokens[i])) return false;
  }
  return true;
}

export function matchesSearchTokens(searchableText: string, rawTerm: string): boolean {
  const tokens = parseSearchQueryTokens(rawTerm);
  if (tokens.length === 0) return true;
  const hay = normalizeSearchText(searchableText);
  return matchesPrecomputedCorpus(hay, tokens);
}

export function matchesSectorGroup(itemSectorAndCoursesText: string, selectedSector: string): boolean {
  const text = itemSectorAndCoursesText.toLowerCase();
  switch (selectedSector) {
    case 'Metals & Welding':
      return /(metal|weld|smaw|gmaw|gtaw|fcaw|pipefit|machin)/i.test(text);
    case 'Automotive':
      return /(auto|driv|land transport|motorcycle|engine|diesel)/i.test(text);
    case 'Tourism & Cookery':
      return /(tourism|hospitality|hotel|restaurant|cook|bread|pastry|food|beverage|bartend|housekeep|barista)/i.test(text);
    case 'Health & Caregiving':
      return /(health|caregiv|nurs|emergency|medical|barangay health|hilot)/i.test(text);
    case 'Agriculture':
      return /(agri|crop|organic|animal|poultry|horticult|fishery|forestry|slaughter)/i.test(text);
    case 'Construction':
      return /(construction|electric|eim|carpent|mason|plumb|heavy equipment|tile|scaffol)/i.test(text);
    case 'Information Technology':
      return /(information technology|ict|computer|css|program|contact center|animation|visual graphic)/i.test(text);
    default:
      return text.includes(selectedSector.toLowerCase());
  }
}

function getActualDistrict(muni: string, rawDistrict?: string | null): string | undefined {
  if (rawDistrict) {
    const trimmed = rawDistrict.trim();
    if (/^(1|i|1st|district\s*1|1st\s*district)$/i.test(trimmed)) return '1st District';
    if (/^(2|ii|2nd|district\s*2|2nd\s*district)$/i.test(trimmed)) return '2nd District';
    if (/district/i.test(trimmed) && !/unassigned|region/i.test(trimmed)) return trimmed;
  }
  if (['Padada', 'Malalag', 'Sulop', 'Kiblawan'].includes(muni)) {
    return '2nd District';
  }
  if (
    ['Digos City', 'Bansalan', 'Hagonoy', 'Magsaysay', 'Matanao', 'Sta. Cruz'].includes(muni)
  ) {
    return '1st District';
  }
  return undefined;
}

export function formatLocationContext(muni: string, region = 'Region XI'): string {
  if (
    [
      'Digos City',
      'Bansalan',
      'Hagonoy',
      'Kiblawan',
      'Magsaysay',
      'Malalag',
      'Matanao',
      'Padada',
      'Sta. Cruz',
      'Sulop',
    ].includes(muni)
  ) {
    return `${muni} · Davao del Sur`;
  }
  if (muni === 'Regional / Davao City') {
    return `Davao City · ${region}`;
  }
  return `${muni} · ${region}`;
}

function sanitizePhone(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/\d{3,}/.test(trimmed)) return undefined;
  if (/^(n\/a|none|null|undefined|-+)$/i.test(trimmed)) return undefined;
  return trimmed;
}

// Offline/empty-DB fallback baseline
const FALLBACK_ASSESSMENT_ROWS: PublicAssessmentCenter[] = [
  {
    accreditation_id: 'fb-ac-1',
    institution_id: 'fb-inst-ptc',
    region: 'Region XI',
    province: 'Davao del Sur',
    assessment_center: 'Provincial Training Center - Davao del Sur (PTC-Digos)',
    address: 'Brgy. Tres de Mayo, Digos City, Davao del Sur',
    telephone: '(082) 553-2411',
    center_manager: 'Provincial Center Administrator',
    sector: 'Metals & Engineering',
    qualification_title: 'Shielded Metal Arc Welding (SMAW) NC II',
    accreditation_number: '',
    date_accredited: '2024-01-15',
    valid_until: '2027-01-15',
    status_badge: 'Active',
  },
  {
    accreditation_id: 'fb-ac-2',
    institution_id: 'fb-inst-ptc',
    region: 'Region XI',
    province: 'Davao del Sur',
    assessment_center: 'Provincial Training Center - Davao del Sur (PTC-Digos)',
    address: 'Brgy. Tres de Mayo, Digos City, Davao del Sur',
    telephone: '(082) 553-2411',
    center_manager: 'Provincial Center Administrator',
    sector: 'Automotive and Land Transportation',
    qualification_title: 'Driving NC II',
    accreditation_number: '',
    date_accredited: '2024-02-01',
    valid_until: '2027-02-01',
    status_badge: 'Active',
  },
  {
    accreditation_id: 'fb-ac-3',
    institution_id: 'fb-inst-aifcp',
    region: 'Region XI',
    province: 'Davao del Sur',
    assessment_center: 'Agro-Industrial Foundation College of the Philippines (Digos)',
    address: 'Rizal Avenue, Digos City, Davao del Sur',
    telephone: '(082) 553-3392',
    center_manager: 'Assessment Operations Head',
    sector: 'Tourism (Hotel and Restaurant)',
    qualification_title: 'Cookery NC II',
    accreditation_number: '',
    date_accredited: '2024-03-10',
    valid_until: '2027-03-10',
    status_badge: 'Active',
  },
  {
    accreditation_id: 'fb-ac-4',
    institution_id: 'fb-inst-cjc',
    region: 'Region XI',
    province: 'Davao del Sur',
    assessment_center: 'Cor Jesu College Technical Training & Assessment Services',
    address: 'Sacred Heart Avenue, Digos City, Davao del Sur',
    telephone: '(082) 553-2433',
    center_manager: 'TVET Director',
    sector: 'Human Health / Health Care',
    qualification_title: 'Caregiving NC II',
    accreditation_number: '',
    date_accredited: '2024-04-05',
    valid_until: '2027-04-05',
    status_badge: 'Active',
  },
  {
    accreditation_id: 'fb-ac-5',
    institution_id: 'fb-inst-malalag',
    region: 'Region XI',
    province: 'Davao del Sur',
    assessment_center: 'Malalag Coastal Community Tech-Voc Academy',
    address: 'Poblacion, Malalag, Davao del Sur',
    telephone: '0908-112-4433',
    center_manager: 'Lead Assessor',
    sector: 'Automotive and Land Transportation',
    qualification_title: 'Driving NC II',
    accreditation_number: '',
    date_accredited: '2024-05-01',
    valid_until: '2027-05-01',
    status_badge: 'Active',
  },
];

const FALLBACK_TRAINING_ROWS: PublicTrainingProgram[] = [
  {
    program_id: 'fb-tp-1',
    institution_id: 'fb-inst-ptc',
    region: 'Region XI',
    province: 'Davao del Sur',
    congressional_district: 'District 1',
    institution_name: 'Provincial Training Center - Davao del Sur (PTC-Digos)',
    institution_type: 'Public',
    address: 'Brgy. Tres de Mayo, Digos City, Davao del Sur',
    telephone: '(082) 553-2411',
    sector: 'Metals & Engineering',
    course_name: 'Shielded Metal Arc Welding (SMAW) NC II',
    duration: '268 Hours',
    program_reg_no: '',
    status: 'WTR',
  },
  {
    program_id: 'fb-tp-2',
    institution_id: 'fb-inst-casuga',
    region: 'Region XI',
    province: 'Davao del Sur',
    congressional_district: 'District 1',
    institution_name: 'CASUGA Integrated School of Agriculture and Technology, Inc.',
    institution_type: 'Private',
    address: 'Poblacion Uno, Bansalan, Davao del Sur',
    telephone: '0917-702-8812',
    sector: 'Agriculture, Forestry and Fishery',
    course_name: 'Organic Agriculture Production NC II',
    duration: '232 Hours',
    program_reg_no: '',
    status: 'WTR',
  },
  {
    program_id: 'fb-tp-3',
    institution_id: 'fb-inst-aifcp',
    region: 'Region XI',
    province: 'Davao del Sur',
    congressional_district: 'District 1',
    institution_name: 'Agro-Industrial Foundation College of the Philippines (Digos)',
    institution_type: 'Private',
    address: 'Rizal Avenue, Digos City, Davao del Sur',
    telephone: '(082) 553-3392',
    sector: 'Tourism (Hotel and Restaurant)',
    course_name: 'Bread and Pastry Production NC II',
    duration: '141 Hours',
    program_reg_no: '',
    status: 'WTR',
  },
  {
    program_id: 'fb-tp-4',
    institution_id: 'fb-inst-stacruz',
    region: 'Region XI',
    province: 'Davao del Sur',
    congressional_district: 'District 1',
    institution_name: 'Sta. Cruz Polytechnic Skills Training Center',
    institution_type: 'Public',
    address: 'Zone III, Poblacion, Sta. Cruz, Davao del Sur',
    telephone: '0928-551-9920',
    sector: 'Construction',
    course_name: 'Heavy Equipment Operation (Hydraulic Excavator) NC II',
    duration: '156 Hours',
    program_reg_no: '',
    status: 'WTR',
  },
  {
    program_id: 'fb-tp-5',
    institution_id: 'fb-inst-padada',
    region: 'Region XI',
    province: 'Davao del Sur',
    congressional_district: 'District 2',
    institution_name: 'Southern Davao Community Vocational Institute',
    institution_type: 'Private',
    address: 'National Highway, Brgy. Quirino, Padada, Davao del Sur',
    telephone: '0919-445-6671',
    sector: 'Automotive and Land Transportation',
    course_name: 'Driving NC II',
    duration: '118 Hours',
    program_reg_no: '',
    status: 'RTP',
  },
  {
    program_id: 'fb-tp-6',
    institution_id: 'fb-inst-matanao',
    region: 'Region XI',
    province: 'Davao del Sur',
    congressional_district: 'District 1',
    institution_name: 'Matanao Rural Tech-Voc Development Center',
    institution_type: 'Private',
    address: 'Poblacion, Matanao, Davao del Sur',
    telephone: '0939-981-2244',
    sector: 'Tourism (Hotel and Restaurant)',
    course_name: 'Cookery NC II',
    duration: '316 Hours',
    program_reg_no: '',
    status: 'WTR',
  },
];

const FALLBACK_PRACTITIONER_ROWS: PublicPractitioner[] = [
  {
    accreditation_id: 'fb-pa-1',
    practitioner_id: 'fb-prac-1',
    region: 'Region XI',
    province: 'Davao del Sur',
    name: 'Roberto M. Santos',
    present_designation: 'Lead Competency Assessor',
    company_name: 'Provincial Training Center - Davao del Sur (Digos City)',
    is_assessor: true,
    is_trainer: false,
    role_type: 'Competency Assessor',
    sector: 'Metals & Engineering',
    qualification_title: 'Shielded Metal Arc Welding (SMAW) NC II',
    accreditation_number: '',
    date_accredited: '2024-01-15',
    valid_until: '2027-08-15',
    status_badge: 'Active',
  },
  {
    accreditation_id: 'fb-pa-2',
    practitioner_id: 'fb-prac-2',
    region: 'Region XI',
    province: 'Davao del Sur',
    name: 'Maria Elena C. Gomez',
    present_designation: 'Senior Competency Assessor',
    company_name: 'CASUGA Integrated School of Agriculture (Bansalan)',
    is_assessor: true,
    is_trainer: false,
    role_type: 'Competency Assessor',
    sector: 'Agriculture, Forestry and Fishery',
    qualification_title: 'Organic Agriculture Production NC II',
    accreditation_number: '',
    date_accredited: '2024-02-20',
    valid_until: '2027-05-20',
    status_badge: 'Active',
  },
  {
    accreditation_id: 'fb-pa-3',
    practitioner_id: 'fb-prac-3',
    region: 'Region XI',
    province: 'Davao del Sur',
    name: 'Lucille D. Fernandez',
    present_designation: 'TVET Trainer',
    company_name: 'Agro-Industrial Foundation College (Digos City)',
    is_assessor: false,
    is_trainer: true,
    role_type: 'TVET Trainer',
    sector: 'Tourism (Hotel and Restaurant)',
    qualification_title: 'Cookery NC II',
    accreditation_number: '',
    date_accredited: '2024-04-10',
    valid_until: '2027-11-10',
    status_badge: 'Active',
  },
];

export function groupAssessmentCenters(rawList: PublicAssessmentCenter[]): GroupedAssessmentCenter[] {
  const map = new Map<string, GroupedAssessmentCenter>();

  rawList.forEach((item, idx) => {
    const cleanCenterName = formatInstitutionName(item.assessment_center);
    if (!cleanCenterName) return;

    const key = item.institution_id || cleanCenterName.toLowerCase();
    const cleanQualTitle = formatQualificationTitle(item.qualification_title);
    const cleanSector = item.sector?.trim() || detectSector(cleanQualTitle);
    const cleanAccredNo = sanitizeAccreditationNo(item.accreditation_number) || '';

    const qual: CenterQualification = {
      accreditation_id: item.accreditation_id || `${key}-qual-${idx}`,
      qualification_title: cleanQualTitle,
      accreditation_number: cleanAccredNo,
      sector: cleanSector,
      date_accredited: item.date_accredited,
      valid_until: item.valid_until || '',
      status_badge: item.status_badge || 'Active',
    };

    const existing = map.get(key);
    if (existing) {
      // Deduplicate only by accreditation_id so distinct accredited rows aren't silently lost
      if (
        qual.qualification_title &&
        !existing.qualifications.some((q) => q.accreditation_id === qual.accreditation_id)
      ) {
        existing.qualifications.push(qual);
      }
      if (cleanSector && !existing.sectors.includes(cleanSector)) {
        existing.sectors.push(cleanSector);
      }
      if (item.latitude && item.longitude) {
        const [lat, lng] = resolveAddressCoordinates(
          existing.address,
          cleanCenterName,
          extractMunicipality(existing.address, cleanCenterName),
          item.latitude,
          item.longitude
        );
        existing.latitude = lat;
        existing.longitude = lng;
      }
      if (!existing.center_manager && item.center_manager) {
        existing.center_manager = formatInstitutionName(item.center_manager);
      }
      if (!existing.telephone && item.telephone) existing.telephone = item.telephone;

      if (item.status_badge === 'Active') {
        existing.status_badge = 'Active';
      } else if (item.status_badge === 'Expiring Soon' && existing.status_badge !== 'Active') {
        existing.status_badge = 'Expiring Soon';
      }
    } else {
      const cleanAddress = formatAddressText(item.address);
      const muni = extractMunicipality(cleanAddress, cleanCenterName);
      const [lat, lng] = resolveAddressCoordinates(
        cleanAddress,
        cleanCenterName,
        muni,
        item.latitude,
        item.longitude
      );

      map.set(key, {
        id: item.institution_id || item.accreditation_id || key,
        assessment_center: cleanCenterName,
        address: cleanAddress || muni,
        latitude: lat,
        longitude: lng,
        center_manager: item.center_manager ? formatInstitutionName(item.center_manager) : undefined,
        telephone: item.telephone,
        sectors: cleanSector ? [cleanSector] : [],
        qualifications: qual.qualification_title ? [qual] : [],
        status_badge: item.status_badge || 'Active',
      });
    }
  });

  return Array.from(map.values()).sort((a, b) =>
    a.assessment_center.localeCompare(b.assessment_center)
  );
}

export function buildAssessmentDirectoryItems(
  groupedCenters: GroupedAssessmentCenter[]
): UnifiedDirectoryItem[] {
  return groupedCenters.map((ac) => {
    const muni = extractMunicipality(ac.address, ac.assessment_center);
    const firstValidAccredNo = ac.qualifications
      .map((q) => sanitizeAccreditationNo(q.accreditation_number))
      .find(Boolean);
    const cleanPhone = sanitizePhone(ac.telephone);
    const hasRealStreet = Boolean(ac.address && ac.address.trim() && ac.address.trim() !== muni);

    return {
      id: ac.id,
      name: ac.assessment_center,
      subtitle: ac.address || muni,
      institutionName: ac.assessment_center,
      category: 'assessment',
      categoryLabel: 'Assessment Center',
      drawerBadge: 'Assessment Center',
      locationContext: formatLocationContext(muni, 'Region XI'),
      municipality: muni,
      region: 'Region XI',
      district: getActualDistrict(muni),
      streetAddress: hasRealStreet ? ac.address : undefined,
      address: ac.address,
      phone: cleanPhone,
      telephone: cleanPhone,
      manager: ac.center_manager || undefined,
      latitude: ac.latitude,
      longitude: ac.longitude,
      sector: ac.sectors[0] || 'Other Sectors',
      accreditationNo: firstValidAccredNo,
      chips: ac.qualifications.map((q) => q.qualification_title),
      courses: ac.qualifications.map((q) => ({
        title: q.qualification_title,
        ncLevel: extractNcLevel(q.qualification_title),
        sector: q.sector,
        regNo: sanitizeAccreditationNo(q.accreditation_number),
        status: q.status_badge,
        validUntil: q.valid_until,
      })),
      status: ac.status_badge,
      searchCorpus: normalizeSearchText(
        `${ac.assessment_center} ${ac.address} ${muni} ${ac.center_manager || ''} ${ac.sectors.join(' ')} ${ac.qualifications
          .map((q) => q.qualification_title)
          .join(' ')}`
      ),
      sectorCorpus: `${ac.sectors.join(' ')} ${ac.assessment_center} ${ac.qualifications
        .map((q) => `${q.sector} ${q.qualification_title}`)
        .join(' ')}`.toLowerCase(),
    };
  });
}

export function groupTrainingCenters(
  rawPrograms: PublicTrainingProgram[]
): GroupedAssessmentCenter[] {
  const map = new Map<string, GroupedAssessmentCenter>();

  rawPrograms.forEach((p, idx) => {
    const instName = formatInstitutionName(p.institution_name);
    if (!instName) return;

    const key = p.institution_id || instName.toLowerCase();
    const courseTitle = formatQualificationTitle(p.course_name);
    const cleanSector = p.sector?.trim() || detectSector(courseTitle);
    const regType = p.status?.toUpperCase().includes('RTP') ? 'RTP' : 'WTR';
    const cleanRegNo = sanitizeAccreditationNo(p.program_reg_no) || '';

    const qual: CenterQualification = {
      accreditation_id: p.program_id || `${key}-prog-${idx}`,
      qualification_title: courseTitle || instName,
      accreditation_number: cleanRegNo,
      sector: cleanSector,
      valid_until: '',
      duration: p.duration && p.duration !== 'N/A' ? p.duration : undefined,
      reg_type: regType,
      status_badge: 'Active',
    };

    const existing = map.get(key);
    if (existing) {
      if (
        qual.qualification_title &&
        !existing.qualifications.some(
          (q) =>
            q.accreditation_id === qual.accreditation_id ||
            (q.qualification_title === qual.qualification_title && q.reg_type === qual.reg_type)
        )
      ) {
        existing.qualifications.push(qual);
      }
      if (cleanSector && !existing.sectors.includes(cleanSector)) {
        existing.sectors.push(cleanSector);
      }
      if (p.latitude && p.longitude) {
        const [lat, lng] = resolveAddressCoordinates(
          existing.address,
          instName,
          extractMunicipality(existing.address, instName),
          p.latitude,
          p.longitude
        );
        existing.latitude = lat;
        existing.longitude = lng;
      }
      if (!existing.center_manager && p.center_manager) {
        existing.center_manager = formatInstitutionName(p.center_manager);
      }
      if (!existing.telephone && p.telephone) {
        existing.telephone = p.telephone;
      }
    } else {
      const cleanAddress = formatAddressText(p.address);
      const muni = extractMunicipality(cleanAddress, instName);
      const [lat, lng] = resolveAddressCoordinates(
        cleanAddress,
        instName,
        muni,
        p.latitude,
        p.longitude
      );
      const slug = key.replace(/[^a-z0-9]+/g, '-');

      map.set(key, {
        id: `tc-${p.institution_id || p.program_id || slug}`,
        assessment_center: instName,
        address: cleanAddress || muni,
        latitude: lat,
        longitude: lng,
        center_manager: p.center_manager ? formatInstitutionName(p.center_manager) : undefined,
        telephone: p.telephone,
        sectors: cleanSector ? [cleanSector] : [],
        qualifications: qual.qualification_title ? [qual] : [],
        status_badge: 'Active',
      });
    }
  });

  return Array.from(map.values()).sort((a, b) =>
    a.assessment_center.localeCompare(b.assessment_center)
  );
}

export function buildTrainingCenterItems(
  groupedTrainingCenters: GroupedAssessmentCenter[]
): UnifiedDirectoryItem[] {
  return groupedTrainingCenters.map((tc) => {
    const muni = extractMunicipality(tc.address, tc.assessment_center);
    const cleanPhone = sanitizePhone(tc.telephone);
    const hasRealStreet = Boolean(tc.address && tc.address.trim() && tc.address.trim() !== muni);
    const primarySector =
      tc.sectors.length > 1
        ? `${tc.sectors[0]} (+${tc.sectors.length - 1})`
        : tc.sectors[0] || 'Other Sectors';

    return {
      id: tc.id,
      name: tc.assessment_center,
      subtitle: tc.address || muni,
      institutionName: tc.assessment_center,
      affiliation: tc.assessment_center,
      category: 'training',
      categoryLabel: 'Training Center',
      drawerBadge: 'Training Center',
      locationContext: formatLocationContext(muni, 'Region XI'),
      municipality: muni,
      region: 'Region XI',
      district: getActualDistrict(muni),
      streetAddress: hasRealStreet ? tc.address : undefined,
      address: tc.address || muni,
      phone: cleanPhone,
      telephone: cleanPhone,
      manager: tc.center_manager || undefined,
      latitude: tc.latitude,
      longitude: tc.longitude,
      sector: primarySector,
      chips: tc.qualifications.map((q) => q.qualification_title),
      courses: tc.qualifications.map((q) => ({
        title: q.qualification_title,
        ncLevel: extractNcLevel(q.qualification_title),
        sector: q.sector,
        regNo: sanitizeAccreditationNo(q.accreditation_number),
        status: q.reg_type || 'WTR',
        duration: q.duration,
      })),
      status: 'Active',
      searchCorpus: normalizeSearchText(
        `${tc.assessment_center} ${tc.address} ${muni} ${tc.sectors.join(' ')} ${tc.qualifications
          .map((q) => `${q.qualification_title} ${q.reg_type || ''}`)
          .join(' ')}`
      ),
      sectorCorpus: `${tc.sectors.join(' ')} ${tc.assessment_center} ${tc.qualifications
        .map((q) => `${q.sector} ${q.qualification_title}`)
        .join(' ')}`.toLowerCase(),
    };
  });
}

export function groupPractitionerItems(
  rawPractitioners: PublicPractitioner[]
): UnifiedDirectoryItem[] {
  const map = new Map<string, UnifiedDirectoryItem>();

  rawPractitioners.forEach((p) => {
    const cleanName = formatInstitutionName(p.name);
    if (!cleanName) return;

    const key = p.practitioner_id || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const cleanQual = formatQualificationTitle(p.qualification_title);
    const cleanSector = p.sector?.trim() || detectSector(cleanQual);
    const cleanRegNo = sanitizeAccreditationNo(p.accreditation_number);

    const cleanCompany =
      p.company_name &&
      !/^(independent\s*\/\s*unspecified|unspecified|n\/a|none)$/i.test(p.company_name.trim())
        ? formatInstitutionName(p.company_name)
        : '';
    const cleanDesignation =
      p.present_designation &&
      !/^(accredited tvet practitioner|unspecified|n\/a|none)$/i.test(
        p.present_designation.trim()
      )
        ? formatInstitutionName(p.present_designation)
        : '';

    const subtitleParts = [cleanCompany, cleanDesignation].filter(Boolean);
    const subtitle =
      subtitleParts.length > 0
        ? subtitleParts.join(' · ')
        : p.role_type || (p.is_trainer && !p.is_assessor ? 'TVET Trainer' : 'Competency Assessor');

    const provinceHint =
      p.province && p.province.trim().toLowerCase() !== 'davao del sur' ? p.province : undefined;
    const muni = extractMunicipality(cleanCompany, provinceHint);

    const courseEntry: DirectoryCourseEntry = {
      title: cleanQual,
      ncLevel: extractNcLevel(cleanQual),
      sector: cleanSector,
      regNo: cleanRegNo,
      status: p.status_badge,
      validUntil: p.valid_until,
    };

    const existing = map.get(key);
    if (existing) {
      if (
        cleanQual &&
        !existing.courses.some(
          (c) => c.title === cleanQual && c.regNo === courseEntry.regNo
        )
      ) {
        existing.courses.push(courseEntry);
        if (!existing.chips.includes(cleanQual)) {
          existing.chips.push(cleanQual);
        }
        existing.searchCorpus = `${existing.searchCorpus} ${normalizeSearchText(
          `${cleanQual} ${cleanSector}`
        )}`;
        existing.sectorCorpus = `${existing.sectorCorpus} ${cleanSector.toLowerCase()} ${cleanQual.toLowerCase()}`;
      }
      if (!existing.accreditationNo && cleanRegNo) {
        existing.accreditationNo = cleanRegNo;
      }
      if (p.status_badge === 'Active') {
        existing.status = 'Active';
      } else if (p.status_badge === 'Expiring Soon' && existing.status !== 'Active') {
        existing.status = 'Expiring Soon';
      }
      if (existing.municipality === 'Regional / Davao City' && muni !== 'Regional / Davao City') {
        existing.municipality = muni;
        existing.district = getActualDistrict(muni);
        existing.locationContext = formatLocationContext(muni, 'Region XI');
        existing.searchCorpus = `${existing.searchCorpus} ${normalizeSearchText(muni)}`;
      }
    } else {
      const roleType =
        p.role_type ||
        (p.is_assessor && p.is_trainer
          ? 'Assessor & Trainer'
          : p.is_trainer
            ? 'TVET Trainer'
            : 'Competency Assessor');

      map.set(key, {
        id: `prac-${key}`,
        name: cleanName,
        subtitle,
        institutionName: cleanCompany || undefined,
        affiliation: cleanCompany || undefined,
        designation: cleanDesignation || roleType,
        category: 'assessor',
        categoryLabel: 'Assessor',
        drawerBadge: 'Certified Assessor',
        locationContext: formatLocationContext(muni, 'Region XI'),
        roleType,
        municipality: muni,
        region: 'Region XI',
        district: getActualDistrict(muni),
        address: cleanCompany || muni,
        sector: cleanSector,
        accreditationNo: cleanRegNo,
        chips: cleanQual ? [cleanQual] : [],
        courses: cleanQual ? [courseEntry] : [],
        status: p.status_badge || 'Active',
        searchCorpus: normalizeSearchText(
          `${cleanName} ${subtitle} ${cleanCompany} ${muni} ${cleanSector} ${cleanQual}`
        ),
        sectorCorpus: `${cleanSector} ${cleanName} ${cleanQual}`.toLowerCase(),
      });
    }
  });

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export interface PublicCbtvetCenter {
  id: string;
  name: string;
  category: string;
  municipality: string | null;
  address: string;
  contact_number: string | null;
  focal_person: string | null;
  maps_url: string | null;
  latitude?: number | null;
  longitude?: number | null;
  updated_at?: string;
}

export function groupCbtvetCenters(
  rows: PublicCbtvetCenter[]
): GroupedAssessmentCenter[] {
  return rows.map((row) => {
    const muni =
      row.municipality || extractMunicipality(row.address) || 'Davao del Sur';
    const decoded =
      row.latitude == null || row.longitude == null
        ? extractExactCoordsFromAddressOrUrl(row.address, muni, row.maps_url)
        : null;
    const [resolvedLat, resolvedLng] = resolveAddressCoordinates(
      row.address,
      row.name,
      muni,
      row.latitude ?? decoded?.latitude,
      row.longitude ?? decoded?.longitude
    );
    return {
      id: `cbtvet-${row.id}`,
      assessment_center: row.name,
      address: row.address,
      latitude: resolvedLat,
      longitude: resolvedLng,
      center_manager: row.focal_person || undefined,
      telephone: sanitizePhone(row.contact_number),
      sectors: [row.category || 'Municipality'],
      qualifications: [],
      status_badge: 'Active',
    };
  });
}

export function buildCbtvetDirectoryItems(
  grouped: GroupedAssessmentCenter[],
  rawRows: PublicCbtvetCenter[] = []
): UnifiedDirectoryItem[] {
  const rawById = new Map(rawRows.map((r) => [`cbtvet-${r.id}`, r]));
  return grouped.map((c) => {
    const raw = rawById.get(c.id);
    const muni =
      raw?.municipality || extractMunicipality(c.address) || 'Davao del Sur';
    const categoryTag = raw?.category || c.sectors[0] || 'Municipality';
    const chips: string[] = [categoryTag];
    if (c.center_manager) chips.push(`Focal: ${c.center_manager}`);
    if (c.telephone) chips.push(c.telephone);

    return {
      id: c.id,
      name: c.assessment_center,
      subtitle: `${c.address} · ${muni}`,
      institutionName: c.assessment_center,
      category: 'cbtvet',
      categoryLabel: 'CBTVET Center',
      drawerBadge: 'CBTVET Center',
      locationContext: formatLocationContext(muni, 'Region XI'),
      municipality: muni,
      region: 'Region XI',
      district: getActualDistrict(muni),
      streetAddress: c.address,
      address: c.address,
      phone: c.telephone,
      telephone: c.telephone,
      manager: c.center_manager,
      latitude: c.latitude,
      longitude: c.longitude,
      sector: categoryTag,
      chips,
      courses: [],
      status: 'Active',
      searchCorpus: normalizeSearchText(
        `${c.assessment_center} ${c.address} ${muni} ${categoryTag} ${c.center_manager || ''} ${c.telephone || ''}`
      ),
      sectorCorpus: `${categoryTag} community-based tvet`.toLowerCase(),
    };
  });
}

export type DatasetScope = 'all' | 'assessment' | 'training' | 'assessor' | 'cbtvet' | 'none';

export function getRouteForCategory(
  category: 'assessment' | 'training' | 'assessor' | 'cbtvet'
): string {
  if (category === 'assessment') return '/assessment-centers';
  if (category === 'training') return '/training-centers';
  if (category === 'cbtvet') return '/cbtvet-centers';
  return '/assessors-trainers';
}

export function useDirectoryDataset(scope: DatasetScope = 'all') {
  const needCenters = scope === 'all' || scope === 'assessment';
  const needPrograms = scope === 'all' || scope === 'training';
  const needPractitioners = scope === 'all' || scope === 'assessor';
  const needCbtvet = scope === 'all' || scope === 'cbtvet';
  const needStats = scope === 'all';

  const centersQuery = useQuery<PublicAssessmentCenter[]>({
    queryKey: ['pub-assessment-centers-all'],
    queryFn: async () => {
      try {
        const res = await fetch('/api/assessment-centers');
        const json = await res.json();
        return json.success && Array.isArray(json.data) ? json.data : [];
      } catch {
        return [];
      }
    },
    enabled: needCenters,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const programsQuery = useQuery<PublicTrainingProgram[]>({
    queryKey: ['pub-training-programs-v4'],
    queryFn: async () => {
      try {
        const res = await fetch('/api/training-programs');
        const json = await res.json();
        return json.success && Array.isArray(json.data) ? json.data : [];
      } catch {
        return [];
      }
    },
    enabled: needPrograms,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const practitionersQuery = useQuery<PublicPractitioner[]>({
    queryKey: ['pub-practitioners-all'],
    queryFn: async () => {
      try {
        const res = await fetch('/api/practitioners');
        const json = await res.json();
        return json.success && Array.isArray(json.data) ? json.data : [];
      } catch {
        return [];
      }
    },
    enabled: needPractitioners,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const statsQuery = useQuery<any>({
    queryKey: ['pub-directory-stats'],
    queryFn: async () => {
      try {
        const res = await fetch('/api/stats');
        const json = await res.json();
        return json.success ? json.data : null;
      } catch {
        return null;
      }
    },
    enabled: needStats,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const cbtvetQuery = useQuery<PublicCbtvetCenter[]>({
    queryKey: ['pub-cbtvet-centers'],
    queryFn: async () => {
      try {
        const res = await fetch('/api/cbtvet-centers');
        const json = await res.json();
        return json.success && Array.isArray(json.data) ? json.data : [];
      } catch {
        return [];
      }
    },
    enabled: needCbtvet,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const dbCenters = centersQuery.data ?? [];
  const dbPrograms = programsQuery.data ?? [];
  const dbPractitioners = practitionersQuery.data ?? [];
  const dbCbtvet = cbtvetQuery.data ?? [];

  const isLoading =
    (needCenters && centersQuery.isLoading) ||
    (needPrograms && programsQuery.isLoading) ||
    (needPractitioners && practitionersQuery.isLoading) ||
    (needCbtvet && cbtvetQuery.isLoading);

  const useCentersFallback = needCenters && !centersQuery.isLoading && dbCenters.length === 0;
  const useProgramsFallback = needPrograms && !programsQuery.isLoading && dbPrograms.length === 0;
  const usePractitionersFallback =
    needPractitioners && !practitionersQuery.isLoading && dbPractitioners.length === 0;

  const groupedCenters = useMemo(
    () =>
      needCenters
        ? groupAssessmentCenters(useCentersFallback ? FALLBACK_ASSESSMENT_ROWS : dbCenters)
        : [],
    [needCenters, dbCenters, useCentersFallback]
  );

  const assessmentCenterItems = useMemo(
    () => buildAssessmentDirectoryItems(groupedCenters),
    [groupedCenters]
  );

  const rawProgramsSource = useProgramsFallback ? FALLBACK_TRAINING_ROWS : dbPrograms;

  const groupedTrainingCenters = useMemo(
    () => (needPrograms ? groupTrainingCenters(rawProgramsSource) : []),
    [needPrograms, rawProgramsSource]
  );

  const trainingCenterItems = useMemo(
    () => buildTrainingCenterItems(groupedTrainingCenters),
    [groupedTrainingCenters]
  );

  const groupedPractitioners = useMemo(
    () =>
      needPractitioners
        ? groupPractitionerItems(
            usePractitionersFallback ? FALLBACK_PRACTITIONER_ROWS : dbPractitioners
          )
        : [],
    [needPractitioners, dbPractitioners, usePractitionersFallback]
  );

  const groupedCbtvetCenters = useMemo(
    () => (needCbtvet ? groupCbtvetCenters(dbCbtvet) : []),
    [needCbtvet, dbCbtvet]
  );

  const cbtvetCenterItems = useMemo(
    () => buildCbtvetDirectoryItems(groupedCbtvetCenters, dbCbtvet),
    [groupedCbtvetCenters, dbCbtvet]
  );

  const allItems = useMemo<UnifiedDirectoryItem[]>(
    () => [
      ...assessmentCenterItems,
      ...trainingCenterItems,
      ...groupedPractitioners,
      ...cbtvetCenterItems,
    ],
    [assessmentCenterItems, trainingCenterItems, groupedPractitioners, cbtvetCenterItems]
  );

  const counts = useMemo<DirectoryCounts>(() => {
    const totals = statsQuery.data?.totals;

    const centers = totals?.assessmentCenters ?? groupedCenters.length;
    const trainingCenters = totals?.trainingCenters ?? groupedTrainingCenters.length;
    const programs = totals?.registeredPrograms ?? rawProgramsSource.length;
    const assessors = totals?.practitioners ?? groupedPractitioners.length;

    return {
      centers,
      trainingCenters,
      programs,
      assessors,
      all: centers + trainingCenters + assessors,
    };
  }, [
    statsQuery.data,
    groupedCenters.length,
    groupedTrainingCenters.length,
    rawProgramsSource.length,
    groupedPractitioners.length,
  ]);

  const sectorCounts = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const sector of SECTORS_LIST) {
      map[sector] = 0;
    }
    for (const item of allItems) {
      for (const sector of SECTORS_LIST) {
        if (matchesSectorGroup(item.sectorCorpus, sector)) {
          map[sector] += 1;
        }
      }
    }
    return map;
  }, [allItems]);

  const municipalityCounts = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const muni of DAVSUR_MUNICIPALITIES) {
      map[muni] = 0;
    }
    for (const item of allItems) {
      if (map[item.municipality] !== undefined) {
        map[item.municipality] += 1;
      }
    }
    return map;
  }, [allItems]);

  return {
    groupedCenters,
    assessmentCenterItems,
    groupedTrainingCenters,
    trainingCenterItems,
    trainingCourses: trainingCenterItems,
    groupedPractitioners,
    groupedCbtvetCenters,
    cbtvetCenterItems,
    allItems,
    counts,
    sectorCounts,
    municipalityCounts,
    isLoading,
  };
}
