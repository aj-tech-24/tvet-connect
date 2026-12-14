import { NextResponse } from 'next/server';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import { parseSafeJsonBody, sanitizeOptionalString, handleApiError } from '@/lib/security/sanitize';
import {
  getGoogleSheetsConfigStatus,
  previewCacsSheetSync,
} from '@/lib/cacs-sheets-sync';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-cacs-sync-status'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  const status = getGoogleSheetsConfigStatus();
  return NextResponse.json({ success: true, data: status }, { headers: rateHeaders });
}

export async function POST(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-cacs-sync-preview'
  );
  if (blocked) return blocked;

  const { unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const rawBody = await parseSafeJsonBody(request);
    const spreadsheetId = sanitizeOptionalString(rawBody?.spreadsheetId, 100) || undefined;
    const range = sanitizeOptionalString(rawBody?.range, 100) || undefined;

    const preview = await previewCacsSheetSync(spreadsheetId, range);
    return NextResponse.json({ success: true, data: preview }, { headers: rateHeaders });
  } catch (error) {
    return handleApiError(error, 'POST /api/admin/cacs-sync/preview');
  }
}
