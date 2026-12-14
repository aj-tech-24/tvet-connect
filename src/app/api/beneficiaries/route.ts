import { NextResponse } from 'next/server';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { sanitizeOptionalString, handleApiError } from '@/lib/security/sanitize';
import { getPublicBeneficiaries } from '@/lib/public-server-data';
import { timedJsonResponse } from '@/lib/server-timing';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'publicRead',
    'public-beneficiaries'
  );
  if (blocked) return blocked;

  try {
    const { searchParams } = new URL(request.url);
    const status = sanitizeOptionalString(searchParams.get('status'), 40) || 'Completed';

    const dbStart = performance.now();
    const data = await getPublicBeneficiaries(false, status);
    const dbMs = performance.now() - dbStart;

    if (!data) {
      return NextResponse.json(
        { success: false, error: 'Beneficiaries data unavailable.' },
        { status: 503, headers: rateHeaders }
      );
    }

    return timedJsonResponse(
      { success: true, data },
      { auth_ms: 0, db_ms: dbMs, cache_status: 'HIT' },
      { headers: rateHeaders },
      request
    );
  } catch (error) {
    return handleApiError(error, 'GET /api/beneficiaries');
  }
}
