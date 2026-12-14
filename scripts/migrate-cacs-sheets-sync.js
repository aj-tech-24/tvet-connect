const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

try {
  const envContent = fs.readFileSync(path.resolve(__dirname, '../.env'), 'utf8');
  envContent.split('\n').forEach((line) => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      const key = match[1];
      let value = match[2] || '';
      if (value.startsWith('"') && value.endsWith('"')) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  });
} catch (e) {
  console.log('No .env file found or error reading .env:', e.message);
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('Missing DATABASE_URL in environment');
  process.exit(1);
}

const migrationSql = `
ALTER TABLE assessment_schedules
  ADD COLUMN IF NOT EXISTS modality TEXT,
  ADD COLUMN IF NOT EXISTS trep TEXT,
  ADD COLUMN IF NOT EXISTS day_name TEXT,
  ADD COLUMN IF NOT EXISTS center_name_raw TEXT,
  ADD COLUMN IF NOT EXISTS qualification_title_raw TEXT,
  ADD COLUMN IF NOT EXISTS assessor_name_raw TEXT;

ALTER TABLE assessment_schedules
  ALTER COLUMN institution_id DROP NOT NULL,
  ALTER COLUMN qualification_id DROP NOT NULL,
  ALTER COLUMN practitioner_id DROP NOT NULL,
  ALTER COLUMN modality TYPE TEXT,
  ALTER COLUMN trep TYPE TEXT,
  ALTER COLUMN day_name TYPE TEXT,
  ALTER COLUMN cacs_batch_code TYPE TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_sched_cacs_batch_code
  ON assessment_schedules(cacs_batch_code)
  WHERE cacs_batch_code IS NOT NULL;
`;

async function run() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('Connected to database for Google Sheets CACS sync migration...');
    await client.query(migrationSql);
    console.log('Successfully added modality, trep, day_name, and cacs_batch_code index!');
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
