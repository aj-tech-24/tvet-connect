import { NextResponse } from 'next/server';
import { queryDb } from '@/lib/server-db';
import { createClient } from '@/lib/supabase/server';
import { EVIDENCE_STORAGE_BUCKET } from '@/lib/admin-crud-helpers';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { sanitizeUuid, stripControlChars, handleApiError } from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-evidence-get'
  );
  if (blocked) return blocked;

  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401, headers: rateHeaders }
      );
    }

    const fileId = sanitizeUuid(params.id, 'Evidence ID', true)!;

    const rows = await queryDb(
      `SELECT id, file_name, mime_type, file_size, storage_bucket, storage_path, file_bytes
       FROM certification_evidence_files
       WHERE id = $1::uuid
       LIMIT 1`,
      [fileId]
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Evidence file not found' },
        { status: 404, headers: rateHeaders }
      );
    }

    const doc = rows[0];
    const { searchParams } = new URL(request.url);
    const forceDownload = searchParams.get('download') === '1';
    const safeName = stripControlChars(doc.file_name || 'evidence').replace(/["\r\n]/g, '');
    const bucket = doc.storage_bucket || EVIDENCE_STORAGE_BUCKET;

    let payload: ArrayBuffer | Uint8Array | null = null;

    if (doc.storage_path) {
      const { data: blob, error: downloadError } = await supabase.storage
        .from(bucket)
        .download(doc.storage_path);

      if (!downloadError && blob) {
        payload = await blob.arrayBuffer();
      } else if (doc.file_bytes) {
        payload = new Uint8Array(doc.file_bytes);
      } else {
        console.error('Supabase Storage download error:', downloadError);
        return NextResponse.json(
          { success: false, error: 'Evidence file could not be retrieved from storage' },
          { status: 404, headers: rateHeaders }
        );
      }
    } else if (doc.file_bytes) {
      const uint8 = new Uint8Array(doc.file_bytes);
      payload = uint8;
      const cleanName =
        safeName.replace(/[^\w.\-() ]+/g, '_').replace(/\s+/g, '_').slice(0, 140) ||
        'evidence';
      const migratedPath = `legacy/${doc.id}_${cleanName}`;

      supabase.storage
        .from(EVIDENCE_STORAGE_BUCKET)
        .upload(migratedPath, uint8, {
          contentType: doc.mime_type || 'application/octet-stream',
          upsert: true,
        })
        .then(({ error }) => {
          if (!error) {
            return queryDb(
              `UPDATE certification_evidence_files
               SET storage_bucket = $1, storage_path = $2, file_bytes = NULL
               WHERE id = $3::uuid`,
              [EVIDENCE_STORAGE_BUCKET, migratedPath, doc.id]
            );
          }
        })
        .catch(() => {});
    }

    if (!payload) {
      return NextResponse.json(
        { success: false, error: 'Evidence file content is empty' },
        { status: 404, headers: rateHeaders }
      );
    }

    const byteLength = payload.byteLength;

    return new Response(payload as BodyInit, {
      status: 200,
      headers: {
        ...rateHeaders,
        'Content-Type': doc.mime_type || 'application/octet-stream',
        'Content-Length': String(doc.file_size || byteLength),
        'Content-Disposition': `${
          forceDownload ? 'attachment' : 'inline'
        }; filename="${safeName}"`,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return handleApiError(error, 'Error serving evidence file');
  }
}
