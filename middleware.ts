import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';
import {
  checkRateLimit,
  resolveMiddlewareRateLimitTier,
} from '@/lib/security/rate-limit';
import { validateSearchParams } from '@/lib/security/sanitize';

function applySecurityHeaders(
  response: NextResponse,
  rateHeaders: Record<string, string>
): NextResponse {
  for (const [k, v] of Object.entries(rateHeaders)) {
    response.headers.set(k, v);
  }
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // 1. Universal Rate Limiting across all API, auth, admin, and public directory routes
  const tier = resolveMiddlewareRateLimitTier(pathname, request.method);
  const rate = checkRateLimit(request, tier);
  if (!rate.allowed) {
    if (pathname.startsWith('/api/')) {
      return applySecurityHeaders(
        NextResponse.json(
          {
            success: false,
            error: 'Too many requests. Please slow down and try again shortly.',
            retryAfterSeconds: rate.retryAfterSeconds,
          },
          { status: 429 }
        ),
        rate.headers
      );
    }
    return applySecurityHeaders(
      new NextResponse('Too Many Requests. Please try again shortly.', {
        status: 429,
      }),
      rate.headers
    );
  }

  // 2. Global URL Query-String Sanitization Guard (blocks NoSQL operators, prototype pollution, null bytes)
  const queryError = validateSearchParams(searchParams);
  if (queryError) {
    return applySecurityHeaders(
      NextResponse.json(
        { success: false, error: queryError },
        { status: 400 }
      ),
      rate.headers
    );
  }

  // 3. Only run Supabase remote auth check on /admin/* and /login pages (0ms auth overhead on public routes)
  if (pathname.startsWith('/admin') || pathname === '/login') {
    const authResponse = await updateSession(request);
    return applySecurityHeaders(authResponse, rate.headers);
  }

  return applySecurityHeaders(NextResponse.next(), rate.headers);
}

export const config = {
  matcher: [
    '/api/:path*',
    '/admin/:path*',
    '/login',
    '/',
    '/search',
    '/assessment-centers',
    '/training-centers',
    '/training-courses',
    '/assessors-trainers',
  ],
};
