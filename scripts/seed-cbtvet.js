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

const SEED_CENTERS = [
  {
    name: 'CBTVET Center - LGU Matanao',
    category: 'Municipality',
    municipality: 'Matanao',
    address: 'P659+R3F, Matanao, Davao del Sur',
    contact_number: '09392862111',
    focal_person: 'Michael Mark Dela Victoria',
    maps_url: 'https://maps.app.goo.gl/WcaboXCzorqy2FJv6',
    latitude: 6.709562,
    longitude: 125.217687,
  },
  {
    name: 'CBTVET Center- LGU Malalag',
    category: 'Municipality',
    municipality: 'Malalag',
    address: 'HCR2+C76, Municipal Hall, Malalag, Davao del Sur, Malalag, Lalawigan ng Davao del Sur',
    contact_number: '09125867022',
    focal_person: 'Juanzo Calumpong',
    maps_url: null,
    latitude: 6.591063,
    longitude: 125.400687,
  },
  {
    name: 'CBTVET Center- LGU Sta Cruz',
    category: 'Municipality',
    municipality: 'Sta. Cruz',
    address: 'RCR7+FF, Santa Cruz, Davao del Sur',
    contact_number: null,
    focal_person: 'Maria Cheryl Serenatas',
    maps_url: null,
    latitude: 6.841188,
    longitude: 125.413687,
  },
];

async function run() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('Connected to database for cbtvet_centers seed...');
    await client.query('BEGIN');
    const res = await client.query(
      `INSERT INTO cbtvet_centers (
         name, category, municipality, address, contact_number, focal_person, maps_url, latitude, longitude, updated_by, updated_at
       )
       SELECT
         u.name, u.category, u.municipality, u.address, u.contact_number, u.focal_person, u.maps_url, u.latitude, u.longitude, 'seed-script', NOW()
       FROM unnest(
         $1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::numeric[], $9::numeric[]
       ) AS u(name, category, municipality, address, contact_number, focal_person, maps_url, latitude, longitude)
       ON CONFLICT (name) DO UPDATE SET
         category = EXCLUDED.category,
         municipality = EXCLUDED.municipality,
         address = EXCLUDED.address,
         contact_number = EXCLUDED.contact_number,
         focal_person = EXCLUDED.focal_person,
         maps_url = EXCLUDED.maps_url,
         latitude = EXCLUDED.latitude,
         longitude = EXCLUDED.longitude,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING id`,
      [
        SEED_CENTERS.map((c) => c.name),
        SEED_CENTERS.map((c) => c.category),
        SEED_CENTERS.map((c) => c.municipality),
        SEED_CENTERS.map((c) => c.address),
        SEED_CENTERS.map((c) => c.contact_number),
        SEED_CENTERS.map((c) => c.focal_person),
        SEED_CENTERS.map((c) => c.maps_url),
        SEED_CENTERS.map((c) => c.latitude),
        SEED_CENTERS.map((c) => c.longitude),
      ]
    );
    await client.query('COMMIT');
    console.log(`Seeded ${res.rowCount} cbtvet_centers rows successfully!`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Seed failed:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
