import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import { invalidateSchedulesCache } from '@/lib/schedules-cache';
import { updateCacsSheetRow } from '@/lib/cacs-sheets-sync';
import { CACS_STATUS_OPTIONS } from '@/lib/types';
import {
  parseSafeJsonBody,
  sanitizeUuid,
  sanitizeIsoDate,
  sanitizeNumber,
  sanitizeOptionalString,
  sanitizeEnum,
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
        COALESCE(s.occupied_slots, 0)::int AS occupied_slots,
        s.is_public,
        s.cacs_batch_code,
        COALESCE(s.cacs_status, 'Open for Application') AS cacs_status,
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
        i.telephone AS center_telephone,
        i.center_manager,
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
      ? (rawBody.institution_id === null || rawBody.institution_id === '' || String(rawBody.institution_id).startsWith('raw:')
          ? current.institution_id
          : sanitizeUuid(rawBody.institution_id, 'Assessment Center'))
      : current.institution_id;

    const qualification_id = rawBody.qualification_id !== undefined
      ? (rawBody.qualification_id === null || rawBody.qualification_id === ''
          ? current.qualification_id
          : sanitizeUuid(rawBody.qualification_id, 'Qualification'))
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
      ? Math.max(1, Math.min(50, sanitizeNumber(rawBody.candidate_count, { min: 1, max: 50, fieldLabel: 'Pax' }) || 10))
      : current.candidate_count;

    const modality = rawBody.modality !== undefined
      ? (sanitizeOptionalString(rawBody.modality, 200) || null)
      : current.modality;

    const trep = rawBody.trep !== undefined
      ? (sanitizeOptionalString(rawBody.trep, 200) || null)
      : current.trep;

    const day_name = rawBody.day_name !== undefined
      ? (sanitizeOptionalString(rawBody.day_name, 30) || null)
      : (rawBody.assessment_date !== undefined
          ? new Date(`${assessment_date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' })
          : current.day_name);

    const occupied_slots = rawBody.occupied_slots !== undefined
      ? Math.max(0, Math.min(candidate_count, sanitizeNumber(rawBody.occupied_slots, { min: 0, max: 50, fieldLabel: 'Occupied Slots' }) ?? 0))
      : (current.occupied_slots ?? 0);

    const is_public = rawBody.is_public !== undefined
      ? Boolean(rawBody.is_public)
      : (current.is_public ?? true);

    const cacs_batch_code = rawBody.cacs_batch_code !== undefined
      ? sanitizeOptionalString(rawBody.cacs_batch_code, 60)
      : current.cacs_batch_code;

    const cacs_status = rawBody.cacs_status !== undefined
      ? sanitizeEnum(rawBody.cacs_status, CACS_STATUS_OPTIONS, current.cacs_status || 'Open for Application', 'CACS Status')
      : (current.cacs_status || 'Open for Application');

    const assessed_count = rawBody.assessed_count !== undefined
      ? (rawBody.assessed_count === null || rawBody.assessed_count === ''
          ? null
          : Math.max(0, Math.min(candidate_count, sanitizeNumber(rawBody.assessed_count, { min: 0, max: 50, fieldLabel: 'Assessed Count' }) ?? 0)))
      : current.assessed_count;

    const competent_count = rawBody.competent_count !== undefined
      ? (rawBody.competent_count === null || rawBody.competent_count === ''
          ? null
          : Math.max(0, Math.min(assessed_count ?? candidate_count, sanitizeNumber(rawBody.competent_count, { min: 0, max: 50, fieldLabel: 'Competent Count' }) ?? 0)))
      : current.competent_count;

    const cacsChanged = cacs_status !== current.cacs_status;

    const practitioner_id = rawBody.practitioner_id !== undefined
      ? (rawBody.practitioner_id === null || rawBody.practitioner_id === ''
          ? null
          : sanitizeUuid(rawBody.practitioner_id, 'Assessor'))
      : current.practitioner_id;

    const venue_notes = rawBody.venue_notes !== undefined
      ? sanitizeOptionalString(rawBody.venue_notes, 500)
      : current.venue_notes;

    const cancellation_reason = rawBody.cancellation_reason !== undefined
      ? sanitizeOptionalString(rawBody.cancellation_reason, 500)
      : current.cancellation_reason;

    // Verify practitioner is certified if practitioner or qualification changed (when both are linked)
    if (
      practitioner_id &&
      qualification_id &&
      (practitioner_id !== current.practitioner_id || qualification_id !== current.qualification_id)
    ) {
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

    // Check if practitioner changed or date changed -> warn only if booked at a DIFFERENT center
    if (
      practitioner_id &&
      institution_id &&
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
           AND s.institution_id <> $4
           AND s.status IN ('Scheduled', 'In Progress')`,
        [practitioner_id, assessment_date, id, institution_id]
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
         occupied_slots = $11,
         is_public = $12,
         cacs_batch_code = $13,
         cacs_status = $14,
         assessed_count = $15,
         competent_count = $16,
         modality = $17,
         trep = $18,
         day_name = $19,
         created_by = 'admin-edited',
         cacs_updated_at = CASE WHEN $20 THEN NOW() ELSE cacs_updated_at END,
         updated_at = NOW()
       WHERE id = $21
       RETURNING id, institution_id, qualification_id, practitioner_id, assessment_date::text, day_name,
                 start_time::text, end_time::text, candidate_count, modality, trep, occupied_slots, is_public,
                 cacs_batch_code, cacs_status, assessed_count, competent_count,
                 cacs_updated_at::text, status, venue_notes, cancellation_reason, updated_at`,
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
        occupied_slots,
        is_public,
        cacs_batch_code || null,
        cacs_status,
        assessed_count,
        competent_count,
        modality,
        trep,
        day_name,
        cacsChanged,
        id,
      ]
    );

    // 2-Way Sync: Write updated schedule cells back to Google Sheets
    let sheetSynced = false;
    try {
      const labelRows = await queryDb(
        `SELECT
           (SELECT i.name FROM institutions i WHERE i.id = $1::uuid) AS assessment_center,
           (SELECT q.title FROM qualifications q WHERE q.id = $2::uuid) AS qualification_title,
           (SELECT p.full_name FROM practitioners p WHERE p.id = $3::uuid) AS assessor_name`,
        [institution_id || null, qualification_id || null, practitioner_id || null]
      );
      const centerLabel = labelRows[0]?.assessment_center || current.center_name_raw || '';
      const qualLabel = labelRows[0]?.qualification_title || current.qualification_title_raw || '';
      const assessorLabel = labelRows[0]?.assessor_name || current.assessor_name_raw || '';
      if (centerLabel && qualLabel && (cacs_batch_code || current.cacs_batch_code)) {
        const writeRes = await updateCacsSheetRow(cacs_batch_code || current.cacs_batch_code, {
          assessment_date,
          day_name:
            day_name ||
            new Date(`${assessment_date}T00:00:00`).toLocaleDateString('en-US', {
              weekday: 'long',
            }),
          assessment_center: centerLabel,
          qualification_title: qualLabel,
          modality: modality || 'Face-to-Face',
          pax: candidate_count,
          trep: trep || '',
          assessor_name: assessorLabel,
        });
        sheetSynced = writeRes.synced;
      }
    } catch (sheetErr) {
      console.warn('[PUT /api/admin/schedules/[id]] Google Sheets write-back skipped:', (sheetErr as Error).message);
    }

    invalidateSchedulesCache();
    revalidatePath('/schedules');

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
        sheetSynced,
        message: sheetSynced
          ? 'Assessment schedule updated and synced to Google Sheets.'
          : 'Assessment schedule updated successfully.',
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

    invalidateSchedulesCache();
    revalidatePath('/schedules');

    return NextResponse.json(
      { success: true, message: 'Assessment schedule deleted successfully.' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'DELETE /api/admin/schedules/[id]');
  }
}
