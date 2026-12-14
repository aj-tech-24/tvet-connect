'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { createClient, setRememberMeCookie } from '@/lib/supabase/client';
import MaterialIcon from '@/components/MaterialIcon';
import { toast } from 'sonner';
import BlueprintBackground from '@/components/BlueprintBackground';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [returnUrl, setReturnUrl] = useState('/admin');
  const failedAttemptsRef = useRef<{ count: number; lockedUntil: number }>({
    count: 0,
    lockedUntil: 0,
  });
  const router = useRouter();

  const signInCardRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useMemo(() => [signInCardRef], []);
  const attenuatedRef = useRef(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const rawReturn = sp.get('returnUrl') || '/admin';
      const safeReturn =
        rawReturn.startsWith('/admin') && !rawReturn.startsWith('//')
          ? rawReturn
          : '/admin';
      setReturnUrl(safeReturn);

      const savedEmail = localStorage.getItem('tvet_curator_email');
      if (savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }

      // If user already has an active remembered session (e.g., via soft <Link href="/login">),
      // redirect straight into the admin workspace.
      const supabase = createClient();
      supabase.auth.getSession().then(({ data }) => {
        if (data.session) {
          router.replace(safeReturn);
        }
      }).catch(() => {});
    }
  }, [router]);

  const handleForgotPassword = (e: React.MouseEvent) => {
    e.preventDefault();
    toast.info('Contact your workspace administrator to reset your password.', {
      duration: 5000,
    });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    if (failedAttemptsRef.current.lockedUntil > now) {
      const waitSec = Math.ceil((failedAttemptsRef.current.lockedUntil - now) / 1000);
      setErrorMessage(`Too many failed attempts. Try again in ${waitSec}s.`);
      return;
    }

    const cleanEmail = email.replace(/[\u0000-\u001F\u007F]/g, '').trim().toLowerCase().slice(0, 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    setErrorMessage('');

    try {
      setRememberMeCookie(rememberMe);
      if (rememberMe) {
        localStorage.setItem('tvet_curator_email', cleanEmail);
      } else {
        localStorage.removeItem('tvet_curator_email');
      }

      const supabase = createClient(rememberMe);
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        failedAttemptsRef.current.count += 1;
        if (failedAttemptsRef.current.count >= 5) {
          failedAttemptsRef.current.lockedUntil = Date.now() + 30_000;
          failedAttemptsRef.current.count = 0;
        }
        setErrorMessage(error.message || 'Invalid email or password.');
        toast.error('Sign-in failed', { description: error.message });
        return;
      }

      failedAttemptsRef.current = { count: 0, lockedUntil: 0 };

      toast.success('Signed in', {
        description: data.user?.user_metadata?.full_name || data.user?.email,
      });

      if (data.user?.id) {
        fetch('/api/admin/users', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: data.user.id }),
        }).catch(() => {});
      }

      router.push(returnUrl);
      router.refresh();
    } catch (err: any) {
      setErrorMessage(err.message || 'Unexpected sign-in error.');
      toast.error('Sign-in error', { description: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] flex flex-col justify-center items-center px-4 py-12 overflow-hidden">
      <BlueprintBackground attenuatedRef={attenuatedRef} cardRefs={cardRefs} />

      <Link
        href="/"
        className="fixed top-5 left-5 z-20 inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-white/80 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        <MaterialIcon name="arrow_back" className="w-3.5 h-3.5" />
        <span>Home</span>
      </Link>

      <div className="relative z-10 w-full max-w-[380px]">
        <div
          ref={signInCardRef}
          onFocusCapture={(e) => {
            if (e.target instanceof HTMLInputElement) {
              attenuatedRef.current = true;
            }
          }}
          onBlurCapture={(e) => {
            if (
              e.currentTarget &&
              e.relatedTarget instanceof HTMLInputElement &&
              e.currentTarget.contains(e.relatedTarget)
            ) {
              return;
            }
            attenuatedRef.current = false;
          }}
          className="relative rounded-xl"
        >
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.05),0_8px_24px_rgba(15,23,42,0.04)] p-7 sm:p-8">
            {/* Compact Brand + Title */}
            <div className="mb-6">
              <div className="inline-flex items-center gap-2 mb-5">
                <Image
                  src="/logo.png"
                  alt="TVET-Connect DavSur"
                  width={28}
                  height={28}
                  priority
                  className="w-7 h-7 object-contain shrink-0"
                />
                <span className="inline-flex items-baseline gap-1">
                  <span className="text-base font-extrabold tracking-tight text-slate-900">
                    TVET-Connect
                  </span>
                  <span className="text-xs font-bold tracking-tight text-[#1D4ED8]">
                    DavSur
                  </span>
                </span>
              </div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">
                Sign in
              </h1>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mb-4 px-3 py-2.5 bg-red-50 border border-red-200 rounded-md text-red-800 text-xs flex items-start gap-2"
              >
                <MaterialIcon
                  name="error_outline"
                  className="w-4 h-4 text-red-600 shrink-0 mt-0.5"
                />
                <span className="font-medium leading-snug">{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="name@example.com"
                  className="login-input h-10 w-full px-3 bg-white rounded-md border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 autofill:shadow-[inset_0_0_0px_1000px_rgb(255,255,255)] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 outline-none transition-colors"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="login-password"
                    className="text-xs font-medium text-slate-700"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="text-xs font-medium text-[#1D4ED8] hover:underline outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-sm"
                  >
                    Forgot?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder="••••••••"
                    className="login-input h-10 w-full pl-3 pr-10 bg-white rounded-md border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 autofill:shadow-[inset_0_0_0px_1000px_rgb(255,255,255)] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-sm transition-colors"
                  >
                    <MaterialIcon
                      name={showPassword ? 'visibility_off' : 'visibility'}
                      className="w-4 h-4"
                    />
                  </button>
                </div>
              </div>

              <div className="pt-0.5">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-[#1D4ED8] focus:ring-blue-600 cursor-pointer"
                  />
                  <span className="text-xs text-slate-600">Remember me</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="h-10 w-full rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] active:scale-[0.995] disabled:opacity-60 text-sm font-medium text-white transition-all cursor-pointer inline-flex items-center justify-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                {loading && (
                  <span className="w-3.5 h-3.5 border-2 border-white/80 border-t-transparent rounded-full animate-spin" />
                )}
                <span>{loading ? 'Signing in...' : 'Sign in'}</span>
              </button>
            </form>

            <p className="mt-5 pt-4 border-t border-slate-100 text-[11px] text-slate-500 text-center leading-relaxed">
              Signing in sets a strictly necessary session cookie for admin security. View our{' '}
              <Link href="/privacy" className="text-[#1D4ED8] hover:underline font-medium">
                Privacy Policy
              </Link>
              ,{' '}
              <Link href="/cookies" className="text-[#1D4ED8] hover:underline font-medium">
                Cookie Policy
              </Link>
              , and{' '}
              <Link href="/terms" className="text-[#1D4ED8] hover:underline font-medium">
                Terms
              </Link>
              .
            </p>
          </div>

          <div
            aria-hidden="true"
            className="proximity-border-overlay pointer-events-none absolute inset-0 rounded-xl z-20"
          />
        </div>
      </div>
    </div>
  );
}
