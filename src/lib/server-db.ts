import { Pool, type QueryResultRow } from 'pg';

declare global {
  // Preserve singleton PostgreSQL connection pool across Next.js HMR reloads
  // eslint-disable-next-line no-var
  var __tvetPgPool: Pool | undefined;
}

export function getDbPool(): Pool {
  if (!globalThis.__tvetPgPool) {
    const connectionString = process.env.DATABASE_URL;
    const createdPool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
      max: 20,
      min: 2,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      statement_timeout: 15000,
    });

    createdPool.on('error', (err) => {
      console.error('[pg-pool] Unexpected idle client error (auto-recovering):', err.message);
    });

    globalThis.__tvetPgPool = createdPool;
  }

  return globalThis.__tvetPgPool;
}

export function getPoolMetrics() {
  const p = getDbPool();
  return {
    totalCount: p.totalCount,
    idleCount: p.idleCount,
    waitingCount: p.waitingCount,
  };
}

export async function queryDb<T extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<T[]> {
  const p = getDbPool();
  const res = await p.query<T>(text, params);
  return res.rows;
}
