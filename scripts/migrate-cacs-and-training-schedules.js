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
-- 1. Extend assessment_schedules with CACS status, batch code, capacity tracking, and public visibility
ALTER TABLE assessment_schedules
  ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS cacs_batch_code VARCHAR(60),
  ADD COLUMN IF NOT EXISTS cacs_status VARCHAR(60) NOT NULL DEFAULT 'Open for Application',
  ADD COLUMN IF NOT EXISTS occupied_slots INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS assessed_count INTEGER,
  ADD COLUMN IF NOT EXISTS competent_count INTEGER,
  ADD COLUMN IF NOT EXISTS cacs_updated_at TIMESTAMPTZ DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_assessment_cacs_status'
  ) THEN
    ALTER TABLE assessment_schedules
      ADD CONSTRAINT chk_assessment_cacs_status CHECK (
        cacs_status IN (
          'Open for Application',
          'Screening / Document Verification',
          'Confirmed for Assessment',
          'Assessment Ongoing',
          'CACS Result Encoding',
          'Results Released / Ready for Claiming',
          'Closed'
        )
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_sched_public_date
  ON assessment_schedules(is_public, assessment_date);

-- 2. Create training_schedules table for TVI Training Batches
CREATE TABLE IF NOT EXISTS training_schedules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  qualification_id UUID REFERENCES qualifications(id) ON DELETE RESTRICT,
  training_program_id UUID REFERENCES training_programs(id) ON DELETE SET NULL,
  course_name TEXT,
  sector TEXT,
  practitioner_id UUID REFERENCES practitioners(id) ON DELETE SET NULL,
  batch_code VARCHAR(60),
  scholarship_type VARCHAR(40) NOT NULL DEFAULT 'Regular',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  schedule_days VARCHAR(80) DEFAULT 'Mon-Fri · 8:00 AM - 5:00 PM',
  slot_capacity INTEGER NOT NULL DEFAULT 25 CHECK (slot_capacity > 0 AND slot_capacity <= 100),
  enrolled_count INTEGER NOT NULL DEFAULT 0 CHECK (enrolled_count >= 0),
  status VARCHAR(30) NOT NULL DEFAULT 'Enrolling'
    CHECK (status IN ('Enrolling', 'Ongoing', 'Completed', 'Cancelled', 'Postponed')),
  enrollment_requirements TEXT,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE training_schedules
  ALTER COLUMN qualification_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS training_program_id UUID REFERENCES training_programs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS course_name TEXT,
  ADD COLUMN IF NOT EXISTS sector TEXT;

CREATE INDEX IF NOT EXISTS idx_train_sched_dates
  ON training_schedules(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_train_sched_institution
  ON training_schedules(institution_id, start_date);
CREATE INDEX IF NOT EXISTS idx_train_sched_public_status
  ON training_schedules(is_public, status);
`;

async function run() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('Connected to database for CACS & Training Schedules migration...');
    await client.query(migrationSql);
    console.log('Successfully applied CACS & Training Schedules schema migration!');
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
