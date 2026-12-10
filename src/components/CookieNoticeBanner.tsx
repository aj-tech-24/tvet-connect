'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import MaterialIcon from '@/components/MaterialIcon';
import { MOTION_EASE } from '@/components/common/MotionPrimitives';

const STORAGE_KEY = 'tvet_cookie_notice_v1';

export default function CookieNoticeBanner() {
  const pathname = usePathname();
  const shouldReduceMotion = useReducedMotion();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const acknowledged = window.localStorage.getItem(STORAGE_KEY);
      if (!acknowledged) {
        setVisible(true);
      }
    } catch {
      // If localStorage is blocked by browser privacy settings, keep banner unobtrusive
      setVisible(false);
    }
  }, []);

  if (pathname === '/login' || pathname.startsWith('/admin')) {
    return null;
  }

  const handleDismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, new Date().toISOString());
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          role="region"
          aria-label="Cookie and privacy notice"
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          transition={{ duration: shouldReduceMotion ? 0.01 : 0.24, ease: MOTION_EASE }}
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-40"
        >
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-4 sm:p-4.5 text-xs text-slate-600">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0 mt-0.5">
                <MaterialIcon name="verified" className="w-4 h-4 text-blue-400" />
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-xs font-bold text-[#0F172A]">
                    Privacy-First Notice (RA 10173)
                  </p>
                  <button
                    type="button"
                    onClick={handleDismiss}
                    aria-label="Dismiss cookie notice"
                    className="p-1 -mr-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    <MaterialIcon name="close" className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="leading-relaxed text-slate-600">
                  TVET-Connect DavSur uses only{' '}
                  <strong className="text-slate-800">strictly necessary cookies</strong> for
                  administrator security — never ads or behavioral tracking.
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-3 text-[11px] font-medium">
                    <Link
                      href="/cookies"
                      className="text-[#1D4ED8] hover:underline"
                    >
                      Cookie Policy
                    </Link>
                    <Link
                      href="/privacy"
                      className="text-[#1D4ED8] hover:underline"
                    >
                      Privacy Policy
                    </Link>
                    <Link
                      href="/terms"
                      className="text-slate-500 hover:text-slate-800 hover:underline"
                    >
                      Terms
                    </Link>
                  </div>

                  <button
                    type="button"
                    onClick={handleDismiss}
                    className="h-7 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    Understood
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
