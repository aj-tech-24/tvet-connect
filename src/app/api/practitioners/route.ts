import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import { getCachedDirectoryWithSWR, setCachedDirectory } from '@/lib/directory-cache';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import {
  sanitizeSearchQuery,
  sanitizeEnum,
  escapeLikePattern,
  handleApiError,
} from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=60, s-maxage=600, stale-while-revalidate=86400',
};

const ALLOWED_ROLES = ['all', 'assessor', 'trainer'] as const;
const ALLOWED_STATUS = ['all', 'Active', 'Expiring Soon', 'Expired'] as const;

async function fetchAndCachePractitioners(
  cacheKey: string,
  search: string,
  sector: string,
  role: string,
  status: string
) {
  let sql = `
    SELECT
      accreditation_id,
      practitioner_id,
      region,
      province,
      name,
      present_designation,
      company_name,
      is_assessor,
      is_trainer,
      role_type,
      sector,
      qualification_title,
      date_accredited,
      valid_until,
      status_badge
    FROM v_public_assessors_trainers
    WHERE 1=1
  `;
  const params: any[] = [];

  if (search) {
    params.push(`%${escapeLikePattern(search)}%`);
    sql += ` AND (name ILIKE $${params.length} ESCAPE '\\' OR qualification_title ILIKE $${params.length} ESCAPE '\\' OR company_name ILIKE $${params.length} ESCAPE '\\')`;
  }

  if (sector && sector !== 'all') {
    params.push(sector);
    sql += ` AND sector = $${params.length}`;
  }

  if (role === 'assessor') {
    sql += ` AND is_assessor = TRUE`;
  } else if (role === 'trainer') {
    sql += ` AND is_trainer = TRUE`;
  }

  if (status && status !== 'all') {
    params.push(status);
    sql += ` AND status_badge = $${params.length}`;
  }

  sql += ` ORDER BY name ASC, qualification_title ASC`;

  const rawRows = await queryDb(sql, params);
  const rows = rawRows.map((r: any) => ({
    ...r,
    accreditation_number: 'Verified',
  }));

  setCachedDirectory(cacheKey, rows);
  return rows;
}

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'publicRead',
    'pub-practitioners'
  );
  if (blocked) return blocked;

  try {
    const { searchParams } = new URL(request.url);
    const search = sanitizeSearchQuery(searchParams.get('search'), 120);
    const sector = sanitizeSearchQuery(searchParams.get('sector'), 120);
    const rawRole = searchParams.get('role');
    const role = rawRole ? sanitizeEnum(rawRole, ALLOWED_ROLES, 'all', 'Role') : '';
    const rawStatus = searchParams.get('status');
    const status = rawStatus
      ? sanitizeEnum(rawStatus, ALLOWED_STATUS, 'all', 'Status')
      : '';

    const cacheKey = `pub_practitioners_v3:${search}:${sector}:${role}:${status}`;
    const cached = getCachedDirectoryWithSWR<any[]>(cacheKey);

    if (cached) {
      if (cached.status === 'STALE') {
        fetchAndCachePractitioners(cacheKey, search, sector, role, status).catch(() => {});
      }
      return timedJsonResponse(
        { success: true, count: cached.data.length, data: cached.data },
        { auth_ms: 0, db_ms: 0, cache_status: cached.status },
        { headers: { ...CACHE_HEADERS, ...rateHeaders } },
        request
      );
    }

    const dbStart = performance.now();
    const rows = await fetchAndCachePractitioners(cacheKey, search, sector, role, status);
    const dbMs = performance.now() - dbStart;

    return timedJsonResponse(
      { success: true, count: rows.length, data: rows },
      { auth_ms: 0, db_ms: dbMs, cache_status: 'MISS' },
      { headers: { ...CACHE_HEADERS, ...rateHeaders } },
      request
    );
  } catch (error) {
    return handleApiError(error, 'Error fetching public practitioners');
  }
}
