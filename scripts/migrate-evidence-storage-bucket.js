const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

// Parse .env.local / .env
for (const fileName of ['.env.local', '.env']) {
  const envPath = path.join(__dirname, '..', fileName);
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    envContent.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) {
        const idx = trimmed.indexOf('=');
        if (idx > -1) {
          const key = trimmed.slice(0, idx).trim();
          const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      }
    });
  }
}

const BUCKET_ID = 'certification-evidence';

const SQL = `
-- 1. Create or update the private Supabase Storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  '${BUCKET_ID}',
  '${BUCKET_ID}',
  false,
  8388608,
  ARRAY['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Storage RLS policies: authenticated admin sessions only
DROP POLICY IF EXISTS "cert_evidence_select_auth" ON storage.objects;
CREATE POLICY "cert_evidence_select_auth"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = '${BUCKET_ID}');

DROP POLICY IF EXISTS "cert_evidence_insert_auth" ON storage.objects;
CREATE POLICY "cert_evidence_insert_auth"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = '${BUCKET_ID}');

DROP POLICY IF EXISTS "cert_evidence_update_auth" ON storage.objects;
CREATE POLICY "cert_evidence_update_auth"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = '${BUCKET_ID}')
  WITH CHECK (bucket_id = '${BUCKET_ID}');

DROP POLICY IF EXISTS "cert_evidence_delete_auth" ON storage.objects;
CREATE POLICY "cert_evidence_delete_auth"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = '${BUCKET_ID}');

-- 3. Update certification_evidence_files metadata table to reference Supabase Storage
ALTER TABLE certification_evidence_files
  ADD COLUMN IF NOT EXISTS storage_bucket TEXT DEFAULT '${BUCKET_ID}',
  ADD COLUMN IF NOT EXISTS storage_path TEXT;

ALTER TABLE certification_evidence_files
  ALTER COLUMN file_bytes DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cert_evidence_storage_path
  ON certification_evidence_files (storage_bucket, storage_path);
`;

async function run() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('DATABASE_URL not found');
    process.exit(1);
  }

  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });

  const start = Date.now();
  const client = await pool.connect();
  try {
    await client.query(SQL);
    const bucketRes = await client.query(
      `SELECT id, name, public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = $1`,
      [BUCKET_ID]
    );
    const legacyRes = await client.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE storage_path IS NULL AND file_bytes IS NOT NULL)::int AS legacy_bytea
       FROM certification_evidence_files`
    );
    console.log(`Storage bucket migration completed in ${Date.now() - start}ms`);
    console.log('Bucket:', JSON.stringify(bucketRes.rows[0]));
    console.log('Evidence rows:', JSON.stringify(legacyRes.rows[0]));
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error('Storage bucket migration failed:', err.message);
  process.exit(1);
});
