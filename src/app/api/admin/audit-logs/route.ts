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
    'admin-audit-logs'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const rows = await queryDb(`
      SELECT * FROM audit_logs
      ORDER BY created_at DESC
      LIMIT 100
    `);

    return NextResponse.json({ success: true, data: rows }, { headers: rateHeaders });
  } catch (error) {
    return handleApiError(error, 'Error fetching audit logs');
  }
}
