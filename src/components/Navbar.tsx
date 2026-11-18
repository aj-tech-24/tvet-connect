'use client';

import React from 'react';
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
  { id: 'home', label: 'Home', href: '/', icon: 'home' },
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
  { id: 'search', label: 'Search', href: '/search', icon: 'search' },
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

  // Hide public navbar on /login and /admin routes
  if (pathname === '/login' || pathname.startsWith('/admin')) {
    return null;
  }

  const activeId = resolveActiveNavId(pathname);

  return (
    <header className="sticky top-0 z-40 w-full bg-[#FFFFFF] border-b border-[#E2E8F0]">
      <div className="w-full px-6 lg:px-8">
        <div className="flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] h-14 sm:h-16 gap-4">
          {/* Left: Brand Logo + Wordmark */}
          <div className="flex items-center justify-self-start">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 shrink-0 outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 rounded-sm"
            >
              <Image
                src="/logo.png"
                alt="TVET-Connect DavSur logo"
                width={34}
                height={34}
                priority
                className="w-8 h-8 sm:w-[34px] sm:h-[34px] object-contain shrink-0"
              />
              <span className="inline-flex items-baseline gap-1.5">
                <span className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0F172A]">
                  TVET-Connect
                </span>
                <span className="text-sm sm:text-base font-bold tracking-tight text-[#1D4ED8]">
                  DavSur
                </span>
              </span>
            </Link>
          </div>

          {/* Center: Primary Navigation Tabs */}
          <nav
            aria-label="Primary navigation"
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

          {/* Right: Login Button */}
          <div className="flex items-center justify-end justify-self-end">
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-md border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 hover:border-slate-400 transition-colors shrink-0 outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <MaterialIcon name="login" className="w-4 h-4 text-slate-600" />
              <span>Login</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Strip */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden border-t border-slate-100 px-4 flex items-center justify-start sm:justify-center gap-4 sm:gap-5 overflow-x-auto no-scrollbar h-11 bg-white"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeId === item.id;
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={`relative inline-flex items-center gap-1.5 h-full text-xs whitespace-nowrap transition-colors outline-none focus:outline-none ${
                isActive
                  ? 'font-semibold text-[#1D4ED8]'
                  : 'font-medium text-slate-600 hover:text-slate-900'
              }`}
            >
              <MaterialIcon
                name={item.icon}
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-[#1D4ED8]' : 'text-slate-400'
                }`}
              />
              <span>{item.label}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1D4ED8] rounded-t"
                />
              )}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
