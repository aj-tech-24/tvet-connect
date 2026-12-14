import { NextResponse } from 'next/server';
import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import { getCachedDirectoryWithSWR, setCachedDirectory } from '@/lib/directory-cache';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import { sanitizeOptionalString, sanitizeIsoDate, handleApiError } from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-schedules-options'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const qualificationId = sanitizeOptionalString(searchParams.get('qualification_id'), 64);
    const institutionId = sanitizeOptionalString(searchParams.get('institution_id'), 64);
    const checkDate = sanitizeOptionalString(searchParams.get('date'), 10);

    // 1. If qualification_id is provided, return eligible certified assessors (province-wide)
    if (qualificationId) {
      const assessorSql = `
        WITH target_qual AS (
          SELECT id, title, LOWER(REGEXP_REPLACE(title, '[^a-zA-Z0-9]', '', 'g')) AS norm_title
          FROM qualifications
          WHERE id = $1::uuid
        ),
        matching_quals AS (
          SELECT q.id
          FROM qualifications q, target_qual t
          WHERE q.id = t.id 
             OR LOWER(REGEXP_REPLACE(q.title, '[^a-zA-Z0-9]', '', 'g')) = t.norm_title
             OR LOWER(TRIM(q.title)) = LOWER(TRIM(t.title))
        )
        SELECT DISTINCT ON (p.id)
          p.id,
          p.full_name,
          p.present_designation,
          p.company_name,
          pa.accreditation_number,
          pa.date_accredited::text,
          pa.valid_until::text,
          CASE 
            WHEN pa.valid_until < CURRENT_DATE THEN 'Expired'
            WHEN pa.valid_until < CURRENT_DATE + INTERVAL '30 days' THEN 'Expiring Soon'
            ELSE 'Active'
          END AS accreditation_status
        FROM practitioners p
        JOIN practitioner_accreditations pa ON pa.practitioner_id = p.id
        WHERE pa.qualification_id IN (SELECT id FROM matching_quals)
          AND (p.is_assessor = TRUE OR pa.accreditation_number IS NOT NULL)
        ORDER BY p.id, p.full_name ASC
      `;

      const assessors = await queryDb(assessorSql, [qualificationId]);

      // If a target date is also provided, check which assessors already have an active booking
      let bookedAssessorIds = new Set<string>();
      if (checkDate && /^\d{4}-\d{2}-\d{2}$/.test(checkDate)) {
        const bookings = await queryDb(
          `SELECT practitioner_id, i.name AS center_name, start_time, end_time
           FROM assessment_schedules s
           JOIN institutions i ON i.id = s.institution_id
           WHERE s.assessment_date = $1 AND s.status IN ('Scheduled', 'In Progress')`,
          [checkDate]
        );
        const bookingMap: Record<string, { center_name: string; time: string }> = {};
        bookings.forEach((b) => {
          bookedAssessorIds.add(b.practitioner_id);
          bookingMap[b.practitioner_id] = {
            center_name: b.center_name,
            time: `${b.start_time} - ${b.end_time}`,
          };
        });

        const enrichedAssessors = assessors.map((a) => ({
          ...a,
          is_booked: bookedAssessorIds.has(a.id),
          booking_conflict: bookingMap[a.id] || null,
        }));

        return timedJsonResponse(
          { success: true, data: { assessors: enrichedAssessors } },
          { auth_ms: 0, db_ms: 0, cache_status: 'MISS' },
          { headers: rateHeaders }
        );
      }

      return timedJsonResponse(
        { success: true, data: { assessors } },
        { auth_ms: 0, db_ms: 0, cache_status: 'MISS' },
        { headers: rateHeaders }
      );
    }

    // 2. Default: Return list of all Assessment Centers and their accredited qualifications (SWR cached)
    const optionsCacheKey = 'admin_schedule_options_v1';
    const fetchAndCacheDefaultOptions = async () => {
      const centersSql = `
        SELECT
          i.id,
          i.name AS assessment_center,
          i.address,
          i.center_manager,
          i.telephone
        FROM institutions i
        WHERE i.is_assessment_center = TRUE
        ORDER BY i.name ASC
      `;

      const qualificationsSql = `
        SELECT
          aca.institution_id,
          q.id AS qualification_id,
          q.title AS qualification_title,
          aca.accreditation_number,
          aca.valid_until::text,
          CASE
            WHEN aca.valid_until < CURRENT_DATE THEN 'Expired'
            WHEN aca.valid_until < CURRENT_DATE + INTERVAL '30 days' THEN 'Expiring Soon'
            ELSE 'Active'
          END AS accreditation_status
        FROM assessment_center_accreditations aca
        JOIN qualifications q ON q.id = aca.qualification_id
        ORDER BY q.title ASC
      `;

      const allQualsSql = `
        SELECT
          q.id,
          q.title,
          s.name AS sector,
          COUNT(DISTINCT aca.institution_id) AS center_count,
          COUNT(DISTINCT pa.practitioner_id) AS assessor_count
        FROM qualifications q
        LEFT JOIN sectors s ON s.id = q.sector_id
        LEFT JOIN assessment_center_accreditations aca ON aca.qualification_id = q.id
        LEFT JOIN practitioner_accreditations pa ON pa.qualification_id = q.id
        GROUP BY q.id, q.title, s.name
        ORDER BY q.title ASC
      `;

      const [centers, centerQuals, allQuals] = await Promise.all([
        queryDb(centersSql),
        queryDb(qualificationsSql),
        queryDb(allQualsSql),
      ]);

      // Group qualifications by institution_id
      const qualsByCenter: Record<string, any[]> = {};
      centerQuals.forEach((cq) => {
        if (!qualsByCenter[cq.institution_id]) {
          qualsByCenter[cq.institution_id] = [];
        }
        qualsByCenter[cq.institution_id].push({
          id: cq.qualification_id,
          title: cq.qualification_title,
          accreditation_number: cq.accreditation_number,
          valid_until: cq.valid_until,
          status: cq.accreditation_status,
        });
      });

      const centersWithQuals = centers.map((c) => ({
        ...c,
        qualifications: qualsByCenter[c.id] || [],
      }));

      const payload = {
        success: true,
        data: {
          centers: centersWithQuals,
          allQualifications: allQuals,
        },
      };
      setCachedDirectory(optionsCacheKey, payload);
      return payload;
    };

    const cachedOptions = getCachedDirectoryWithSWR(optionsCacheKey);
    if (cachedOptions) {
      if (cachedOptions.status === 'STALE') {
        fetchAndCacheDefaultOptions().catch(() => {});
      }
      return timedJsonResponse(
        cachedOptions.data,
        { auth_ms: 0, db_ms: 0, cache_status: cachedOptions.status },
        { headers: rateHeaders }
      );
    }

    const dbStart = performance.now();
    const payload = await fetchAndCacheDefaultOptions();
    const dbMs = performance.now() - dbStart;

    return timedJsonResponse(
      payload,
      { auth_ms: 0, db_ms: dbMs, cache_status: 'MISS' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'GET /api/admin/schedules/options');
  }
}
