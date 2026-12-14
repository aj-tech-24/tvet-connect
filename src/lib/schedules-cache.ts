/**
 * Bounded SWR Server-Side Cache for Public Assessment & Training Schedules + CACS Status.
 */

export interface ScheduleCacheLookup<T> {
  data: T;
  status: 'HIT' | 'STALE';
}

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __tvetSchedulesCache: Map<string, CacheEntry<any>> | undefined;
}

const MAX_CACHE_ENTRIES = 32;
const DEFAULT_FRESH_TTL_MS = 30 * 1000; // 30 seconds fresh (invalidated immediately on any write/sync diff)
const DEFAULT_STALE_TTL_MS = 5 * 60 * 1000; // 5 minutes stale-while-revalidate for instant page loads

function getCacheStore(): Map<string, CacheEntry<any>> {
  if (!globalThis.__tvetSchedulesCache) {
    globalThis.__tvetSchedulesCache = new Map<string, CacheEntry<any>>();
  }
  return globalThis.__tvetSchedulesCache;
}

export function getCachedSchedulesWithSWR<T = any>(
  key: string,
  freshTtlMs = DEFAULT_FRESH_TTL_MS,
  staleTtlMs = DEFAULT_STALE_TTL_MS
): ScheduleCacheLookup<T> | null {
  const store = getCacheStore();
  const entry = store.get(key);
  if (!entry) return null;

  const age = Date.now() - entry.timestamp;
  if (age > staleTtlMs) {
    store.delete(key);
    return null;
  }

  store.delete(key);
  store.set(key, entry);

  return {
    data: entry.data,
    status: age <= freshTtlMs ? 'HIT' : 'STALE',
  };
}

export function setCachedSchedules<T = any>(key: string, data: T): void {
  const store = getCacheStore();
  if (store.has(key)) {
    store.delete(key);
  } else if (store.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) {
      store.delete(oldestKey);
    }
  }
  store.set(key, { data, timestamp: Date.now() });
}

export function invalidateSchedulesCache(): void {
  getCacheStore().clear();
}
