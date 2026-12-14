import { requireAdminSession } from '@/lib/security/admin-auth';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { handleApiError } from '@/lib/security/sanitize';
import { getPublicBeneficiaries } from '@/lib/public-server-data';
import { timedJsonResponse } from '@/lib/server-timing';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-beneficiaries'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const isFresh =
      searchParams.get('fresh') === 'true' ||
      request.headers.get('cache-control') === 'no-cache';

    const status = searchParams.get('status') || 'Completed';
    const dbStart = performance.now();
    const data = await getPublicBeneficiaries(isFresh, status);
    const dbMs = performance.now() - dbStart;

    return timedJsonResponse(
      { success: true, data },
      { auth_ms: 0, db_ms: dbMs, cache_status: isFresh ? 'MISS' : 'HIT' },
      { headers: rateHeaders },
      request
    );
  } catch (error) {
    return handleApiError(error, 'GET /api/admin/beneficiaries');
  }
}
