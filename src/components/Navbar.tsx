'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import MaterialIcon, { MaterialIconName } from '@/components/MaterialIcon';

interface NavTabItem {
  id: 'home' | 'search' | 'assessment' | 'training' | 'assessor';
  label: string;
  mobileLabel: string;
  href: string;
  icon: MaterialIconName;
  description: string;
}

const NAV_ITEMS: NavTabItem[] = [
  {
    id: 'home',
    label: 'Home',
    mobileLabel: 'Home',
    href: '/',
    icon: 'home',
    description: 'Registry overview & provincial telemetry',
  },
  {
    id: 'assessment',
    label: 'Assessment Centers',
    mobileLabel: 'Assessment',
    href: '/assessment-centers',
    icon: 'domain',
    description: 'Accredited competency assessment venues',
  },
  {
    id: 'training',
    label: 'Training Centers',
    mobileLabel: 'Training',
    href: '/training-centers',
    icon: 'school',
    description: 'WTR & RTP registered TVI institutions',
  },
  {
    id: 'assessor',
    label: 'Assessors & Trainers',
    mobileLabel: 'Assessors',
    href: '/assessors-trainers',
    icon: 'badge',
    description: 'Certified TVET practitioners & instructors',
  },
  {
    id: 'search',
    label: 'Search',
    mobileLabel: 'Search',
    href: '/search',
    icon: 'search',
    description: 'Unified cross-registry query & filter',
  },
];

function resolveActiveNavId(pathname: string): NavTabItem['id'] | null {
  if (pathname === '/') return 'home';
  if (pathname === '/search') return 'search';
  if (pathname.startsWith('/assessment-centers')) return 'assessment';
  if (pathname.startsWith('/training-centers') || pathname.startsWith('/training-courses')) {
    return 'training';
  }
  if (pathname.startsWith('/assessors-trainers')) return 'assessor';
  return null;
}

export default function Navbar() {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Close mobile drawer on route transition
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  // Hide public navbar on /login and /admin routes
  if (pathname === '/login' || pathname.startsWith('/admin')) {
    return null;
  }

  const activeId = resolveActiveNavId(pathname);

  return (
    <header className="sticky top-0 z-40 w-full bg-[#FFFFFF] border-b border-[#E2E8F0]">
      <div className="w-full px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] h-14 sm:h-16 gap-3 sm:gap-4">
          {/* Left: Brand Logo + Wordmark */}
          <div className="flex items-center justify-self-start">
            <Link
              href="/"
              className="inline-flex items-center gap-2 sm:gap-2.5 shrink-0 outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 rounded-sm"
            >
              <Image
                src="/logo.png"
                alt="TVET-Connect DavSur logo"
                width={34}
                height={34}
                priority
                className="w-8 h-8 sm:w-[34px] sm:h-[34px] object-contain shrink-0"
              />
              <span className="inline-flex items-baseline gap-1 sm:gap-1.5">
                <span className="text-base sm:text-xl font-extrabold tracking-tight text-[#0F172A]">
                  TVET-Connect
                </span>
                <span className="text-xs sm:text-base font-bold tracking-tight text-[#1D4ED8]">
                  DavSur
                </span>
              </span>
            </Link>
          </div>

          {/* Center: Desktop Navigation Tabs */}
          <nav
            aria-label="Primary desktop navigation"
            className="hidden lg:flex items-center justify-center justify-self-center h-full gap-1 xl:gap-2"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeId === item.id;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative inline-flex items-center gap-1.5 h-full px-3 text-sm whitespace-nowrap transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-inset ${
                    isActive
                      ? 'font-semibold text-[#1D4ED8]'
                      : 'font-medium text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MaterialIcon
                    name={item.icon}
                    className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                      isActive ? 'text-[#1D4ED8]' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 bottom-0 h-0.5 bg-[#1D4ED8] rounded-t"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right: Actions (Desktop Login + Mobile Menu Toggle) */}
          <div className="flex items-center justify-end justify-self-end gap-2">
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-md border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-800 hover:bg-slate-50 hover:border-slate-400 transition-colors shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <MaterialIcon name="login" className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-600" />
              <span>Login</span>
            </Link>

            {/* Mobile Hamburger Menu Toggle */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMobileMenuOpen}
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <MaterialIcon
                name={isMobileMenuOpen ? 'close' : 'menu'}
                className="w-5 h-5 text-slate-700"
              />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Horizontal Navigation Tab Strip */}
      <nav
        aria-label="Mobile directory navigation"
        className="lg:hidden border-t border-slate-200/80 bg-white px-2 flex items-center justify-between sm:justify-center overflow-x-auto no-scrollbar h-11 relative"
      >
        <div className="flex items-center justify-between sm:justify-center w-full min-w-max px-1 gap-1 sm:gap-4">
          {NAV_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`relative inline-flex items-center justify-center gap-1.5 h-11 px-2.5 sm:px-3 text-xs whitespace-nowrap transition-colors outline-none focus:outline-none ${
                  isActive
                    ? 'font-bold text-[#1D4ED8]'
                    : 'font-medium text-slate-600 hover:text-slate-900'
                }`}
              >
                <MaterialIcon
                  name={item.icon}
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive ? 'text-[#1D4ED8]' : 'text-slate-400'
                  }`}
                />
                <span>
                  <span className="inline sm:hidden">{item.mobileLabel}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-1.5 bottom-0 h-0.5 bg-[#1D4ED8] rounded-t"
                  />
                )}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Full Mobile Slide-Down Menu Overlay */}
      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-x-0 top-[100px] bottom-0 z-50 bg-[#0F172A]/40 backdrop-blur-xs flex flex-col justify-start">
          <div className="w-full bg-white border-b border-slate-200 shadow-xl px-4 py-4 space-y-3 max-h-[calc(100vh-110px)] overflow-y-auto">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2">
              Directory Navigation
            </div>

            <div className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-start gap-3 p-2.5 rounded-lg transition-colors ${
                      isActive
                        ? 'bg-blue-50/80 text-[#1D4ED8]'
                        : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <MaterialIcon name={item.icon} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold flex items-center gap-2">
                        <span>{item.label}</span>
                        {isActive && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#1D4ED8] text-white">
                            Current
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {item.description}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between px-2 text-xs text-slate-500">
              <Link
                href="/login"
                onClick={() => setIsMobileMenuOpen(false)}
                className="font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
              >
                <MaterialIcon name="lock" className="w-3.5 h-3.5" />
                <span>Curator / Staff Portal</span>
              </Link>
              <span className="font-mono text-[11px] text-slate-400">Davao del Sur</span>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
