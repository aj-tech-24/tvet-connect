'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import MaterialIcon from '@/components/MaterialIcon';

export default function Footer() {
  const pathname = usePathname();

  if (pathname === '/login' || pathname.startsWith('/admin')) {
    return null;
  }

  return (
    <footer className="w-full bg-[#0F172A] text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <Link href="/" className="inline-flex items-center gap-2 outline-none">
              <span className="w-7 h-7 rounded-md bg-white p-1 flex items-center justify-center shrink-0">
                <Image
                  src="/logo.png"
                  alt="TVET-Connect DavSur"
                  width={22}
                  height={22}
                  className="w-full h-full object-contain"
                />
              </span>
              <span className="inline-flex items-baseline gap-1">
                <span className="font-extrabold text-sm text-white tracking-tight">
                  TVET-<span style={{ color: "#D71313" }}>Connect</span>
                </span>
                <span className="font-bold text-xs text-sky-400 tracking-tight">
                  DavSur
                </span>
              </span>
            </Link>
            <p className="text-xs text-slate-400">
              Independent Davao del Sur skills directory &middot; Not affiliated with TESDA.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300"
          >
            <Link href="/assessment-centers" className="hover:text-white transition-colors">
              Assessment Centers
            </Link>
            <Link href="/training-centers" className="hover:text-white transition-colors">
              Training Centers
            </Link>
            <Link href="/assessors-trainers" className="hover:text-white transition-colors">
              Assessors &amp; Trainers
            </Link>
            <Link href="/cbtvet-centers" className="hover:text-white transition-colors">
              CBTVET Centers
            </Link>
            <Link href="/schedules" className="hover:text-white transition-colors">
              Schedules &amp; CACS
            </Link>
            <Link href="/industry-tvet-board" className="hover:text-white transition-colors">
              Industry TVET Board
            </Link>
            <a
              href="https://www.tesda.gov.ph"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-400 hover:underline inline-flex items-center gap-1"
            >
              <span>tesda.gov.ph</span>
              <MaterialIcon name="open_in_new" className="w-3 h-3" />
            </a>
          </nav>
        </div>

        <div className="border-t border-slate-800 mt-6 pt-5 flex flex-col sm:flex-row justify-between items-center text-[11px] text-slate-400 gap-3">
          <span>
            &copy; {new Date().getFullYear()} TVET-<span style={{ color: "#D71313" }}>Connect</span> DavSur &middot; Created by <strong className="font-semibold text-slate-200">Arvin Joy M. Pangalo</strong> &middot; All Rights Reserved
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
            <Link href="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link href="/cookies" className="hover:text-white transition-colors">
              Cookie Policy
            </Link>
            <Link href="/terms" className="hover:text-white transition-colors">
              Terms &amp; Conditions
            </Link>
            <Link
              href="/privacy#overview"
              className="font-mono text-slate-300 hover:text-white transition-colors"
            >
              DPA RA 10173 Compliant
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
