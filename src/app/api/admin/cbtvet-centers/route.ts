import { NextResponse } from 'next/server';
import { getDbPool, queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import {
  getCachedDirectory,
  setCachedDirectory,
  invalidateDirectoryCache,
} from '@/lib/directory-cache';
import { canonicalizeDavSurMunicipality } from '@/lib/beneficiaries-utils';
import { extractExactCoordsFromAddressOrUrl } from '@/lib/plus-code';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import {
  parseSafeJsonBody,
  sanitizeSearchQuery,
  sanitizeString,
  sanitizeOptionalString,
  sanitizeUuid,
  escapeLikePattern,
  handleApiError,
} from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

function normalizeMapsUrl(raw: unknown): string | null {
  const val = sanitizeOptionalString(raw, 500);
  if (!val) return null;
  if (/^https?:\/\//i.test(val)) return val;
  return null;
}

function parseOptionalCoord(raw: unknown, min: number, max: number): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Number(num.toFixed(7));
}

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-cbtvet-get'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const search = sanitizeSearchQuery(searchParams.get('search'), 120);

    const cacheKey = `admin_cbtvet_v1:${search}`;
    const cached = getCachedDirectory(cacheKey);
    if (cached) {
      return timedJsonResponse(
        cached,
        { auth_ms: 0, db_ms: 0, cache_status: 'HIT' },
        { headers: rateHeaders }
      );
    }

    const params: string[] = [];
    let whereClause = '';
    if (search) {
      params.push(`%${escapeLikePattern(search)}%`);
      whereClause = `WHERE (name ILIKE $1 ESCAPE '\\' OR address ILIKE $1 ESCAPE '\\' OR COALESCE(focal_person, '') ILIKE $1 ESCAPE '\\' OR COALESCE(municipality, '') ILIKE $1 ESCAPE '\\')`;
    }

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
         updated_by,
         created_at,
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
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'Error loading CBTVET centers registry');
  }
}

export async function POST(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-cbtvet-post'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  const pool = getDbPool();
  const client = await pool.connect();

  try {
    const body = await parseSafeJsonBody(request, 64 * 1024);
    const name = sanitizeString(body.name, 200, 'CBTVET Center Name');
    const category = sanitizeString(body.category || 'Municipality', 80, 'Category');
    const address = sanitizeString(body.address, 400, 'Address');
    const rawMuni = sanitizeOptionalString(body.municipality, 120);
    const municipality = rawMuni ? canonicalizeDavSurMunicipality(rawMuni) : null;
    const contactNumber = sanitizeOptionalString(body.contact_number, 64);
    const focalPerson = sanitizeOptionalString(body.focal_person, 160);
    const mapsUrl = normalizeMapsUrl(body.maps_url);
    const explicitLat = parseOptionalCoord(body.latitude, 4, 21.5);
    const explicitLng = parseOptionalCoord(body.longitude, 116, 127.5);
    const decoded =
      explicitLat === null || explicitLng === null
        ? extractExactCoordsFromAddressOrUrl(address, municipality, mapsUrl)
        : null;
    const latitude = explicitLat ?? decoded?.latitude ?? null;
    const longitude = explicitLng ?? decoded?.longitude ?? null;

    await client.query('BEGIN');
    const res = await client.query(
      `INSERT INTO cbtvet_centers (
         name, category, municipality, address, contact_number, focal_person, maps_url, latitude, longitude, updated_by, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
       RETURNING *`,
      [
        name,
        category,
        municipality,
        address,
        contactNumber,
        focalPerson,
        mapsUrl,
        latitude,
        longitude,
        actor,
      ]
    );

    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        'CREATE_CBTVET_CENTER',
        'cbtvet_centers',
        res.rows[0].id,
        JSON.stringify({ name, category, municipality }),
      ]
    );

    await client.query('COMMIT');
    invalidateDirectoryCache();

    return NextResponse.json(
      { success: true, data: res.rows[0] },
      { status: 201, headers: rateHeaders }
    );
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return handleApiError(error, 'Failed to create CBTVET center');
  } finally {
    client.release();
  }
}

export async function PATCH(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-cbtvet-patch'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  const pool = getDbPool();
  const client = await pool.connect();

  try {
    const body = await parseSafeJsonBody(request, 64 * 1024);
    const id = sanitizeUuid(body.id, 'CBTVET Center ID');
    const name = sanitizeString(body.name, 200, 'CBTVET Center Name');
    const category = sanitizeString(body.category || 'Municipality', 80, 'Category');
    const address = sanitizeString(body.address, 400, 'Address');
    const rawMuni = sanitizeOptionalString(body.municipality, 120);
    const municipality = rawMuni ? canonicalizeDavSurMunicipality(rawMuni) : null;
    const contactNumber = sanitizeOptionalString(body.contact_number, 64);
    const focalPerson = sanitizeOptionalString(body.focal_person, 160);
    const mapsUrl = normalizeMapsUrl(body.maps_url);
    const explicitLat = parseOptionalCoord(body.latitude, 4, 21.5);
    const explicitLng = parseOptionalCoord(body.longitude, 116, 127.5);
    const decoded =
      explicitLat === null || explicitLng === null
        ? extractExactCoordsFromAddressOrUrl(address, municipality, mapsUrl)
        : null;
    const latitude = explicitLat ?? decoded?.latitude ?? null;
    const longitude = explicitLng ?? decoded?.longitude ?? null;

    await client.query('BEGIN');
    const res = await client.query(
      `UPDATE cbtvet_centers
       SET
         name = $2,
         category = $3,
         municipality = $4,
         address = $5,
         contact_number = $6,
         focal_person = $7,
         maps_url = $8,
         latitude = $9,
         longitude = $10,
         updated_by = $11,
         updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        name,
        category,
        municipality,
        address,
        contactNumber,
        focalPerson,
        mapsUrl,
        latitude,
        longitude,
        actor,
      ]
    );

    if (res.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { success: false, error: 'CBTVET center not found.' },
        { status: 404, headers: rateHeaders }
      );
    }

    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        'UPDATE_CBTVET_CENTER',
        'cbtvet_centers',
        id,
        JSON.stringify({ name, category, municipality }),
      ]
    );

    await client.query('COMMIT');
    invalidateDirectoryCache();

    return NextResponse.json(
      { success: true, data: res.rows[0] },
      { headers: rateHeaders }
    );
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return handleApiError(error, 'Failed to update CBTVET center');
  } finally {
    client.release();
  }
}

export async function DELETE(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-cbtvet-delete'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  const pool = getDbPool();
  const client = await pool.connect();

  try {
    const { searchParams } = new URL(request.url);
    let rawId = searchParams.get('id');
    if (!rawId) {
      const body = await parseSafeJsonBody<{ id?: string }>(request, 16 * 1024).catch(
        () => ({} as { id?: string })
      );
      rawId = body.id ?? null;
    }
    const id = sanitizeUuid(rawId, 'CBTVET Center ID');

    await client.query('BEGIN');
    const res = await client.query(
      `DELETE FROM cbtvet_centers WHERE id = $1 RETURNING id, name`,
      [id]
    );

    if (res.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { success: false, error: 'CBTVET center not found.' },
        { status: 404, headers: rateHeaders }
      );
    }

    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        'DELETE_CBTVET_CENTER',
        'cbtvet_centers',
        id,
        JSON.stringify({ name: res.rows[0].name }),
      ]
    );

    await client.query('COMMIT');
    invalidateDirectoryCache();

    return NextResponse.json({ success: true }, { headers: rateHeaders });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return handleApiError(error, 'Failed to delete CBTVET center');
  } finally {
    client.release();
  }
}
