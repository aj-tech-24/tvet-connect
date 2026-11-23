import { NextResponse } from 'next/server';
import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import {
  parseSafeJsonBody,
  sanitizeUuid,
  sanitizeIsoDate,
  sanitizeNumber,
  sanitizeOptionalString,
  handleApiError,
} from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-schedule-detail-get'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const id = sanitizeUuid(params.id, 'Schedule ID');

    const rows = await queryDb(
      `SELECT
        s.id,
        s.institution_id,
        s.qualification_id,
        s.practitioner_id,
        s.assessment_date::text AS assessment_date,
        s.start_time::text AS start_time,
        s.end_time::text AS end_time,
        s.candidate_count,
        s.status,
        s.venue_notes,
        s.cancellation_reason,
        s.created_by,
        s.created_at,
        s.updated_at,
        i.name AS assessment_center,
        i.address AS center_address,
        i.telephone AS center_telephone,
        i.center_manager,
        q.title AS qualification_title,
        p.full_name AS assessor_name,
        p.present_designation AS assessor_designation,
        p.company_name AS assessor_company,
        pa.accreditation_number AS assessor_accreditation_number,
        pa.valid_until::text AS assessor_valid_until,
        aca.accreditation_number AS center_accreditation_number,
        aca.valid_until::text AS center_valid_until
      FROM assessment_schedules s
      JOIN institutions i ON i.id = s.institution_id
      JOIN qualifications q ON q.id = s.qualification_id
      JOIN practitioners p ON p.id = s.practitioner_id
      LEFT JOIN practitioner_accreditations pa 
        ON pa.practitioner_id = s.practitioner_id AND pa.qualification_id = s.qualification_id
      LEFT JOIN assessment_center_accreditations aca 
        ON aca.institution_id = s.institution_id AND aca.qualification_id = s.qualification_id
      WHERE s.id = $1`,
      [id]
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Assessment schedule not found' },
        { status: 404, headers: rateHeaders }
      );
    }

    return timedJsonResponse(
      { success: true, data: rows[0] },
      { auth_ms: 0, db_ms: 0, cache_status: 'MISS' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'GET /api/admin/schedules/[id]');
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-schedule-put'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const id = sanitizeUuid(params.id, 'Schedule ID');
    const rawBody = await parseSafeJsonBody(request);

    if (!rawBody || typeof rawBody !== 'object') {
      return NextResponse.json(
        { success: false, error: 'Malformed JSON payload' },
        { status: 400, headers: rateHeaders }
      );
    }

    const currentRows = await queryDb(
      `SELECT * FROM assessment_schedules WHERE id = $1`,
      [id]
    );

    if (currentRows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Assessment schedule not found' },
        { status: 404, headers: rateHeaders }
      );
    }

    const current = currentRows[0];

    const institution_id = rawBody.institution_id !== undefined
      ? sanitizeUuid(rawBody.institution_id, 'Assessment Center')
      : current.institution_id;

    const qualification_id = rawBody.qualification_id !== undefined
      ? sanitizeUuid(rawBody.qualification_id, 'Qualification')
      : current.qualification_id;

    const status = rawBody.status !== undefined
      ? sanitizeOptionalString(rawBody.status, 30)
      : current.status;

    const assessment_date = rawBody.assessment_date !== undefined
      ? sanitizeIsoDate(rawBody.assessment_date, 'Assessment Date')
      : current.assessment_date;

    const start_time = rawBody.start_time !== undefined
      ? sanitizeOptionalString(rawBody.start_time, 10)
      : current.start_time;

    const end_time = rawBody.end_time !== undefined
      ? sanitizeOptionalString(rawBody.end_time, 10)
      : current.end_time;

    const candidate_count = rawBody.candidate_count !== undefined
      ? Math.max(1, Math.min(50, sanitizeNumber(rawBody.candidate_count, { min: 1, max: 50, fieldLabel: 'Candidate Count' }) || 10))
      : current.candidate_count;

    const practitioner_id = rawBody.practitioner_id !== undefined
      ? sanitizeUuid(rawBody.practitioner_id, 'Assessor')
      : current.practitioner_id;

    const venue_notes = rawBody.venue_notes !== undefined
      ? sanitizeOptionalString(rawBody.venue_notes, 500)
      : current.venue_notes;

    const cancellation_reason = rawBody.cancellation_reason !== undefined
      ? sanitizeOptionalString(rawBody.cancellation_reason, 500)
      : current.cancellation_reason;

    // Verify practitioner is certified if practitioner or qualification changed
    if (practitioner_id !== current.practitioner_id || qualification_id !== current.qualification_id) {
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
         SELECT pa.id 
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
            error: 'The assigned assessor is not certified for this qualification.',
          },
          { status: 422, headers: rateHeaders }
        );
      }
    }

    // Check if practitioner changed or date changed -> rerun conflict check
    if (
      (practitioner_id !== current.practitioner_id || assessment_date !== current.assessment_date) &&
      status !== 'Cancelled'
    ) {
      const conflicts = await queryDb(
        `SELECT s.id, i.name AS center_name, s.start_time, s.end_time
         FROM assessment_schedules s
         JOIN institutions i ON i.id = s.institution_id
         WHERE s.practitioner_id = $1 
           AND s.assessment_date = $2 
           AND s.id <> $3
           AND s.status IN ('Scheduled', 'In Progress')`,
        [practitioner_id, assessment_date, id]
      );

      if (conflicts.length > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Assessor already has an active assessment scheduled at "${conflicts[0].center_name}" on ${assessment_date}.`,
          },
          { status: 409, headers: rateHeaders }
        );
      }
    }

    const updateResult = await queryDb(
      `UPDATE assessment_schedules
       SET
         institution_id = $1,
         qualification_id = $2,
         practitioner_id = $3,
         status = $4,
         assessment_date = $5,
         start_time = $6,
         end_time = $7,
         candidate_count = $8,
         venue_notes = $9,
         cancellation_reason = $10,
         updated_at = NOW()
       WHERE id = $11
       RETURNING id, institution_id, qualification_id, practitioner_id, assessment_date::text,
                 start_time::text, end_time::text, candidate_count, status, venue_notes, cancellation_reason, updated_at`,
      [
        institution_id,
        qualification_id,
        practitioner_id,
        status,
        assessment_date,
        start_time,
        end_time,
        candidate_count,
        venue_notes,
        cancellation_reason,
        id,
      ]
    );

    // Audit log
    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        status === 'Cancelled' ? 'SCHEDULE_CANCELLED' : 'SCHEDULE_UPDATED',
        'assessment_schedules',
        id,
        JSON.stringify({
          previous_status: current.status,
          new_status: status,
          assessment_date,
          practitioner_id,
        }),
      ]
    );

    return NextResponse.json(
      {
        success: true,
        data: updateResult[0],
        message: 'Assessment schedule updated successfully.',
      },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'PUT /api/admin/schedules/[id]');
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-schedule-delete'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const id = sanitizeUuid(params.id, 'Schedule ID');

    const result = await queryDb(
      `DELETE FROM assessment_schedules WHERE id = $1 RETURNING id`,
      [id]
    );

    if (result.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Assessment schedule not found' },
        { status: 404, headers: rateHeaders }
      );
    }

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id)
       VALUES ($1, $2, $3, $4)`,
      [actor, 'SCHEDULE_DELETED', 'assessment_schedules', id]
    );

    return NextResponse.json(
      { success: true, message: 'Assessment schedule deleted successfully.' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'DELETE /api/admin/schedules/[id]');
  }
}
