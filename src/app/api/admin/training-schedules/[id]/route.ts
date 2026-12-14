import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { queryDb } from '@/lib/server-db';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import { invalidateSchedulesCache } from '@/lib/schedules-cache';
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

const TRAINING_STATUSES = ['Enrolling', 'Ongoing', 'Completed', 'Cancelled', 'Postponed'] as const;

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-training-schedule-put'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const id = sanitizeUuid(params.id, 'Training Schedule ID');
    const rawBody = await parseSafeJsonBody(request);
    if (!rawBody || typeof rawBody !== 'object') {
      return NextResponse.json(
        { success: false, error: 'Malformed JSON payload' },
        { status: 400, headers: rateHeaders }
      );
    }

    const existingRows = await queryDb(
      `SELECT * FROM training_schedules WHERE id = $1`,
      [id]
    );
    if (existingRows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Training schedule not found' },
        { status: 404, headers: rateHeaders }
      );
    }
    const current = existingRows[0];

    const slot_capacity =
      rawBody.slot_capacity !== undefined
        ? Math.max(1, Math.min(100, sanitizeNumber(rawBody.slot_capacity, { min: 1, max: 100, fieldLabel: 'Slot Capacity' }) || 25))
        : current.slot_capacity;

    const enrolled_count =
      rawBody.enrolled_count !== undefined
        ? Math.max(0, Math.min(slot_capacity, sanitizeNumber(rawBody.enrolled_count, { min: 0, max: 100, fieldLabel: 'Enrolled Count' }) ?? 0))
        : Math.min(slot_capacity, current.enrolled_count ?? 0);

    const status =
      rawBody.status !== undefined
        ? sanitizeEnum(rawBody.status, TRAINING_STATUSES, current.status || 'Enrolling', 'Training Status')
        : current.status;

    const start_date =
      rawBody.start_date !== undefined
        ? sanitizeIsoDate(rawBody.start_date, 'Start Date')
        : current.start_date;

    const end_date =
      rawBody.end_date !== undefined
        ? sanitizeIsoDate(rawBody.end_date, 'End Date')
        : current.end_date;

    const batch_code =
      rawBody.batch_code !== undefined
        ? sanitizeOptionalString(rawBody.batch_code, 60)
        : current.batch_code;

    const scholarship_type =
      rawBody.scholarship_type !== undefined
        ? sanitizeOptionalString(rawBody.scholarship_type, 40) || 'Regular'
        : current.scholarship_type;

    const schedule_days =
      rawBody.schedule_days !== undefined
        ? sanitizeOptionalString(rawBody.schedule_days, 80) || 'Mon-Fri · 8:00 AM - 5:00 PM'
        : current.schedule_days;

    const enrollment_requirements =
      rawBody.enrollment_requirements !== undefined
        ? sanitizeOptionalString(rawBody.enrollment_requirements, 600)
        : current.enrollment_requirements;

    const is_public =
      rawBody.is_public !== undefined ? Boolean(rawBody.is_public) : (current.is_public ?? true);

    const updated = await queryDb(
      `UPDATE training_schedules
       SET
         batch_code = $1,
         scholarship_type = $2,
         start_date = $3,
         end_date = $4,
         schedule_days = $5,
         slot_capacity = $6,
         enrolled_count = $7,
         status = $8,
         enrollment_requirements = $9,
         is_public = $10,
         updated_at = NOW()
       WHERE id = $11
       RETURNING id, batch_code, scholarship_type, start_date::text, end_date::text,
                 schedule_days, slot_capacity, enrolled_count, status, is_public, updated_at`,
      [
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
        id,
      ]
    );

    invalidateSchedulesCache();
    revalidatePath('/schedules');

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        'TRAINING_SCHEDULE_UPDATED',
        'training_schedules',
        id,
        JSON.stringify({ previous_status: current.status, new_status: status }),
      ]
    );

    return NextResponse.json(
      { success: true, data: updated[0], message: 'Training schedule updated successfully.' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'PUT /api/admin/training-schedules/[id]');
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-training-schedule-delete'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const id = sanitizeUuid(params.id, 'Training Schedule ID');
    const result = await queryDb(
      `DELETE FROM training_schedules WHERE id = $1 RETURNING id`,
      [id]
    );

    if (result.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Training schedule not found' },
        { status: 404, headers: rateHeaders }
      );
    }

    invalidateSchedulesCache();
    revalidatePath('/schedules');

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id)
       VALUES ($1, $2, $3, $4)`,
      [actor, 'TRAINING_SCHEDULE_DELETED', 'training_schedules', id]
    );

    return NextResponse.json(
      { success: true, message: 'Training schedule deleted successfully.' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'DELETE /api/admin/training-schedules/[id]');
  }
}
