import type { BeneficiariesDatasetResponse } from './beneficiaries-utils';

/**
 * Server-side Stale-While-Revalidate cache for barangay beneficiaries analytics,
 * keyed by Training Status filter (default: 'Completed').
 */

interface BeneficiariesCacheEntry {
  data: BeneficiariesDatasetResponse;
  timestamp: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __tvetBeneficiariesCacheMap: Map<string, BeneficiariesCacheEntry> | undefined;
}

const FRESH_TTL_MS = 15 * 1000; // 15 seconds fresh
const STALE_TTL_MS = 5 * 60 * 1000; // 5 minutes stale-while-revalidate

function getStore(): Map<string, BeneficiariesCacheEntry> {
  if (!globalThis.__tvetBeneficiariesCacheMap) {
    globalThis.__tvetBeneficiariesCacheMap = new Map<string, BeneficiariesCacheEntry>();
  }
  return globalThis.__tvetBeneficiariesCacheMap;
}

export function getCachedBeneficiariesWithSWR(statusKey = 'Completed'): {
  data: BeneficiariesDatasetResponse;
  status: 'HIT' | 'STALE';
} | null {
  const store = getStore();
  const entry = store.get(statusKey);
  if (!entry) return null;

  const age = Date.now() - entry.timestamp;
  if (age > STALE_TTL_MS) {
    store.delete(statusKey);
    return null;
  }

  return {
    data: entry.data,
    status: age <= FRESH_TTL_MS ? 'HIT' : 'STALE',
  };
}

export function setCachedBeneficiaries(
  data: BeneficiariesDatasetResponse,
  statusKey = 'Completed'
) {
  getStore().set(statusKey, { data, timestamp: Date.now() });
}

export function invalidateBeneficiariesCache() {
  getStore().clear();
}
