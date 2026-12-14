'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import MaterialIcon, { MaterialIconName } from '@/components/MaterialIcon';
import { MOTION_EASE } from '@/components/common/MotionPrimitives';

type NavId = 'home' | 'centers' | 'assessor' | 'schedules' | 'industry-tvet-board';

interface NavDropdownChild {
  id: 'assessment' | 'training' | 'cbtvet';
  label: string;
  description: string;
  href: string;
  icon: MaterialIconName;
}

const CENTER_DROPDOWN_ITEMS: NavDropdownChild[] = [
  {
    id: 'assessment',
    label: 'Assessment Centers',
    description: 'Accredited testing venues',
    href: '/assessment-centers',
    icon: 'domain',
  },
  {
    id: 'training',
    label: 'Training Centers',
    description: 'Registered TVI programs',
    href: '/training-centers',
    icon: 'school',
  },
  {
    id: 'cbtvet',
    label: 'CBTVET Centers',
    description: 'Community-based LGU centers',
    href: '/cbtvet-centers',
    icon: 'location_on',
  },
];

const PRACTITIONER_DROPDOWN_ITEMS: {
  id: 'all' | 'assessor' | 'trainer';
  label: string;
  description: string;
  href: string;
  icon: MaterialIconName;
}[] = [
    {
      id: 'all',
      label: 'All Practitioners',
      description: 'Certified assessors & trainers',
      href: '/assessors-trainers',
      icon: 'badge',
    },
    {
      id: 'assessor',
      label: 'Assessors',
      description: 'Accredited competency assessors',
      href: '/assessors-trainers?role=assessor',
      icon: 'fact_check',
    },
    {
      id: 'trainer',
      label: 'Trainers',
      description: 'Certified TVET trainers',
      href: '/assessors-trainers?role=trainer',
      icon: 'school',
    },
  ];

function resolveActiveNavId(pathname: string): NavId | null {
  if (pathname === '/') return 'home';
  if (
    pathname.startsWith('/assessment-centers') ||
    pathname.startsWith('/training-centers') ||
    pathname.startsWith('/training-courses') ||
    pathname.startsWith('/cbtvet-centers')
  ) {
    return 'centers';
  }
  if (pathname.startsWith('/assessors-trainers')) return 'assessor';
  if (pathname.startsWith('/schedules')) return 'schedules';
  if (pathname.startsWith('/industry-tvet-board')) return 'industry-tvet-board';
  return null;
}

function resolveActiveCenterChild(pathname: string): NavDropdownChild['id'] | null {
  if (pathname.startsWith('/assessment-centers')) return 'assessment';
  if (pathname.startsWith('/training-centers') || pathname.startsWith('/training-courses')) {
    return 'training';
  }
  if (pathname.startsWith('/cbtvet-centers')) return 'cbtvet';
  return null;
}

export default function Navbar() {
  const pathname = usePathname();
  const shouldReduceMotion = useReducedMotion();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCentersOpen, setIsCentersOpen] = useState(false);
  const [isPractitionersOpen, setIsPractitionersOpen] = useState(false);
  const [isMobileCentersOpen, setIsMobileCentersOpen] = useState(false);
  const [isMobilePractitionersOpen, setIsMobilePractitionersOpen] = useState(false);
  const [activePractitionerRole, setActivePractitionerRole] = useState<'all' | 'assessor' | 'trainer'>('all');
  const centersDropdownRef = useRef<HTMLDivElement | null>(null);
  const practitionersDropdownRef = useRef<HTMLDivElement | null>(null);

  // Close menus on route transition and sync practitioner role query param safely
  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsCentersOpen(false);
    setIsPractitionersOpen(false);
    setIsMobileCentersOpen(resolveActiveNavId(pathname) === 'centers');
    setIsMobilePractitionersOpen(resolveActiveNavId(pathname) === 'assessor');
    if (typeof window !== 'undefined' && pathname.startsWith('/assessors-trainers')) {
      const r = new URLSearchParams(window.location.search).get('role');
      setActivePractitionerRole(r === 'assessor' || r === 'trainer' ? r : 'all');
    } else {
      setActivePractitionerRole('all');
    }
  }, [pathname]);

  // Close desktop dropdowns when clicking outside or pressing Escape
  useEffect(() => {
    if (!isCentersOpen && !isPractitionersOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        isCentersOpen &&
        centersDropdownRef.current &&
        !centersDropdownRef.current.contains(e.target as Node)
      ) {
        setIsCentersOpen(false);
      }
      if (
        isPractitionersOpen &&
        practitionersDropdownRef.current &&
        !practitionersDropdownRef.current.contains(e.target as Node)
      ) {
        setIsPractitionersOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsCentersOpen(false);
        setIsPractitionersOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCentersOpen, isPractitionersOpen]);

  // Hide public navbar on /login and /admin routes
  if (pathname === '/login' || pathname.startsWith('/admin')) {
    return null;
  }

  const activeId = resolveActiveNavId(pathname);
  const activeCenterChild = resolveActiveCenterChild(pathname);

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
            {/* Home */}
            <Link
              href="/"
              aria-current={activeId === 'home' ? 'page' : undefined}
              className={`relative inline-flex items-center gap-1.5 h-full px-3 text-sm whitespace-nowrap transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-inset ${activeId === 'home'
                ? 'font-semibold text-[#1D4ED8]'
                : 'font-medium text-slate-600 hover:text-slate-900'
                }`}
            >
              <MaterialIcon
                name="home"
                className={`w-[18px] h-[18px] shrink-0 transition-colors ${activeId === 'home' ? 'text-[#1D4ED8]' : 'text-slate-400'
                  }`}
              />
              <span>Home</span>
              {activeId === 'home' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2.5 bottom-0 h-0.5 bg-[#1D4ED8] rounded-t"
                />
              )}
            </Link>

            {/* Centers Dropdown */}
            <div ref={centersDropdownRef} className="relative h-full flex items-center">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={isCentersOpen}
                onClick={() => {
                  setIsCentersOpen((prev) => !prev);
                  setIsPractitionersOpen(false);
                }}
                className={`relative inline-flex items-center gap-1.5 h-full px-3 text-sm whitespace-nowrap transition-colors cursor-pointer outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-inset ${activeId === 'centers'
                  ? 'font-semibold text-[#1D4ED8]'
                  : 'font-medium text-slate-600 hover:text-slate-900'
                  }`}
              >
                <MaterialIcon
                  name="domain"
                  className={`w-[18px] h-[18px] shrink-0 transition-colors ${activeId === 'centers' ? 'text-[#1D4ED8]' : 'text-slate-400'
                    }`}
                />
                <span>Centers</span>
                <MaterialIcon
                  name="expand_more"
                  className={`w-4 h-4 shrink-0 transition-transform duration-150 ${isCentersOpen ? 'rotate-180' : ''
                    } ${activeId === 'centers' ? 'text-[#1D4ED8]' : 'text-slate-400'}`}
                />
                {activeId === 'centers' && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2.5 bottom-0 h-0.5 bg-[#1D4ED8] rounded-t"
                  />
                )}
              </button>

              <AnimatePresence>
                {isCentersOpen && (
                  <motion.div
                    role="menu"
                    aria-label="Centers directory"
                    initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: MOTION_EASE }}
                    className="absolute left-0 top-full mt-1.5 w-64 rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 z-50 origin-top-left"
                  >
                    {CENTER_DROPDOWN_ITEMS.map((child) => {
                      const isChildActive = activeCenterChild === child.id;
                      return (
                        <Link
                          key={child.id}
                          href={child.href}
                          role="menuitem"
                          onClick={() => setIsCentersOpen(false)}
                          className={`flex items-start gap-2.5 px-3 py-2.5 rounded-lg transition-colors ${isChildActive
                            ? 'bg-blue-50/80 text-[#1D4ED8]'
                            : 'hover:bg-slate-50 text-slate-800'
                            }`}
                        >
                          <div
                            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${isChildActive
                              ? 'bg-[#1D4ED8] text-white'
                              : 'bg-slate-100 text-slate-600'
                              }`}
                          >
                            <MaterialIcon name={child.icon} className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">{child.label}</div>
                            <div className="text-[11px] text-slate-500">
                              {child.description}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Practitioners Dropdown */}
            <div ref={practitionersDropdownRef} className="relative h-full flex items-center">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={isPractitionersOpen}
                onClick={() => {
                  setIsPractitionersOpen((prev) => !prev);
                  setIsCentersOpen(false);
                }}
                className={`relative inline-flex items-center gap-1.5 h-full px-3 text-sm whitespace-nowrap transition-colors cursor-pointer outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-inset ${activeId === 'assessor'
                  ? 'font-semibold text-[#1D4ED8]'
                  : 'font-medium text-slate-600 hover:text-slate-900'
                  }`}
              >
                <MaterialIcon
                  name="badge"
                  className={`w-[18px] h-[18px] shrink-0 transition-colors ${activeId === 'assessor' ? 'text-[#1D4ED8]' : 'text-slate-400'
                    }`}
                />
                <span>Practitioners</span>
                <MaterialIcon
                  name="expand_more"
                  className={`w-4 h-4 shrink-0 transition-transform duration-150 ${isPractitionersOpen ? 'rotate-180' : ''
                    } ${activeId === 'assessor' ? 'text-[#1D4ED8]' : 'text-slate-400'}`}
                />
                {activeId === 'assessor' && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2.5 bottom-0 h-0.5 bg-[#1D4ED8] rounded-t"
                  />
                )}
              </button>

              <AnimatePresence>
                {isPractitionersOpen && (
                  <motion.div
                    role="menu"
                    aria-label="Practitioners directory"
                    initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: MOTION_EASE }}
                    className="absolute left-0 top-full mt-1.5 w-64 rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 z-50 origin-top-left"
                  >
                    {PRACTITIONER_DROPDOWN_ITEMS.map((child) => {
                      const isChildActive =
                        activeId === 'assessor' && activePractitionerRole === child.id;
                      return (
                        <Link
                          key={child.id}
                          href={child.href}
                          role="menuitem"
                          onClick={() => {
                            setIsPractitionersOpen(false);
                            setActivePractitionerRole(child.id);
                          }}
                          className={`flex items-start gap-2.5 px-3 py-2.5 rounded-lg transition-colors ${isChildActive
                            ? 'bg-blue-50/80 text-[#1D4ED8]'
                            : 'hover:bg-slate-50 text-slate-800'
                            }`}
                        >
                          <div
                            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${isChildActive
                              ? 'bg-[#1D4ED8] text-white'
                              : 'bg-slate-100 text-slate-600'
                              }`}
                          >
                            <MaterialIcon name={child.icon} className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">{child.label}</div>
                            <div className="text-[11px] text-slate-500">
                              {child.description}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Schedules & CACS */}
            <Link
              href="/schedules"
              aria-current={activeId === 'schedules' ? 'page' : undefined}
              className={`relative inline-flex items-center gap-1.5 h-full px-3 text-sm whitespace-nowrap transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-inset ${activeId === 'schedules'
                ? 'font-semibold text-[#1D4ED8]'
                : 'font-medium text-slate-600 hover:text-slate-900'
                }`}
            >
              <MaterialIcon
                name="fact_check"
                className={`w-[18px] h-[18px] shrink-0 transition-colors ${activeId === 'schedules' ? 'text-[#1D4ED8]' : 'text-slate-400'
                  }`}
              />
              <span>Schedules</span>
              {activeId === 'schedules' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2.5 bottom-0 h-0.5 bg-[#1D4ED8] rounded-t"
                />
              )}
            </Link>

            {/* Industry TVET Board */}
            <Link
              href="/industry-tvet-board"
              aria-current={activeId === 'industry-tvet-board' ? 'page' : undefined}
              className={`relative inline-flex items-center gap-1.5 h-full px-3 text-sm whitespace-nowrap transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-inset ${activeId === 'industry-tvet-board'
                ? 'font-semibold text-[#1D4ED8]'
                : 'font-medium text-slate-600 hover:text-slate-900'
                }`}
            >
              <MaterialIcon
                name="handshake"
                className={`w-[18px] h-[18px] shrink-0 transition-colors ${activeId === 'industry-tvet-board' ? 'text-[#1D4ED8]' : 'text-slate-400'
                  }`}
              />
              <span>Industry TVET Board</span>
              {activeId === 'industry-tvet-board' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2.5 bottom-0 h-0.5 bg-[#1D4ED8] rounded-t"
                />
              )}
            </Link>

          </nav>

          {/* Right: Actions (Desktop Login + Mobile Menu Toggle) */}
          <div className="flex items-center justify-end justify-self-end gap-2">
            <Link
              href="/login"
              className="hidden lg:inline-flex items-center justify-center gap-1.5 h-8 sm:h-9 px-3 sm:px-4 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] active:bg-[#1E3A8A] text-xs sm:text-sm font-semibold text-white shadow-xs transition-colors shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
            >
              <MaterialIcon name="login" className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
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
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0.01 : 0.18 }}
            onClick={() => setIsMobileMenuOpen(false)}
            className="lg:hidden fixed inset-x-0 top-14 sm:top-16 bottom-0 z-[100] bg-slate-900/40 backdrop-blur-xs flex flex-col justify-start"
          >
            <motion.div
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-white border-b border-slate-200 shadow-2xl px-4 pt-3 pb-6 space-y-2 max-h-[calc(100dvh-3.5rem)] sm:max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain"
            >
              <div className="space-y-1">
                {/* Home */}
                <Link
                  href="/"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${activeId === 'home'
                    ? 'bg-blue-50/80 text-[#1D4ED8]'
                    : 'hover:bg-slate-50 text-slate-800'
                    }`}
                >
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${activeId === 'home'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-slate-100 text-slate-600'
                      }`}
                  >
                    <MaterialIcon name="home" className="w-4 h-4" />
                  </div>
                  <span className="text-[13px] sm:text-sm font-semibold">Home</span>
                  {activeId === 'home' && (
                    <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1D4ED8] text-white">
                      Current
                    </span>
                  )}
                </Link>

                {/* Centers Accordion Dropdown */}
                <div className="space-y-1">
                  <button
                    type="button"
                    aria-expanded={isMobileCentersOpen}
                    onClick={() => setIsMobileCentersOpen((prev) => !prev)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${activeId === 'centers'
                      ? 'bg-blue-50/80 text-[#1D4ED8]'
                      : 'hover:bg-slate-50 text-slate-800'
                      }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${activeId === 'centers'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-slate-100 text-slate-600'
                        }`}
                    >
                      <MaterialIcon name="domain" className="w-4 h-4" />
                    </div>
                    <span className="text-[13px] sm:text-sm font-semibold">Centers</span>
                    <MaterialIcon
                      name="expand_more"
                      className={`ml-auto w-4 h-4 transition-transform ${isMobileCentersOpen ? 'rotate-180' : ''
                        }`}
                    />
                  </button>

                  {isMobileCentersOpen && (
                    <div className="pl-6 space-y-1">
                      {CENTER_DROPDOWN_ITEMS.map((child) => {
                        const isChildActive = activeCenterChild === child.id;
                        return (
                          <Link
                            key={child.id}
                            href={child.href}
                            onClick={() => setIsMobileMenuOpen(false)}
                            className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isChildActive
                              ? 'bg-blue-50/80 text-[#1D4ED8]'
                              : 'hover:bg-slate-50 text-slate-700'
                              }`}
                          >
                            <div
                              className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${isChildActive
                                ? 'bg-[#1D4ED8] text-white'
                                : 'bg-slate-100 text-slate-600'
                                }`}
                            >
                              <MaterialIcon name={child.icon} className="w-3.5 h-3.5" />
                            </div>
                            <span className="text-[13px] font-semibold">{child.label}</span>
                            {isChildActive && (
                              <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1D4ED8] text-white">
                                Current
                              </span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Practitioners Accordion Dropdown */}
                <div className="space-y-1">
                  <button
                    type="button"
                    aria-expanded={isMobilePractitionersOpen}
                    onClick={() => setIsMobilePractitionersOpen((prev) => !prev)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${activeId === 'assessor'
                      ? 'bg-blue-50/80 text-[#1D4ED8]'
                      : 'hover:bg-slate-50 text-slate-800'
                      }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${activeId === 'assessor'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-slate-100 text-slate-600'
                        }`}
                    >
                      <MaterialIcon name="badge" className="w-4 h-4" />
                    </div>
                    <span className="text-[13px] sm:text-sm font-semibold">
                      Practitioners
                    </span>
                    <MaterialIcon
                      name="expand_more"
                      className={`ml-auto w-4 h-4 transition-transform ${isMobilePractitionersOpen ? 'rotate-180' : ''
                        }`}
                    />
                  </button>

                  {isMobilePractitionersOpen && (
                    <div className="pl-6 space-y-1">
                      {PRACTITIONER_DROPDOWN_ITEMS.map((child) => {
                        const isChildActive =
                          activeId === 'assessor' && activePractitionerRole === child.id;
                        return (
                          <Link
                            key={child.id}
                            href={child.href}
                            onClick={() => {
                              setIsMobileMenuOpen(false);
                              setActivePractitionerRole(child.id);
                            }}
                            className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isChildActive
                              ? 'bg-blue-50/80 text-[#1D4ED8]'
                              : 'hover:bg-slate-50 text-slate-700'
                              }`}
                          >
                            <div
                              className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${isChildActive
                                ? 'bg-[#1D4ED8] text-white'
                                : 'bg-slate-100 text-slate-600'
                                }`}
                            >
                              <MaterialIcon name={child.icon} className="w-3.5 h-3.5" />
                            </div>
                            <span className="text-[13px] font-semibold">{child.label}</span>
                            {isChildActive && (
                              <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1D4ED8] text-white">
                                Current
                              </span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Schedules & CACS */}
                <Link
                  href="/schedules"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${activeId === 'schedules'
                    ? 'bg-blue-50/80 text-[#1D4ED8]'
                    : 'hover:bg-slate-50 text-slate-800'
                    }`}
                >
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${activeId === 'schedules'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-slate-100 text-slate-600'
                      }`}
                  >
                    <MaterialIcon name="fact_check" className="w-4 h-4" />
                  </div>
                  <span className="text-[13px] sm:text-sm font-semibold">
                    Schedules &amp; CACS
                  </span>
                  {activeId === 'schedules' && (
                    <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1D4ED8] text-white">
                      Current
                    </span>
                  )}
                </Link>

                {/* Industry TVET Board */}
                <Link
                  href="/industry-tvet-board"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${activeId === 'industry-tvet-board'
                    ? 'bg-blue-50/80 text-[#1D4ED8]'
                    : 'hover:bg-slate-50 text-slate-800'
                    }`}
                >
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${activeId === 'industry-tvet-board'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-slate-100 text-slate-600'
                      }`}
                  >
                    <MaterialIcon name="handshake" className="w-4 h-4" />
                  </div>
                  <span className="text-[13px] sm:text-sm font-semibold">
                    Industry TVET Board
                  </span>
                  {activeId === 'industry-tvet-board' && (
                    <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1D4ED8] text-white">
                      Current
                    </span>
                  )}
                </Link>

                {/* Login positioned below navigation items with prominent blue background */}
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
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
