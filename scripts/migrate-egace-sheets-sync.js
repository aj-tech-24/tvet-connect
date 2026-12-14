const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

function loadEnvFile() {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    let v = trimmed.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

async function migrate() {
  loadEnvFile();
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS egace_beneficiary_status_counts (
        training_status TEXT NOT NULL,
        municipality TEXT NOT NULL,
        congressional_district TEXT NOT NULL,
        barangay TEXT NOT NULL,
        beneficiaries_trained INT NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (training_status, municipality, barangay)
      );
      CREATE INDEX IF NOT EXISTS idx_egace_status_counts_status
        ON egace_beneficiary_status_counts (training_status);
      DELETE FROM barangay_beneficiaries WHERE source_no IS NULL;
    `);
    console.log('Migration complete: egace_beneficiary_status_counts ready and uncleaned duplicates removed.');
  } finally {
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
