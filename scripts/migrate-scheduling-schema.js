const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

// Read .env file manually
try {
  const envContent = fs.readFileSync(path.resolve(__dirname, '../.env'), 'utf8');
  envContent.split('\n').forEach((line) => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      let key = match[1];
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
-- Assessment Schedules Table
CREATE TABLE IF NOT EXISTS assessment_schedules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
    qualification_id UUID NOT NULL REFERENCES qualifications(id) ON DELETE RESTRICT,
    practitioner_id UUID NOT NULL REFERENCES practitioners(id) ON DELETE RESTRICT,
    assessment_date DATE NOT NULL,
    start_time TIME WITHOUT TIME ZONE DEFAULT '08:00:00',
    end_time TIME WITHOUT TIME ZONE DEFAULT '17:00:00',
    candidate_count INTEGER NOT NULL DEFAULT 10 CHECK (candidate_count > 0 AND candidate_count <= 50),
    status VARCHAR(30) NOT NULL DEFAULT 'Scheduled' 
        CHECK (status IN ('Scheduled', 'In Progress', 'Completed', 'Cancelled', 'Rescheduled')),
    venue_notes TEXT,
    cancellation_reason TEXT,
    created_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indices for rapid querying and conflict detection
CREATE INDEX IF NOT EXISTS idx_sched_date ON assessment_schedules(assessment_date);
CREATE INDEX IF NOT EXISTS idx_sched_practitioner_date ON assessment_schedules(practitioner_id, assessment_date);
CREATE INDEX IF NOT EXISTS idx_sched_institution_date ON assessment_schedules(institution_id, assessment_date);
CREATE INDEX IF NOT EXISTS idx_sched_status ON assessment_schedules(status);
`;

async function run() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('Connected to database for scheduling migration...');
    await client.query(migrationSql);
    console.log('Successfully created assessment_schedules table and indices!');
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
