import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;

export function createClient() {
  const cookieStore = cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder';
  const rememberPref = cookieStore.get('tvet_remember_me')?.value;
  const persistent = rememberPref !== '0';

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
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
            cookieStore.set(name, value, nextOptions);
          });
        } catch {
          // Can fail if called from a Server Component; middleware handles session refresh
        }
      },
    },
  });
}
