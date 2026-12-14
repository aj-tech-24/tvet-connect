import { queryDb } from '@/lib/server-db';
import { getGoogleAccessToken } from '@/lib/cacs-sheets-sync';
import { invalidateBeneficiariesCache } from '@/lib/beneficiaries-cache';
import { invalidateStatsCache } from '@/lib/stats-cache';
import {
  CANONICAL_LGU_DISTRICTS,
  canonicalizeDavSurMunicipality,
  resolveDistrictForMunicipality,
} from '@/lib/beneficiaries-utils';

const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9-_]{20,80}$/;

export function getEgaceSheetsConfig() {
  const spreadsheetId = process.env.GOOGLE_SHEETS_EGACE_SPREADSHEET_ID?.trim() || '';
  const rawRange = process.env.GOOGLE_SHEETS_EGACE_RANGE?.trim() || 'Consolidated!A1:AZ9914';
  const bangIdx = rawRange.indexOf('!');
  const sheetTab = bangIdx > 0 ? rawRange.slice(0, bangIdx).replace(/^'+|'+$/g, '') : 'Consolidated';
  const clientEmail = process.env.GOOGLE_SHEETS_CLIENT_EMAIL?.trim() || '';
  const privateKey = process.env.GOOGLE_SHEETS_PRIVATE_KEY?.trim() || '';

  const configured = Boolean(
    spreadsheetId &&
      SPREADSHEET_ID_REGEX.test(spreadsheetId) &&
      clientEmail &&
      privateKey
  );

  return {
    configured,
    spreadsheetId,
    sheetTab,
    clientEmail,
    privateKey,
  };
}

function normalizeBarangayKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(brgy|barangay|baranggay|brg)\.?\s+/g, '')
    .replace(/\(pob\.?\)/g, ' ')
    .replace(/\bpoblacion\b/g, 'pob')
    .replace(/\bdavao del sur\b/g, ' ')
    .replace(/\b(district|dist)\b\.?/g, ' ')
    .replace(/\bsto\.?\b/g, 'santo')
    .replace(/\bsta\.?\b/g, 'santa')
    .replace(/\bst\.?\b/g, 'saint')
    .replace(/\buno\b/g, '1')
    .replace(/\bdos\b/g, '2')
    .replace(/\btres\b/g, '3')
    .replace(/\biv\b/g, '4')
    .replace(/\biii\b/g, '3')
    .replace(/\bii\b/g, '2')
    .replace(/\bi\b/g, '1')
    .replace(/[^a-z0-9]/g, '');
}

const MUNICIPALITY_BARANGAY_ALIASES: Record<string, Record<string, string>> = {
  Bansalan: {
    pob1: 'Poblacion',
    pobuno: 'Poblacion',
    '1': 'Poblacion',
    bansalan: 'Poblacion',
    pobdios: 'Poblacion Dos',
    poblcaion2: 'Poblacion Dos',
    pobloacion2: 'Poblacion Dos',
    centromabuhay: 'Mabuhay',
    managabansalan: 'Managa',
    emanbansalan: 'Eman',
    km82marber: 'Marber',
  },
  'Digos City': {
    pob: 'Zone 1',
    pob2: 'Zone 2',
    pobzone3: 'Zone 3',
    brgyzone2: 'Zone 2',
    digos: 'Zone 1',
    digoscity: 'Zone 1',
    lowerkiagot: 'Kiagot',
    storosarioruparan: 'Ruparan',
    odacasanmiguel: 'San Miguel',
    tiendaaplaya: 'Aplaya',
    '7aaplaya': 'Aplaya',
    purok10aplaya: 'Aplaya',
    tuborgoma: 'Goma',
    sinayawan: 'Sinawilan',
    sanagustine: 'San Agustin',
    newcatipunan: 'Kapatagan',
  },
  Hagonoy: {
    pobalcion: 'Poblacion',
    hagonoy: 'Poblacion',
    aplaya: 'Guihing Aplaya',
    aplayacamucaan: 'Guihing Aplaya',
    crossing: 'Hagonoy Crossing',
    crossinghagonoy: 'Hagonoy Crossing',
    tologanhagonoy: 'Tologan',
    mahayaha: 'Mahayahay',
  },
  Kiblawan: {
    stoninocentervillage: 'Santo Niño',
    santoninocentervillage: 'Santo Niño',
    newsibunga: 'New Sibonga',
  },
  Magsaysay: {
    pobalcion: 'Poblacion',
    pobmagsaysay: 'Poblacion',
    kanapolo: 'Kanapulo',
    kanapo10: 'Kanapulo',
    upperbarayong: 'Barayong',
    bala: 'Upper Bala',
    sanisedro: 'San Isidro',
  },
  Malalag: {
    malalag: 'Poblacion',
    babay: 'Baybay',
    baclayon: 'New Baclayon',
    newbacayon: 'New Baclayon',
    tagunsule: 'Tagansule',
    bagumbayanmalalag: 'Bagumbayan',
  },
  Matanao: {
    cabasagan: 'Kabasagan',
    savoy: 'Saboy',
    colonsabac: 'Colonsabak',
    tamlagon: 'Tamlangon',
    kapoc: 'Kapok',
    newmurtia: 'New Murcia',
    newmurciamatanao: 'New Murcia',
  },
  Padada: {
    nco: 'N C Ordaneza District',
    ncordaneza: 'N C Ordaneza District',
    ncoordaneza: 'N C Ordaneza District',
    donsergioosmena: 'Don Sergio Osmeña, Sr.',
    dso: 'Don Sergio Osmeña, Sr.',
    sopaligue: 'Southern Paligue',
    sothernpaligue: 'Southern Paligue',
    sourtherpaligue: 'Southern Paligue',
    northpaligue: 'Northern Paligue',
    northernpaligui: 'Northern Paligue',
    paligue: 'Southern Paligue',
    katipunan: 'Lower Katipunan',
    upperlimonso: 'Upper Limonzo',
    haradabutal: 'Harada Butai',
    piapr: 'Piape',
    tulogon: 'Tulogan',
    tologan: 'Tulogan',
    almendars: 'Almendras',
    pob: 'Almendras',
  },
  'Sta. Cruz': {
    santacruz: 'Zone I',
    melilla: 'Melilia',
  },
  Sulop: {
    sulop: 'Poblacion',
    pob: 'Poblacion',
    pobl: 'Poblacion',
    palilisulop: 'Palili',
    upperkatipunan: 'Katipunan',
  },
};

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function resolveCanonicalBarangay(
  municipality: string,
  brgyRaw: string,
  canonicalList: { name: string; key: string }[],
  canonicalKeyMap: Map<string, string>
): string | null {
  const key = normalizeBarangayKey(brgyRaw);
  if (!key) return null;

  // 1. Direct normalized key match
  const direct = canonicalKeyMap.get(key);
  if (direct) return direct;

  // 2. Explicit municipality alias match
  const muniAliases = MUNICIPALITY_BARANGAY_ALIASES[municipality];
  if (muniAliases && muniAliases[key]) {
    return muniAliases[key];
  }

  // 3. Whole-word containment or small typo (edit distance <= 2) within this municipality
  const rawLower = brgyRaw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  for (const item of canonicalList) {
    const itemClean = item.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .trim();
    if (itemClean.length >= 4 && new RegExp(`\\b${itemClean.replace(/\s+/g, '\\s+')}\\b`).test(rawLower)) {
      return item.name;
    }
  }

  if (key.length >= 5) {
    let bestMatch: string | null = null;
    let bestDist = 3;
    for (const item of canonicalList) {
      const d = editDistance(key, item.key);
      if (d < bestDist) {
        bestDist = d;
        bestMatch = item.name;
      }
    }
    if (bestMatch) return bestMatch;
  }

  return null;
}

export function normalizeTrainingStatus(raw: string): string {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Unspecified';
  const lower = cleaned.toLowerCase();
  if (lower === 'completed' || lower === 'complete') return 'Completed';
  if (lower === 'scholar') return 'Scholar';
  if (lower === 'on-going' || lower === 'ongoing' || lower === 'on going') return 'Ongoing';
  if (lower === 'dropped' || lower === 'drop-out' || lower === 'dropout') return 'Dropped';
  if (lower === 'not completed') return 'Not Completed';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

async function fetchEgaceColumns(cfg: ReturnType<typeof getEgaceSheetsConfig>): Promise<{
  locRows: string[][];
  statusRows: string[][];
}> {
  const token = await getGoogleAccessToken(cfg.clientEmail, cfg.privateKey);
  const safeTab = `'${cfg.sheetTab.replace(/'/g, "''")}'`;
  // Fetch ONLY non-PII columns dynamically across all rows:
  // Y:AB = Barangay, Municipality City, District, Province; AJ = Training Status
  const rangeLoc = `${safeTab}!Y1:AB`;
  const rangeStatus = `${safeTab}!AJ1:AJ`;

  const url =
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cfg.spreadsheetId)}/values:batchGet` +
    `?ranges=${encodeURIComponent(rangeLoc)}&ranges=${encodeURIComponent(rangeStatus)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error?.message || `Google Sheets EGACE fetch failed (${res.status})`);
  }

  return {
    locRows: (json.valueRanges?.[0]?.values as string[][]) || [],
    statusRows: (json.valueRanges?.[1]?.values as string[][]) || [],
  };
}

export async function commitEgaceSheetSync(actor = 'egace-live-sync'): Promise<{
  totalSheetRows: number;
  matchedDavSurRows: number;
  statusBuckets: number;
  completedTotal: number;
}> {
  const cfg = getEgaceSheetsConfig();
  if (!cfg.configured) {
    throw new Error('EGACE Google Sheets configuration is incomplete.');
  }

  const [{ locRows, statusRows }, existingBarangays] = await Promise.all([
    fetchEgaceColumns(cfg),
    queryDb<{
      municipality: string;
      congressional_district: string;
      barangay: string;
    }>(`SELECT municipality, congressional_district, barangay FROM barangay_beneficiaries WHERE source_no IS NOT NULL`),
  ]);

  // Build canonical barangay lookup map & list per municipality
  const canonicalBrgyMap = new Map<string, Map<string, string>>();
  const canonicalBrgyListMap = new Map<string, { name: string; key: string }[]>();
  for (const row of existingBarangays) {
    const muni = canonicalizeDavSurMunicipality(row.municipality);
    if (!canonicalBrgyMap.has(muni)) {
      canonicalBrgyMap.set(muni, new Map<string, string>());
      canonicalBrgyListMap.set(muni, []);
    }
    const key = normalizeBarangayKey(row.barangay);
    if (key) {
      canonicalBrgyMap.get(muni)!.set(key, row.barangay);
      canonicalBrgyListMap.get(muni)!.push({ name: row.barangay, key });
    }
  }

  // Aggregate counts by (training_status, municipality, barangay)
  const bucketMap = new Map<
    string,
    {
      training_status: string;
      municipality: string;
      district: '1st' | '2nd';
      barangay: string;
      count: number;
    }
  >();

  const completedByBrgyKey = new Map<string, number>();
  let matchedDavSurRows = 0;
  const maxLen = Math.max(locRows.length, statusRows.length);

  for (let i = 1; i < maxLen; i++) {
    const loc = locRows[i] || [];
    const brgyRaw = String(loc[0] || '').trim();
    const muniRaw = String(loc[1] || '').trim();
    const provRaw = String(loc[3] || '').trim();
    const statusRaw = String((statusRows[i] || [])[0] || '').trim();

    if (!muniRaw && !brgyRaw) continue;
    // Skip embedded duplicate header rows or URL note rows
    if (
      brgyRaw.toLowerCase() === 'barangay' ||
      provRaw.toLowerCase() === 'province' ||
      statusRaw.toLowerCase() === 'training status'
    ) {
      continue;
    }

    // Filter to canonical Davao del Sur LGUs
    const municipality = canonicalizeDavSurMunicipality(muniRaw);
    if (!municipality || !(municipality in CANONICAL_LGU_DISTRICTS)) {
      continue;
    }
    if (provRaw && !provRaw.toLowerCase().includes('davao del sur')) {
      continue;
    }

    const district = resolveDistrictForMunicipality(municipality);
    const resolvedBrgy = resolveCanonicalBarangay(
      municipality,
      brgyRaw,
      canonicalBrgyListMap.get(municipality) || [],
      canonicalBrgyMap.get(municipality) || new Map()
    );
    const barangay = resolvedBrgy || 'Other / Unspecified';
    const training_status = normalizeTrainingStatus(statusRaw);

    matchedDavSurRows += 1;

    const bucketKey = `${training_status}::${municipality}::${barangay}`;
    const existing = bucketMap.get(bucketKey);
    if (existing) {
      existing.count += 1;
    } else {
      bucketMap.set(bucketKey, {
        training_status,
        municipality,
        district,
        barangay,
        count: 1,
      });
    }

    if (training_status === 'Completed') {
      const compKey = `${municipality}::${barangay}`;
      completedByBrgyKey.set(compKey, (completedByBrgyKey.get(compKey) || 0) + 1);
    }
  }

  const buckets = Array.from(bucketMap.values());
  if (buckets.length === 0) {
    return {
      totalSheetRows: Math.max(0, maxLen - 1),
      matchedDavSurRows: 0,
      statusBuckets: 0,
      completedTotal: 0,
    };
  }

  // 1. Bulk upsert per-status counts into egace_beneficiary_status_counts
  const statuses = buckets.map((b) => b.training_status);
  const munis = buckets.map((b) => b.municipality);
  const districts = buckets.map((b) => b.district);
  const brgys = buckets.map((b) => b.barangay);
  const counts = buckets.map((b) => b.count);
  const compositeKeys = buckets.map((b) => `${b.training_status}::${b.municipality}::${b.barangay}`);

  const upsertStatusRes = await queryDb<{ changed: boolean }>(
    `INSERT INTO egace_beneficiary_status_counts (
      training_status,
      municipality,
      congressional_district,
      barangay,
      beneficiaries_trained,
      updated_at
    )
    SELECT
      u.training_status,
      u.municipality,
      u.congressional_district,
      u.barangay,
      u.beneficiaries_trained,
      NOW()
    FROM UNNEST(
      $1::text[],
      $2::text[],
      $3::text[],
      $4::text[],
      $5::int[]
    ) AS u(
      training_status,
      municipality,
      congressional_district,
      barangay,
      beneficiaries_trained
    )
    ON CONFLICT (training_status, municipality, barangay)
    DO UPDATE SET
      congressional_district = EXCLUDED.congressional_district,
      beneficiaries_trained = EXCLUDED.beneficiaries_trained,
      updated_at = NOW()
    WHERE egace_beneficiary_status_counts.beneficiaries_trained IS DISTINCT FROM EXCLUDED.beneficiaries_trained
    RETURNING TRUE AS changed`,
    [statuses, munis, districts, brgys, counts]
  );

  const pruneStatusRes = await queryDb<{ training_status: string }>(
    `DELETE FROM egace_beneficiary_status_counts
     WHERE (training_status || '::' || municipality || '::' || barangay) <> ALL($1::text[])
     RETURNING training_status`,
    [compositeKeys]
  );

  // 2. Sync default "Completed" counts into barangay_beneficiaries (preserving 0-count canonical barangays)
  const completedRowsMap = new Map<
    string,
    { municipality: string; district: '1st' | '2nd'; barangay: string; count: number }
  >();

  for (const row of existingBarangays) {
    const muni = canonicalizeDavSurMunicipality(row.municipality);
    const key = `${muni}::${row.barangay}`;
    completedRowsMap.set(key, {
      municipality: muni,
      district: resolveDistrictForMunicipality(muni),
      barangay: row.barangay,
      count: completedByBrgyKey.get(key) || 0,
    });
  }

  const completedRows = Array.from(completedRowsMap.values());
  let completedUpdatedCount = 0;

  if (completedRows.length > 0) {
    const compRes = await queryDb<{ id: string }>(
      `INSERT INTO barangay_beneficiaries (
        municipality,
        congressional_district,
        barangay,
        beneficiaries_trained,
        updated_by,
        updated_at
      )
      SELECT
        u.municipality,
        u.district,
        u.barangay,
        u.cnt,
        $5,
        NOW()
      FROM UNNEST(
        $1::text[],
        $2::text[],
        $3::text[],
        $4::int[]
      ) AS u(municipality, district, barangay, cnt)
      ON CONFLICT (municipality, barangay)
      DO UPDATE SET
        congressional_district = EXCLUDED.congressional_district,
        beneficiaries_trained = EXCLUDED.beneficiaries_trained,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      WHERE barangay_beneficiaries.beneficiaries_trained IS DISTINCT FROM EXCLUDED.beneficiaries_trained
      RETURNING id`,
      [
        completedRows.map((r) => r.municipality),
        completedRows.map((r) => r.district),
        completedRows.map((r) => r.barangay),
        completedRows.map((r) => r.count),
        actor,
      ]
    );
    completedUpdatedCount = compRes.length;
  }

  const completedTotal = Array.from(completedByBrgyKey.values()).reduce((a, b) => a + b, 0);

  if (upsertStatusRes.length > 0 || pruneStatusRes.length > 0 || completedUpdatedCount > 0) {
    invalidateBeneficiariesCache();
    invalidateStatsCache();

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, metadata)
       VALUES ($1, $2, $3, $4)`,
      [
        actor,
        'EGACE_SHEETS_SYNC',
        'barangay_beneficiaries',
        JSON.stringify({
          spreadsheetId: cfg.spreadsheetId,
          sheetTab: cfg.sheetTab,
          matchedDavSurRows,
          completedTotal,
          statusBuckets: buckets.length,
          changedBuckets: upsertStatusRes.length + pruneStatusRes.length,
        }),
      ]
    );
  }

  return {
    totalSheetRows: Math.max(0, maxLen - 1),
    matchedDavSurRows,
    statusBuckets: buckets.length,
    completedTotal,
  };
}

declare global {
  // eslint-disable-next-line no-var
  var __tvetEgaceLastAutoSyncAt: number | undefined;
  // eslint-disable-next-line no-var
  var __tvetEgaceAutoSyncPromise: Promise<void> | undefined;
}

const EGACE_SYNC_COOLDOWN_MS = 15 * 1000; // 15 seconds for near-real-time Google Sheets updates

export async function ensureEgaceSheetLiveSynced(
  force = false,
  background = false
): Promise<boolean> {
  const cfg = getEgaceSheetsConfig();
  if (!cfg.configured) return false;

  const now = Date.now();
  const last = globalThis.__tvetEgaceLastAutoSyncAt || 0;
  if (!force && now - last < EGACE_SYNC_COOLDOWN_MS) {
    return false;
  }

  if (!globalThis.__tvetEgaceAutoSyncPromise) {
    globalThis.__tvetEgaceAutoSyncPromise = (async () => {
      try {
        await commitEgaceSheetSync('egace-live-sync');
        globalThis.__tvetEgaceLastAutoSyncAt = Date.now();
      } catch (err) {
        console.warn('[egace-sheets-sync] Live auto-sync skipped:', (err as Error).message);
      } finally {
        globalThis.__tvetEgaceAutoSyncPromise = undefined;
      }
    })();
  }

  if (background && !force) {
    globalThis.__tvetEgaceAutoSyncPromise.catch(() => {});
    return true;
  }

  await globalThis.__tvetEgaceAutoSyncPromise;
  return true;
}
