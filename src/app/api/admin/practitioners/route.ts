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
  sanitizeEnum,
  escapeLikePattern,
  handleApiError,
} from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

const ALLOWED_SEX = ['Male', 'Female', 'Other'] as const;

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-practitioners-get'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const mode = sanitizeSearchQuery(searchParams.get('mode'), 32);

    if (mode === 'institutions') {
      const cacheKey = 'admin_institution_suggestions_v1';
      const cached = getCachedDirectory(cacheKey);
      if (cached) {
        return timedJsonResponse(
          cached,
          { auth_ms: 0, db_ms: 0, cache_status: 'HIT' },
          { headers: rateHeaders }
        );
      }

      const dbStart = performance.now();
      const rows = await queryDb(`
        SELECT DISTINCT ON (LOWER(TRIM(i.name)))
          i.id,
          TRIM(i.name) AS name,
          i.address,
          (i.is_assessment_center = TRUE OR EXISTS (
            SELECT 1 FROM assessment_center_accreditations aca WHERE aca.institution_id = i.id
          )) AS is_assessment_center,
          (i.is_training_center = TRUE OR EXISTS (
            SELECT 1 FROM training_programs tp WHERE tp.institution_id = i.id
          )) AS is_training_center
        FROM institutions i
        WHERE TRIM(COALESCE(i.name, '')) <> ''
          AND (
            i.is_assessment_center = TRUE
            OR i.is_training_center = TRUE
            OR EXISTS (SELECT 1 FROM assessment_center_accreditations aca WHERE aca.institution_id = i.id)
            OR EXISTS (SELECT 1 FROM training_programs tp WHERE tp.institution_id = i.id)
          )
        ORDER BY LOWER(TRIM(i.name)) ASC, i.is_assessment_center DESC, i.is_training_center DESC
      `);
      const dbMs = performance.now() - dbStart;

      const payload = { success: true, count: rows.length, data: rows };
      setCachedDirectory(cacheKey, payload);

      return timedJsonResponse(
        payload,
        { auth_ms: 0, db_ms: dbMs, cache_status: 'MISS' },
        { headers: rateHeaders }
      );
    }

    const search = sanitizeSearchQuery(searchParams.get('search'), 120);
    const { page, limit, offset } = sanitizePagination(searchParams, {
      defaultLimit: 500,
      maxLimit: 1000,
    });

    const cacheKey = `admin_practitioners_v3:${search}:${page}:${limit}`;
    const cached = getCachedDirectory(cacheKey);
    if (cached) {
      return timedJsonResponse(
        cached,
        { auth_ms: 0, db_ms: 0, cache_status: 'HIT' },
        { headers: rateHeaders }
      );
    }

    let whereClause = ' WHERE 1=1';
    const params: any[] = [];

    if (search) {
      params.push(`%${escapeLikePattern(search)}%`);
      whereClause += ` AND (p.full_name ILIKE $${params.length} ESCAPE '\\' OR COALESCE(p.present_designation, '') ILIKE $${params.length} ESCAPE '\\' OR COALESCE(p.company_name, '') ILIKE $${params.length} ESCAPE '\\' OR COALESCE(p.home_address, '') ILIKE $${params.length} ESCAPE '\\')`;
    }

    params.push(limit, offset);
    const limitIdx = params.length - 1;
    const offsetIdx = params.length;

    const sql = `
      SELECT
        p.id,
        p.region,
        p.province,
        p.full_name,
        p.home_address,
        p.sex,
        p.date_of_birth,
        p.educational_attainment,
        p.present_designation,
        p.company_name,
        p.is_assessor,
        p.is_trainer,
        p.evidence_file_id,
        p.evidence_name,
        p.evidence_mime,
        p.created_at,
        p.updated_at,
        COALESCE(
          json_agg(
            json_build_object(
              'id', pa.id,
              'qualification_title', q.title,
              'sector', s.name,
              'accreditation_number', pa.accreditation_number,
              'date_accredited', pa.date_accredited,
              'valid_until', pa.valid_until,
              'evidence_file_id', pa.evidence_file_id,
              'evidence_name', pa.evidence_name,
              'evidence_mime', pa.evidence_mime,
              'renewal_notes', pa.renewal_notes,
              'status_badge', CASE
                WHEN pa.valid_until < CURRENT_DATE THEN 'Expired'
                WHEN pa.valid_until <= (CURRENT_DATE + INTERVAL '60 days') THEN 'Expiring Soon'
                ELSE 'Active'
              END
            ) ORDER BY pa.valid_until ASC
          ) FILTER (WHERE pa.id IS NOT NULL),
          '[]'
        ) AS accreditations
      FROM practitioners p
      LEFT JOIN practitioner_accreditations pa ON pa.practitioner_id = p.id
      LEFT JOIN qualifications q ON q.id = pa.qualification_id
      LEFT JOIN sectors s ON s.id = q.sector_id
      ${whereClause}
      GROUP BY p.id
      ORDER BY p.full_name ASC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const dbStart = performance.now();
    const rows = await queryDb(sql, params);
    const dbMs = performance.now() - dbStart;

    queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, metadata)
       VALUES ($1, $2, $3, $4)`,
      [actor, 'VIEW_PII_VAULT', 'practitioners', JSON.stringify({ count: rows.length, search })]
    ).catch((e) => console.error('Non-blocking audit log error:', e));

    const payload = { success: true, count: rows.length, page, limit, data: rows };
    setCachedDirectory(cacheKey, payload);

    return timedJsonResponse(
      payload,
      { auth_ms: 0, db_ms: dbMs, cache_status: 'MISS' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'Error fetching admin practitioners');
  }
}

export async function POST(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-practitioners-post'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const body = await parseSafeJsonBody(request);
    const practitioner_id = sanitizeUuid(body.practitioner_id, 'Practitioner ID', false);
    const full_name = sanitizeString(body.full_name, 200, 'Full Name');
    const home_address = sanitizeOptionalString(body.home_address, 400, 'Residential address');
    const sex = body.sex
      ? sanitizeEnum(body.sex, ALLOWED_SEX, undefined, 'Sex')
      : null;
    const date_of_birth = sanitizeIsoDate(body.date_of_birth, 'Birthdate', false);
    const educational_attainment = sanitizeOptionalString(
      body.educational_attainment,
      160,
      'Education'
    );
    const present_designation = sanitizeOptionalString(
      body.present_designation,
      160,
      'Present designation'
    );
    const company_name = sanitizeOptionalString(body.company_name, 250, 'Company / Affiliated TVI');
    const is_assessor = body.is_assessor !== undefined ? Boolean(body.is_assessor) : true;
    const is_trainer = body.is_trainer !== undefined ? Boolean(body.is_trainer) : false;
    const region =
      sanitizeOptionalString(body.region, 120, 'Region') || 'Region XI - Davao';
    const province =
      sanitizeOptionalString(body.province, 120, 'Province') || 'Davao del Sur';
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

    // Mode A: Add Accreditation to an existing Practitioner
    if (practitioner_id) {
      if (!qualification_title || !accreditation_number || !valid_until) {
        return NextResponse.json(
          {
            success: false,
            error: 'Qualification title, accreditation number, and valid until date are required.',
          },
          { status: 400, headers: rateHeaders }
        );
      }

      const sectorId = await ensureSectorId(sector);
      const qualId = await ensureQualificationId(sectorId, qualification_title);
      const accreditedDate = date_accredited || new Date().toISOString().slice(0, 10);

      const accredRows = await queryDb(
        `INSERT INTO practitioner_accreditations (
          practitioner_id, qualification_id, accreditation_number, date_accredited, valid_until,
          evidence_file_id, evidence_name, evidence_mime, evidence_uploaded_at
        ) VALUES ($1::uuid, $2::uuid, $3, $4::date, $5::date, $6::uuid, $7, $8, NOW())
        RETURNING *`,
        [
          practitioner_id,
          qualId,
          accreditation_number,
          accreditedDate,
          valid_until,
          evidence_file_id,
          evidence_name,
          evidence_mime,
        ]
      );

      await queryDb(
        `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          actor,
          'ADD_PRACTITIONER_ACCREDITATION',
          'practitioner_accreditations',
          accredRows[0]?.id,
          JSON.stringify({
            practitioner_id,
            qualification_title,
            accreditation_number,
            evidence_file_id,
          }),
        ]
      );

      invalidateAllServerCaches();
      return NextResponse.json(
        { success: true, data: accredRows[0] },
        { headers: rateHeaders }
      );
    }

    // Mode B: Create New Practitioner
    if (!full_name) {
      return NextResponse.json(
        { success: false, error: 'Full Name is required' },
        { status: 400, headers: rateHeaders }
      );
    }

    const rows = await queryDb(
      `INSERT INTO practitioners (
        region, province, full_name, home_address, sex, date_of_birth,
        educational_attainment, present_designation, company_name, is_assessor, is_trainer,
        evidence_file_id, evidence_name, evidence_mime, evidence_uploaded_at
      ) VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8, $9, $10, $11, $12::uuid, $13, $14, NOW())
      RETURNING *`,
      [
        region,
        province,
        full_name,
        home_address,
        sex,
        date_of_birth,
        educational_attainment,
        present_designation,
        company_name,
        is_assessor,
        is_trainer,
        evidence_file_id,
        evidence_name,
        evidence_mime,
      ]
    );

    const newPractitioner = rows[0];

    if (qualification_title && accreditation_number && valid_until) {
      const sectorId = await ensureSectorId(sector);
      const qualId = await ensureQualificationId(sectorId, qualification_title);
      const accreditedDate = date_accredited || new Date().toISOString().slice(0, 10);

      await queryDb(
        `INSERT INTO practitioner_accreditations (
          practitioner_id, qualification_id, accreditation_number, date_accredited, valid_until,
          evidence_file_id, evidence_name, evidence_mime, evidence_uploaded_at
        ) VALUES ($1::uuid, $2::uuid, $3, $4::date, $5::date, $6::uuid, $7, $8, NOW())`,
        [
          newPractitioner.id,
          qualId,
          accreditation_number,
          accreditedDate,
          valid_until,
          evidence_file_id,
          evidence_name,
          evidence_mime,
        ]
      );
    }

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        'CREATE_PRACTITIONER',
        'practitioners',
        newPractitioner.id,
        JSON.stringify({ full_name, is_assessor, is_trainer, evidence_file_id }),
      ]
    );

    invalidateAllServerCaches();
    return NextResponse.json(
      { success: true, data: newPractitioner },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(
      error,
      'Error creating practitioner/accreditation',
      'Accreditation number already exists.'
    );
  }
}

export async function PATCH(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-practitioners-patch'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const body = await parseSafeJsonBody(request);
    const id = sanitizeUuid(body.id, 'Practitioner ID', false);
    const accreditation_id = sanitizeUuid(body.accreditation_id, 'Accreditation ID', false);

    if (!id && !accreditation_id) {
      return NextResponse.json(
        { success: false, error: 'Practitioner id or accreditation_id is required' },
        { status: 400, headers: rateHeaders }
      );
    }

    const full_name = sanitizeString(body.full_name, 200, 'Full Name');
    const hasHomeAddress = body.home_address !== undefined;
    const home_address = hasHomeAddress
      ? sanitizeOptionalString(body.home_address, 400, 'Residential address')
      : null;
    const hasSex = body.sex !== undefined;
    const sex =
      hasSex && body.sex
        ? sanitizeEnum(body.sex, ALLOWED_SEX, undefined, 'Sex')
        : null;
    const hasDob = body.date_of_birth !== undefined;
    const date_of_birth = hasDob
      ? sanitizeIsoDate(body.date_of_birth, 'Birthdate', false)
      : null;
    const hasEdu = body.educational_attainment !== undefined;
    const educational_attainment = hasEdu
      ? sanitizeOptionalString(body.educational_attainment, 160, 'Education')
      : null;
    const hasDesig = body.present_designation !== undefined;
    const present_designation = hasDesig
      ? sanitizeOptionalString(body.present_designation, 160, 'Designation')
      : null;
    const hasCompany = body.company_name !== undefined;
    const company_name = hasCompany
      ? sanitizeOptionalString(body.company_name, 250, 'Company')
      : null;
    const is_assessor = typeof body.is_assessor === 'boolean' ? body.is_assessor : null;
    const is_trainer = typeof body.is_trainer === 'boolean' ? body.is_trainer : null;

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

    if (id && !accreditation_id) {
      await queryDb(
        `UPDATE practitioners SET
          full_name = COALESCE(NULLIF($1, ''), full_name),
          home_address = CASE WHEN $2::boolean THEN $3 ELSE home_address END,
          sex = CASE WHEN $4::boolean THEN $5 ELSE sex END,
          date_of_birth = CASE WHEN $6::boolean THEN $7::date ELSE date_of_birth END,
          educational_attainment = CASE WHEN $8::boolean THEN $9 ELSE educational_attainment END,
          present_designation = CASE WHEN $10::boolean THEN $11 ELSE present_designation END,
          company_name = CASE WHEN $12::boolean THEN $13 ELSE company_name END,
          is_assessor = COALESCE($14, is_assessor),
          is_trainer = COALESCE($15, is_trainer),
          evidence_file_id = CASE WHEN $16::boolean THEN $17::uuid ELSE evidence_file_id END,
          evidence_name = CASE WHEN $16::boolean THEN $18 ELSE evidence_name END,
          evidence_mime = CASE WHEN $16::boolean THEN $19 ELSE evidence_mime END,
          evidence_uploaded_at = CASE WHEN $16::boolean AND $17 IS NOT NULL THEN NOW() ELSE evidence_uploaded_at END,
          updated_at = NOW()
        WHERE id = $20::uuid`,
        [
          full_name,
          hasHomeAddress,
          home_address,
          hasSex,
          sex,
          hasDob,
          date_of_birth,
          hasEdu,
          educational_attainment,
          hasDesig,
          present_designation,
          hasCompany,
          company_name,
          is_assessor,
          is_trainer,
          hasEvidenceUpdate,
          evidence_file_id,
          evidence_name,
          evidence_mime,
          id,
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
        `UPDATE practitioner_accreditations SET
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
        accreditation_id ? 'UPDATE_PRACTITIONER_ACCREDITATION' : 'UPDATE_PRACTITIONER',
        accreditation_id ? 'practitioner_accreditations' : 'practitioners',
        accreditation_id || id,
        JSON.stringify({
          id,
          accreditation_id,
          full_name: full_name || undefined,
          accreditation_number: accreditation_number || undefined,
          valid_until: valid_until || undefined,
        }),
      ]
    );

    invalidateAllServerCaches();
    return NextResponse.json({ success: true }, { headers: rateHeaders });
  } catch (error) {
    return handleApiError(
      error,
      'Error updating practitioner/accreditation',
      'Accreditation number already exists.'
    );
  }
}

export async function DELETE(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-practitioners-delete'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const id = sanitizeUuid(searchParams.get('id'), 'Practitioner ID', false);
    const accreditationId = sanitizeUuid(
      searchParams.get('accreditation_id'),
      'Accreditation ID',
      false
    );

    if (!id && !accreditationId) {
      return NextResponse.json(
        { success: false, error: 'id or accreditation_id is required' },
        { status: 400, headers: rateHeaders }
      );
    }

    invalidateAllServerCaches();

    if (accreditationId) {
      await queryDb(`DELETE FROM practitioner_accreditations WHERE id = $1::uuid`, [
        accreditationId,
      ]);
      await queryDb(
        `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id)
         VALUES ($1, $2, $3, $4)`,
        [
          actor,
          'DELETE_PRACTITIONER_ACCREDITATION',
          'practitioner_accreditations',
          accreditationId,
        ]
      );
    } else if (id) {
      await queryDb(`DELETE FROM practitioners WHERE id = $1::uuid`, [id]);
      await queryDb(
        `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id)
         VALUES ($1, $2, $3, $4)`,
        [actor, 'DELETE_PRACTITIONER', 'practitioners', id]
      );
    }

    invalidateAllServerCaches();
    return NextResponse.json({ success: true }, { headers: rateHeaders });
  } catch (error) {
    return handleApiError(error, 'Error deleting practitioner/accreditation');
  }
}
