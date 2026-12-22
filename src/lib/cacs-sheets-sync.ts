import crypto from 'crypto';
import * as XLSX from 'xlsx';
import { queryDb } from '@/lib/server-db';
import { invalidateSchedulesCache } from '@/lib/schedules-cache';
import { CACS_STATUS_OPTIONS, type CacsStatus } from '@/lib/types';

const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9-_]{20,80}$/;

export interface ParsedCacsSheetRow {
  rowNumber: number;
  assessment_date: string;
  day_name: string;
  assessment_center_raw: string;
  qualification_raw: string;
  modality: string;
  pax: number;
  trep: string;
  assessor_raw: string;
  cacs_batch_code: string;
  cacs_status: CacsStatus;
  occupied_slots: number;
  is_public: boolean;
  // Resolved DB IDs
  institution_id: string | null;
  matched_center_name: string | null;
  qualification_id: string | null;
  matched_qualification_title: string | null;
  practitioner_id: string | null;
  matched_assessor_name: string | null;
  action: 'create' | 'update' | 'unmatched';
  warnings: string[];
}

export interface CacsSyncPreviewResult {
  configured: boolean;
  authMode: 'service_account' | 'public_csv' | 'unconfigured';
  spreadsheetId: string;
  range: string;
  rows: ParsedCacsSheetRow[];
  summary: {
    totalRows: number;
    matchedRows: number;
    toCreate: number;
    toUpdate: number;
    unmatchedRows: number;
  };
}

function normalizeLookupKey(val: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/\b(inc|incorporated|corp|corporation|foundation|college|institute|center|centre|assessment)\b/g, (m) => m)
    .replace(/[^a-z0-9]/g, '');
}

function normalizeLooseKey(val: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function parseSheetDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const dt = new Date(excelEpoch.getTime() + raw * 86400000);
    if (!isNaN(dt.getTime())) {
      return dt.toISOString().split('T')[0];
    }
  }
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  const mdy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (mdy) {
    const m = mdy[1].padStart(2, '0');
    const d = mdy[2].padStart(2, '0');
    return `${mdy[3]}-${m}-${d}`;
  }

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return null;
}

function computeDayName(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}

function normalizeCacsStatus(raw?: string): CacsStatus {
  const val = String(raw || '').trim().toLowerCase();
  if (!val) return 'Open for Application';
  if (val.includes('screen') || val.includes('verif')) return 'Screening / Document Verification';
  if (val.includes('confirm')) return 'Confirmed for Assessment';
  if (val.includes('ongoing') || val.includes('progress')) return 'Assessment Ongoing';
  if (val.includes('encod')) return 'CACS Result Encoding';
  if (val.includes('releas') || val.includes('claim') || val.includes('ready')) {
    return 'Results Released / Ready for Claiming';
  }
  if (val.includes('close') || val.includes('done') || val.includes('complete')) return 'Closed';

  const exact = CACS_STATUS_OPTIONS.find((opt) => opt.toLowerCase() === val);
  return exact || 'Open for Application';
}

function buildBatchCode(
  explicitCode: string,
  _isoDate: string,
  _centerName: string,
  _qualTitle: string,
  rowNumber: number
): string {
  if (explicitCode.trim()) return explicitCode.trim().slice(0, 60);
  // Stable row-based key so editing a row's date/center/qualification in Google Sheets
  // updates the existing record cleanly without creating duplicate orphan rows.
  return `GS-ROW-${rowNumber}`;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

declare global {
  // eslint-disable-next-line no-var
  var __tvetGoogleAccessToken: { token: string; expiresAt: number; email: string } | undefined;
}

export async function getGoogleAccessToken(
  clientEmail: string,
  privateKeyRaw: string
): Promise<string> {
  const cached = globalThis.__tvetGoogleAccessToken;
  if (cached && cached.email === clientEmail && Date.now() < cached.expiresAt) {
    return cached.token;
  }

  const privateKey = privateKeyRaw
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\\\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n')
    .trim();
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    })
  );
  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = base64UrlEncode(signer.sign(privateKey));
  const assertion = `${unsigned}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    cache: 'no-store',
  });

  const tokenJson = await tokenRes.json();
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(
      tokenJson.error_description || tokenJson.error || 'Failed to authenticate Google Service Account'
    );
  }
  const token = tokenJson.access_token as string;
  const expiresInSec = Number(tokenJson.expires_in) || 3600;
  globalThis.__tvetGoogleAccessToken = {
    token,
    email: clientEmail,
    expiresAt: Date.now() + Math.max(60, expiresInSec - 300) * 1000,
  };
  return token;
}

export function getGoogleSheetsConfigStatus(overrideSpreadsheetId?: string, overrideRange?: string) {
  const spreadsheetId = (
    overrideSpreadsheetId?.trim() ||
    process.env.GOOGLE_SHEETS_CACS_SPREADSHEET_ID?.trim() ||
    ''
  );
  const range =
    overrideRange?.trim() || process.env.GOOGLE_SHEETS_CACS_RANGE?.trim() || 'CACS!A1:Z1000';
  const clientEmail = process.env.GOOGLE_SHEETS_CLIENT_EMAIL?.trim() || '';
  const privateKey = process.env.GOOGLE_SHEETS_PRIVATE_KEY?.trim() || '';

  const hasValidId = SPREADSHEET_ID_REGEX.test(spreadsheetId);
  const hasServiceAccount = Boolean(clientEmail && privateKey);

  return {
    configured: hasValidId,
    authMode: !hasValidId
      ? ('unconfigured' as const)
      : hasServiceAccount
        ? ('service_account' as const)
        : ('public_csv' as const),
    spreadsheetId,
    range,
    hasServiceAccount,
  };
}

async function fetchSheetMatrix(
  spreadsheetId: string,
  range: string
): Promise<{ matrix: string[][]; authMode: 'service_account' | 'public_csv' }> {
  if (!SPREADSHEET_ID_REGEX.test(spreadsheetId)) {
    throw new Error('Invalid Google Spreadsheet ID format.');
  }

  const clientEmail = process.env.GOOGLE_SHEETS_CLIENT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_SHEETS_PRIVATE_KEY?.trim();

  if (clientEmail && privateKey) {
    const accessToken = await getGoogleAccessToken(clientEmail, privateKey);
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}?majorDimension=ROWS`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    const json = await res.json();
    if (!res.ok) {
      if (res.status === 403) {
        throw new Error(
          `Permission denied on Google Sheet. Click "Share" on your Google Sheet and add "${clientEmail}" as Viewer.`
        );
      }
      throw new Error(
        json?.error?.message || `Google Sheets API error (${res.status}). Check sharing permissions.`
      );
    }
    return {
      matrix: (json.values as string[][]) || [],
      authMode: 'service_account',
    };
  }

  // Public read-only CSV fallback (non-PII sheets shared with Anyone with the link)
  const tabName = range.includes('!') ? range.split('!')[0] : 'CACS';
  const csvUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
    spreadsheetId
  )}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;

  const res = await fetch(csvUrl, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(
      `Could not fetch Google Sheet (${res.status}). Ensure the sheet is shared with the Service Account or Anyone with the link.`
    );
  }
  const csvText = await res.text();
  if (csvText.trim().startsWith('<!DOCTYPE html') || csvText.includes('accounts.google.com')) {
    throw new Error(
      'Google Sheet is private and Service Account credentials are not configured in .env.'
    );
  }
  const wb = XLSX.read(csvText, { type: 'string' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const matrix = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: '' });
  return { matrix, authMode: 'public_csv' };
}

export async function previewCacsSheetSync(
  overrideSpreadsheetId?: string,
  overrideRange?: string
): Promise<CacsSyncPreviewResult> {
  const cfg = getGoogleSheetsConfigStatus(overrideSpreadsheetId, overrideRange);
  if (!cfg.configured) {
    return {
      configured: false,
      authMode: 'unconfigured',
      spreadsheetId: '',
      range: cfg.range,
      rows: [],
      summary: { totalRows: 0, matchedRows: 0, toCreate: 0, toUpdate: 0, unmatchedRows: 0 },
    };
  }

  const { matrix, authMode } = await fetchSheetMatrix(cfg.spreadsheetId, cfg.range);
  if (matrix.length < 2) {
    return {
      configured: true,
      authMode,
      spreadsheetId: cfg.spreadsheetId,
      range: cfg.range,
      rows: [],
      summary: { totalRows: 0, matchedRows: 0, toCreate: 0, toUpdate: 0, unmatchedRows: 0 },
    };
  }

  // Strict Column Allowlist from Row 1
  const headers = matrix[0].map((h) => String(h || '').trim().toLowerCase());
  const findCol = (patterns: RegExp[]) =>
    headers.findIndex((h) => patterns.some((rx) => rx.test(h)));

  const colIdx = {
    date: findCol([/^date of assessment$/, /^assessment date$/, /^date$/]),
    day: findCol([/^day$/, /^day of week$/]),
    center: findCol([/^assessment center$/, /^center$/, /^ac$/]),
    qualification: findCol([/^qualification$/, /^qualification title$/, /^qual$/]),
    modality: findCol([/^modality$/, /^assessment modality$/]),
    pax: findCol([/^pax$/, /^candidates?$/, /^capacity$/, /^slots?$/]),
    trep: findCol([/^trep$/, /^tesda representative$/, /^tesda rep$/]),
    assessor: findCol([/^assessor$/, /^competency assessor$/, /^assigned assessor$/]),
    cacsStatus: findCol([/^cacs status$/, /^cacs$/, /^workflow$/]),
    batchCode: findCol([/^batch code$/, /^cacs batch code$/, /^batch$/]),
    occupied: findCol([/^occupied/, /^enrolled/, /^applicants$/]),
    isPublic: findCol([/^public$/, /^is_public$/]),
  };

  // Load lookup tables (prioritize accredited Assessment Centers when duplicate institution names exist)
  const [institutions, qualifications, practitioners, existingSchedules] = await Promise.all([
    queryDb(`SELECT id, name, is_assessment_center FROM institutions ORDER BY is_assessment_center DESC, name ASC`),
    queryDb(`SELECT id, title FROM qualifications`),
    queryDb(`SELECT id, full_name, is_assessor FROM practitioners ORDER BY is_assessor DESC, full_name ASC`),
    queryDb(
      `SELECT id, cacs_batch_code FROM assessment_schedules WHERE cacs_batch_code IS NOT NULL`
    ),
  ]);

  const instMap = new Map<string, { id: string; name: string; is_assessment_center: boolean }>();
  for (const inst of institutions) {
    const key = normalizeLooseKey(inst.name);
    const existing = instMap.get(key);
    if (!existing || (!existing.is_assessment_center && inst.is_assessment_center)) {
      instMap.set(key, {
        id: inst.id,
        name: inst.name,
        is_assessment_center: Boolean(inst.is_assessment_center),
      });
    }
  }

  const qualMap = new Map<string, { id: string; title: string }>();
  for (const q of qualifications) {
    qualMap.set(normalizeLooseKey(q.title), { id: q.id, title: q.title });
  }

  const pracMap = new Map<string, { id: string; full_name: string }>();
  const stripMiddleInitial = (name: string) =>
    name
      .replace(/,/g, ' ')
      .replace(/\b[A-Za-z]\.?\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const reverseCommaName = (name: string) => {
    const parts = name.split(',').map((s) => s.trim());
    return parts.length === 2 ? `${parts[1]} ${parts[0]}` : name;
  };

  for (const p of practitioners) {
    const full = String(p.full_name || '');
    pracMap.set(normalizeLooseKey(full), { id: p.id, full_name: full });
    pracMap.set(normalizeLooseKey(stripMiddleInitial(full)), { id: p.id, full_name: full });
    pracMap.set(normalizeLooseKey(reverseCommaName(full)), { id: p.id, full_name: full });
    pracMap.set(normalizeLooseKey(stripMiddleInitial(reverseCommaName(full))), {
      id: p.id,
      full_name: full,
    });
  }

  const existingBatchCodes = new Set<string>(
    existingSchedules.map((s: any) => String(s.cacs_batch_code))
  );

  const parsedRows: ParsedCacsSheetRow[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const rawRow = matrix[i];
    if (!rawRow || rawRow.every((cell) => String(cell ?? '').trim() === '')) continue;

    const getCell = (idx: number) => (idx >= 0 ? String(rawRow[idx] ?? '').trim() : '');

    const rawDate = colIdx.date >= 0 ? rawRow[colIdx.date] : '';
    const assessment_date = parseSheetDate(rawDate) || '';
    const centerRaw = getCell(colIdx.center);
    const qualRaw = getCell(colIdx.qualification);
    const assessorRaw = getCell(colIdx.assessor);
    const modality = getCell(colIdx.modality) || 'Face-to-Face';
    const trep = getCell(colIdx.trep) || '';
    const paxRaw = Number(getCell(colIdx.pax).replace(/[^\d]/g, '')) || 10;
    const pax = Math.max(1, Math.min(50, paxRaw));
    const occupiedRaw = Number(getCell(colIdx.occupied).replace(/[^\d]/g, '')) || 0;
    const occupied_slots = Math.max(0, Math.min(pax, occupiedRaw));
    const cacs_status = normalizeCacsStatus(getCell(colIdx.cacsStatus));
    const publicRaw = getCell(colIdx.isPublic).toLowerCase();
    const is_public = publicRaw === 'false' || publicRaw === 'no' || publicRaw === '0' ? false : true;

    const warnings: string[] = [];
    if (!assessment_date) warnings.push('Invalid or missing Date of Assessment');

    const day_name =
      getCell(colIdx.day) || (assessment_date ? computeDayName(assessment_date) : '');

    // Match Center (also treat "farmers" / "farms" equivalently)
    const centerKey = normalizeLooseKey(centerRaw);
    const centerAltKey = centerKey.replace(/farmers/g, 'farms');
    let matchedCenter = instMap.get(centerKey) || instMap.get(centerAltKey) || null;
    if (!matchedCenter && centerAltKey) {
      for (const [k, v] of instMap.entries()) {
        const kAlt = k.replace(/farmers/g, 'farms');
        if (kAlt.includes(centerAltKey) || centerAltKey.includes(kAlt)) {
          matchedCenter = v;
          break;
        }
      }
    }
    if (!matchedCenter && centerRaw) warnings.push(`Using sheet center name: "${centerRaw}"`);

    // Match Qualification
    const qualKey = normalizeLooseKey(qualRaw);
    let matchedQual = qualMap.get(qualKey) || null;
    if (!matchedQual && qualKey) {
      for (const [k, v] of qualMap.entries()) {
        if (k.includes(qualKey) || qualKey.includes(k)) {
          matchedQual = v;
          break;
        }
      }
    }
    if (!matchedQual) warnings.push(`Qualification not found: "${qualRaw}"`);

    // Match Assessor
    const pracKey = normalizeLooseKey(assessorRaw);
    const pracKeyNoMi = normalizeLooseKey(stripMiddleInitial(assessorRaw));
    let matchedPrac = pracMap.get(pracKey) || pracMap.get(pracKeyNoMi) || null;
    if (!matchedPrac && pracKeyNoMi) {
      for (const [k, v] of pracMap.entries()) {
        if (k.includes(pracKeyNoMi) || pracKeyNoMi.includes(k)) {
          matchedPrac = v;
          break;
        }
      }
    }
    if (!matchedPrac) {
      warnings.push(
        colIdx.assessor === -1
          ? `Assessor column not in range "${cfg.range}" (extend range to A1:Z1000)`
          : `Assessor not found: "${assessorRaw}"`
      );
    }

    const cacs_batch_code = assessment_date
      ? buildBatchCode(
          getCell(colIdx.batchCode),
          assessment_date,
          matchedCenter?.name || centerRaw,
          matchedQual?.title || qualRaw,
          i + 1
        )
      : '';

    const isMatched = Boolean(
      assessment_date &&
        (matchedCenter || centerRaw) &&
        (matchedQual || qualRaw)
    );
    const action: ParsedCacsSheetRow['action'] = !isMatched
      ? 'unmatched'
      : existingBatchCodes.has(cacs_batch_code)
        ? 'update'
        : 'create';

    parsedRows.push({
      rowNumber: i + 1,
      assessment_date,
      day_name,
      assessment_center_raw: centerRaw,
      qualification_raw: qualRaw,
      modality,
      pax,
      trep,
      assessor_raw: assessorRaw,
      cacs_batch_code,
      cacs_status,
      occupied_slots,
      is_public,
      institution_id: matchedCenter?.id || null,
      matched_center_name: matchedCenter?.name || null,
      qualification_id: matchedQual?.id || null,
      matched_qualification_title: matchedQual?.title || null,
      practitioner_id: matchedPrac?.id || null,
      matched_assessor_name: matchedPrac?.full_name || null,
      action,
      warnings,
    });
  }

  const toCreate = parsedRows.filter((r) => r.action === 'create').length;
  const toUpdate = parsedRows.filter((r) => r.action === 'update').length;
  const unmatchedRows = parsedRows.filter((r) => r.action === 'unmatched').length;

  return {
    configured: true,
    authMode,
    spreadsheetId: cfg.spreadsheetId,
    range: cfg.range,
    rows: parsedRows,
    summary: {
      totalRows: parsedRows.length,
      matchedRows: toCreate + toUpdate,
      toCreate,
      toUpdate,
      unmatchedRows,
    },
  };
}

export async function commitCacsSheetSync(
  actor: string,
  overrideSpreadsheetId?: string,
  overrideRange?: string
): Promise<{ created: number; updated: number; skipped: number; totalProcessed: number }> {
  const preview = await previewCacsSheetSync(overrideSpreadsheetId, overrideRange);
  if (!preview.configured) {
    throw new Error('Google Sheets CACS Spreadsheet ID is not configured.');
  }

  const validRows: ParsedCacsSheetRow[] = [];
  let skipped = 0;

  for (const row of preview.rows) {
    if (
      row.action === 'unmatched' ||
      !row.assessment_date ||
      !row.cacs_batch_code
    ) {
      skipped += 1;
      continue;
    }
    validRows.push(row);
  }

  let created = 0;
  let updated = 0;
  let pruned = 0;

  // Bulk upsert all valid rows in a SINGLE PostgreSQL round-trip via UNNEST
  if (validRows.length > 0) {
    const institutionIds = validRows.map((r) => r.institution_id || null);
    const qualificationIds = validRows.map((r) => r.qualification_id || null);
    const practitionerIds = validRows.map((r) => r.practitioner_id || null);
    const centerNamesRaw = validRows.map((r) => r.matched_center_name || r.assessment_center_raw || null);
    const qualTitlesRaw = validRows.map((r) => r.matched_qualification_title || r.qualification_raw || null);
    const assessorNamesRaw = validRows.map((r) => r.matched_assessor_name || r.assessor_raw || null);
    const assessmentDates = validRows.map((r) => r.assessment_date);
    const dayNames = validRows.map((r) => r.day_name || null);
    const paxCounts = validRows.map((r) => r.pax);
    const occupiedSlots = validRows.map((r) => r.occupied_slots);
    const modalities = validRows.map((r) => r.modality);
    const treps = validRows.map((r) => r.trep);
    const batchCodes = validRows.map((r) => r.cacs_batch_code);
    const cacsStatuses = validRows.map((r) => r.cacs_status);
    const isPublicFlags = validRows.map((r) => r.is_public);
    const actorName = actor || 'google-sheets-sync';

    const upsertRes = await queryDb<{ inserted: boolean }>(
      `INSERT INTO assessment_schedules (
        institution_id,
        qualification_id,
        practitioner_id,
        center_name_raw,
        qualification_title_raw,
        assessor_name_raw,
        assessment_date,
        day_name,
        start_time,
        end_time,
        candidate_count,
        occupied_slots,
        modality,
        trep,
        cacs_batch_code,
        cacs_status,
        cacs_updated_at,
        is_public,
        status,
        created_by
      )
      SELECT
        u.institution_id,
        u.qualification_id,
        u.practitioner_id,
        u.center_name_raw,
        u.qualification_title_raw,
        u.assessor_name_raw,
        u.assessment_date,
        u.day_name,
        '08:00:00'::time,
        '17:00:00'::time,
        u.candidate_count,
        u.occupied_slots,
        u.modality,
        u.trep,
        u.cacs_batch_code,
        u.cacs_status,
        NOW(),
        u.is_public,
        'Scheduled',
        $16
      FROM UNNEST(
        $1::uuid[],
        $2::uuid[],
        $3::uuid[],
        $4::text[],
        $5::text[],
        $6::text[],
        $7::date[],
        $8::text[],
        $9::int[],
        $10::int[],
        $11::text[],
        $12::text[],
        $13::text[],
        $14::text[],
        $15::boolean[]
      ) AS u(
        institution_id,
        qualification_id,
        practitioner_id,
        center_name_raw,
        qualification_title_raw,
        assessor_name_raw,
        assessment_date,
        day_name,
        candidate_count,
        occupied_slots,
        modality,
        trep,
        cacs_batch_code,
        cacs_status,
        is_public
      )
      ON CONFLICT (cacs_batch_code) WHERE cacs_batch_code IS NOT NULL
      DO UPDATE SET
        institution_id = EXCLUDED.institution_id,
        qualification_id = EXCLUDED.qualification_id,
        practitioner_id = EXCLUDED.practitioner_id,
        center_name_raw = EXCLUDED.center_name_raw,
        qualification_title_raw = EXCLUDED.qualification_title_raw,
        assessor_name_raw = EXCLUDED.assessor_name_raw,
        assessment_date = EXCLUDED.assessment_date,
        day_name = EXCLUDED.day_name,
        candidate_count = EXCLUDED.candidate_count,
        occupied_slots = EXCLUDED.occupied_slots,
        modality = EXCLUDED.modality,
        trep = EXCLUDED.trep,
        cacs_status = EXCLUDED.cacs_status,
        cacs_updated_at = NOW(),
        is_public = EXCLUDED.is_public,
        updated_at = NOW()
      WHERE (
        assessment_schedules.institution_id IS DISTINCT FROM EXCLUDED.institution_id OR
        assessment_schedules.qualification_id IS DISTINCT FROM EXCLUDED.qualification_id OR
        assessment_schedules.practitioner_id IS DISTINCT FROM EXCLUDED.practitioner_id OR
        assessment_schedules.center_name_raw IS DISTINCT FROM EXCLUDED.center_name_raw OR
        assessment_schedules.qualification_title_raw IS DISTINCT FROM EXCLUDED.qualification_title_raw OR
        assessment_schedules.assessor_name_raw IS DISTINCT FROM EXCLUDED.assessor_name_raw OR
        assessment_schedules.assessment_date IS DISTINCT FROM EXCLUDED.assessment_date OR
        assessment_schedules.day_name IS DISTINCT FROM EXCLUDED.day_name OR
        assessment_schedules.candidate_count IS DISTINCT FROM EXCLUDED.candidate_count OR
        assessment_schedules.modality IS DISTINCT FROM EXCLUDED.modality OR
        assessment_schedules.trep IS DISTINCT FROM EXCLUDED.trep
      )
      RETURNING (xmax = 0) AS inserted`,
      [
        institutionIds,
        qualificationIds,
        practitionerIds,
        centerNamesRaw,
        qualTitlesRaw,
        assessorNamesRaw,
        assessmentDates,
        dayNames,
        paxCounts,
        occupiedSlots,
        modalities,
        treps,
        batchCodes,
        cacsStatuses,
        isPublicFlags,
        actorName,
      ]
    );

    for (const r of upsertRes) {
      if (r.inserted) created += 1;
      else updated += 1;
    }
  }

  // Remove stale Google-Sheet-synced rows that were deleted or moved out of the sheet
  const activeSheetCodes = validRows.map((r) => r.cacs_batch_code);

  if (activeSheetCodes.length > 0) {
    const pruneRes = await queryDb<{ id: string }>(
      `DELETE FROM assessment_schedules
       WHERE cacs_batch_code LIKE 'GS-%'
         AND NOT (cacs_batch_code = ANY($1::text[]))
       RETURNING id`,
      [activeSheetCodes]
    );
    pruned = pruneRes.length;
  }

  if (created > 0 || updated > 0 || pruned > 0) {
    invalidateSchedulesCache();

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, metadata)
       VALUES ($1, $2, $3, $4)`,
      [
        actor,
        'CACS_SHEETS_SYNC',
        'assessment_schedules',
        JSON.stringify({
          spreadsheetId: preview.spreadsheetId,
          range: preview.range,
          created,
          updated,
          pruned,
          skipped,
        }),
      ]
    );
  }

  return {
    created,
    updated,
    skipped,
    totalProcessed: preview.rows.length,
  };
}

declare global {
  // eslint-disable-next-line no-var
  var __tvetCacsLastAutoSyncAt: number | undefined;
  // eslint-disable-next-line no-var
  var __tvetCacsAutoSyncPromise: Promise<void> | undefined;
}

const AUTO_SYNC_COOLDOWN_MS = 60 * 1000; // 60s live sync window

export function getLastCacsSyncTimestamp(): string | null {
  if (!globalThis.__tvetCacsLastAutoSyncAt) return null;
  return new Date(globalThis.__tvetCacsLastAutoSyncAt).toISOString();
}

/**
 * Automatically syncs CACS data from Google Sheets if configured and cooldown has elapsed.
 * Shares a single in-flight promise to avoid concurrent duplicate Google API calls.
 * When `background = true` and `force = false`, triggers sync asynchronously so page/API loads stay fast.
 */
export async function ensureCacsSheetLiveSynced(
  force = false,
  background = false
): Promise<boolean> {
  const cfg = getGoogleSheetsConfigStatus();
  if (!cfg.configured) return false;

  const now = Date.now();
  const last = globalThis.__tvetCacsLastAutoSyncAt || 0;
  if (!force && now - last < AUTO_SYNC_COOLDOWN_MS) {
    return false;
  }

  if (!globalThis.__tvetCacsAutoSyncPromise) {
    globalThis.__tvetCacsAutoSyncPromise = (async () => {
      try {
        await commitCacsSheetSync('live-auto-sync');
        globalThis.__tvetCacsLastAutoSyncAt = Date.now();
      } catch (err) {
        console.warn('[cacs-sheets-sync] Live auto-sync skipped:', (err as Error).message);
      } finally {
        globalThis.__tvetCacsAutoSyncPromise = undefined;
      }
    })();
  }

  if (background && !force) {
    globalThis.__tvetCacsAutoSyncPromise.catch(() => {});
    return true;
  }

  await globalThis.__tvetCacsAutoSyncPromise;
  return true;
}

export interface SheetScheduleWritePayload {
  assessment_date: string;
  day_name: string;
  assessment_center: string;
  qualification_title: string;
  modality: string;
  pax: number;
  trep: string;
  assessor_name: string;
}

function columnIndexToLetter(index: number): string {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

async function getSheetHeaderColumnMap(
  accessToken: string,
  spreadsheetId: string,
  tabName: string
) {
  const headerRange = `${tabName}!1:1`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(headerRange)}?majorDimension=ROWS`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message || `Failed to read sheet headers (${res.status})`);
  }

  const headers: string[] = ((json.values?.[0] as string[]) || []).map((h) =>
    String(h || '').trim().toLowerCase()
  );
  const findCol = (patterns: RegExp[]) =>
    headers.findIndex((h) => patterns.some((rx) => rx.test(h)));

  return {
    headerCount: headers.length,
    colIdx: {
      date: findCol([/^date of assessment$/, /^assessment date$/, /^date$/]),
      day: findCol([/^day$/, /^day of week$/]),
      center: findCol([/^assessment center$/, /^center$/, /^ac$/]),
      qualification: findCol([/^qualification$/, /^qualification title$/, /^qual$/]),
      modality: findCol([/^modality$/, /^assessment modality$/]),
      pax: findCol([/^pax$/, /^candidates?$/, /^capacity$/, /^slots?$/]),
      trep: findCol([/^trep$/, /^tesda representative$/, /^tesda rep$/]),
      assessor: findCol([/^assessor$/, /^competency assessor$/, /^assigned assessor$/]),
    },
  };
}

/**
 * 2-Way Sync: Updates only the 8 mapped schedule cells on the target Google Sheet row
 * without disturbing other columns, formulas, or formatting.
 */
export async function updateCacsSheetRow(
  cacsBatchCode: string | null | undefined,
  data: SheetScheduleWritePayload
): Promise<{ synced: boolean; reason?: string }> {
  const cfg = getGoogleSheetsConfigStatus();
  const clientEmail = process.env.GOOGLE_SHEETS_CLIENT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_SHEETS_PRIVATE_KEY?.trim();

  if (!cfg.configured || !clientEmail || !privateKey) {
    return { synced: false, reason: 'Google Sheets Service Account not configured' };
  }

  const match = String(cacsBatchCode || '').match(/^GS-ROW-(\d+)$/i);
  if (!match) {
    return { synced: false, reason: 'Schedule is not linked to a Google Sheet row number' };
  }
  const rowNumber = parseInt(match[1], 10);
  if (!Number.isFinite(rowNumber) || rowNumber < 2) {
    return { synced: false, reason: 'Invalid Google Sheet row number' };
  }

  const tabName = cfg.range.includes('!') ? cfg.range.split('!')[0] : 'CACS';
  const accessToken = await getGoogleAccessToken(clientEmail, privateKey);
  const { colIdx } = await getSheetHeaderColumnMap(accessToken, cfg.spreadsheetId, tabName);

  const updates: { range: string; values: (string | number)[][] }[] = [];
  const pushCell = (idx: number, val: string | number) => {
    if (idx >= 0) {
      const colLetter = columnIndexToLetter(idx);
      updates.push({
        range: `${tabName}!${colLetter}${rowNumber}`,
        values: [[val]],
      });
    }
  };

  pushCell(colIdx.date, data.assessment_date);
  pushCell(colIdx.day, data.day_name);
  pushCell(colIdx.center, data.assessment_center);
  pushCell(colIdx.qualification, data.qualification_title);
  pushCell(colIdx.modality, data.modality);
  pushCell(colIdx.pax, data.pax);
  pushCell(colIdx.trep, data.trep);
  pushCell(colIdx.assessor, data.assessor_name);

  if (updates.length === 0) {
    return { synced: false, reason: 'No matching columns found in Google Sheet header row' };
  }

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      cfg.spreadsheetId
    )}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: updates,
      }),
      cache: 'no-store',
    }
  );

  const json = await res.json();
  if (!res.ok) {
    throw new Error(
      json?.error?.message || `Google Sheets write failed (${res.status}). Ensure Service Account has Editor access.`
    );
  }

  globalThis.__tvetCacsLastAutoSyncAt = Date.now();
  return { synced: true };
}

/**
 * 2-Way Sync: Appends a newly created Admin schedule to the Google Sheet
 * and returns its new `GS-ROW-{n}` batch code.
 */
export async function appendCacsSheetRow(
  data: SheetScheduleWritePayload
): Promise<{ synced: boolean; cacsBatchCode?: string; reason?: string }> {
  const cfg = getGoogleSheetsConfigStatus();
  const clientEmail = process.env.GOOGLE_SHEETS_CLIENT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_SHEETS_PRIVATE_KEY?.trim();

  if (!cfg.configured || !clientEmail || !privateKey) {
    return { synced: false, reason: 'Google Sheets Service Account not configured' };
  }

  const tabName = cfg.range.includes('!') ? cfg.range.split('!')[0] : 'CACS';
  const accessToken = await getGoogleAccessToken(clientEmail, privateKey);
  const { headerCount, colIdx } = await getSheetHeaderColumnMap(
    accessToken,
    cfg.spreadsheetId,
    tabName
  );

  const maxIdx = Math.max(
    headerCount - 1,
    colIdx.date,
    colIdx.day,
    colIdx.center,
    colIdx.qualification,
    colIdx.modality,
    colIdx.pax,
    colIdx.trep,
    colIdx.assessor
  );
  if (maxIdx < 0) {
    return { synced: false, reason: 'No matching columns found in Google Sheet header row' };
  }

  const rowValues: (string | number)[] = Array(maxIdx + 1).fill('');
  if (colIdx.date >= 0) rowValues[colIdx.date] = data.assessment_date;
  if (colIdx.day >= 0) rowValues[colIdx.day] = data.day_name;
  if (colIdx.center >= 0) rowValues[colIdx.center] = data.assessment_center;
  if (colIdx.qualification >= 0) rowValues[colIdx.qualification] = data.qualification_title;
  if (colIdx.modality >= 0) rowValues[colIdx.modality] = data.modality;
  if (colIdx.pax >= 0) rowValues[colIdx.pax] = data.pax;
  if (colIdx.trep >= 0) rowValues[colIdx.trep] = data.trep;
  if (colIdx.assessor >= 0) rowValues[colIdx.assessor] = data.assessor_name;

  const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    cfg.spreadsheetId
  )}/values/${encodeURIComponent(`${tabName}!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const res = await fetch(appendUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: [rowValues] }),
    cache: 'no-store',
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(
      json?.error?.message || `Google Sheets append failed (${res.status}). Ensure Service Account has Editor access.`
    );
  }

  const updatedRange = String(json?.updates?.updatedRange || '');
  const rowMatch = updatedRange.match(/![A-Z]+(\d+)/i);
  const newRowNumber = rowMatch ? parseInt(rowMatch[1], 10) : null;
  globalThis.__tvetCacsLastAutoSyncAt = Date.now();

  return {
    synced: true,
    cacsBatchCode: newRowNumber ? `GS-ROW-${newRowNumber}` : undefined,
  };
}
