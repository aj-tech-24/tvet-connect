import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import { parseSafeJsonBody, sanitizeOptionalString, handleApiError } from '@/lib/security/sanitize';
import { commitCacsSheetSync } from '@/lib/cacs-sheets-sync';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-cacs-sync-commit'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const rawBody = await parseSafeJsonBody(request);
    const spreadsheetId = sanitizeOptionalString(rawBody?.spreadsheetId, 100) || undefined;
    const range = sanitizeOptionalString(rawBody?.range, 100) || undefined;

    const result = await commitCacsSheetSync(actor || 'admin', spreadsheetId, range);
    revalidatePath('/schedules');

    return NextResponse.json(
      {
        success: true,
        data: result,
        message: `Synced ${result.created} new and ${result.updated} existing CACS schedules.`,
      },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'POST /api/admin/cacs-sync/commit');
  }
}
