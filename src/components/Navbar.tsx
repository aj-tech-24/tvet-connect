'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import MaterialIcon, { MaterialIconName } from '@/components/MaterialIcon';

interface NavTabItem {
  id: 'home' | 'search' | 'assessment' | 'training' | 'assessor';
  label: string;
  href: string;
  icon: MaterialIconName;
}

const NAV_ITEMS: NavTabItem[] = [
  {
    id: 'home',
    label: 'Home',
    href: '/',
    icon: 'home',
  },
  {
    id: 'assessment',
    label: 'Assessment Centers',
    href: '/assessment-centers',
    icon: 'domain',
  },
  {
    id: 'training',
    label: 'Training Centers',
    href: '/training-centers',
    icon: 'school',
  },
  {
    id: 'assessor',
    label: 'Assessors & Trainers',
    href: '/assessors-trainers',
    icon: 'badge',
  },
  {
    id: 'search',
    label: 'Search',
    href: '/search',
    icon: 'search',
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
    <header className="sticky top-0 z-50 w-full bg-[#FFFFFF] border-b border-[#E2E8F0] shadow-xs">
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
                  TVET-<span style={{ color: "#D71313" }}>Connect</span>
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
                  className={`relative inline-flex items-center gap-1.5 h-full px-3 text-sm whitespace-nowrap transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-inset ${isActive
                    ? 'font-semibold text-[#1D4ED8]'
                    : 'font-medium text-slate-600 hover:text-slate-900'
                    }`}
                >
                  <MaterialIcon
                    name={item.icon}
                    className={`w-[18px] h-[18px] shrink-0 transition-colors ${isActive ? 'text-[#1D4ED8]' : 'text-slate-400'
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
              className="hidden lg:inline-flex items-center justify-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-md border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-800 hover:bg-slate-50 hover:border-slate-400 transition-colors shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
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

      {/* Full Mobile Slide-Down Menu Overlay */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="lg:hidden fixed inset-x-0 top-14 sm:top-16 bottom-0 z-[100] bg-slate-900/40 backdrop-blur-xs flex flex-col justify-start"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-white border-b border-slate-200 shadow-2xl px-4 pt-3 pb-6 space-y-2 max-h-[calc(100dvh-3.5rem)] sm:max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain"
          >
            <div className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                      isActive
                        ? 'bg-blue-50/80 text-[#1D4ED8]'
                        : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <MaterialIcon name={item.icon} className="w-4 h-4" />
                    </div>
                    <span className="text-[13px] sm:text-sm font-semibold">{item.label}</span>
                    {isActive && (
                      <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1D4ED8] text-white">
                        Current
                      </span>
                    )}
                  </Link>
                );
              })}

              {/* Login positioned below Search with prominent blue background */}
              <div className="pt-2 border-t border-slate-100 mt-2">
                <Link
                  href="/login"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] active:bg-[#1E3A8A] text-white text-[13px] sm:text-sm font-semibold transition-colors shadow-xs"
                >
                  <MaterialIcon name="login" className="w-4 h-4 text-white" />
                  <span>Login</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
