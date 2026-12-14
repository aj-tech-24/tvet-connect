import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';
import {
  checkRateLimit,
  resolveMiddlewareRateLimitTier,
} from '@/lib/security/rate-limit';
import { validateSearchParams } from '@/lib/security/sanitize';

function applySecurityHeaders(
  response: NextResponse,
  rateHeaders?: Record<string, string>
): NextResponse {
  try {
    if (rateHeaders) {
      for (const [k, v] of Object.entries(rateHeaders)) {
        if (v !== undefined && v !== null) {
          response.headers.set(k, String(v));
        }
      }
    }
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('X-Frame-Options', 'DENY');
    response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (response.headers.get('content-type')?.includes('application/json')) {
      response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    }
  } catch (err) {
    console.error('[TVET Edge Middleware] Failed to apply security headers:', err);
  }
  return response;
}

function isBlockedDirectApiNavigation(request: NextRequest, pathname: string): boolean {
  if (pathname !== '/api' && !pathname.startsWith('/api/')) return false;

  const secFetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  const secFetchMode = request.headers.get('sec-fetch-mode')?.toLowerCase();
  const secFetchDest = request.headers.get('sec-fetch-dest')?.toLowerCase();
  const accept = request.headers.get('accept')?.toLowerCase() ?? '';

  // Block cross-site browser requests to API endpoints
  if (secFetchSite === 'cross-site') {
    return true;
  }

  // Allow authenticated admin evidence file previews opened from same-origin admin UI
  const isSameOriginEvidenceView =
    pathname.startsWith('/api/admin/evidence/') && secFetchSite === 'same-origin';

  if (isSameOriginEvidenceView) {
    return false;
  }

  // Block direct browser URL-bar navigation (Sec-Fetch-Mode: navigate / Sec-Fetch-Dest: document)
  if (secFetchMode === 'navigate' || secFetchDest === 'document') {
    return true;
  }

  // Fallback for clients without Sec-Fetch-* headers requesting an HTML document
  if (
    !secFetchMode &&
    request.method === 'GET' &&
    accept.includes('text/html')
  ) {
    return true;
  }

  return false;
}

export async function middleware(request: NextRequest) {
  try {
    const { pathname, searchParams } = request.nextUrl;

    // 0. Block direct browser URL-bar navigation & cross-site requests to /api/*
    if (isBlockedDirectApiNavigation(request, pathname)) {
      return applySecurityHeaders(
        NextResponse.json(
          {
            success: false,
            error: 'Direct browser access to API endpoints is not permitted.',
          },
          { status: 403 }
        )
      );
    }

    // 1. Universal Rate Limiting across API, auth, admin, and directory routes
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

    // 3. Remote auth session check for protected admin routes and login
    if (pathname.startsWith('/admin') || pathname === '/login') {
      const authResponse = await updateSession(request);
      return applySecurityHeaders(authResponse, rate.headers);
    }

    return applySecurityHeaders(NextResponse.next(), rate.headers);
  } catch (criticalError) {
    // Top-level edge boundary: never crash the deployment with 500 MIDDLEWARE_INVOCATION_FAILED
    console.error('[TVET Edge Middleware] Invocation error fallback:', criticalError);
    return NextResponse.next();
  }
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, icon.png, apple-icon.png, logo.png, and static assets
     */
    '/((?!_next/static|_next/image|favicon\\.ico|icon\\.png|apple-icon\\.png|logo\\.png|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
