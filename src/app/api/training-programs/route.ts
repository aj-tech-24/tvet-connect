import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import { getCachedDirectoryWithSWR, setCachedDirectory } from '@/lib/directory-cache';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import {
  sanitizeSearchQuery,
  escapeLikePattern,
  handleApiError,
} from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=60, s-maxage=600, stale-while-revalidate=86400',
};

async function fetchAndCachePrograms(
  cacheKey: string,
  search: string,
  sector: string,
  district: string,
  status: string
) {
  let sql = `
    SELECT
      tp.id AS program_id,
      i.id AS institution_id,
      i.region,
      i.province,
      i.congressional_district,
      i.name AS institution_name,
      i.institution_type,
      i.classification AS institution_classification,
      i.address,
      i.longitude,
      i.latitude,
      i.center_manager,
      i.telephone,
      s.name AS sector,
      tp.course_name,
      tp.duration,
      tp.date_issued,
      tp.status
    FROM training_programs tp
    JOIN institutions i ON i.id = tp.institution_id
    JOIN sectors s ON s.id = tp.sector_id
    WHERE 1=1
  `;
  const params: any[] = [];

  if (search) {
    params.push(`%${escapeLikePattern(search)}%`);
    sql += ` AND (i.name ILIKE $${params.length} ESCAPE '\\' OR tp.course_name ILIKE $${params.length} ESCAPE '\\' OR i.address ILIKE $${params.length} ESCAPE '\\')`;
  }

  if (sector && sector !== 'all') {
    params.push(sector);
    sql += ` AND s.name = $${params.length}`;
  }

  if (district && district !== 'all') {
    params.push(district);
    sql += ` AND i.congressional_district = $${params.length}`;
  }

  if (status && status !== 'all') {
    params.push(status);
    sql += ` AND tp.status = $${params.length}`;
  }

  sql += ` ORDER BY i.name ASC, tp.course_name ASC`;

  const rawRows = await queryDb(sql, params);
  const rows = rawRows.map((r: any) => ({
    ...r,
    program_reg_no: 'Verified',
  }));

  setCachedDirectory(cacheKey, rows);
  return rows;
}

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(request, 'publicRead', 'pub-programs');
  if (blocked) return blocked;

  try {
    const { searchParams } = new URL(request.url);
    const search = sanitizeSearchQuery(searchParams.get('search'), 120);
    const sector = sanitizeSearchQuery(searchParams.get('sector'), 120);
    const district = sanitizeSearchQuery(searchParams.get('district'), 64);
    const status = sanitizeSearchQuery(searchParams.get('status'), 64);

    const cacheKey = `pub_programs_v4:${search}:${sector}:${district}:${status}`;
    const cached = getCachedDirectoryWithSWR<any[]>(cacheKey);

    if (cached) {
      if (cached.status === 'STALE') {
        fetchAndCachePrograms(cacheKey, search, sector, district, status).catch(() => {});
      }
      return timedJsonResponse(
        { success: true, count: cached.data.length, data: cached.data },
        { auth_ms: 0, db_ms: 0, cache_status: cached.status },
        { headers: { ...CACHE_HEADERS, ...rateHeaders } },
        request
      );
    }

    const dbStart = performance.now();
    const rows = await fetchAndCachePrograms(cacheKey, search, sector, district, status);
    const dbMs = performance.now() - dbStart;

    return timedJsonResponse(
      { success: true, count: rows.length, data: rows },
      { auth_ms: 0, db_ms: dbMs, cache_status: 'MISS' },
      { headers: { ...CACHE_HEADERS, ...rateHeaders } },
      request
    );
  } catch (error) {
    return handleApiError(error, 'Error fetching training programs');
  }
}
