const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

// Parse .env / .env.local
for (const fileName of ['.env.local', '.env']) {
  const envPath = path.join(__dirname, '..', fileName);
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    envContent.split('\n').forEach((line) => {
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

const SQL = `
CREATE TABLE IF NOT EXISTS certification_evidence_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INT NOT NULL,
  file_bytes BYTEA NOT NULL,
  uploaded_by TEXT DEFAULT 'admin_session',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE certification_evidence_files ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin_all_evidence" ON certification_evidence_files;
CREATE POLICY "admin_all_evidence" ON certification_evidence_files
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

ALTER TABLE institutions
  ADD COLUMN IF NOT EXISTS evidence_file_id UUID REFERENCES certification_evidence_files(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS evidence_name TEXT,
  ADD COLUMN IF NOT EXISTS evidence_mime TEXT,
  ADD COLUMN IF NOT EXISTS evidence_uploaded_at TIMESTAMPTZ;

ALTER TABLE assessment_center_accreditations
  ADD COLUMN IF NOT EXISTS evidence_file_id UUID REFERENCES certification_evidence_files(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS evidence_name TEXT,
  ADD COLUMN IF NOT EXISTS evidence_mime TEXT,
  ADD COLUMN IF NOT EXISTS evidence_uploaded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS renewal_notes TEXT;

ALTER TABLE training_programs
  ADD COLUMN IF NOT EXISTS evidence_file_id UUID REFERENCES certification_evidence_files(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS evidence_name TEXT,
  ADD COLUMN IF NOT EXISTS evidence_mime TEXT,
  ADD COLUMN IF NOT EXISTS evidence_uploaded_at TIMESTAMPTZ;

ALTER TABLE practitioners
  ADD COLUMN IF NOT EXISTS evidence_file_id UUID REFERENCES certification_evidence_files(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS evidence_name TEXT,
  ADD COLUMN IF NOT EXISTS evidence_mime TEXT,
  ADD COLUMN IF NOT EXISTS evidence_uploaded_at TIMESTAMPTZ;

ALTER TABLE practitioner_accreditations
  ADD COLUMN IF NOT EXISTS evidence_file_id UUID REFERENCES certification_evidence_files(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS evidence_name TEXT,
  ADD COLUMN IF NOT EXISTS evidence_mime TEXT,
  ADD COLUMN IF NOT EXISTS evidence_uploaded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS renewal_notes TEXT;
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
    console.log(`Evidence schema migration applied in ${Date.now() - start}ms.`);
  } catch (err) {
    console.error('Evidence schema migration error:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

run();
