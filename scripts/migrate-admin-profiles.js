const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

try {
  const envContent = fs.readFileSync(path.resolve(__dirname, '../.env'), 'utf8');
  envContent.split('\n').forEach(line => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      let key = match[1];
      let value = match[2] || '';
      if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
      process.env[key] = value;
    }
  });
} catch (e) {
  console.log('Error reading .env:', e.message);
}

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const migrationSql = `
-- 1. Create admin_profiles table linked to auth.users
CREATE TABLE IF NOT EXISTS admin_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    position_title TEXT DEFAULT 'Focal Officer',
    role TEXT CHECK (role IN ('super_admin', 'focal_officer', 'viewer')) DEFAULT 'viewer',
    is_active BOOLEAN DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_admin_profiles_email ON admin_profiles(email);
CREATE INDEX IF NOT EXISTS idx_admin_profiles_role ON admin_profiles(role);
CREATE INDEX IF NOT EXISTS idx_admin_profiles_active ON admin_profiles(is_active);

-- 2. Trigger function to sync newly created auth.users into admin_profiles
CREATE OR REPLACE FUNCTION public.handle_new_admin_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.admin_profiles (id, full_name, email, position_title, role)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'position_title', 'TESD Specialist'),
        COALESCE(NEW.raw_user_meta_data->>'role', 'focal_officer')
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, admin_profiles.full_name),
        updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT OR UPDATE ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_admin_user();

-- 3. Row Level Security for admin_profiles
ALTER TABLE admin_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admins_read_profiles" ON admin_profiles;
CREATE POLICY "admins_read_profiles" ON admin_profiles
    FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS "super_admin_manage_profiles" ON admin_profiles;
CREATE POLICY "super_admin_manage_profiles" ON admin_profiles
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM admin_profiles 
            WHERE id = auth.uid() AND role = 'super_admin' AND is_active = TRUE
        )
        OR id = auth.uid()
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM admin_profiles 
            WHERE id = auth.uid() AND role = 'super_admin' AND is_active = TRUE
        )
        OR id = auth.uid()
    );
`;

async function run() {
  await client.connect();
  console.log('Connected to database to apply admin_profiles schema...');
  try {
    await client.query(migrationSql);
    console.log('admin_profiles table, triggers, and RLS policies successfully applied!');
  } catch (err) {
    console.error('Error applying admin_profiles migration:', err);
  } finally {
    await client.end();
  }
}

run();
