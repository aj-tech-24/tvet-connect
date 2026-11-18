import { NextResponse } from 'next/server';

export type RateLimitTier =
  | 'publicRead'
  | 'adminRead'
  | 'adminWrite'
  | 'upload'
  | 'bulkImport'
  | 'auth';

interface TierConfig {
  maxRequests: number;
  windowMs: number;
}

const TIER_LIMITS: Record<RateLimitTier, TierConfig> = {
  publicRead: { maxRequests: 120, windowMs: 60_000 },
  adminRead: { maxRequests: 120, windowMs: 60_000 },
  adminWrite: { maxRequests: 40, windowMs: 60_000 },
  upload: { maxRequests: 20, windowMs: 60_000 },
  bulkImport: { maxRequests: 10, windowMs: 60_000 },
  auth: { maxRequests: 20, windowMs: 60_000 },
};

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const MAX_STORE_KEYS = 10_000;

declare global {
  // eslint-disable-next-line no-var
  var __tvetRateLimitStore: Map<string, RateLimitEntry> | undefined;
}

function getStore(): Map<string, RateLimitEntry> {
  if (!globalThis.__tvetRateLimitStore) {
    globalThis.__tvetRateLimitStore = new Map<string, RateLimitEntry>();
  }
  return globalThis.__tvetRateLimitStore;
}

function pruneExpiredEntries(store: Map<string, RateLimitEntry>, now: number) {
  if (store.size < 500) return;
  for (const [k, entry] of store.entries()) {
    if (entry.resetAt <= now) {
      store.delete(k);
    }
  }
  // Hard cap to prevent memory exhaustion under distributed IP flooding
  if (store.size > MAX_STORE_KEYS) {
    const excess = store.size - Math.floor(MAX_STORE_KEYS * 0.8);
    let removed = 0;
    for (const k of store.keys()) {
      store.delete(k);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

export function extractClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim().slice(0, 64);

  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp.trim().slice(0, 64);

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }

  return 'local-client';
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
  headers: Record<string, string>;
}

export function checkRateLimit(
  request: Request,
  tier: RateLimitTier,
  customKeySuffix?: string
): RateLimitResult {
  const cfg = TIER_LIMITS[tier];
  const now = Date.now();
  const store = getStore();
  pruneExpiredEntries(store, now);

  const ip = extractClientIp(request);
  const key = customKeySuffix ? `${tier}:${ip}:${customKeySuffix}` : `${tier}:${ip}`;
  const existing = store.get(key);

  let entry: RateLimitEntry;
  if (!existing || existing.resetAt <= now) {
    entry = { count: 1, resetAt: now + cfg.windowMs };
    store.set(key, entry);
  } else {
    entry = { count: existing.count + 1, resetAt: existing.resetAt };
    store.set(key, entry);
  }

  const remaining = Math.max(0, cfg.maxRequests - entry.count);
  const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  const allowed = entry.count <= cfg.maxRequests;

  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(cfg.maxRequests),
    'X-RateLimit-Remaining': String(remaining),
    'X-RateLimit-Reset': String(Math.ceil(entry.resetAt / 1000)),
  };

  if (!allowed) {
    headers['Retry-After'] = String(retryAfterSeconds);
  }

  return {
    allowed,
    limit: cfg.maxRequests,
    remaining,
    resetAt: entry.resetAt,
    retryAfterSeconds,
    headers,
  };
}

/**
 * Enforces rate limiting inside an API Route Handler.
 * Returns `{ blocked: NextResponse, headers }` when exceeded, or `{ blocked: null, headers }` when allowed.
 */
export function enforceRateLimit(
  request: Request,
  tier: RateLimitTier,
  customKeySuffix?: string
): { blocked: NextResponse | null; headers: Record<string, string> } {
  const result = checkRateLimit(request, tier, customKeySuffix);
  if (!result.allowed) {
    return {
      blocked: NextResponse.json(
        {
          success: false,
          error: 'Too many requests. Please slow down and try again shortly.',
          retryAfterSeconds: result.retryAfterSeconds,
        },
        { status: 429, headers: result.headers }
      ),
      headers: result.headers,
    };
  }
  return { blocked: null, headers: result.headers };
}

/**
 * Classifies a pathname + HTTP method into its default rate-limit tier for Edge middleware.
 */
export function resolveMiddlewareRateLimitTier(
  pathname: string,
  method: string
): RateLimitTier {
  if (pathname === '/login' || pathname.startsWith('/api/auth')) {
    return 'auth';
  }
  if (pathname.startsWith('/api/admin/import')) {
    return 'bulkImport';
  }
  if (pathname === '/api/admin/evidence' && method !== 'GET') {
    return 'upload';
  }
  if (pathname.startsWith('/api/admin')) {
    return method === 'GET' || method === 'HEAD' ? 'adminRead' : 'adminWrite';
  }
  if (pathname.startsWith('/admin')) {
    return 'adminRead';
  }
  return 'publicRead';
}
