const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

// Parse .env directly
const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  envContent.split('\n').forEach(line => {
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

async function run() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('DATABASE_URL not found in .env');
    process.exit(1);
  }

  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });

  const sqlPath = path.join(
    __dirname,
    '..',
    'database',
    'migrations',
    '20261117_performance_indexes.sql'
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');

  console.log('Applying high-performance database indexes...');
  const start = Date.now();
  const client = await pool.connect();
  try {
    await client.query(sql);
    console.log(`✓ All performance indexes successfully applied and tables analyzed in ${Date.now() - start}ms!`);
  } catch (err) {
    console.error('Error applying indexes:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

run();
