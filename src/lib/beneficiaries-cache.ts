import type { BeneficiariesDatasetResponse } from './beneficiaries-utils';

/**
 * Server-side Stale-While-Revalidate cache for barangay beneficiaries analytics.
 */

interface BeneficiariesCacheEntry {
  data: BeneficiariesDatasetResponse;
  timestamp: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __tvetBeneficiariesCache: BeneficiariesCacheEntry | null | undefined;
}

const FRESH_TTL_MS = 5 * 60 * 1000; // 5 minutes fresh
const STALE_TTL_MS = 30 * 60 * 1000; // 30 minutes stale-while-revalidate

export function getCachedBeneficiariesWithSWR(): {
  data: BeneficiariesDatasetResponse;
  status: 'HIT' | 'STALE';
} | null {
  const entry = globalThis.__tvetBeneficiariesCache;
  if (!entry) return null;

  const age = Date.now() - entry.timestamp;
  if (age > STALE_TTL_MS) {
    globalThis.__tvetBeneficiariesCache = null;
    return null;
  }

  return {
    data: entry.data,
    status: age <= FRESH_TTL_MS ? 'HIT' : 'STALE',
  };
}

export function setCachedBeneficiaries(data: BeneficiariesDatasetResponse) {
  globalThis.__tvetBeneficiariesCache = { data, timestamp: Date.now() };
}

export function invalidateBeneficiariesCache() {
  globalThis.__tvetBeneficiariesCache = null;
}
