import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Gracefully handle missing Supabase environment variables without crashing Edge middleware
  if (!supabaseUrl || !supabaseAnonKey) {
    if (request.nextUrl.pathname.startsWith('/admin')) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      url.searchParams.set('error', 'config_missing');
      return NextResponse.redirect(url);
    }
    return response;
  }

  const rememberPref = request.cookies.get('tvet_remember_me')?.value;
  const persistent = rememberPref !== '0';
  const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          cookiesToSet.forEach(({ name, value, options }) => {
            const nextOptions = { ...options };
            if (value === '') {
              // Preserve deletion maxAge: 0
            } else if (persistent) {
              nextOptions.maxAge = THIRTY_DAYS_SECONDS;
            } else {
              delete nextOptions.maxAge;
              delete nextOptions.expires;
            }
            response.cookies.set(name, value, nextOptions);
          });
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Protect /admin routes
    if (request.nextUrl.pathname.startsWith('/admin')) {
      if (!user) {
        const url = request.nextUrl.clone();
        url.pathname = '/login';
        url.searchParams.set('returnUrl', request.nextUrl.pathname);
        return NextResponse.redirect(url);
      }
    }

    // If logged in and visiting /login, redirect to /admin
    if (request.nextUrl.pathname === '/login' && user) {
      const url = request.nextUrl.clone();
      url.pathname = '/admin';
      return NextResponse.redirect(url);
    }
  } catch (err) {
    console.error('[TVET Supabase Middleware] Auth verification error:', err);
    if (request.nextUrl.pathname.startsWith('/admin')) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      return NextResponse.redirect(url);
    }
  }

  return response;
}
