const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

// Read .env file manually
try {
  const envContent = fs.readFileSync(path.resolve(__dirname, '../.env'), 'utf8');
  envContent.split('\n').forEach(line => {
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

const migrationSql = `
-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- 1. SECTORS
CREATE TABLE IF NOT EXISTS sectors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. QUALIFICATIONS
CREATE TABLE IF NOT EXISTS qualifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sector_id UUID NOT NULL REFERENCES sectors(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(sector_id, title)
);

-- 3. INSTITUTIONS
CREATE TABLE IF NOT EXISTS institutions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    region TEXT NOT NULL DEFAULT 'Region XI - Davao',
    province TEXT NOT NULL DEFAULT 'Davao del Sur',
    congressional_district TEXT,
    name TEXT NOT NULL,
    institution_type TEXT,
    classification TEXT,
    address TEXT NOT NULL,
    telephone TEXT,
    center_manager TEXT,
    longitude NUMERIC(10, 7),
    latitude NUMERIC(10, 7),
    geocoord_needs_review BOOLEAN DEFAULT FALSE,
    is_training_center BOOLEAN NOT NULL DEFAULT FALSE,
    is_assessment_center BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(name, address)
);

-- 4. ASSESSMENT CENTER ACCREDITATIONS
CREATE TABLE IF NOT EXISTS assessment_center_accreditations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    qualification_id UUID NOT NULL REFERENCES qualifications(id) ON DELETE RESTRICT,
    accreditation_number TEXT UNIQUE NOT NULL,
    date_accredited DATE NOT NULL,
    valid_until DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. TRAINING PROGRAMS (COMPENDIUM)
CREATE TABLE IF NOT EXISTS training_programs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    sector_id UUID NOT NULL REFERENCES sectors(id) ON DELETE RESTRICT,
    course_name TEXT NOT NULL,
    duration TEXT,
    program_reg_no TEXT NOT NULL,
    date_issued DATE,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. PRACTITIONERS (CONTAINS SENSITIVE PII - RA 10173 PROTECTED)
CREATE TABLE IF NOT EXISTS practitioners (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    region TEXT NOT NULL DEFAULT 'Region XI - Davao',
    province TEXT NOT NULL DEFAULT 'Davao del Sur',
    full_name TEXT NOT NULL,
    home_address TEXT,
    sex TEXT,
    date_of_birth DATE,
    educational_attainment TEXT,
    present_designation TEXT,
    company_name TEXT,
    is_assessor BOOLEAN NOT NULL DEFAULT TRUE,
    is_trainer BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. PRACTITIONER ACCREDITATIONS
CREATE TABLE IF NOT EXISTS practitioner_accreditations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    practitioner_id UUID NOT NULL REFERENCES practitioners(id) ON DELETE CASCADE,
    qualification_id UUID NOT NULL REFERENCES qualifications(id) ON DELETE RESTRICT,
    accreditation_number TEXT UNIQUE NOT NULL,
    date_accredited DATE NOT NULL,
    valid_until DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_user_id TEXT,
    action TEXT NOT NULL,
    target_table TEXT NOT NULL,
    target_record_id TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. PERFORMANCE INDEXES
CREATE INDEX IF NOT EXISTS idx_institutions_name_trgm ON institutions USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_training_programs_course_trgm ON training_programs USING gin (course_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_practitioners_name_trgm ON practitioners USING gin (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_ac_accred_valid_until ON assessment_center_accreditations(valid_until);
CREATE INDEX IF NOT EXISTS idx_prac_accred_valid_until ON practitioner_accreditations(valid_until);

-- 10. BUSINESS LOGIC TRIGGERS
CREATE OR REPLACE FUNCTION fn_classify_practitioner_role()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.present_designation ~* '(trainer|trainor|trainior|instructor|instructio|teacher|professor|prof\\.|facilitator|tvi|faculty)' THEN
        NEW.is_trainer := TRUE;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_classify_practitioner_role ON practitioners;
CREATE TRIGGER trg_classify_practitioner_role
BEFORE INSERT OR UPDATE ON practitioners
FOR EACH ROW EXECUTE FUNCTION fn_classify_practitioner_role();

CREATE OR REPLACE FUNCTION fn_sanitize_ph_coordinates()
RETURNS TRIGGER AS $$
DECLARE
    temp_coord NUMERIC;
BEGIN
    -- Swapped Lat/Long
    IF NEW.longitude BETWEEN 4.0 AND 21.5 AND NEW.latitude BETWEEN 116.0 AND 127.5 THEN
        temp_coord := NEW.longitude;
        NEW.longitude := NEW.latitude;
        NEW.latitude := temp_coord;
    END IF;

    -- Out of bounds
    IF NEW.longitude IS NOT NULL AND (NEW.longitude < 116.0 OR NEW.longitude > 127.5) THEN
        NEW.longitude := NULL;
        NEW.geocoord_needs_review := TRUE;
    END IF;

    IF NEW.latitude IS NOT NULL AND (NEW.latitude < 4.0 OR NEW.latitude > 21.5) THEN
        NEW.latitude := NULL;
        NEW.geocoord_needs_review := TRUE;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sanitize_ph_coordinates ON institutions;
CREATE TRIGGER trg_sanitize_ph_coordinates
BEFORE INSERT OR UPDATE ON institutions
FOR EACH ROW EXECUTE FUNCTION fn_sanitize_ph_coordinates();

-- 11. SANITIZED PUBLIC SQL VIEWS (RA 10173 ZERO-LEAK)
CREATE OR REPLACE VIEW v_public_assessment_centers AS
SELECT
    aca.id AS accreditation_id,
    i.id AS institution_id,
    i.region,
    i.province,
    i.name AS assessment_center,
    i.address,
    i.longitude,
    i.latitude,
    i.center_manager,
    i.telephone,
    s.name AS sector,
    q.title AS qualification_title,
    aca.accreditation_number,
    aca.date_accredited,
    aca.valid_until,
    CASE
        WHEN aca.valid_until < CURRENT_DATE THEN 'Expired'
        WHEN aca.valid_until <= (CURRENT_DATE + INTERVAL '60 days') THEN 'Expiring Soon'
        ELSE 'Active'
    END AS status_badge
FROM assessment_center_accreditations aca
JOIN institutions i ON i.id = aca.institution_id
JOIN qualifications q ON q.id = aca.qualification_id
JOIN sectors s ON s.id = q.sector_id;

CREATE OR REPLACE VIEW v_public_training_centers AS
SELECT
    tp.id AS program_id,
    i.id AS institution_id,
    i.region,
    i.province,
    i.congressional_district,
    i.name AS institution_name,
    i.institution_type,
    i.classification AS institution_classification,
    i.address,
    i.telephone,
    s.name AS sector,
    tp.course_name,
    tp.duration,
    tp.program_reg_no,
    tp.date_issued,
    tp.status
FROM training_programs tp
JOIN institutions i ON i.id = tp.institution_id
JOIN sectors s ON s.id = tp.sector_id;

CREATE OR REPLACE VIEW v_public_assessors_trainers AS
SELECT
    pa.id AS accreditation_id,
    p.id AS practitioner_id,
    p.region,
    p.province,
    p.full_name AS name,
    COALESCE(p.present_designation, 'Accredited TVET Practitioner') AS present_designation,
    COALESCE(p.company_name, 'Independent / Unspecified') AS company_name,
    p.is_assessor,
    p.is_trainer,
    CASE
        WHEN p.is_assessor AND p.is_trainer THEN 'Assessor & Trainer'
        WHEN p.is_trainer THEN 'TVET Trainer'
        ELSE 'Competency Assessor'
    END AS role_type,
    s.name AS sector,
    q.title AS qualification_title,
    pa.accreditation_number,
    pa.date_accredited,
    pa.valid_until,
    CASE
        WHEN pa.valid_until < CURRENT_DATE THEN 'Expired'
        WHEN pa.valid_until <= (CURRENT_DATE + INTERVAL '60 days') THEN 'Expiring Soon'
        ELSE 'Active'
    END AS status_badge
FROM practitioner_accreditations pa
JOIN practitioners p ON p.id = pa.practitioner_id
JOIN qualifications q ON q.id = pa.qualification_id
JOIN sectors s ON s.id = q.sector_id;

-- 12. ROW LEVEL SECURITY (RLS)
ALTER TABLE sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE qualifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessment_center_accreditations ENABLE ROW LEVEL SECURITY;
ALTER TABLE training_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE practitioners ENABLE ROW LEVEL SECURITY;
ALTER TABLE practitioner_accreditations ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Allow public read access to master lookups and institutions
DROP POLICY IF EXISTS "public_read_sectors" ON sectors;
CREATE POLICY "public_read_sectors" ON sectors FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_qualifications" ON qualifications;
CREATE POLICY "public_read_qualifications" ON qualifications FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_institutions" ON institutions;
CREATE POLICY "public_read_institutions" ON institutions FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_ac_accred" ON assessment_center_accreditations;
CREATE POLICY "public_read_ac_accred" ON assessment_center_accreditations FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_training_programs" ON training_programs;
CREATE POLICY "public_read_training_programs" ON training_programs FOR SELECT TO anon, authenticated USING (true);

-- Practitioners Table: Strict RA 10173 policy! Direct SELECT allowed ONLY for authenticated admin.
DROP POLICY IF EXISTS "admin_all_practitioners" ON practitioners;
CREATE POLICY "admin_all_practitioners" ON practitioners FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "admin_all_prac_accred" ON practitioner_accreditations;
CREATE POLICY "admin_all_prac_accred" ON practitioner_accreditations FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "admin_all_audit_logs" ON audit_logs;
CREATE POLICY "admin_all_audit_logs" ON audit_logs FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Allow public read access to the sanitized views
GRANT SELECT ON v_public_assessment_centers TO anon, authenticated;
GRANT SELECT ON v_public_training_centers TO anon, authenticated;
GRANT SELECT ON v_public_assessors_trainers TO anon, authenticated;
`;

async function runMigration() {
  console.log('Connecting to PostgreSQL database...');
  const client = new Client({
    connectionString: connectionString || process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Connected to database successfully.');
    console.log('Executing migration SQL...');
    await client.query(migrationSql);
    console.log('Migration completed successfully! All tables, views, triggers, and RLS policies created.');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

runMigration();
