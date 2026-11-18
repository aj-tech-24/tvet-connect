import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { queryDb } from '@/lib/server-db';
import { createClient } from '@/lib/supabase/server';
import {
  ensureEvidenceSchema,
  EVIDENCE_STORAGE_BUCKET,
} from '@/lib/admin-crud-helpers';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { stripControlChars, handleApiError } from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB

export async function POST(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'upload',
    'admin-evidence-upload'
  );
  if (blocked) return blocked;

  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized curator session.' },
        { status: 401, headers: rateHeaders }
      );
    }

    await ensureEvidenceSchema();

    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: 'Please select an evidence file to upload.' },
        { status: 400, headers: rateHeaders }
      );
    }

    const mimeType = stripControlChars(file.type || '').toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Unsupported file type. Upload PDF, JPG, PNG, or WebP.',
        },
        { status: 400, headers: rateHeaders }
      );
    }

    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        {
          success: false,
          error: 'Evidence file must be under 8 MB.',
        },
        { status: 400, headers: rateHeaders }
      );
    }

    const baseSafeName =
      stripControlChars(file.name)
        .replace(/\.\.+/g, '.')
        .replace(/[^\w.\-() ]+/g, '_')
        .slice(0, 180) || 'evidence';
    const pathSafeName = baseSafeName.replace(/\s+/g, '_').slice(0, 140);

    const fileId = crypto.randomUUID();
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const storagePath = `${year}/${month}/${fileId}_${pathSafeName}`;

    const bytes = new Uint8Array(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from(EVIDENCE_STORAGE_BUCKET)
      .upload(storagePath, bytes, {
        contentType: mimeType,
        upsert: false,
        cacheControl: '3600',
      });

    if (uploadError) {
      console.error('Supabase Storage upload error:', uploadError);
      return NextResponse.json(
        {
          success: false,
          error: 'Failed to store certification evidence file.',
        },
        { status: 500, headers: rateHeaders }
      );
    }

    let saved: any;
    try {
      const rows = await queryDb(
        `INSERT INTO certification_evidence_files (
          id, file_name, mime_type, file_size, storage_bucket, storage_path, file_bytes, uploaded_by
        ) VALUES ($1::uuid, $2, $3, $4, $5, $6, NULL, $7)
        RETURNING id, file_name, mime_type, file_size, storage_bucket, storage_path, created_at`,
        [
          fileId,
          baseSafeName,
          mimeType,
          file.size,
          EVIDENCE_STORAGE_BUCKET,
          storagePath,
          user.email || user.id,
        ]
      );
      saved = rows[0];
    } catch (dbError) {
      await supabase.storage
        .from(EVIDENCE_STORAGE_BUCKET)
        .remove([storagePath])
        .catch(() => {});
      throw dbError;
    }

    queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        user.email || user.id,
        'UPLOAD_CERTIFICATION_EVIDENCE',
        'certification_evidence_files',
        saved.id,
        JSON.stringify({
          file_name: saved.file_name,
          mime_type: saved.mime_type,
          file_size: saved.file_size,
          storage_bucket: saved.storage_bucket,
          storage_path: saved.storage_path,
        }),
      ]
    ).catch(() => {});

    return NextResponse.json(
      {
        success: true,
        evidence: {
          id: saved.id,
          file_name: saved.file_name,
          mime_type: saved.mime_type,
          file_size: saved.file_size,
          storage_bucket: saved.storage_bucket,
          storage_path: saved.storage_path,
          uploaded_at: saved.created_at,
          url: `/api/admin/evidence/${saved.id}`,
        },
      },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'Failed to upload evidence');
  }
}
