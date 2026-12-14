import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import { invalidateSchedulesCache } from '@/lib/schedules-cache';
import { ensureCacsSheetLiveSynced, appendCacsSheetRow } from '@/lib/cacs-sheets-sync';
import { CACS_STATUS_OPTIONS } from '@/lib/types';
import {
  parseSafeJsonBody,
  sanitizeSearchQuery,
  sanitizePagination,
  sanitizeString,
  sanitizeOptionalString,
  sanitizeUuid,
  sanitizeIsoDate,
  sanitizeNumber,
  sanitizeEnum,
  escapeLikePattern,
  handleApiError,
} from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-schedules-get'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const forceSync = searchParams.get('sync') === 'true';
    await ensureCacsSheetLiveSynced(forceSync, !forceSync);
    const search = sanitizeSearchQuery(searchParams.get('search'), 120);
    const status = sanitizeOptionalString(searchParams.get('status'), 40);
    const month = sanitizeOptionalString(searchParams.get('month'), 10);
    const institutionId = sanitizeOptionalString(searchParams.get('institution_id'), 64);
    const practitionerId = sanitizeOptionalString(searchParams.get('practitioner_id'), 64);
    const qualificationId = sanitizeOptionalString(searchParams.get('qualification_id'), 64);

    const { page, limit, offset } = sanitizePagination(searchParams, {
      defaultLimit: 100,
      maxLimit: 1000,
    });

    let whereClause = ' WHERE 1=1';
    const filterParams: any[] = [];

    if (search) {
      filterParams.push(`%${escapeLikePattern(search)}%`);
      whereClause += ` AND (
        COALESCE(i.name, s.center_name_raw, '') ILIKE $${filterParams.length} ESCAPE '\\' OR
        COALESCE(p.full_name, s.assessor_name_raw, '') ILIKE $${filterParams.length} ESCAPE '\\' OR
        COALESCE(q.title, s.qualification_title_raw, '') ILIKE $${filterParams.length} ESCAPE '\\' OR
        COALESCE(s.trep, '') ILIKE $${filterParams.length} ESCAPE '\\' OR
        COALESCE(s.venue_notes, '') ILIKE $${filterParams.length} ESCAPE '\\'
      )`;
    }

    if (status && status !== 'all') {
      filterParams.push(status);
      whereClause += ` AND s.status = $${filterParams.length}`;
    }

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      filterParams.push(`${month}-01`);
      whereClause += ` AND s.assessment_date >= $${filterParams.length}::date 
        AND s.assessment_date < ($${filterParams.length}::date + INTERVAL '1 month')`;
    }

    if (institutionId && institutionId !== 'all') {
      filterParams.push(institutionId);
      whereClause += ` AND s.institution_id = $${filterParams.length}`;
    }

    if (practitionerId && practitionerId !== 'all') {
      filterParams.push(practitionerId);
      whereClause += ` AND s.practitioner_id = $${filterParams.length}`;
    }

    if (qualificationId && qualificationId !== 'all') {
      filterParams.push(qualificationId);
      whereClause += ` AND s.qualification_id = $${filterParams.length}`;
    }

    const dataParams = [...filterParams, limit, offset];
    const limitIdx = filterParams.length + 1;
    const offsetIdx = filterParams.length + 2;

    const dataSql = `
      SELECT
        s.id,
        COALESCE(s.institution_id::text, 'raw:' || LOWER(REGEXP_REPLACE(COALESCE(s.center_name_raw, ''), '[^a-zA-Z0-9]', '', 'g'))) AS institution_id,
        s.qualification_id,
        s.practitioner_id,
        s.assessment_date::text AS assessment_date,
        s.start_time::text AS start_time,
        s.end_time::text AS end_time,
        s.candidate_count,
        COALESCE(s.occupied_slots, 0)::int AS occupied_slots,
        s.is_public,
        s.cacs_batch_code,
        COALESCE(s.cacs_status, 'Open for Application') AS cacs_status,
        s.modality,
        s.trep,
        s.day_name,
        s.assessed_count,
        s.competent_count,
        s.cacs_updated_at::text AS cacs_updated_at,
        s.status,
        s.venue_notes,
        s.cancellation_reason,
        s.created_by,
        s.created_at,
        s.updated_at,
        COALESCE(i.name, s.center_name_raw, 'Assessment Center') AS assessment_center,
        COALESCE(i.address, '') AS center_address,
        COALESCE(q.title, s.qualification_title_raw, 'Qualification') AS qualification_title,
        COALESCE(p.full_name, NULLIF(s.assessor_name_raw, ''), 'TBA') AS assessor_name,
        p.present_designation AS assessor_designation,
        p.company_name AS assessor_company,
        pa.accreditation_number AS assessor_accreditation_number,
        pa.valid_until::text AS assessor_valid_until,
        aca.accreditation_number AS center_accreditation_number,
        aca.valid_until::text AS center_valid_until
      FROM assessment_schedules s
      LEFT JOIN institutions i ON i.id = s.institution_id
      LEFT JOIN qualifications q ON q.id = s.qualification_id
      LEFT JOIN practitioners p ON p.id = s.practitioner_id
      LEFT JOIN practitioner_accreditations pa 
        ON pa.practitioner_id = s.practitioner_id AND pa.qualification_id = s.qualification_id
      LEFT JOIN assessment_center_accreditations aca 
        ON aca.institution_id = s.institution_id AND aca.qualification_id = s.qualification_id
      ${whereClause}
      ORDER BY s.assessment_date ASC, COALESCE(i.name, s.center_name_raw, '') ASC, COALESCE(q.title, s.qualification_title_raw, '') ASC, s.id ASC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const countSql = `
      SELECT COUNT(*)::int AS total
      FROM assessment_schedules s
      LEFT JOIN institutions i ON i.id = s.institution_id
      LEFT JOIN qualifications q ON q.id = s.qualification_id
      LEFT JOIN practitioners p ON p.id = s.practitioner_id
      ${whereClause}
    `;

    const [rows, countRows] = await Promise.all([
      queryDb(dataSql, dataParams),
      queryDb(countSql, filterParams),
    ]);

    const total = countRows[0]?.total || 0;

    return timedJsonResponse(
      {
        success: true,
        data: rows,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
      { auth_ms: 0, db_ms: 0, cache_status: 'MISS' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'GET /api/admin/schedules');
  }
}

export async function POST(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-schedules-post'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const rawBody = await parseSafeJsonBody(request);
    if (!rawBody || typeof rawBody !== 'object') {
      return NextResponse.json(
        { success: false, error: 'Malformed JSON payload' },
        { status: 400, headers: rateHeaders }
      );
    }

    const institution_id = sanitizeUuid(rawBody.institution_id, 'Assessment Center');
    const qualification_id = sanitizeUuid(rawBody.qualification_id, 'Qualification');
    const practitioner_id = sanitizeUuid(rawBody.practitioner_id, 'Assessor / Practitioner');
    const assessment_date = sanitizeIsoDate(rawBody.assessment_date, 'Assessment Date');
    const start_time = sanitizeOptionalString(rawBody.start_time, 10) || '08:00:00';
    const end_time = sanitizeOptionalString(rawBody.end_time, 10) || '17:00:00';
    const candidate_count = Math.max(1, Math.min(50, sanitizeNumber(rawBody.candidate_count, { min: 1, max: 50, fieldLabel: 'Pax' }) || 10));
    const modality = sanitizeOptionalString(rawBody.modality, 200) || 'Face-to-Face';
    const trep = sanitizeOptionalString(rawBody.trep, 200) || null;
    const day_name =
      sanitizeOptionalString(rawBody.day_name, 30) ||
      new Date(`${assessment_date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
    const occupied_slots = Math.max(0, Math.min(candidate_count, sanitizeNumber(rawBody.occupied_slots, { min: 0, max: 50, fieldLabel: 'Occupied Slots' }) || 0));
    const is_public = rawBody.is_public !== undefined ? Boolean(rawBody.is_public) : true;
    const cacs_batch_code = sanitizeOptionalString(rawBody.cacs_batch_code, 60);
    const cacs_status = rawBody.cacs_status
      ? sanitizeEnum(rawBody.cacs_status, CACS_STATUS_OPTIONS, 'Open for Application', 'CACS Status')
      : 'Open for Application';
    const venue_notes = sanitizeOptionalString(rawBody.venue_notes, 500);

    // 1. Check Center accreditation (fuzzy matching across normalized qualification title variants)
    const centerAccred = await queryDb(
      `WITH target_qual AS (
         SELECT id, title, LOWER(REGEXP_REPLACE(title, '[^a-zA-Z0-9]', '', 'g')) AS norm_title
         FROM qualifications
         WHERE id = $2::uuid
       ),
       matching_quals AS (
         SELECT q.id
         FROM qualifications q, target_qual t
         WHERE q.id = t.id 
            OR LOWER(REGEXP_REPLACE(q.title, '[^a-zA-Z0-9]', '', 'g')) = t.norm_title
            OR LOWER(TRIM(q.title)) = LOWER(TRIM(t.title))
       )
       SELECT aca.id, aca.accreditation_number, aca.valid_until 
       FROM assessment_center_accreditations aca
       WHERE aca.institution_id = $1::uuid AND aca.qualification_id IN (SELECT id FROM matching_quals)`,
      [institution_id, qualification_id]
    );

    if (centerAccred.length === 0) {
      const instCheck = await queryDb(
        `SELECT id, is_assessment_center FROM institutions WHERE id = $1::uuid`,
        [institution_id]
      );
      if (instCheck.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error: 'The selected institution does not exist in the registry.',
          },
          { status: 422, headers: rateHeaders }
        );
      }
    }

    // 2. Verify Assessor is certified for this qualification (province-wide independent practitioner)
    const assessorAccred = await queryDb(
      `WITH target_qual AS (
         SELECT id, title, LOWER(REGEXP_REPLACE(title, '[^a-zA-Z0-9]', '', 'g')) AS norm_title
         FROM qualifications
         WHERE id = $2::uuid
       ),
       matching_quals AS (
         SELECT q.id
         FROM qualifications q, target_qual t
         WHERE q.id = t.id 
            OR LOWER(REGEXP_REPLACE(q.title, '[^a-zA-Z0-9]', '', 'g')) = t.norm_title
            OR LOWER(TRIM(q.title)) = LOWER(TRIM(t.title))
       )
       SELECT pa.id, pa.accreditation_number, pa.valid_until 
       FROM practitioner_accreditations pa
       JOIN practitioners p ON p.id = pa.practitioner_id
       WHERE pa.practitioner_id = $1::uuid 
         AND pa.qualification_id IN (SELECT id FROM matching_quals)
         AND (p.is_assessor = TRUE OR pa.accreditation_number IS NOT NULL)`,
      [practitioner_id, qualification_id]
    );
    if (assessorAccred.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'The selected practitioner is not certified for this qualification.',
        },
        { status: 422, headers: rateHeaders }
      );
    }

    // 3. Conflict Check: Check if practitioner is already booked on this date
    const conflicts = await queryDb(
      `SELECT s.id, i.name AS center_name, s.start_time, s.end_time
       FROM assessment_schedules s
       JOIN institutions i ON i.id = s.institution_id
       WHERE s.practitioner_id = $1 
         AND s.assessment_date = $2 
         AND s.status IN ('Scheduled', 'In Progress')`,
      [practitioner_id, assessment_date]
    );

    if (conflicts.length > 0) {
      const conflict = conflicts[0];
      return NextResponse.json(
        {
          success: false,
          error: `Assessor already has an active assessment scheduled at "${conflict.center_name}" on ${assessment_date} (${conflict.start_time} - ${conflict.end_time}).`,
        },
        { status: 409, headers: rateHeaders }
      );
    }

    // 4. Insert Assessment Schedule
    const insertResult = await queryDb(
      `INSERT INTO assessment_schedules (
        institution_id,
        qualification_id,
        practitioner_id,
        assessment_date,
        day_name,
        start_time,
        end_time,
        candidate_count,
        modality,
        trep,
        occupied_slots,
        is_public,
        cacs_batch_code,
        cacs_status,
        cacs_updated_at,
        status,
        venue_notes,
        created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW(), 'Scheduled', $15, $16)
      RETURNING id, institution_id, qualification_id, practitioner_id, assessment_date::text, day_name,
                start_time::text, end_time::text, candidate_count, modality, trep, occupied_slots, is_public,
                cacs_batch_code, cacs_status, status, venue_notes, created_at`,
      [
        institution_id,
        qualification_id,
        practitioner_id,
        assessment_date,
        day_name,
        start_time,
        end_time,
        candidate_count,
        modality,
        trep,
        occupied_slots,
        is_public,
        cacs_batch_code || null,
        cacs_status,
        venue_notes || null,
        actor || 'admin',
      ]
    );

    const newSchedule = insertResult[0];

    // 4b. 2-Way Sync: Append newly created schedule to Google Sheets
    let sheetSynced = false;
    try {
      const labelRows = await queryDb(
        `SELECT i.name AS assessment_center, q.title AS qualification_title, p.full_name AS assessor_name
         FROM institutions i, qualifications q, practitioners p
         WHERE i.id = $1::uuid AND q.id = $2::uuid AND p.id = $3::uuid`,
        [institution_id, qualification_id, practitioner_id]
      );
      if (labelRows[0]) {
        const appendRes = await appendCacsSheetRow({
          assessment_date,
          day_name,
          assessment_center: labelRows[0].assessment_center,
          qualification_title: labelRows[0].qualification_title,
          modality,
          pax: candidate_count,
          trep: trep || '',
          assessor_name: labelRows[0].assessor_name,
        });
        sheetSynced = appendRes.synced;
        if (appendRes.cacsBatchCode) {
          await queryDb(
            `UPDATE assessment_schedules SET cacs_batch_code = $1 WHERE id = $2::uuid`,
            [appendRes.cacsBatchCode, newSchedule.id]
          );
          newSchedule.cacs_batch_code = appendRes.cacsBatchCode;
        }
      }
    } catch (sheetErr) {
      console.warn('[POST /api/admin/schedules] Google Sheets write-back skipped:', (sheetErr as Error).message);
    }

    invalidateSchedulesCache();
    revalidatePath('/schedules');

    // 5. Audit Log
    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        'SCHEDULE_CREATED',
        'assessment_schedules',
        newSchedule.id,
        JSON.stringify({
          institution_id,
          qualification_id,
          practitioner_id,
          assessment_date,
          candidate_count,
        }),
      ]
    );

    return NextResponse.json(
      {
        success: true,
        data: newSchedule,
        sheetSynced,
        message: sheetSynced
          ? 'Assessment schedule created and synced to Google Sheets.'
          : 'Assessment schedule created successfully.',
      },
      { status: 201, headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'POST /api/admin/schedules');
  }
}
