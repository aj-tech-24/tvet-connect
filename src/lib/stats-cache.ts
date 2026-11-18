/**
 * Server-side Stale-While-Revalidate cache for aggregated provincial statistics.
 */

interface StatsCacheEntry {
  data: any;
  timestamp: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __tvetStatsCache: StatsCacheEntry | null | undefined;
}

const STATS_FRESH_TTL_MS = 5 * 60 * 1000; // 5 minutes fresh
const STATS_STALE_TTL_MS = 30 * 60 * 1000; // 30 minutes stale-while-revalidate

export function getCachedStatsWithSWR(): { data: any; status: 'HIT' | 'STALE' } | null {
  const entry = globalThis.__tvetStatsCache;
  if (!entry) return null;

  const age = Date.now() - entry.timestamp;
  if (age > STATS_STALE_TTL_MS) {
    globalThis.__tvetStatsCache = null;
    return null;
  }

  return {
    data: entry.data,
    status: age <= STATS_FRESH_TTL_MS ? 'HIT' : 'STALE',
  };
}

export function getCachedStats(): any | null {
  const res = getCachedStatsWithSWR();
  return res ? res.data : null;
}

export function setCachedStats(data: any) {
  globalThis.__tvetStatsCache = { data, timestamp: Date.now() };
}

export function invalidateStatsCache() {
  globalThis.__tvetStatsCache = null;
}
