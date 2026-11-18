import { NextResponse } from 'next/server';
import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import { getCachedDirectory, setCachedDirectory } from '@/lib/directory-cache';
import {
  ensureSectorId,
  ensureQualificationId,
  invalidateAllServerCaches,
} from '@/lib/admin-crud-helpers';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import {
  parseSafeJsonBody,
  sanitizeSearchQuery,
  sanitizePagination,
  sanitizeString,
  sanitizeOptionalString,
  sanitizeUuid,
  sanitizeIsoDate,
  sanitizeNumber,
  escapeLikePattern,
  handleApiError,
} from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-centers-get'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const search = sanitizeSearchQuery(searchParams.get('search'), 120);
    const { page, limit, offset } = sanitizePagination(searchParams, {
      defaultLimit: 1000,
      maxLimit: 2000,
    });

    const cacheKey = `admin_centers_v3:${search}:${page}:${limit}`;
    const cached = getCachedDirectory(cacheKey);
    if (cached) {
      return timedJsonResponse(
        cached,
        { auth_ms: 0, db_ms: 0, cache_status: 'HIT' },
        { headers: rateHeaders }
      );
    }

    let whereClause = ' WHERE (i.is_assessment_center = TRUE OR aca.id IS NOT NULL)';
    const filterParams: any[] = [];

    if (search) {
      filterParams.push(`%${escapeLikePattern(search)}%`);
      whereClause += ` AND (i.name ILIKE $${filterParams.length} ESCAPE '\\' OR COALESCE(q.title, '') ILIKE $${filterParams.length} ESCAPE '\\' OR COALESCE(aca.accreditation_number, '') ILIKE $${filterParams.length} ESCAPE '\\' OR i.address ILIKE $${filterParams.length} ESCAPE '\\')`;
    }

    const dataParams = [...filterParams, limit, offset];
    const limitIdx = filterParams.length + 1;
    const offsetIdx = filterParams.length + 2;

    const dataSql = `
      SELECT 
        aca.id AS accreditation_id,
        i.id AS institution_id,
        i.name AS assessment_center,
        i.address,
        i.latitude,
        i.longitude,
        i.center_manager,
        i.telephone,
        i.evidence_file_id AS center_evidence_file_id,
        i.evidence_name AS center_evidence_name,
        i.evidence_mime AS center_evidence_mime,
        s.name AS sector,
        q.title AS qualification_title,
        aca.accreditation_number,
        aca.date_accredited,
        aca.valid_until,
        aca.evidence_file_id,
        aca.evidence_name,
        aca.evidence_mime,
        aca.renewal_notes,
        CASE
          WHEN aca.id IS NULL THEN 'Active'
          WHEN aca.valid_until < CURRENT_DATE THEN 'Expired'
          WHEN aca.valid_until <= (CURRENT_DATE + INTERVAL '60 days') THEN 'Expiring Soon'
          ELSE 'Active'
        END AS status_badge
      FROM institutions i
      LEFT JOIN assessment_center_accreditations aca ON aca.institution_id = i.id
      LEFT JOIN qualifications q ON q.id = aca.qualification_id
      LEFT JOIN sectors s ON s.id = q.sector_id
      ${whereClause}
      ORDER BY i.name ASC, aca.valid_until ASC NULLS LAST
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const countSql = `
      SELECT COUNT(*)::int AS total
      FROM institutions i
      LEFT JOIN assessment_center_accreditations aca ON aca.institution_id = i.id
      LEFT JOIN qualifications q ON q.id = aca.qualification_id
      LEFT JOIN sectors s ON s.id = q.sector_id
      ${whereClause}
    `;

    const dbStart = performance.now();
    const [rows, countRows] = await Promise.all([
      queryDb(dataSql, dataParams),
      queryDb(countSql, filterParams),
    ]);
    const dbMs = performance.now() - dbStart;

    const total = countRows[0]?.total || rows.length;
    const payload = {
      success: true,
      count: rows.length,
      total,
      page,
      limit,
      data: rows,
    };
    setCachedDirectory(cacheKey, payload);

    return timedJsonResponse(
      payload,
      { auth_ms: 0, db_ms: dbMs, cache_status: 'MISS' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'Error fetching admin centers');
  }
}

export async function POST(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-centers-post'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const body = await parseSafeJsonBody(request);
    const institution_id = sanitizeUuid(body.institution_id, 'Institution ID', false);
    const assessment_center = sanitizeString(body.assessment_center, 250, 'Center name');
    const address = sanitizeString(body.address, 400, 'Address');
    const center_manager = sanitizeOptionalString(body.center_manager, 160, 'Center manager');
    const telephone = sanitizeOptionalString(body.telephone, 64, 'Telephone');
    const latitude = sanitizeNumber(body.latitude, { min: -90, max: 90, fieldLabel: 'Latitude' });
    const longitude = sanitizeNumber(body.longitude, { min: -180, max: 180, fieldLabel: 'Longitude' });
    const qualification_title = sanitizeString(body.qualification_title, 250, 'Qualification title');
    const sector = sanitizeString(body.sector, 160, 'Sector');
    const accreditation_number = sanitizeString(body.accreditation_number, 120, 'Accreditation number');
    const date_accredited = sanitizeIsoDate(body.date_accredited, 'Date Accredited', false);
    const valid_until = sanitizeIsoDate(body.valid_until, 'Valid Until date', false);
    const evidence_file_id = sanitizeUuid(body.evidence_file_id, 'Evidence ID', false);
    const evidence_name = sanitizeOptionalString(body.evidence_name, 180, 'Evidence name');
    const evidence_mime = sanitizeOptionalString(body.evidence_mime, 100, 'Evidence MIME');

    if (!evidence_file_id) {
      return NextResponse.json(
        {
          success: false,
          error: 'Certification evidence upload is required to verify new records.',
        },
        { status: 400, headers: rateHeaders }
      );
    }

    invalidateAllServerCaches();

    let targetInstId = institution_id;

    if (!targetInstId) {
      if (!assessment_center || !address) {
        return NextResponse.json(
          { success: false, error: 'Center name and street address are required.' },
          { status: 400, headers: rateHeaders }
        );
      }

      const instRows = await queryDb(
        `INSERT INTO institutions (
          name, address, center_manager, telephone, latitude, longitude,
          is_assessment_center, evidence_file_id, evidence_name, evidence_mime, evidence_uploaded_at
        ) VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7::uuid, $8, $9, NOW())
        ON CONFLICT (name, address) DO UPDATE SET
          center_manager = COALESCE(NULLIF(EXCLUDED.center_manager, ''), institutions.center_manager),
          telephone = COALESCE(NULLIF(EXCLUDED.telephone, ''), institutions.telephone),
          latitude = COALESCE(EXCLUDED.latitude, institutions.latitude),
          longitude = COALESCE(EXCLUDED.longitude, institutions.longitude),
          is_assessment_center = TRUE,
          evidence_file_id = COALESCE(EXCLUDED.evidence_file_id, institutions.evidence_file_id),
          evidence_name = COALESCE(EXCLUDED.evidence_name, institutions.evidence_name),
          evidence_mime = COALESCE(EXCLUDED.evidence_mime, institutions.evidence_mime),
          evidence_uploaded_at = NOW(),
          updated_at = NOW()
        RETURNING id`,
        [
          assessment_center,
          address,
          center_manager,
          telephone,
          latitude,
          longitude,
          evidence_file_id,
          evidence_name,
          evidence_mime,
        ]
      );
      targetInstId = instRows[0]?.id || null;
    } else {
      await queryDb(
        `UPDATE institutions SET is_assessment_center = TRUE, updated_at = NOW() WHERE id = $1::uuid`,
        [targetInstId]
      );
    }

    let accreditationId: string | null = null;
    if (qualification_title) {
      if (!accreditation_number || !valid_until) {
        return NextResponse.json(
          {
            success: false,
            error: 'Accreditation number and Valid Until date are required for a qualification.',
          },
          { status: 400, headers: rateHeaders }
        );
      }

      const sectorId = await ensureSectorId(sector);
      const qualId = await ensureQualificationId(sectorId, qualification_title);
      const accreditedDate = date_accredited || new Date().toISOString().slice(0, 10);

      const accredRows = await queryDb(
        `INSERT INTO assessment_center_accreditations (
          institution_id, qualification_id, accreditation_number, date_accredited, valid_until,
          evidence_file_id, evidence_name, evidence_mime, evidence_uploaded_at
        ) VALUES ($1::uuid, $2::uuid, $3, $4::date, $5::date, $6::uuid, $7, $8, NOW())
        RETURNING id`,
        [
          targetInstId,
          qualId,
          accreditation_number,
          accreditedDate,
          valid_until,
          evidence_file_id,
          evidence_name,
          evidence_mime,
        ]
      );
      accreditationId = accredRows[0]?.id || null;
    }

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        institution_id ? 'ADD_CENTER_QUALIFICATION' : 'CREATE_ASSESSMENT_CENTER',
        institution_id ? 'assessment_center_accreditations' : 'institutions',
        accreditationId || targetInstId,
        JSON.stringify({
          assessment_center,
          qualification_title,
          accreditation_number,
          evidence_file_id,
        }),
      ]
    );

    invalidateAllServerCaches();
    return NextResponse.json(
      {
        success: true,
        institution_id: targetInstId,
        accreditation_id: accreditationId,
      },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(
      error,
      'Error creating center/qualification',
      'Accreditation number or center record already exists.'
    );
  }
}

export async function PATCH(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-centers-patch'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const body = await parseSafeJsonBody(request);
    const accreditation_id = sanitizeUuid(body.accreditation_id, 'Accreditation ID', false);
    const institution_id = sanitizeUuid(body.institution_id, 'Institution ID', false);

    if (!accreditation_id && !institution_id) {
      return NextResponse.json(
        { success: false, error: 'Accreditation ID or Institution ID required' },
        { status: 400, headers: rateHeaders }
      );
    }

    const assessment_center =
      body.assessment_center !== undefined
        ? sanitizeString(body.assessment_center, 250, 'Center name')
        : '';
    const address =
      body.address !== undefined ? sanitizeString(body.address, 400, 'Address') : '';
    const hasLat = body.latitude !== undefined;
    const parsedLat = hasLat
      ? sanitizeNumber(body.latitude, { min: -90, max: 90, fieldLabel: 'Latitude' })
      : null;
    const hasLng = body.longitude !== undefined;
    const parsedLng = hasLng
      ? sanitizeNumber(body.longitude, { min: -180, max: 180, fieldLabel: 'Longitude' })
      : null;
    const hasManager = body.center_manager !== undefined;
    const center_manager = hasManager
      ? sanitizeOptionalString(body.center_manager, 160, 'Center manager')
      : null;
    const hasTelephone = body.telephone !== undefined;
    const telephone = hasTelephone
      ? sanitizeOptionalString(body.telephone, 64, 'Telephone')
      : null;
    const qualification_title = sanitizeString(body.qualification_title, 250, 'Qualification title');
    const sector = sanitizeString(body.sector, 160, 'Sector');
    const accreditation_number = sanitizeString(body.accreditation_number, 120, 'Accreditation number');
    const date_accredited = sanitizeIsoDate(body.date_accredited, 'Date Accredited', false);
    const valid_until = sanitizeIsoDate(body.valid_until, 'Valid Until date', false);
    const hasEvidenceUpdate = body.evidence_file_id !== undefined;
    const evidence_file_id = hasEvidenceUpdate
      ? sanitizeUuid(body.evidence_file_id, 'Evidence ID', false)
      : null;
    const evidence_name = hasEvidenceUpdate
      ? sanitizeOptionalString(body.evidence_name, 180, 'Evidence name')
      : null;
    const evidence_mime = hasEvidenceUpdate
      ? sanitizeOptionalString(body.evidence_mime, 100, 'Evidence MIME')
      : null;
    const hasRenewalNotes = body.renewal_notes !== undefined;
    const renewal_notes = hasRenewalNotes
      ? sanitizeOptionalString(body.renewal_notes, 500, 'Renewal notes')
      : null;

    invalidateAllServerCaches();

    if (
      institution_id &&
      !accreditation_id &&
      (body.assessment_center !== undefined ||
        body.address !== undefined ||
        hasLat ||
        hasLng ||
        hasManager ||
        hasTelephone ||
        hasEvidenceUpdate)
    ) {
      await queryDb(
        `UPDATE institutions SET
          name = COALESCE(NULLIF($1, ''), name),
          address = COALESCE(NULLIF($2, ''), address),
          latitude = CASE WHEN $3::boolean THEN $4::numeric ELSE latitude END,
          longitude = CASE WHEN $5::boolean THEN $6::numeric ELSE longitude END,
          center_manager = CASE WHEN $7::boolean THEN $8 ELSE center_manager END,
          telephone = CASE WHEN $9::boolean THEN $10 ELSE telephone END,
          evidence_file_id = CASE WHEN $11::boolean THEN $12::uuid ELSE evidence_file_id END,
          evidence_name = CASE WHEN $11::boolean THEN $13 ELSE evidence_name END,
          evidence_mime = CASE WHEN $11::boolean THEN $14 ELSE evidence_mime END,
          evidence_uploaded_at = CASE WHEN $11::boolean AND $12 IS NOT NULL THEN NOW() ELSE evidence_uploaded_at END,
          updated_at = NOW()
        WHERE id = $15::uuid`,
        [
          assessment_center,
          address,
          hasLat,
          parsedLat,
          hasLng,
          parsedLng,
          hasManager,
          center_manager,
          hasTelephone,
          telephone,
          hasEvidenceUpdate,
          evidence_file_id,
          evidence_name,
          evidence_mime,
          institution_id,
        ]
      );
    }

    if (accreditation_id) {
      let newQualId: string | null = null;
      if (qualification_title) {
        const sectorId = await ensureSectorId(sector);
        newQualId = await ensureQualificationId(sectorId, qualification_title);
      }

      await queryDb(
        `UPDATE assessment_center_accreditations SET
          qualification_id = COALESCE($1::uuid, qualification_id),
          accreditation_number = COALESCE(NULLIF($2, ''), accreditation_number),
          date_accredited = COALESCE($3::date, date_accredited),
          valid_until = COALESCE($4::date, valid_until),
          evidence_file_id = CASE WHEN $5::boolean THEN $6::uuid ELSE evidence_file_id END,
          evidence_name = CASE WHEN $5::boolean THEN $7 ELSE evidence_name END,
          evidence_mime = CASE WHEN $5::boolean THEN $8 ELSE evidence_mime END,
          evidence_uploaded_at = CASE WHEN $5::boolean AND $6 IS NOT NULL THEN NOW() ELSE evidence_uploaded_at END,
          renewal_notes = CASE WHEN $9::boolean THEN $10 ELSE renewal_notes END
        WHERE id = $11::uuid`,
        [
          newQualId,
          accreditation_number,
          date_accredited,
          valid_until,
          hasEvidenceUpdate,
          evidence_file_id,
          evidence_name,
          evidence_mime,
          hasRenewalNotes,
          renewal_notes,
          accreditation_id,
        ]
      );
    }

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        'UPDATE_CENTER_RECORD',
        accreditation_id ? 'assessment_center_accreditations' : 'institutions',
        accreditation_id || institution_id,
        JSON.stringify({
          institution_id,
          accreditation_id,
          assessment_center: assessment_center || undefined,
          accreditation_number: accreditation_number || undefined,
          valid_until: valid_until || undefined,
        }),
      ]
    );

    invalidateAllServerCaches();
    return NextResponse.json(
      { success: true, message: 'Updated successfully' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(
      error,
      'Error updating center',
      'Duplicate accreditation number or center name/address.'
    );
  }
}

export async function DELETE(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-centers-delete'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const accreditationId = sanitizeUuid(
      searchParams.get('accreditation_id'),
      'Accreditation ID',
      false
    );
    const institutionId = sanitizeUuid(
      searchParams.get('institution_id'),
      'Institution ID',
      false
    );

    if (!accreditationId && !institutionId) {
      return NextResponse.json(
        { success: false, error: 'accreditation_id or institution_id is required' },
        { status: 400, headers: rateHeaders }
      );
    }

    invalidateAllServerCaches();

    if (accreditationId) {
      await queryDb(`DELETE FROM assessment_center_accreditations WHERE id = $1::uuid`, [
        accreditationId,
      ]);
      await queryDb(
        `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id)
         VALUES ($1, $2, $3, $4)`,
        [
          actor,
          'DELETE_CENTER_QUALIFICATION',
          'assessment_center_accreditations',
          accreditationId,
        ]
      );
    } else if (institutionId) {
      await queryDb(
        `DELETE FROM assessment_center_accreditations WHERE institution_id = $1::uuid`,
        [institutionId]
      );

      const checkDual = await queryDb(
        `SELECT is_training_center,
                EXISTS (SELECT 1 FROM training_programs WHERE institution_id = $1::uuid) AS has_programs
         FROM institutions WHERE id = $1::uuid`,
        [institutionId]
      );

      if (checkDual[0]?.is_training_center || checkDual[0]?.has_programs) {
        await queryDb(
          `UPDATE institutions SET is_assessment_center = FALSE, updated_at = NOW() WHERE id = $1::uuid`,
          [institutionId]
        );
      } else {
        await queryDb(`DELETE FROM institutions WHERE id = $1::uuid`, [institutionId]);
      }

      await queryDb(
        `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id)
         VALUES ($1, $2, $3, $4)`,
        [actor, 'DELETE_ASSESSMENT_CENTER', 'institutions', institutionId]
      );
    }

    invalidateAllServerCaches();
    return NextResponse.json({ success: true }, { headers: rateHeaders });
  } catch (error) {
    return handleApiError(error, 'Error deleting center/qualification');
  }
}
