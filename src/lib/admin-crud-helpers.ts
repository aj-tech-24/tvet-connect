import { queryDb } from '@/lib/server-db';
import { invalidateDirectoryCache } from '@/lib/directory-cache';
import { invalidateStatsCache } from '@/lib/stats-cache';
import { sanitizeString, sanitizeUuid } from '@/lib/security/sanitize';

export const EVIDENCE_STORAGE_BUCKET = 'certification-evidence';

let schemaVerified = false;

export async function ensureEvidenceSchema() {
  if (schemaVerified) return;
  try {
    await queryDb(`
      CREATE TABLE IF NOT EXISTS certification_evidence_files (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        file_size INT NOT NULL,
        storage_bucket TEXT DEFAULT '${EVIDENCE_STORAGE_BUCKET}',
        storage_path TEXT,
        file_bytes BYTEA,
        uploaded_by TEXT DEFAULT 'admin_session',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE certification_evidence_files
        ADD COLUMN IF NOT EXISTS storage_bucket TEXT DEFAULT '${EVIDENCE_STORAGE_BUCKET}',
        ADD COLUMN IF NOT EXISTS storage_path TEXT;
      ALTER TABLE certification_evidence_files
        ALTER COLUMN file_bytes DROP NOT NULL;
    `);
    schemaVerified = true;
  } catch {
    // Non-fatal fallback if already created
  }
}

export function invalidateAllServerCaches() {
  invalidateDirectoryCache();
  invalidateStatsCache();
}

export async function ensureSectorId(rawSector?: string | null): Promise<string> {
  const cleanName = sanitizeString(rawSector, 160, 'Sector') || 'General TVET';
  const existing = await queryDb(
    `SELECT id FROM sectors WHERE LOWER(name) = LOWER($1) LIMIT 1`,
    [cleanName]
  );
  if (existing.length > 0) {
    return existing[0].id;
  }

  const inserted = await queryDb(
    `INSERT INTO sectors (name)
     VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [cleanName]
  );
  return inserted[0].id;
}

export async function ensureQualificationId(
  sectorId: string,
  rawTitle: string
): Promise<string> {
  const validSectorId = sanitizeUuid(sectorId, 'Sector ID', true)!;
  const cleanTitle = sanitizeString(rawTitle, 250, 'Qualification title');
  const normTitle = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, '');

  // 1. Check exact or normalized match
  const existing = await queryDb(
    `SELECT id FROM qualifications
     WHERE LOWER(REGEXP_REPLACE(title, '[^a-zA-Z0-9]', '', 'g')) = $1
     ORDER BY (sector_id = $2::uuid) DESC, created_at ASC
     LIMIT 1`,
    [normTitle, validSectorId]
  );
  if (existing.length > 0) {
    return existing[0].id;
  }

  const inserted = await queryDb(
    `INSERT INTO qualifications (sector_id, title)
     VALUES ($1::uuid, $2)
     ON CONFLICT (sector_id, title) DO UPDATE SET title = EXCLUDED.title
     RETURNING id`,
    [validSectorId, cleanTitle]
  );
  return inserted[0].id;
}
