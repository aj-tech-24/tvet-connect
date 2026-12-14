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

const TRANSIENT_PG_CODES = new Set(['57P01', '57P02', '57P03', '08000', '08003', '08006']);

function isTransientConnectionError(err: any): boolean {
  if (!err) return false;
  if (err.code && TRANSIENT_PG_CODES.has(String(err.code))) return true;
  const msg = String(err.message || '').toLowerCase();
  return (
    msg.includes('connection terminated') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('timeout exceeded when trying to connect') ||
    msg.includes('socket hang up')
  );
}

function isReadOnlyQuery(sql: string): boolean {
  const trimmed = sql.trimStart().toUpperCase();
  return trimmed.startsWith('SELECT') || trimmed.startsWith('WITH');
}

export async function queryDb<T extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<T[]> {
  const p = getDbPool();
  try {
    const res = await p.query<T>(text, params);
    return res.rows;
  } catch (err) {
    // Auto-retry once on transient network/pool drops for read-only queries to improve uptime
    if (isReadOnlyQuery(text) && isTransientConnectionError(err)) {
      console.warn('[pg-pool] Transient read error, retrying once:', (err as Error).message);
      await new Promise((r) => setTimeout(r, 150));
      const retryRes = await p.query<T>(text, params);
      return retryRes.rows;
    }
    throw err;
  }
}
