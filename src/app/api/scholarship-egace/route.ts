import { NextResponse } from 'next/server';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { handleApiError } from '@/lib/security/sanitize';
import { getPublicScholarshipEgace } from '@/lib/scholarship-egace-sheets';
import { getCachedScholarshipEgaceWithSWR } from '@/lib/scholarship-egace-cache';
import { timedJsonResponse } from '@/lib/server-timing';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'publicRead',
    'public-scholarship-egace'
  );
  if (blocked) return blocked;

  try {
    const hadCache = getCachedScholarshipEgaceWithSWR();
    const start = performance.now();
    const data = await getPublicScholarshipEgace(false);
    const dbMs = performance.now() - start;

    if (!data) {
      return NextResponse.json(
        {
          success: false,
          error: 'Scholarship EGACE accomplishment data unavailable.',
        },
        { status: 503, headers: rateHeaders }
      );
    }

    return timedJsonResponse(
      { success: true, data },
      {
        auth_ms: 0,
        db_ms: dbMs,
        cache_status: hadCache ? hadCache.status : 'MISS',
      },
      { headers: rateHeaders },
      request
    );
  } catch (error) {
    return handleApiError(error, 'GET /api/scholarship-egace');
  }
}
