import { NextResponse } from 'next/server';
import { queryDb } from '@/lib/server-db';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import { handleApiError } from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-gad-reports'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const [sexBreakdown, ageBreakdown, roleBySex, educationBreakdown] =
      await Promise.all([
        queryDb(`
          SELECT
            COALESCE(sex, 'Unspecified') AS sex,
            COUNT(*) AS count
          FROM practitioners
          GROUP BY sex
          ORDER BY count DESC
        `),
        queryDb(`
          SELECT
            CASE
              WHEN date_of_birth IS NULL THEN 'Unknown'
              WHEN date_part('year', age(CURRENT_DATE, date_of_birth)) < 30 THEN 'Under 30'
              WHEN date_part('year', age(CURRENT_DATE, date_of_birth)) BETWEEN 30 AND 39 THEN '30 - 39'
              WHEN date_part('year', age(CURRENT_DATE, date_of_birth)) BETWEEN 40 AND 49 THEN '40 - 49'
              WHEN date_part('year', age(CURRENT_DATE, date_of_birth)) BETWEEN 50 AND 59 THEN '50 - 59'
              ELSE '60 and above'
            END AS age_group,
            COUNT(*) AS count,
            COUNT(*) FILTER (WHERE sex = 'Male') AS male_count,
            COUNT(*) FILTER (WHERE sex = 'Female') AS female_count
          FROM practitioners
          GROUP BY age_group
          ORDER BY age_group ASC
        `),
        queryDb(`
          SELECT
            CASE
              WHEN is_assessor AND is_trainer THEN 'Assessor & Trainer'
              WHEN is_trainer THEN 'TVET Trainer'
              ELSE 'Competency Assessor'
            END AS role_type,
            COUNT(*) AS total,
            COUNT(*) FILTER (WHERE sex = 'Male') AS male,
            COUNT(*) FILTER (WHERE sex = 'Female') AS female
          FROM practitioners
          GROUP BY role_type
        `),
        queryDb(`
          SELECT
            COALESCE(educational_attainment, 'Unspecified') AS education,
            COUNT(*) AS count
          FROM practitioners
          GROUP BY educational_attainment
          ORDER BY count DESC
          LIMIT 10
        `),
      ]);

    return NextResponse.json(
      {
        success: true,
        data: {
          sexBreakdown,
          ageBreakdown,
          roleBySex,
          educationBreakdown,
        },
      },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'Error fetching GAD reports');
  }
}
