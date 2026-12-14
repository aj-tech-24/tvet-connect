import { createBrowserClient } from '@supabase/ssr';

const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;

export function setRememberMeCookie(remember: boolean) {
  if (typeof document === 'undefined') return;
  if (remember) {
    document.cookie = `tvet_remember_me=1; Path=/; Max-Age=${THIRTY_DAYS_SECONDS}; SameSite=Lax`;
  } else {
    document.cookie = 'tvet_remember_me=0; Path=/; SameSite=Lax';
  }
}

export function getRememberMePreference(): boolean {
  if (typeof document === 'undefined') return true;
  const match = document.cookie.match(/(?:^|;\s*)tvet_remember_me=([^;]+)/);
  if (!match) return true; // default persistent unless explicitly unchecked
  return match[1] !== '0';
}

export function createClient(rememberMeOverride?: boolean) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  if (!supabaseUrl || !supabaseAnonKey) {
    if (typeof window !== 'undefined') {
      console.warn(
        '[TVET Supabase Client] Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY.'
      );
    }
  }

  const persistent =
    rememberMeOverride !== undefined ? rememberMeOverride : getRememberMePreference();

  return createBrowserClient(
    supabaseUrl || 'https://placeholder.supabase.co',
    supabaseAnonKey || 'placeholder',
    {
      isSingleton: false,
      cookieOptions: {
        path: '/',
        sameSite: 'lax',
        ...(persistent ? { maxAge: THIRTY_DAYS_SECONDS } : { maxAge: undefined }),
      },
    }
  );
}
