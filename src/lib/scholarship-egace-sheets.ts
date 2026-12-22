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

export type ScholarshipEgaceErrorCode =
  | 'MISSING_ENV'
  | 'INVALID_SPREADSHEET_ID'
  | 'AUTH_ERROR'
  | 'SHEETS_403'
  | 'SHEETS_404'
  | 'SHEETS_400'
  | 'SHEETS_ERROR';

export interface ScholarshipEgaceFetchResult {
  data: ScholarshipEgaceDataset | null;
  code?: ScholarshipEgaceErrorCode;
  error?: string;
}

const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9-_]{20,80}$/;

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

let inFlightPromise: Promise<ScholarshipEgaceFetchResult> | null = null;

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/^["']|["']$/g, '').trim();
}

function normalizeSpreadsheetId(raw: string | undefined): string {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned) return '';
  const urlMatch = cleaned.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return urlMatch ? urlMatch[1] : cleaned;
}

function normalizeSheetTab(raw: string | undefined): string {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned) return 'Consolidated';
  const beforeBang = cleaned.includes('!') ? cleaned.split('!')[0] : cleaned;
  const tab = beforeBang.trim().replace(/^['"]|['"]$/g, '').trim();
  return tab || 'Consolidated';
}

function normalizePrivateKey(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\\\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n')
    .trim();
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

async function fetchScholarshipEgaceFromSheets(): Promise<ScholarshipEgaceFetchResult> {
  const spreadsheetId = normalizeSpreadsheetId(
    process.env.GOOGLE_SHEETS_SCHOLARSHIP_EGACE_SPREADSHEET_ID
  );
  const sheetTab = normalizeSheetTab(
    process.env.GOOGLE_SHEETS_SCHOLARSHIP_EGACE_RANGE
  );
  const clientEmail = cleanEnvValue(process.env.GOOGLE_SHEETS_CLIENT_EMAIL);
  const privateKey = normalizePrivateKey(process.env.GOOGLE_SHEETS_PRIVATE_KEY);

  const missingVars: string[] = [];
  if (!spreadsheetId) {
    missingVars.push('GOOGLE_SHEETS_SCHOLARSHIP_EGACE_SPREADSHEET_ID');
  }
  if (!clientEmail) {
    missingVars.push('GOOGLE_SHEETS_CLIENT_EMAIL');
  }
  if (!privateKey) {
    missingVars.push('GOOGLE_SHEETS_PRIVATE_KEY');
  }

  if (missingVars.length > 0) {
    const message = `Missing server environment variable(s): ${missingVars.join(', ')}. Add them to your deployment environment and redeploy/restart the server.`;
    console.warn(`[scholarship-egace] ${message}`);
    return {
      data: null,
      code: 'MISSING_ENV',
      error: message,
    };
  }

  if (!SPREADSHEET_ID_REGEX.test(spreadsheetId)) {
    const message =
      'Invalid GOOGLE_SHEETS_SCHOLARSHIP_EGACE_SPREADSHEET_ID format.';
    console.warn(`[scholarship-egace] ${message}`);
    return {
      data: null,
      code: 'INVALID_SPREADSHEET_ID',
      error: message,
    };
  }

  let accessToken: string;
  try {
    accessToken = await getGoogleAccessToken(clientEmail, privateKey);
  } catch (error) {
    console.error('[scholarship-egace] Google Service Account auth failed:', error);
    return {
      data: null,
      code: 'AUTH_ERROR',
      error:
        'Google Service Account authentication failed. Verify GOOGLE_SHEETS_CLIENT_EMAIL and GOOGLE_SHEETS_PRIVATE_KEY (including newline formatting) and redeploy.',
    };
  }

  try {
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

      if (res.status === 403) {
        return {
          data: null,
          code: 'SHEETS_403',
          error:
            'Google Sheets permission denied (403). Share the spreadsheet with the configured Service Account as Viewer and retry.',
        };
      }
      if (res.status === 404) {
        return {
          data: null,
          code: 'SHEETS_404',
          error:
            'Spreadsheet not found (404). Verify GOOGLE_SHEETS_SCHOLARSHIP_EGACE_SPREADSHEET_ID and redeploy.',
        };
      }
      if (res.status === 400) {
        return {
          data: null,
          code: 'SHEETS_400',
          error: `Sheet range request failed (400). Verify the tab "${sheetTab}" exists in the spreadsheet.`,
        };
      }

      return {
        data: null,
        code: 'SHEETS_ERROR',
        error: `Google Sheets request failed (HTTP ${res.status}). Please retry shortly.`,
      };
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
    return { data: dataset };
  } catch (error) {
    console.error('[scholarship-egace] Failed to fetch sheet data:', error);
    return {
      data: null,
      code: 'SHEETS_ERROR',
      error:
        'Unable to reach Google Sheets right now. Please try refreshing shortly.',
    };
  }
}

function getOrStartFetch(): Promise<ScholarshipEgaceFetchResult> {
  if (!inFlightPromise) {
    inFlightPromise = fetchScholarshipEgaceFromSheets().finally(() => {
      inFlightPromise = null;
    });
  }
  return inFlightPromise;
}

export async function getPublicScholarshipEgaceResult(
  fresh = false
): Promise<ScholarshipEgaceFetchResult> {
  if (!fresh) {
    const cached = getCachedScholarshipEgaceWithSWR();
    if (cached) {
      if (cached.status === 'STALE') {
        void getOrStartFetch();
      }
      return { data: cached.data };
    }
  }

  return getOrStartFetch();
}

export async function getPublicScholarshipEgace(
  fresh = false
): Promise<ScholarshipEgaceDataset | null> {
  const result = await getPublicScholarshipEgaceResult(fresh);
  return result.data;
}
