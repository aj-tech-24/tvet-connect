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

const ALLOWED_STATUS = ['all', 'Active', 'Expiring Soon', 'Expired'] as const;

async function fetchAndCacheCenters(
  cacheKey: string,
  search: string,
  sector: string,
  status: string
) {
  let sql = `
    SELECT
      accreditation_id,
      institution_id,
      region,
      province,
      assessment_center,
      address,
      telephone,
      center_manager,
      longitude,
      latitude,
      sector,
      qualification_title,
      date_accredited,
      valid_until,
      status_badge
    FROM v_public_assessment_centers
    WHERE 1=1
  `;
  const params: any[] = [];

  if (search) {
    params.push(`%${escapeLikePattern(search)}%`);
    sql += ` AND (assessment_center ILIKE $${params.length} ESCAPE '\\' OR qualification_title ILIKE $${params.length} ESCAPE '\\' OR address ILIKE $${params.length} ESCAPE '\\' OR COALESCE(center_manager, '') ILIKE $${params.length} ESCAPE '\\')`;
  }

  if (sector && sector !== 'all') {
    params.push(sector);
    sql += ` AND sector = $${params.length}`;
  }

  if (status && status !== 'all') {
    params.push(status);
    sql += ` AND status_badge = $${params.length}`;
  }

  sql += ` ORDER BY assessment_center ASC, qualification_title ASC`;

  const rawRows = await queryDb(sql, params);
  const rows = rawRows.map((r: any) => ({
    ...r,
    accreditation_number: 'Verified',
  }));

  setCachedDirectory(cacheKey, rows);
  return rows;
}

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(request, 'publicRead', 'pub-centers');
  if (blocked) return blocked;

  try {
    const { searchParams } = new URL(request.url);
    const search = sanitizeSearchQuery(searchParams.get('search'), 120);
    const sector = sanitizeSearchQuery(searchParams.get('sector'), 120);
    const rawStatus = searchParams.get('status');
    const status = rawStatus
      ? sanitizeEnum(rawStatus, ALLOWED_STATUS, 'all', 'Status')
      : '';

    const cacheKey = `pub_centers_v3:${search}:${sector}:${status}`;
    const cached = getCachedDirectoryWithSWR<any[]>(cacheKey);

    if (cached) {
      if (cached.status === 'STALE') {
        fetchAndCacheCenters(cacheKey, search, sector, status).catch(() => {});
      }
      return timedJsonResponse(
        { success: true, count: cached.data.length, data: cached.data },
        { auth_ms: 0, db_ms: 0, cache_status: cached.status },
        { headers: { ...CACHE_HEADERS, ...rateHeaders } },
        request
      );
    }

    const dbStart = performance.now();
    const rows = await fetchAndCacheCenters(cacheKey, search, sector, status);
    const dbMs = performance.now() - dbStart;

    return timedJsonResponse(
      { success: true, count: rows.length, data: rows },
      { auth_ms: 0, db_ms: dbMs, cache_status: 'MISS' },
      { headers: { ...CACHE_HEADERS, ...rateHeaders } },
      request
    );
  } catch (error) {
    return handleApiError(error, 'Error fetching assessment centers');
  }
}
