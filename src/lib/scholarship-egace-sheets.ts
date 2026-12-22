import { getGoogleAccessToken } from '@/lib/cacs-sheets-sync';
import {
  getCachedScholarshipEgaceWithSWR,
  setCachedScholarshipEgace,
} from '@/lib/scholarship-egace-cache';
import {
  SCHOLARSHIP_EGACE_PROGRAMS,
  type ScholarshipEgaceDataset,
  type ScholarshipEgaceRow,
} from '@/lib/scholarship-egace-utils';

/**
 * Server-only Google Sheets reader for TESDA Davao del Sur Scholarship EGACE
 * physical accomplishment metrics.
 *
 * Strictly fetches ONLY physical accomplishment column ranges:
 *   B6:B15, D6:D15, O6:Z15, B25:B25, D25:D25, O25:Z25
 */

type SheetValues = unknown[][];

interface BatchGetResponse {
  valueRanges?: Array<{
    range?: string;
    values?: SheetValues;
  }>;
}

const SHEET_ERROR_TOKENS = new Set([
  '#DIV/0!',
  '#N/A',
  '#VALUE!',
  '#REF!',
  '#NAME?',
  '#NUM!',
  '#ERROR!',
  'N/A',
  '-',
  '--',
]);

let inFlightPromise: Promise<ScholarshipEgaceDataset | null> | null = null;

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/^["']|["']$/g, '').trim();
}

function parseCount(raw: unknown): number {
  if (raw === null || raw === undefined) return 0;
  const str = String(raw).trim();
  if (!str || SHEET_ERROR_TOKENS.has(str.toUpperCase())) return 0;
  const cleaned = str.replace(/[,\s]/g, '');
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.round(parsed));
}

function parseRate(
  raw: unknown,
  numerator: number,
  denominator: number
): number | null {
  // Always return null when denominator is zero or negative so division-by-zero
  // renders as N/A even if the sheet wraps formulas with IFERROR(..., 0).
  if (denominator <= 0) return null;

  if (raw !== null && raw !== undefined) {
    const str = String(raw).trim();
    if (str && !SHEET_ERROR_TOKENS.has(str.toUpperCase())) {
      const cleaned = str.replace(/[,\s%]/g, '');
      if (cleaned) {
        const parsed = Number(cleaned);
        if (Number.isFinite(parsed)) {
          return parsed;
        }
      }
    }
  }

  return (numerator / denominator) * 100;
}

function buildRow(
  programName: string,
  slotsCell: unknown,
  ozRow: unknown[] | undefined
): ScholarshipEgaceRow {
  const row = ozRow ?? [];
  const slots = parseCount(slotsCell);
  const enrolled = parseCount(row[0]); // Col O
  const ongoing = parseCount(row[1]); // Col P
  const dropped = parseCount(row[2]); // Col Q
  const graduates = parseCount(row[3]); // Col R
  const assessed = parseCount(row[4]); // Col S
  const certified = parseCount(row[5]); // Col T
  const employed = parseCount(row[6]); // Col U

  return {
    program: programName,
    slots,
    enrolled,
    ongoing,
    dropped,
    graduates,
    assessed,
    certified,
    employed,
    utilizationRate: parseRate(row[7], enrolled, slots), // Col V
    completionRate: parseRate(row[8], graduates, enrolled), // Col W
    assessmentRate: parseRate(row[9], assessed, graduates), // Col X
    certificationRate: parseRate(row[10], certified, assessed), // Col Y
    employmentRate: parseRate(row[11], employed, graduates), // Col Z
  };
}

async function fetchScholarshipEgaceFromSheets(): Promise<ScholarshipEgaceDataset | null> {
  const spreadsheetId = cleanEnvValue(
    process.env.GOOGLE_SHEETS_SCHOLARSHIP_EGACE_SPREADSHEET_ID
  );
  const sheetTab =
    cleanEnvValue(process.env.GOOGLE_SHEETS_SCHOLARSHIP_EGACE_RANGE) ||
    'Consolidated';
  const clientEmail = cleanEnvValue(process.env.GOOGLE_SHEETS_CLIENT_EMAIL);
  const privateKey = cleanEnvValue(process.env.GOOGLE_SHEETS_PRIVATE_KEY);

  if (!spreadsheetId || !clientEmail || !privateKey) {
    console.warn(
      '[scholarship-egace] Missing required Google Sheets environment variables.'
    );
    return null;
  }

  try {
    const accessToken = await getGoogleAccessToken(clientEmail, privateKey);
    const tabPrefix = `'${sheetTab.replace(/'/g, "''")}'`;

    const ranges = [
      `${tabPrefix}!B6:B15`,
      `${tabPrefix}!D6:D15`,
      `${tabPrefix}!O6:Z15`,
      `${tabPrefix}!B25:B25`,
      `${tabPrefix}!D25:D25`,
      `${tabPrefix}!O25:Z25`,
    ];

    const url = new URL(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet`
    );
    url.searchParams.set('valueRenderOption', 'FORMATTED_VALUE');
    for (const range of ranges) {
      url.searchParams.append('ranges', range);
    }

    const res = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error(
        `[scholarship-egace] Sheets batchGet failed (${res.status}): ${errText.slice(0, 300)}`
      );
      return null;
    }

    const payload = (await res.json()) as BatchGetResponse;
    const valueRanges = payload.valueRanges ?? [];

    const bRows = valueRanges[0]?.values ?? [];
    const dRows = valueRanges[1]?.values ?? [];
    const ozRows = valueRanges[2]?.values ?? [];
    const totalNameRaw = valueRanges[3]?.values?.[0]?.[0];
    const totalSlotsRaw = valueRanges[4]?.values?.[0]?.[0];
    const totalOzRow = valueRanges[5]?.values?.[0] ?? [];

    const programs: ScholarshipEgaceRow[] = SCHOLARSHIP_EGACE_PROGRAMS.map(
      (fallbackName, idx) => {
        const rawLabel = bRows[idx]?.[0];
        const label =
          typeof rawLabel === 'string' && rawLabel.trim().length > 0
            ? rawLabel.trim()
            : fallbackName;
        const slotsCell = dRows[idx]?.[0];
        const ozRow = ozRows[idx];
        return buildRow(label, slotsCell, ozRow);
      }
    );

    const overallLabel =
      typeof totalNameRaw === 'string' && totalNameRaw.trim().length > 0
        ? totalNameRaw.trim()
        : 'Davao del Sur';

    const overall = buildRow(overallLabel, totalSlotsRaw, totalOzRow);

    const dataset: ScholarshipEgaceDataset = {
      overall,
      programs,
      lastSyncedAt: new Date().toISOString(),
      sheetTab,
    };

    setCachedScholarshipEgace(dataset);
    return dataset;
  } catch (error) {
    console.error('[scholarship-egace] Failed to fetch sheet data:', error);
    return null;
  }
}

function getOrStartFetch(): Promise<ScholarshipEgaceDataset | null> {
  if (!inFlightPromise) {
    inFlightPromise = fetchScholarshipEgaceFromSheets().finally(() => {
      inFlightPromise = null;
    });
  }
  return inFlightPromise;
}

export async function getPublicScholarshipEgace(
  fresh = false
): Promise<ScholarshipEgaceDataset | null> {
  if (!fresh) {
    const cached = getCachedScholarshipEgaceWithSWR();
    if (cached) {
      if (cached.status === 'STALE') {
        void getOrStartFetch();
      }
      return cached.data;
    }
  }

  return getOrStartFetch();
}
