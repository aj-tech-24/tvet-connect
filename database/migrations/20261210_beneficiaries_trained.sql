-- Barangay Beneficiaries Trained Table & Indexes
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS barangay_beneficiaries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    source_no INTEGER,
    municipality TEXT NOT NULL,
    congressional_district TEXT NOT NULL DEFAULT '1st'
        CHECK (congressional_district IN ('1st', '2nd')),
    barangay TEXT NOT NULL,
    beneficiaries_trained INTEGER NOT NULL DEFAULT 0 CHECK (beneficiaries_trained >= 0),
    updated_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (municipality, barangay)
);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_municipality
    ON barangay_beneficiaries (municipality);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_count_desc
    ON barangay_beneficiaries (beneficiaries_trained DESC);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_district
    ON barangay_beneficiaries (congressional_district);

-- Enable Row Level Security (public read, authenticated write)
ALTER TABLE barangay_beneficiaries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_barangay_beneficiaries" ON barangay_beneficiaries;
CREATE POLICY "public_read_barangay_beneficiaries"
    ON barangay_beneficiaries FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "admin_all_barangay_beneficiaries" ON barangay_beneficiaries;
CREATE POLICY "admin_all_barangay_beneficiaries"
    ON barangay_beneficiaries FOR ALL TO authenticated USING (true) WITH CHECK (true);
