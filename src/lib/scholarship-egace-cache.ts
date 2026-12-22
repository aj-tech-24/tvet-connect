import type { ScholarshipEgaceDataset } from './scholarship-egace-utils';

/**
 * Server-side Stale-While-Revalidate cache for TESDA Davao del Sur
 * Scholarship EGACE physical accomplishment data.
 */

interface ScholarshipEgaceCacheEntry {
  data: ScholarshipEgaceDataset;
  timestamp: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __tvetScholarshipEgaceCache: ScholarshipEgaceCacheEntry | undefined;
}

const FRESH_TTL_MS = 60 * 1000; // 60 seconds fresh
const STALE_TTL_MS = 5 * 60 * 1000; // 5 minutes stale-while-revalidate

export function getCachedScholarshipEgaceWithSWR(): {
  data: ScholarshipEgaceDataset;
  status: 'HIT' | 'STALE';
} | null {
  const entry = globalThis.__tvetScholarshipEgaceCache;
  if (!entry) return null;

  const age = Date.now() - entry.timestamp;
  if (age > STALE_TTL_MS) {
    globalThis.__tvetScholarshipEgaceCache = undefined;
    return null;
  }

  return {
    data: entry.data,
    status: age <= FRESH_TTL_MS ? 'HIT' : 'STALE',
  };
}

export function setCachedScholarshipEgace(data: ScholarshipEgaceDataset): void {
  globalThis.__tvetScholarshipEgaceCache = {
    data,
    timestamp: Date.now(),
  };
}

export function invalidateScholarshipEgaceCache(): void {
  globalThis.__tvetScholarshipEgaceCache = undefined;
}
