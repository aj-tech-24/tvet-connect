import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import { invalidateSchedulesCache } from '@/lib/schedules-cache';
import {
  parseSafeJsonBody,
  sanitizeSearchQuery,
  sanitizePagination,
  sanitizeOptionalString,
  sanitizeUuid,
  sanitizeIsoDate,
  sanitizeNumber,
  sanitizeEnum,
  escapeLikePattern,
  handleApiError,
} from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

const TRAINING_STATUSES = ['Enrolling', 'Ongoing', 'Completed', 'Cancelled', 'Postponed'] as const;

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-training-schedules-get'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const search = sanitizeSearchQuery(searchParams.get('search'), 120);
    const status = sanitizeOptionalString(searchParams.get('status'), 40);
    const { page, limit, offset } = sanitizePagination(searchParams, {
      defaultLimit: 100,
      maxLimit: 500,
    });

    let whereClause = ' WHERE 1=1';
    const filterParams: any[] = [];

    if (search) {
      filterParams.push(`%${escapeLikePattern(search)}%`);
      whereClause += ` AND (
        i.name ILIKE $${filterParams.length} ESCAPE '\\' OR
        COALESCE(tp.course_name, t.course_name, q.title, '') ILIKE $${filterParams.length} ESCAPE '\\' OR
        COALESCE(p.full_name, '') ILIKE $${filterParams.length} ESCAPE '\\' OR
        COALESCE(t.batch_code, '') ILIKE $${filterParams.length} ESCAPE '\\'
      )`;
    }

    if (status && status !== 'all') {
      filterParams.push(status);
      whereClause += ` AND t.status = $${filterParams.length}`;
    }

    const dataParams = [...filterParams, limit, offset];
    const limitIdx = filterParams.length + 1;
    const offsetIdx = filterParams.length + 2;

    const dataSql = `
      SELECT
        t.id,
        t.institution_id,
        COALESCE(t.training_program_id, t.qualification_id) AS qualification_id,
        t.training_program_id,
        t.practitioner_id,
        t.batch_code,
        t.scholarship_type,
        t.start_date::text AS start_date,
        t.end_date::text AS end_date,
        t.schedule_days,
        t.slot_capacity,
        t.enrolled_count,
        t.status,
        t.enrollment_requirements,
        t.is_public,
        t.created_at,
        t.updated_at,
        i.name AS training_center,
        i.address AS center_address,
        COALESCE(tp.course_name, t.course_name, q.title, 'TVET Program') AS qualification_title,
        p.full_name AS trainer_name
      FROM training_schedules t
      JOIN institutions i ON i.id = t.institution_id
      LEFT JOIN training_programs tp ON tp.id = t.training_program_id
      LEFT JOIN qualifications q ON q.id = t.qualification_id
      LEFT JOIN practitioners p ON p.id = t.practitioner_id
      ${whereClause}
      ORDER BY t.start_date DESC, t.created_at DESC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const countSql = `
      SELECT COUNT(*)::int AS total
      FROM training_schedules t
      JOIN institutions i ON i.id = t.institution_id
      LEFT JOIN training_programs tp ON tp.id = t.training_program_id
      LEFT JOIN qualifications q ON q.id = t.qualification_id
      LEFT JOIN practitioners p ON p.id = t.practitioner_id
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
    return handleApiError(error, 'GET /api/admin/training-schedules');
  }
}

export async function POST(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-training-schedules-post'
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

    const institution_id = sanitizeUuid(rawBody.institution_id, 'Training Center');
    const training_program_id = rawBody.training_program_id
      ? sanitizeUuid(rawBody.training_program_id, 'Training Program')
      : rawBody.qualification_id
        ? sanitizeUuid(rawBody.qualification_id, 'Training Program')
        : null;

    if (!training_program_id) {
      return NextResponse.json(
        { success: false, error: 'Please select a registered training program.' },
        { status: 400, headers: rateHeaders }
      );
    }

    const tpRows = await queryDb(
      `SELECT tp.id, tp.course_name, COALESCE(s.name, 'General') AS sector
       FROM training_programs tp
       LEFT JOIN sectors s ON s.id = tp.sector_id
       WHERE tp.id = $1::uuid`,
      [training_program_id]
    );
    const course_name = tpRows[0]?.course_name || null;
    const sector = tpRows[0]?.sector || 'General';
    const practitioner_id = rawBody.practitioner_id
      ? sanitizeUuid(rawBody.practitioner_id, 'Trainer')
      : null;
    const batch_code = sanitizeOptionalString(rawBody.batch_code, 60);
    const scholarship_type = sanitizeOptionalString(rawBody.scholarship_type, 40) || 'Regular';
    const start_date = sanitizeIsoDate(rawBody.start_date, 'Start Date');
    const end_date = sanitizeIsoDate(rawBody.end_date, 'End Date');
    const schedule_days =
      sanitizeOptionalString(rawBody.schedule_days, 80) || 'Mon-Fri · 8:00 AM - 5:00 PM';
    const slot_capacity = Math.max(
      1,
      Math.min(100, sanitizeNumber(rawBody.slot_capacity, { min: 1, max: 100, fieldLabel: 'Slot Capacity' }) || 25)
    );
    const enrolled_count = Math.max(
      0,
      Math.min(slot_capacity, sanitizeNumber(rawBody.enrolled_count, { min: 0, max: 100, fieldLabel: 'Enrolled Count' }) || 0)
    );
    const status = rawBody.status
      ? sanitizeEnum(rawBody.status, TRAINING_STATUSES, 'Enrolling', 'Training Status')
      : 'Enrolling';
    const enrollment_requirements = sanitizeOptionalString(rawBody.enrollment_requirements, 600);
    const is_public = rawBody.is_public !== undefined ? Boolean(rawBody.is_public) : true;

    if (end_date < start_date) {
      return NextResponse.json(
        { success: false, error: 'End Date cannot be earlier than Start Date.' },
        { status: 400, headers: rateHeaders }
      );
    }

    const insertResult = await queryDb(
      `INSERT INTO training_schedules (
        institution_id,
        training_program_id,
        course_name,
        sector,
        practitioner_id,
        batch_code,
        scholarship_type,
        start_date,
        end_date,
        schedule_days,
        slot_capacity,
        enrolled_count,
        status,
        enrollment_requirements,
        is_public,
        created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING id, institution_id, training_program_id, course_name, sector, practitioner_id, batch_code, scholarship_type,
                start_date::text, end_date::text, schedule_days, slot_capacity, enrolled_count,
                status, enrollment_requirements, is_public, created_at`,
      [
        institution_id,
        training_program_id,
        course_name,
        sector,
        practitioner_id,
        batch_code || null,
        scholarship_type,
        start_date,
        end_date,
        schedule_days,
        slot_capacity,
        enrolled_count,
        status,
        enrollment_requirements || null,
        is_public,
        actor || 'admin',
      ]
    );

    const created = insertResult[0];
    invalidateSchedulesCache();
    revalidatePath('/schedules');

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        'TRAINING_SCHEDULE_CREATED',
        'training_schedules',
        created.id,
        JSON.stringify({ institution_id, training_program_id, course_name, start_date, end_date, scholarship_type }),
      ]
    );

    return NextResponse.json(
      {
        success: true,
        data: created,
        message: 'Training schedule created successfully.',
      },
      { status: 201, headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'POST /api/admin/training-schedules');
  }
}
