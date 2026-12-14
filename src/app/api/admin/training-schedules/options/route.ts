import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import { handleApiError } from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-training-schedules-options'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const centersSql = `
      SELECT
        i.id,
        i.name AS training_center,
        i.address,
        i.telephone
      FROM institutions i
      WHERE i.is_training_center = TRUE
         OR EXISTS (
           SELECT 1 FROM training_programs tp WHERE tp.institution_id = i.id
         )
      ORDER BY i.name ASC
    `;

    const programsSql = `
      SELECT
        tp.id,
        tp.institution_id,
        tp.course_name AS title,
        COALESCE(s.name, 'General') AS sector,
        tp.status
      FROM training_programs tp
      LEFT JOIN sectors s ON s.id = tp.sector_id
      ORDER BY tp.course_name ASC
    `;

    const trainersSql = `
      SELECT id, full_name, company_name
      FROM practitioners
      WHERE is_trainer = TRUE
      ORDER BY full_name ASC
    `;

    const [centers, programs, trainers] = await Promise.all([
      queryDb(centersSql),
      queryDb(programsSql),
      queryDb(trainersSql),
    ]);

    const qualsByCenter = new Map<string, any[]>();
    for (const p of programs) {
      if (!qualsByCenter.has(p.institution_id)) {
        qualsByCenter.set(p.institution_id, []);
      }
      qualsByCenter.get(p.institution_id)!.push({
        id: p.id,
        title: p.title,
        sector: p.sector,
        status: p.status,
      });
    }

    const enrichedCenters = centers.map((c: any) => ({
      ...c,
      qualifications: qualsByCenter.get(c.id) || [],
    }));

    return timedJsonResponse(
      { success: true, data: { centers: enrichedCenters, trainers } },
      { auth_ms: 0, db_ms: 0, cache_status: 'MISS' },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'GET /api/admin/training-schedules/options');
  }
}
