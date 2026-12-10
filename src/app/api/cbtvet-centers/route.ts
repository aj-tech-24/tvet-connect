import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import {
  getCachedDirectory,
  setCachedDirectory,
  invalidateDirectoryCache,
} from '@/lib/directory-cache';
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

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'publicRead',
    'pub-cbtvet-centers'
  );
  if (blocked) return blocked;

  try {
    const { searchParams } = new URL(request.url);
    const search = sanitizeSearchQuery(searchParams.get('search'), 120);
    const municipality = sanitizeSearchQuery(searchParams.get('municipality'), 80);
    const category = sanitizeSearchQuery(searchParams.get('category'), 80);
    const isFresh =
      searchParams.get('fresh') === 'true' ||
      request.headers.get('cache-control') === 'no-cache';

    if (isFresh) {
      invalidateDirectoryCache();
    }

    const cacheKey = `pub_cbtvet_v1:${search}:${municipality}:${category}`;
    const cached = isFresh ? null : getCachedDirectory(cacheKey);
    if (cached) {
      return timedJsonResponse(
        cached,
        { auth_ms: 0, db_ms: 0, cache_status: 'HIT' },
        { headers: { ...CACHE_HEADERS, ...rateHeaders } },
        request
      );
    }

    const conditions: string[] = [];
    const params: string[] = [];

    if (search) {
      params.push(`%${escapeLikePattern(search)}%`);
      const idx = params.length;
      conditions.push(
        `(name ILIKE $${idx} ESCAPE '\\' OR address ILIKE $${idx} ESCAPE '\\' OR COALESCE(focal_person, '') ILIKE $${idx} ESCAPE '\\' OR COALESCE(municipality, '') ILIKE $${idx} ESCAPE '\\')`
      );
    }

    if (municipality && municipality !== 'all') {
      params.push(municipality);
      conditions.push(`LOWER(COALESCE(municipality, '')) = LOWER($${params.length})`);
    }

    if (category && category !== 'all') {
      params.push(category);
      conditions.push(`LOWER(COALESCE(category, '')) = LOWER($${params.length})`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const dbStart = performance.now();
    const rows = await queryDb(
      `SELECT
         id,
         name,
         category,
         municipality,
         address,
         contact_number,
         focal_person,
         maps_url,
         latitude,
         longitude,
         updated_at
       FROM cbtvet_centers
       ${whereClause}
       ORDER BY name ASC`,
      params
    );
    const dbMs = performance.now() - dbStart;

    const payload = {
      success: true,
      data: rows,
    };

    setCachedDirectory(cacheKey, payload);

    return timedJsonResponse(
      payload,
      { auth_ms: 0, db_ms: dbMs, cache_status: 'MISS' },
      { headers: { ...CACHE_HEADERS, ...rateHeaders } },
      request
    );
  } catch (error) {
    return handleApiError(error, 'Error fetching CBTVET centers');
  }
}
