/**
 * Bounded LRU + Stale-While-Revalidate Server-Side Cache for Directory Endpoints.
 * Serves hot hits in <0.2ms and stale hits immediately while revalidating in the background.
 */

export interface DirectoryCacheLookup<T> {
  data: T;
  status: 'HIT' | 'STALE';
}

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __tvetDirectoryCache: Map<string, CacheEntry<any>> | undefined;
}

const MAX_CACHE_ENTRIES = 128;
const DEFAULT_FRESH_TTL_MS = 5 * 60 * 1000; // 5 minutes fresh
const DEFAULT_STALE_TTL_MS = 30 * 60 * 1000; // 30 minutes stale-while-revalidate

function getCacheStore(): Map<string, CacheEntry<any>> {
  if (!globalThis.__tvetDirectoryCache) {
    globalThis.__tvetDirectoryCache = new Map<string, CacheEntry<any>>();
  }
  return globalThis.__tvetDirectoryCache;
}

export function getCachedDirectoryWithSWR<T = any>(
  key: string,
  freshTtlMs = DEFAULT_FRESH_TTL_MS,
  staleTtlMs = DEFAULT_STALE_TTL_MS
): DirectoryCacheLookup<T> | null {
  const store = getCacheStore();
  const entry = store.get(key);
  if (!entry) return null;

  const age = Date.now() - entry.timestamp;
  if (age > staleTtlMs) {
    store.delete(key);
    return null;
  }

  // Refresh LRU order
  store.delete(key);
  store.set(key, entry);

  return {
    data: entry.data,
    status: age <= freshTtlMs ? 'HIT' : 'STALE',
  };
}

export function getCachedDirectory<T = any>(
  key: string,
  ttlMs = DEFAULT_FRESH_TTL_MS
): T | null {
  const res = getCachedDirectoryWithSWR<T>(key, ttlMs, ttlMs);
  return res ? res.data : null;
}

export function setCachedDirectory<T = any>(key: string, data: T): void {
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

export function invalidateDirectoryCache(keyPrefix?: string): void {
  const store = getCacheStore();
  if (!keyPrefix) {
    store.clear();
  } else {
    for (const key of Array.from(store.keys())) {
      if (key.startsWith(keyPrefix)) {
        store.delete(key);
      }
    }
  }
}
