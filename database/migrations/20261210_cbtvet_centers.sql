-- CBTVET Centers Registry Table & Indexes
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS cbtvet_centers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT UNIQUE NOT NULL,
    category TEXT NOT NULL DEFAULT 'Municipality',
    municipality TEXT,
    address TEXT NOT NULL,
    contact_number TEXT,
    focal_person TEXT,
    maps_url TEXT,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    updated_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE cbtvet_centers ADD COLUMN IF NOT EXISTS latitude NUMERIC(10, 7);
ALTER TABLE cbtvet_centers ADD COLUMN IF NOT EXISTS longitude NUMERIC(10, 7);

CREATE INDEX IF NOT EXISTS idx_cbtvet_municipality
    ON cbtvet_centers (municipality);

CREATE INDEX IF NOT EXISTS idx_cbtvet_category
    ON cbtvet_centers (category);

-- Enable Row Level Security (public read, authenticated write)
ALTER TABLE cbtvet_centers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_cbtvet_centers" ON cbtvet_centers;
CREATE POLICY "public_read_cbtvet_centers"
    ON cbtvet_centers FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "admin_all_cbtvet_centers" ON cbtvet_centers;
CREATE POLICY "admin_all_cbtvet_centers"
    ON cbtvet_centers FOR ALL TO authenticated USING (true) WITH CHECK (true);
