import { NextResponse } from 'next/server';
import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import { getCachedDirectoryWithSWR, setCachedDirectory } from '@/lib/directory-cache';
import { invalidateAllServerCaches } from '@/lib/admin-crud-helpers';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import {
  parseSafeJsonBody,
  sanitizeUuid,
  sanitizeIsoDate,
  sanitizeOptionalString,
  sanitizeEnum,
  handleApiError,
} from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

const ALLOWED_ALERT_TYPES = ['Assessment Center', 'Practitioner'] as const;

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-expiry-alerts-get'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const isFresh =
      searchParams.get('fresh') === 'true' ||
      request.headers.get('cache-control') === 'no-cache';
    const cacheKey = 'admin_expiry_alerts_v3';

    const fetchAndCacheAlerts = async () => {
      const [acAlerts, pracAlerts] = await Promise.all([
        queryDb(`
          SELECT
            aca.id,
            'Assessment Center' AS type,
            i.name AS entity_name,
            i.address AS address,
            q.title AS qualification,
            aca.accreditation_number,
            aca.date_accredited,
            aca.valid_until,
            (aca.valid_until - CURRENT_DATE) AS days_remaining,
            i.telephone AS contact,
            i.center_manager AS focal_person,
            aca.evidence_file_id,
            aca.evidence_name,
            aca.evidence_mime,
            aca.renewal_notes,
            CASE
              WHEN aca.valid_until < CURRENT_DATE THEN 'expired'
              WHEN (aca.valid_until - CURRENT_DATE) <= 30 THEN 'critical'
              ELSE 'warning'
            END AS urgency
          FROM assessment_center_accreditations aca
          JOIN institutions i ON i.id = aca.institution_id
          JOIN qualifications q ON q.id = aca.qualification_id
          WHERE aca.valid_until <= (CURRENT_DATE + INTERVAL '90 days')
          ORDER BY days_remaining ASC
        `),
        queryDb(`
          SELECT
            pa.id,
            'Practitioner' AS type,
            p.full_name AS entity_name,
            COALESCE(p.company_name, p.province) AS address,
            q.title AS qualification,
            pa.accreditation_number,
            pa.date_accredited,
            pa.valid_until,
            (pa.valid_until - CURRENT_DATE) AS days_remaining,
            p.present_designation AS focal_person,
            p.company_name AS contact,
            pa.evidence_file_id,
            pa.evidence_name,
            pa.evidence_mime,
            pa.renewal_notes,
            CASE
              WHEN pa.valid_until < CURRENT_DATE THEN 'expired'
              WHEN (pa.valid_until - CURRENT_DATE) <= 30 THEN 'critical'
              ELSE 'warning'
            END AS urgency
          FROM practitioner_accreditations pa
          JOIN practitioners p ON p.id = pa.practitioner_id
          JOIN qualifications q ON q.id = pa.qualification_id
          WHERE pa.valid_until <= (CURRENT_DATE + INTERVAL '90 days')
          ORDER BY days_remaining ASC
        `),
      ]);

      const allAlerts = [...acAlerts, ...pracAlerts].sort(
        (a, b) => a.days_remaining - b.days_remaining
      );

      const summary = {
        totalExpiringOrExpired: allAlerts.length,
        expiredCount: allAlerts.filter((a) => a.urgency === 'expired').length,
        criticalCount: allAlerts.filter((a) => a.urgency === 'critical').length,
        warningCount: allAlerts.filter((a) => a.urgency === 'warning').length,
      };

      const payload = {
        success: true,
        summary,
        alerts: allAlerts,
      };
      setCachedDirectory(cacheKey, payload);
      return payload;
    };

    if (!isFresh) {
      const cached = getCachedDirectoryWithSWR(cacheKey);
      if (cached) {
        if (cached.status === 'STALE') {
          fetchAndCacheAlerts().catch(() => {});
        }
        return timedJsonResponse(
          cached.data,
          { auth_ms: 0, db_ms: 0, cache_status: cached.status },
          { headers: rateHeaders }
        );
      }
    }

    const dbStart = performance.now();
    const payload = await fetchAndCacheAlerts();
    const dbMs = performance.now() - dbStart;

    return timedJsonResponse(
      payload,
      { auth_ms: 0, db_ms: dbMs, cache_status: 'MISS' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'Error fetching expiry alerts');
  }
}

export async function PATCH(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-expiry-alerts-patch'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const body = await parseSafeJsonBody(request);
    const id = sanitizeUuid(body.id, 'Record ID', true)!;
    const type = sanitizeEnum(body.type, ALLOWED_ALERT_TYPES, undefined, 'Record type');
    const valid_until = sanitizeIsoDate(body.valid_until, 'Valid Until date', true)!;
    const date_accredited = sanitizeIsoDate(body.date_accredited, 'Date Accredited', false);
    const accreditation_number = sanitizeOptionalString(
      body.accreditation_number,
      120,
      'Accreditation number'
    );
    const evidence_file_id = sanitizeUuid(body.evidence_file_id, 'Evidence ID', false);
    const evidence_name = sanitizeOptionalString(body.evidence_name, 180, 'Evidence name');
    const evidence_mime = sanitizeOptionalString(body.evidence_mime, 100, 'Evidence MIME');
    const hasRenewalNotes = body.renewal_notes !== undefined;
    const renewal_notes = hasRenewalNotes
      ? sanitizeOptionalString(body.renewal_notes, 500, 'Renewal notes')
      : null;

    invalidateAllServerCaches();

    const targetTable =
      type === 'Assessment Center'
        ? 'assessment_center_accreditations'
        : 'practitioner_accreditations';

    const hasNewEvidence = Boolean(evidence_file_id);

    await queryDb(
      `UPDATE ${targetTable} SET
        valid_until = $1::date,
        date_accredited = COALESCE($2::date, date_accredited),
        accreditation_number = COALESCE(NULLIF($3, ''), accreditation_number),
        evidence_file_id = CASE WHEN $4::boolean THEN $5::uuid ELSE evidence_file_id END,
        evidence_name = CASE WHEN $4::boolean THEN $6 ELSE evidence_name END,
        evidence_mime = CASE WHEN $4::boolean THEN $7 ELSE evidence_mime END,
        evidence_uploaded_at = CASE WHEN $4::boolean THEN NOW() ELSE evidence_uploaded_at END,
        renewal_notes = CASE WHEN $8::boolean THEN $9 ELSE renewal_notes END
       WHERE id = $10::uuid`,
      [
        valid_until,
        date_accredited,
        accreditation_number || '',
        hasNewEvidence,
        evidence_file_id,
        evidence_name,
        evidence_mime,
        hasRenewalNotes,
        renewal_notes,
        id,
      ]
    );

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        'RENEW_ACCREDITATION_VALIDITY',
        targetTable,
        id,
        JSON.stringify({
          type,
          valid_until,
          accreditation_number,
          evidence_file_id,
          renewal_notes,
        }),
      ]
    );

    invalidateAllServerCaches();
    return NextResponse.json({ success: true }, { headers: rateHeaders });
  } catch (error) {
    return handleApiError(
      error,
      'Error renewing accreditation',
      'Accreditation number is already used by another record.'
    );
  }
}
