import { NextResponse } from 'next/server';
import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import { getCachedDirectory, setCachedDirectory } from '@/lib/directory-cache';
import { ensureSectorId, invalidateAllServerCaches } from '@/lib/admin-crud-helpers';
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
    'admin-programs-get'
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

    const cacheKey = `admin_programs_v3:${search}:${page}:${limit}`;
    const cached = getCachedDirectory(cacheKey);
    if (cached) {
      return timedJsonResponse(
        cached,
        { auth_ms: 0, db_ms: 0, cache_status: 'HIT' },
        { headers: rateHeaders }
      );
    }

    let whereClause = ' WHERE (i.is_training_center = TRUE OR tp.id IS NOT NULL)';
    const filterParams: any[] = [];

    if (search) {
      filterParams.push(`%${escapeLikePattern(search)}%`);
      whereClause += ` AND (i.name ILIKE $${filterParams.length} ESCAPE '\\' OR COALESCE(tp.course_name, '') ILIKE $${filterParams.length} ESCAPE '\\' OR COALESCE(tp.program_reg_no, '') ILIKE $${filterParams.length} ESCAPE '\\' OR i.address ILIKE $${filterParams.length} ESCAPE '\\' OR COALESCE(s.name, '') ILIKE $${filterParams.length} ESCAPE '\\')`;
    }

    const dataParams = [...filterParams, limit, offset];
    const limitIdx = filterParams.length + 1;
    const offsetIdx = filterParams.length + 2;

    const dataSql = `
      SELECT 
        tp.id AS program_id,
        i.id AS institution_id,
        i.name AS institution_name,
        i.address,
        i.telephone,
        i.center_manager,
        i.latitude,
        i.longitude,
        i.congressional_district,
        i.institution_type,
        i.classification AS institution_classification,
        i.evidence_file_id AS center_evidence_file_id,
        i.evidence_name AS center_evidence_name,
        i.evidence_mime AS center_evidence_mime,
        s.name AS sector,
        tp.course_name,
        tp.duration,
        tp.program_reg_no,
        tp.date_issued,
        tp.status,
        tp.evidence_file_id,
        tp.evidence_name,
        tp.evidence_mime
      FROM institutions i
      LEFT JOIN training_programs tp ON tp.institution_id = i.id
      LEFT JOIN sectors s ON s.id = tp.sector_id
      ${whereClause}
      ORDER BY i.name ASC, tp.course_name ASC NULLS LAST
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const countSql = `
      SELECT COUNT(*)::int AS total
      FROM institutions i
      LEFT JOIN training_programs tp ON tp.institution_id = i.id
      LEFT JOIN sectors s ON s.id = tp.sector_id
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
    return handleApiError(error, 'Error fetching admin programs');
  }
}

export async function POST(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-programs-post'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const body = await parseSafeJsonBody(request);
    const institution_id = sanitizeUuid(body.institution_id, 'Institution ID', false);
    const institution_name = sanitizeString(body.institution_name, 250, 'Institution name');
    const address = sanitizeString(body.address, 400, 'Address');
    const telephone = sanitizeOptionalString(body.telephone, 64, 'Telephone');
    const center_manager = sanitizeOptionalString(body.center_manager, 160, 'Center manager');
    const congressional_district = sanitizeOptionalString(
      body.congressional_district,
      64,
      'Congressional district'
    );
    const institution_type =
      sanitizeOptionalString(body.institution_type, 64, 'Institution type') || 'Private';
    const institution_classification =
      sanitizeOptionalString(body.institution_classification, 64, 'Classification') || 'TVI';
    const latitude = sanitizeNumber(body.latitude, { min: -90, max: 90, fieldLabel: 'Latitude' });
    const longitude = sanitizeNumber(body.longitude, { min: -180, max: 180, fieldLabel: 'Longitude' });
    const course_name = sanitizeString(body.course_name, 250, 'Course name');
    const sector = sanitizeString(body.sector, 160, 'Sector');
    const duration = sanitizeOptionalString(body.duration, 120, 'Duration');
    const program_reg_no = sanitizeString(body.program_reg_no, 120, 'Program registration number');
    const date_issued = sanitizeIsoDate(body.date_issued, 'Date issued', false);
    const status = sanitizeOptionalString(body.status, 64, 'Status') || 'WTR';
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
      if (!institution_name || !address) {
        return NextResponse.json(
          { success: false, error: 'Institution name and street address are required.' },
          { status: 400, headers: rateHeaders }
        );
      }

      const instRows = await queryDb(
        `INSERT INTO institutions (
          name, address, telephone, center_manager, congressional_district,
          institution_type, classification, latitude, longitude, is_training_center,
          evidence_file_id, evidence_name, evidence_mime, evidence_uploaded_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE, $10::uuid, $11, $12, NOW())
        ON CONFLICT (name, address) DO UPDATE SET
          telephone = COALESCE(NULLIF(EXCLUDED.telephone, ''), institutions.telephone),
          center_manager = COALESCE(NULLIF(EXCLUDED.center_manager, ''), institutions.center_manager),
          congressional_district = COALESCE(NULLIF(EXCLUDED.congressional_district, ''), institutions.congressional_district),
          institution_type = COALESCE(NULLIF(EXCLUDED.institution_type, ''), institutions.institution_type),
          classification = COALESCE(NULLIF(EXCLUDED.classification, ''), institutions.classification),
          latitude = COALESCE(EXCLUDED.latitude, institutions.latitude),
          longitude = COALESCE(EXCLUDED.longitude, institutions.longitude),
          is_training_center = TRUE,
          evidence_file_id = COALESCE(EXCLUDED.evidence_file_id, institutions.evidence_file_id),
          evidence_name = COALESCE(EXCLUDED.evidence_name, institutions.evidence_name),
          evidence_mime = COALESCE(EXCLUDED.evidence_mime, institutions.evidence_mime),
          evidence_uploaded_at = NOW(),
          updated_at = NOW()
        RETURNING id`,
        [
          institution_name,
          address,
          telephone,
          center_manager,
          congressional_district,
          institution_type,
          institution_classification,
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
        `UPDATE institutions SET is_training_center = TRUE, updated_at = NOW() WHERE id = $1::uuid`,
        [targetInstId]
      );
    }

    let programId: string | null = null;
    if (course_name) {
      const sectorId = await ensureSectorId(sector);
      const regNo = program_reg_no || `REG-${Date.now().toString(36).toUpperCase()}`;

      const progRows = await queryDb(
        `INSERT INTO training_programs (
          institution_id, sector_id, course_name, duration, program_reg_no, date_issued, status,
          evidence_file_id, evidence_name, evidence_mime, evidence_uploaded_at
        ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::date, $7, $8::uuid, $9, $10, NOW())
        RETURNING id`,
        [
          targetInstId,
          sectorId,
          course_name,
          duration,
          regNo,
          date_issued,
          status,
          evidence_file_id,
          evidence_name,
          evidence_mime,
        ]
      );
      programId = progRows[0]?.id || null;
    }

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        institution_id ? 'ADD_TRAINING_PROGRAM' : 'CREATE_TRAINING_CENTER',
        institution_id ? 'training_programs' : 'institutions',
        programId || targetInstId,
        JSON.stringify({ institution_name, course_name, status, evidence_file_id }),
      ]
    );

    invalidateAllServerCaches();
    return NextResponse.json(
      {
        success: true,
        institution_id: targetInstId,
        program_id: programId,
      },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'Error creating training center/program');
  }
}

export async function PATCH(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-programs-patch'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const body = await parseSafeJsonBody(request);
    const program_id = sanitizeUuid(body.program_id, 'Program ID', false);
    const institution_id = sanitizeUuid(body.institution_id, 'Institution ID', false);

    if (!program_id && !institution_id) {
      return NextResponse.json(
        { success: false, error: 'program_id or institution_id is required' },
        { status: 400, headers: rateHeaders }
      );
    }

    const institution_name = sanitizeString(body.institution_name, 250, 'Institution name');
    const address = sanitizeString(body.address, 400, 'Address');
    const hasTelephone = body.telephone !== undefined;
    const telephone = hasTelephone ? sanitizeOptionalString(body.telephone, 64, 'Telephone') : null;
    const hasManager = body.center_manager !== undefined;
    const center_manager = hasManager
      ? sanitizeOptionalString(body.center_manager, 160, 'Center manager')
      : null;
    const hasDistrict = body.congressional_district !== undefined;
    const congressional_district = hasDistrict
      ? sanitizeOptionalString(body.congressional_district, 64, 'District')
      : null;
    const hasType = body.institution_type !== undefined;
    const institution_type = hasType
      ? sanitizeOptionalString(body.institution_type, 64, 'Institution type')
      : null;
    const hasClass = body.institution_classification !== undefined;
    const institution_classification = hasClass
      ? sanitizeOptionalString(body.institution_classification, 64, 'Classification')
      : null;
    const hasLat = body.latitude !== undefined;
    const parsedLat = hasLat
      ? sanitizeNumber(body.latitude, { min: -90, max: 90, fieldLabel: 'Latitude' })
      : null;
    const hasLng = body.longitude !== undefined;
    const parsedLng = hasLng
      ? sanitizeNumber(body.longitude, { min: -180, max: 180, fieldLabel: 'Longitude' })
      : null;

    const course_name = sanitizeString(body.course_name, 250, 'Course name');
    const sector = sanitizeString(body.sector, 160, 'Sector');
    const hasDuration = body.duration !== undefined;
    const duration = hasDuration ? sanitizeOptionalString(body.duration, 120, 'Duration') : null;
    const program_reg_no = sanitizeString(body.program_reg_no, 120, 'Registration number');
    const hasDateIssued = body.date_issued !== undefined;
    const date_issued = hasDateIssued
      ? sanitizeIsoDate(body.date_issued, 'Date issued', false)
      : null;
    const status = sanitizeString(body.status, 64, 'Status');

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

    invalidateAllServerCaches();

    if (
      institution_id &&
      !program_id &&
      (body.institution_name !== undefined ||
        body.address !== undefined ||
        hasTelephone ||
        hasManager ||
        hasDistrict ||
        hasType ||
        hasClass ||
        hasLat ||
        hasLng ||
        hasEvidenceUpdate)
    ) {
      await queryDb(
        `UPDATE institutions SET
          name = COALESCE(NULLIF($1, ''), name),
          address = COALESCE(NULLIF($2, ''), address),
          telephone = CASE WHEN $3::boolean THEN $4 ELSE telephone END,
          center_manager = CASE WHEN $5::boolean THEN $6 ELSE center_manager END,
          congressional_district = CASE WHEN $7::boolean THEN $8 ELSE congressional_district END,
          institution_type = CASE WHEN $9::boolean THEN $10 ELSE institution_type END,
          classification = CASE WHEN $11::boolean THEN $12 ELSE classification END,
          latitude = CASE WHEN $13::boolean THEN $14::numeric ELSE latitude END,
          longitude = CASE WHEN $15::boolean THEN $16::numeric ELSE longitude END,
          evidence_file_id = CASE WHEN $17::boolean THEN $18::uuid ELSE evidence_file_id END,
          evidence_name = CASE WHEN $17::boolean THEN $19 ELSE evidence_name END,
          evidence_mime = CASE WHEN $17::boolean THEN $20 ELSE evidence_mime END,
          evidence_uploaded_at = CASE WHEN $17::boolean AND $18 IS NOT NULL THEN NOW() ELSE evidence_uploaded_at END,
          updated_at = NOW()
        WHERE id = $21::uuid`,
        [
          institution_name,
          address,
          hasTelephone,
          telephone,
          hasManager,
          center_manager,
          hasDistrict,
          congressional_district,
          hasType,
          institution_type,
          hasClass,
          institution_classification,
          hasLat,
          parsedLat,
          hasLng,
          parsedLng,
          hasEvidenceUpdate,
          evidence_file_id,
          evidence_name,
          evidence_mime,
          institution_id,
        ]
      );
    }

    if (program_id) {
      let newSectorId: string | null = null;
      if (sector) {
        newSectorId = await ensureSectorId(sector);
      }

      await queryDb(
        `UPDATE training_programs SET
          sector_id = COALESCE($1::uuid, sector_id),
          course_name = COALESCE(NULLIF($2, ''), course_name),
          duration = CASE WHEN $3::boolean THEN $4 ELSE duration END,
          program_reg_no = COALESCE(NULLIF($5, ''), program_reg_no),
          date_issued = CASE WHEN $6::boolean THEN $7::date ELSE date_issued END,
          status = COALESCE(NULLIF($8, ''), status),
          evidence_file_id = CASE WHEN $9::boolean THEN $10::uuid ELSE evidence_file_id END,
          evidence_name = CASE WHEN $9::boolean THEN $11 ELSE evidence_name END,
          evidence_mime = CASE WHEN $9::boolean THEN $12 ELSE evidence_mime END,
          evidence_uploaded_at = CASE WHEN $9::boolean AND $10 IS NOT NULL THEN NOW() ELSE evidence_uploaded_at END
        WHERE id = $13::uuid`,
        [
          newSectorId,
          course_name,
          hasDuration,
          duration,
          program_reg_no,
          hasDateIssued,
          date_issued,
          status,
          hasEvidenceUpdate,
          evidence_file_id,
          evidence_name,
          evidence_mime,
          program_id,
        ]
      );
    }

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        program_id ? 'UPDATE_TRAINING_PROGRAM' : 'UPDATE_TRAINING_CENTER',
        program_id ? 'training_programs' : 'institutions',
        program_id || institution_id,
        JSON.stringify({
          institution_id,
          program_id,
          institution_name: institution_name || undefined,
          course_name: course_name || undefined,
          status: status || undefined,
        }),
      ]
    );

    invalidateAllServerCaches();
    return NextResponse.json(
      { success: true, message: 'Updated successfully' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'Error updating training center/program');
  }
}

export async function DELETE(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-programs-delete'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const programId = sanitizeUuid(searchParams.get('program_id'), 'Program ID', false);
    const institutionId = sanitizeUuid(
      searchParams.get('institution_id'),
      'Institution ID',
      false
    );

    if (!programId && !institutionId) {
      return NextResponse.json(
        { success: false, error: 'program_id or institution_id is required' },
        { status: 400, headers: rateHeaders }
      );
    }

    invalidateAllServerCaches();

    if (programId) {
      await queryDb(`DELETE FROM training_programs WHERE id = $1::uuid`, [programId]);
      await queryDb(
        `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id)
         VALUES ($1, $2, $3, $4)`,
        [actor, 'DELETE_TRAINING_PROGRAM', 'training_programs', programId]
      );
    } else if (institutionId) {
      await queryDb(`DELETE FROM training_programs WHERE institution_id = $1::uuid`, [
        institutionId,
      ]);

      const checkDual = await queryDb(
        `SELECT is_assessment_center,
                EXISTS (SELECT 1 FROM assessment_center_accreditations WHERE institution_id = $1::uuid) AS has_accreds
         FROM institutions WHERE id = $1::uuid`,
        [institutionId]
      );

      if (checkDual[0]?.is_assessment_center || checkDual[0]?.has_accreds) {
        await queryDb(
          `UPDATE institutions SET is_training_center = FALSE, updated_at = NOW() WHERE id = $1::uuid`,
          [institutionId]
        );
      } else {
        await queryDb(`DELETE FROM institutions WHERE id = $1::uuid`, [institutionId]);
      }

      await queryDb(
        `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id)
         VALUES ($1, $2, $3, $4)`,
        [actor, 'DELETE_TRAINING_CENTER', 'institutions', institutionId]
      );
    }

    invalidateAllServerCaches();
    return NextResponse.json({ success: true }, { headers: rateHeaders });
  } catch (error) {
    return handleApiError(error, 'Error deleting training center/program');
  }
}
