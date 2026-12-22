'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  motion,
  AnimatePresence,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
import MaterialIcon, { MaterialIconName } from '@/components/MaterialIcon';
import {
  AnimatedProgressBar,
  SpringSegmentedToggle,
} from '@/components/common/MotionPrimitives';
import { useDebounce } from '@/lib/hooks/useDebounce';
import {
  useDirectoryDataset,
  SECTORS_LIST,
  DAVSUR_MUNICIPALITIES,
  getRouteForCategory,
  matchesPrecomputedCorpus,
  parseSearchQueryTokens,
  type DirectoryInitialDataset,
} from '@/lib/directory-data';
import type { BeneficiariesDatasetResponse } from '@/lib/beneficiaries-utils';
import type { ScholarshipEgaceDataset } from '@/lib/scholarship-egace-utils';
import { matchesMunicipalityFilter } from '@/lib/dpa-mask';

type DistrictFilter = 'all' | '1st' | '2nd';
type FigureTier = 'none' | 'low' | 'normal';

function getFigureTier(value: number, maxVal: number, absLowCutoff: number): FigureTier {
  if (value <= 0) return 'none';
  if (value <= absLowCutoff || (maxVal > 0 && value / maxVal < 0.2)) return 'low';
  return 'normal';
}

const QUICK_SEARCH_CHIPS = [
  'SMAW NC II',
  'Driving NC II',
  'Cookery NC II',
  'Caregiving NC II',
  'Bread & Pastry NC II',
  'Organic Agriculture NC II',
];

const SECTOR_ICONS: Record<(typeof SECTORS_LIST)[number], MaterialIconName> = {
  'Metals & Welding': 'precision_manufacturing',
  Automotive: 'directions_car',
  'Tourism & Cookery': 'restaurant',
  'Health & Caregiving': 'health_and_safety',
  Agriculture: 'agriculture',
  Construction: 'construction',
  'Information Technology': 'computer',
};

const LGU_METADATA: {
  name: (typeof DAVSUR_MUNICIPALITIES)[number];
  district: '1st' | '2nd';
}[] = [
    { name: 'Digos City', district: '1st' },
    { name: 'Bansalan', district: '1st' },
    { name: 'Sta. Cruz', district: '1st' },
    { name: 'Matanao', district: '1st' },
    { name: 'Hagonoy', district: '1st' },
    { name: 'Magsaysay', district: '1st' },
    { name: 'Padada', district: '2nd' },
    { name: 'Malalag', district: '2nd' },
    { name: 'Kiblawan', district: '2nd' },
    { name: 'Sulop', district: '2nd' },
  ];

const HomeBeneficiariesCharts = dynamic(
  () => import('@/components/HomeBeneficiariesCharts'),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-lg border border-slate-300 bg-[#E4EBF3] animate-pulse"
            />
          ))}
        </div>
        <div className="h-80 rounded-lg border border-slate-300 bg-[#E4EBF3] animate-pulse" />
      </div>
    ),
  }
);

const HomeScholarshipEgace = dynamic(
  () => import('@/components/HomeScholarshipEgace'),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-lg border border-slate-300 bg-[#E4EBF3] animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 rounded-lg border border-slate-300 bg-[#E4EBF3] animate-pulse" />
        <div className="h-80 rounded-lg border border-slate-300 bg-[#E4EBF3] animate-pulse" />
      </div>
    ),
  }
);

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

function AnimatedCount({
  value,
  durationMs = 900,
}: {
  value: number;
  durationMs?: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplay(value);
      return;
    }

    let startTs: number | null = null;
    let rafId = 0;

    const tick = (now: number) => {
      if (startTs === null) startTs = now;
      const t = Math.min((now - startTs) / durationMs, 1);
      // True easeOutExpo curve: 1 - 2^(-10 * t)
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setDisplay(Math.round(eased * value));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, prefersReducedMotion]);

  return <span className="tabular-nums font-mono">{display.toLocaleString()}</span>;
}

export default function HomeView({
  initialData,
  initialBeneficiaries = null,
  initialScholarshipEgace = null,
}: {
  initialData?: DirectoryInitialDataset;
  initialBeneficiaries?: BeneficiariesDatasetResponse | null;
  initialScholarshipEgace?: ScholarshipEgaceDataset | null;
}) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebounce(searchQuery, 180);
  const [selectedMunicipality, setSelectedMunicipality] = useState('all');
  const [activeReachMunicipality, setActiveReachMunicipality] = useState('all');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [districtFilter, setDistrictFilter] = useState<DistrictFilter>('all');
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [isTickerPaused, setIsTickerPaused] = useState(false);

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const heroSpotlightRef = useRef<HTMLDivElement | null>(null);
  const spotlightStateRef = useRef({
    active: false,
    initialized: false,
    targetX: 0,
    targetY: 0,
    currentX: 0,
    currentY: 0,
    trailX: 0,
    trailY: 0,
    radius: 250,
    rafId: 0,
  });

  useEffect(() => {
    const state = spotlightStateRef.current;
    return () => {
      if (state.rafId) {
        cancelAnimationFrame(state.rafId);
        state.rafId = 0;
      }
    };
  }, []);

  // Parallax fade & translation for full-viewport hero exit
  const { scrollY } = useScroll();
  const heroOpacity = useTransform(scrollY, [0, 450], [1, 0.85]);
  const heroY = useTransform(scrollY, [0, 450], [0, 40]);

  const {
    assessmentCenterItems,
    trainingCenterItems,
    allItems,
    counts,
    sectorCounts,
    municipalityCounts,
  } = useDirectoryDataset('all', initialData);

  const spotlightPool = useMemo(() => {
    const davsurCenters = assessmentCenterItems
      .filter((i) => i.municipality !== 'Regional / Davao City')
      .slice(0, 3);
    const sampleTrainingCenters = trainingCenterItems
      .filter((i) => i.municipality !== 'Regional / Davao City')
      .slice(0, 2);
    const combined = [...davsurCenters, ...sampleTrainingCenters];
    return combined.length > 0 ? combined : assessmentCenterItems.slice(0, 5);
  }, [assessmentCenterItems, trainingCenterItems]);

  useEffect(() => {
    if (prefersReducedMotion || isTickerPaused || spotlightPool.length <= 1) return;
    const id = setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % spotlightPool.length);
    }, 4500);
    return () => clearInterval(id);
  }, [prefersReducedMotion, isTickerPaused, spotlightPool.length]);

  const currentSpotlight =
    spotlightPool[spotlightIndex % Math.max(1, spotlightPool.length)];

  const instantMatches = useMemo(() => {
    const trimmed = debouncedSearchQuery.trim();
    if (trimmed.length < 2) return [];
    const tokens = parseSearchQueryTokens(trimmed);
    if (tokens.length === 0) return [];
    const results = [];
    for (const item of allItems) {
      if (
        matchesPrecomputedCorpus(item.searchCorpus, tokens) &&
        matchesMunicipalityFilter(
          item.municipality,
          `${item.address} ${item.subtitle}`,
          selectedMunicipality
        )
      ) {
        results.push(item);
        if (results.length >= 5) break;
      }
    }
    return results;
  }, [allItems, debouncedSearchQuery, selectedMunicipality]);

  const maxSectorCount = useMemo(() => {
    const vals = Object.values(sectorCounts);
    return Math.max(1, ...vals);
  }, [sectorCounts]);

  const maxMunicipalityCount = useMemo(() => {
    const vals = Object.values(municipalityCounts);
    return Math.max(1, ...vals);
  }, [municipalityCounts]);

  const visibleLgus = useMemo(() => {
    if (districtFilter === 'all') return LGU_METADATA;
    return LGU_METADATA.filter((lgu) => lgu.district === districtFilter);
  }, [districtFilter]);

  const runSpotlightLoop = () => {
    const state = spotlightStateRef.current;
    const el = heroSpotlightRef.current;
    if (!el) {
      state.rafId = 0;
      return;
    }

    const prevX = state.currentX;
    const prevY = state.currentY;
    state.currentX += (state.targetX - state.currentX) * 0.14;
    state.currentY += (state.targetY - state.currentY) * 0.14;
    state.trailX += (state.currentX - state.trailX) * 0.08;
    state.trailY += (state.currentY - state.trailY) * 0.08;

    const speed = Math.hypot(state.currentX - prevX, state.currentY - prevY);
    const targetRadius = state.active ? 250 + Math.min(speed * 2.2, 85) : 140;
    state.radius += (targetRadius - state.radius) * 0.1;

    const primaryR = Math.round(state.radius);
    const trailR = Math.round(state.radius * 0.82);

    const mask = [
      `radial-gradient(${primaryR}px circle at ${state.currentX.toFixed(1)}px ${state.currentY.toFixed(1)}px, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.72) 48%, transparent 100%)`,
      `radial-gradient(${trailR}px circle at ${state.trailX.toFixed(1)}px ${state.trailY.toFixed(1)}px, rgba(0, 0, 0, 0.85) 0%, rgba(0, 0, 0, 0.4) 52%, transparent 100%)`,
    ].join(', ');

    el.style.setProperty('mask-image', mask);
    el.style.setProperty('-webkit-mask-image', mask);

    const settled =
      Math.hypot(state.targetX - state.currentX, state.targetY - state.currentY) < 0.3 &&
      Math.hypot(state.currentX - state.trailX, state.currentY - state.trailY) < 0.3 &&
      Math.abs(targetRadius - state.radius) < 0.5;

    if (!settled) {
      state.rafId = requestAnimationFrame(runSpotlightLoop);
    } else {
      state.rafId = 0;
    }
  };

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion || !heroSectionRef.current || !heroSpotlightRef.current)
      return;
    const rect = heroSectionRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const state = spotlightStateRef.current;

    if (!state.initialized || !state.active) {
      state.currentX = x;
      state.currentY = y;
      state.trailX = x;
      state.trailY = y;
      state.radius = 180;
      state.initialized = true;
    }

    state.active = true;
    state.targetX = x;
    state.targetY = y;
    heroSpotlightRef.current.style.opacity = '1';

    if (!state.rafId) {
      state.rafId = requestAnimationFrame(runSpotlightLoop);
    }
  };

  const handleHeroPointerLeave = () => {
    const state = spotlightStateRef.current;
    state.active = false;
    if (heroSpotlightRef.current) {
      heroSpotlightRef.current.style.opacity = '0';
    }
    if (!state.rafId && state.initialized) {
      state.rafId = requestAnimationFrame(runSpotlightLoop);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedMunicipality && selectedMunicipality !== 'all') {
      params.set('municipality', selectedMunicipality);
    }
    const qs = params.toString();
    router.push(`/assessment-centers${qs ? `?${qs}` : ''}`);
  };

  const scrollToDirectory = () => {
    document.getElementById('provincial-coverage')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="w-full bg-[#E9EEF5] overflow-x-clip">
      {/* 1. FULL-VIEWPORT HERO + METRICS-FIRST REGISTRY SHOWCASE */}
      <section
        ref={heroSectionRef}
        onPointerMove={handleHeroPointerMove}
        onPointerLeave={handleHeroPointerLeave}
        className="relative w-full bg-[#E9EEF5] border-b border-slate-300/80 overflow-hidden min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-4rem)] lg:min-h-[calc(100dvh-4rem)] lg:h-[calc(100dvh-4rem)] flex flex-col justify-start lg:justify-between"
      >
        {/* Hero Background Image (Softly Frosted Base) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -scale-x-100 bg-cover bg-center lg:bg-right bg-no-repeat blur-[1.5px]"
          style={{ backgroundImage: "url('/home-bg.jpg')" }}
        />
        {/* Soft Readability Wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#E9EEF5]/92 via-[#E9EEF5]/72 to-[#E9EEF5]/25 lg:from-[#E9EEF5]/90 lg:via-[#E9EEF5]/60 lg:to-[#E9EEF5]/15"
        />
        {/* Cursor Reveal Layer: Sharp, Clear Background at Pointer */}
        <div
          ref={heroSpotlightRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500"
        >
          <div
            className="absolute inset-0 -scale-x-100 bg-cover bg-center lg:bg-right bg-no-repeat"
            style={{ backgroundImage: "url('/home-bg.jpg')" }}
          />
        </div>

        {/* Hero Main Content Area */}
        <motion.div
          style={prefersReducedMotion ? undefined : { opacity: heroOpacity, y: heroY }}
          className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 pb-6 sm:pt-6 sm:pb-8 lg:py-6 lg:my-auto w-full"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-8 xl:gap-12 items-center">
            {/* TIER 2 — LEFT (6 cols): Headline & Command Search */}
            <div className="lg:col-span-6 space-y-5 sm:space-y-6">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-[#0F172A] border border-slate-800 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F8FAFC] shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                  <span>Provincial TVET Registry</span>
                </div>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] xl:text-[3rem] font-extrabold tracking-tight text-slate-950 leading-[1.12]">
                  Davao del Sur <span className="text-[#1D4ED8]">TVET</span> Directory
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  Accredited assessment venues, registered training institutions, community help centers, and certified practitioners across the province.
                </p>
              </div>

              {/* Search Bar + Instant Match Dropdown */}
              <div className="relative">
                <form
                  onSubmit={handleSearchSubmit}
                  className={`w-full bg-[#F8FAFC] rounded-md border transition-all duration-200 flex flex-col sm:flex-row items-stretch overflow-hidden ${isSearchFocused
                    ? 'border-[#1D4ED8] ring-4 ring-[#1D4ED8]/10 shadow-md shadow-slate-900/5'
                    : 'border-slate-300 shadow-xs hover:border-slate-400'
                    }`}
                >
                  <div className="flex-1 flex items-center px-3 sm:px-3.5 min-w-0">
                    <MaterialIcon
                      name="search"
                      className={`w-4 h-4 mr-2 shrink-0 transition-colors ${isSearchFocused ? 'text-[#1D4ED8]' : 'text-slate-400'
                        }`}
                    />
                    <input
                      type="text"
                      aria-label="Search course, center, or practitioner"
                      value={searchQuery}
                      onFocus={() => setIsSearchFocused(true)}
                      onBlur={() => setTimeout(() => setIsSearchFocused(false), 160)}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search course, center, or practitioner..."
                      className="w-full py-2.5 sm:py-3 text-sm text-slate-900 placeholder:text-slate-400 bg-transparent outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="p-1 text-slate-400 hover:text-slate-800 rounded"
                      >
                        <MaterialIcon name="close" className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="relative sm:w-48 flex items-center border-t sm:border-t-0 sm:border-l border-slate-200 bg-slate-50/50">
                    <MaterialIcon
                      name="location_on"
                      className="w-4 h-4 text-slate-400 ml-3 pointer-events-none shrink-0"
                    />
                    <select
                      aria-label="Filter by municipality"
                      value={selectedMunicipality}
                      onChange={(e) => setSelectedMunicipality(e.target.value)}
                      className="w-full py-2.5 sm:py-3 pl-2 pr-7 text-xs sm:text-sm font-medium text-slate-800 bg-transparent outline-none appearance-none cursor-pointer"
                    >
                      <option value="all">All Municipalities</option>
                      {DAVSUR_MUNICIPALITIES.map((muni) => (
                        <option key={muni} value={muni}>
                          {muni}
                        </option>
                      ))}
                    </select>
                    <MaterialIcon
                      name="expand_more"
                      className="w-4 h-4 text-slate-400 absolute right-2.5 pointer-events-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="px-4 sm:px-5 py-2.5 sm:py-3 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs sm:text-sm transition-colors inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
                  >
                    <span>Search</span>
                    <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                </form>

                <AnimatePresence>
                  {isSearchFocused && searchQuery.trim().length >= 2 && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.15, ease: EASE_OUT_EXPO }}
                      className="absolute left-0 right-0 top-full mt-2 z-30 bg-[#F8FAFC] rounded-md border border-slate-300 shadow-xl overflow-hidden"
                    >
                      {instantMatches.length === 0 ? (
                        <div className="px-4 py-4 text-xs text-slate-500 text-center">
                          No instant matches. Press Enter for full search.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {instantMatches.map((match) => (
                            <Link
                              key={match.id}
                              href={`${getRouteForCategory(match.category)}?selected=${encodeURIComponent(match.id)}`}
                              className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors group"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900 group-hover:text-[#1D4ED8] truncate">
                                  {match.name}
                                </div>
                                <div className="text-xs text-slate-500 truncate">
                                  {match.drawerBadge} &middot; {match.locationContext}
                                </div>
                              </div>
                              <MaterialIcon
                                name="north_east"
                                className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] shrink-0"
                              />
                            </Link>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Clean Quick-Filter Chips */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                  Popular Qualifications
                </div>
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-pl-1 -mx-1 px-1 py-0.5 flex-nowrap sm:flex-wrap">
                  {QUICK_SEARCH_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => router.push(`/assessment-centers?q=${encodeURIComponent(chip)}`)}
                      className="px-3 py-1.5 rounded border border-slate-300/90 bg-[#F8FAFC] hover:border-[#0F172A] hover:bg-[#0F172A] hover:text-[#F8FAFC] text-xs font-medium text-slate-800 transition-all active:scale-[0.98] cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] whitespace-nowrap shrink-0 sm:shrink snap-start"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* TIER 1 — RIGHT (6 cols): Primary Focal Point Registry Summary Bento Grid */}
            <div
              onMouseEnter={() => setIsTickerPaused(true)}
              onMouseLeave={() => setIsTickerPaused(false)}
              className="lg:col-span-6"
            >
              <div className="bg-[#F8FAFC] rounded-lg border border-slate-300/90 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.14)] overflow-hidden transition-all duration-300">
                {/* 30% Secondary: Deep Slate / Navy Header Bar for Visual Contrast & Hierarchy */}
                <div className="px-5 py-3.5 bg-[#0F172A] text-[#F8FAFC] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MaterialIcon name="analytics" className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="font-display text-sm font-bold tracking-tight text-[#F8FAFC]">
                      Registry Summary
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1E293B] text-[#F8FAFC] border border-slate-700 font-mono text-xs font-semibold">
                    <AnimatedCount value={counts.all} durationMs={900} />
                    <span className="text-slate-300 font-sans font-medium">records</span>
                  </div>
                </div>

                {/* 2×2 Structured Bento Showcase with Large Tabular Numerals */}
                <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 border-b border-slate-200/80">
                  {/* Pillar 1: Assessment Centers */}
                  <Link
                    href="/assessment-centers"
                    className="p-4 sm:p-5 hover:bg-blue-50/30 transition-all duration-200 group relative flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <span className="flex items-center gap-1.5">
                        <MaterialIcon
                          name="domain"
                          className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] transition-colors"
                        />
                        <span className="truncate">Assessment Centers</span>
                      </span>
                      <MaterialIcon
                        name="north_east"
                        className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#1D4ED8] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0 ml-1"
                      />
                    </div>
                    <div className="mt-2 sm:mt-3 flex items-baseline gap-2">
                      <span className="text-3xl sm:text-4xl xl:text-5xl font-bold font-mono text-slate-950 group-hover:text-[#1D4ED8] transition-colors leading-none tracking-tight">
                        <AnimatedCount value={counts.centers} durationMs={900} />
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] sm:text-xs text-slate-500">
                      Accredited testing venues
                    </p>
                  </Link>

                  {/* Pillar 2: Training Centers */}
                  <Link
                    href="/training-centers"
                    className="p-4 sm:p-5 hover:bg-blue-50/30 transition-all duration-200 group relative flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <span className="flex items-center gap-1.5">
                        <MaterialIcon
                          name="school"
                          className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] transition-colors"
                        />
                        <span className="truncate">Training Centers</span>
                      </span>
                      <MaterialIcon
                        name="north_east"
                        className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#1D4ED8] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0 ml-1"
                      />
                    </div>
                    <div className="mt-2 sm:mt-3 flex items-baseline gap-2 flex-wrap">
                      <span className="text-3xl sm:text-4xl xl:text-5xl font-bold font-mono text-slate-950 group-hover:text-[#1D4ED8] transition-colors leading-none tracking-tight">
                        <AnimatedCount value={counts.trainingCenters} durationMs={900} />
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-[#E4EBF3] text-slate-800 border border-slate-300/80">
                        <AnimatedCount value={counts.programs} durationMs={900} />
                        <span className="font-sans">courses</span>
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] sm:text-xs text-slate-500">
                      Registered TVI programs
                    </p>
                  </Link>

                  {/* Pillar 3: Assessors & Trainers */}
                  <Link
                    href="/assessors-trainers"
                    className="p-4 sm:p-5 hover:bg-blue-50/30 transition-all duration-200 group relative flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <span className="flex items-center gap-1.5">
                        <MaterialIcon
                          name="badge"
                          className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] transition-colors"
                        />
                        <span className="truncate">Assessors &amp; Trainers</span>
                      </span>
                      <MaterialIcon
                        name="north_east"
                        className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#1D4ED8] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0 ml-1"
                      />
                    </div>
                    <div className="mt-2 sm:mt-3 flex items-baseline gap-2">
                      <span className="text-3xl sm:text-4xl xl:text-5xl font-bold font-mono text-slate-950 group-hover:text-[#1D4ED8] transition-colors leading-none tracking-tight">
                        <AnimatedCount value={counts.assessors} durationMs={900} />
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] sm:text-xs text-slate-500">
                      Certified TVET practitioners
                    </p>
                  </Link>

                  {/* Pillar 4: Provincial Coverage */}
                  <a
                    href="#provincial-coverage"
                    onClick={(e) => {
                      e.preventDefault();
                      document
                        .getElementById('provincial-coverage')
                        ?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="p-4 sm:p-5 hover:bg-blue-50/30 transition-all duration-200 group relative flex flex-col justify-between cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <span className="flex items-center gap-1.5">
                        <MaterialIcon
                          name="location_on"
                          className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] transition-colors"
                        />
                        <span className="truncate">Municipalities</span>
                      </span>
                      <MaterialIcon
                        name="expand_more"
                        className="w-4 h-4 text-slate-300 group-hover:text-[#1D4ED8] group-hover:translate-y-0.5 transition-transform shrink-0 ml-1"
                      />
                    </div>
                    <div className="mt-2 sm:mt-3 flex items-baseline gap-2">
                      <span className="text-3xl sm:text-4xl xl:text-5xl font-bold font-mono text-slate-950 group-hover:text-[#1D4ED8] transition-colors leading-none tracking-tight">
                        <AnimatedCount value={10} durationMs={700} />
                      </span>
                      <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider font-mono">
                        LGUs
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] sm:text-xs text-slate-500">
                      Digos City + 9 Municipalities
                    </p>
                  </a>
                </div>

                {/* Compact Verified Spotlight Ticker */}
                <div className="px-4 py-3 sm:px-5 sm:py-3.5 bg-[#EEF3F9]">
                  <div className="min-h-[42px] flex items-center">
                    <AnimatePresence mode="wait">
                      {currentSpotlight ? (
                        <motion.div
                          key={currentSpotlight.id}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                          className="w-full flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                              <MaterialIcon
                                name="verified"
                                className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                              />
                              <span className="font-semibold text-slate-700">
                                {currentSpotlight.drawerBadge}
                              </span>
                              <span>&middot;</span>
                              <span className="truncate text-slate-500">
                                {currentSpotlight.municipality === 'Regional / Davao City'
                                  ? 'Davao City'
                                  : currentSpotlight.municipality}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate mt-0.5">
                              {currentSpotlight.name}
                            </p>
                          </div>

                          <Link
                            href={`${getRouteForCategory(currentSpotlight.category)}?selected=${encodeURIComponent(currentSpotlight.id)}`}
                            className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] hover:underline"
                          >
                            <span>Inspect</span>
                            <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
                          </Link>
                        </motion.div>
                      ) : (
                        <div className="w-full space-y-1.5">
                          <div className="h-3 bg-slate-200/70 rounded w-1/3 animate-pulse" />
                          <div className="h-3.5 bg-slate-200/70 rounded w-2/3 animate-pulse" />
                        </div>
                      )}
                    </AnimatePresence>
                  </div>

                  {spotlightPool.length > 1 && (
                    <div className="flex items-center gap-1.5 mt-2">
                      {spotlightPool.map((sp, idx) => {
                        const isCurrent = idx === spotlightIndex % spotlightPool.length;
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => setSpotlightIndex(idx)}
                            aria-label={`Spotlight ${idx + 1}`}
                            className="py-1 focus-visible:outline-none cursor-pointer"
                          >
                            <span
                              className={`h-1 rounded-sm transition-all block ${isCurrent
                                ? 'w-5 bg-[#0F172A]'
                                : 'w-1.5 bg-slate-400/70 hover:bg-slate-500'
                                }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Minimal Bottom Scroll Indicator Cue */}
        <div className="pb-3 lg:pb-4 pt-1 flex justify-center shrink-0 z-20">
          <button
            type="button"
            onClick={scrollToDirectory}
            aria-label="Explore TVET Directory"
            className="group inline-flex flex-col items-center gap-1 text-[11px] font-semibold tracking-[0.12em] uppercase text-[#F8FAFC] hover:text-sky-300 bg-[#0F172A] hover:bg-[#1E293B] border border-slate-700 shadow-xs transition-all active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded px-3.5 py-1.5 cursor-pointer"
          >
            <span>Explore Directory</span>
            <motion.div
              animate={prefersReducedMotion ? undefined : { y: [0, 4, 0] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            >
              <MaterialIcon
                name="expand_more"
                className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] transition-colors"
              />
            </motion.div>
          </button>
        </div>
      </section>

      {/* 2. SECTORS & MUNICIPALITIES (SCROLL-TRIGGERED ENTRANCE BELOW THE FOLD) */}
      <motion.section
        id="provincial-coverage"
        initial={prefersReducedMotion ? undefined : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
        className="relative overflow-hidden scroll-mt-20 w-full bg-[#E9EEF5] border-t border-slate-300/70 py-10 sm:py-14 lg:py-16"
      >
        {/* Provincial Coverage Background Image (Subdued Periphery Motif) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center bg-no-repeat opacity-25"
          style={{
            backgroundImage: "url('/coverage-bg.jpg')",
            maskImage:
              'linear-gradient(to left, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.25) 55%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to left, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.25) 55%, transparent 100%)',
          }}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Section Heading */}
          <div className="mb-6 sm:mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#1D4ED8] mb-1.5">
                <MaterialIcon name="domain" className="w-4 h-4" />
                <span>Provincial TVET Coverage</span>
              </div>
              <h2 className="font-display text-2xl sm:text-[1.65rem] font-bold tracking-tight text-slate-950">
                TVET Sectors &amp; Municipalities Across Davao del Sur
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed max-w-2xl">
                Explore accredited assessment centers, training programs, and practitioners by industry sector or LGU across Digos City and all 9 municipalities.
              </p>
            </div>

            <div className="inline-flex flex-wrap items-center gap-3 px-3 py-1.5 rounded bg-[#F8FAFC] border border-slate-300/80 text-[11px] font-medium text-slate-700 shrink-0 self-start sm:self-auto">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#1D4ED8]" />
                <span>Active / High</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Low</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-600" />
                <span>None (0)</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
            {/* LEFT (5 Cols): Sectors */}
            <div className="lg:col-span-5 space-y-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#1D4ED8] mb-1">
                  Industry Coverage
                </p>
                <h3 className="font-display text-xl font-bold tracking-tight text-slate-950">
                  Sectors
                </h3>
              </div>

              <div className="rounded-lg border border-slate-300/90 bg-[#F8FAFC] overflow-hidden shadow-2xs">
                <div className="px-4 py-2.5 bg-[#0F172A] text-[#F8FAFC] flex items-center justify-between text-xs font-semibold">
                  <span>Industry Sector</span>
                  <span className="font-mono text-[11px] text-slate-300">Entries</span>
                </div>
                <div className="divide-y divide-slate-200/80">
                {SECTORS_LIST.map((sector, idx) => {
                  const count = sectorCounts[sector] ?? 0;
                  const tier = getFigureTier(count, maxSectorCount, 2);
                  const widthPct =
                    count <= 0 ? 0 : Math.max(8, Math.round((count / maxSectorCount) * 100));
                  const sectorIcon = SECTOR_ICONS[sector];

                  return (
                    <Link
                      key={sector}
                      href={`/assessment-centers?sector=${encodeURIComponent(sector)}`}
                      className={`block px-4 py-3 transition-colors group ${
                        tier === 'none'
                          ? 'hover:bg-rose-50/40'
                          : tier === 'low'
                            ? 'hover:bg-amber-50/40'
                            : 'hover:bg-[#EEF3F9]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="inline-flex items-center gap-2 font-semibold text-slate-800 group-hover:text-[#1D4ED8] transition-colors">
                          <MaterialIcon
                            name={sectorIcon}
                            className={`w-4 h-4 transition-colors shrink-0 ${
                              tier === 'none'
                                ? 'text-rose-600'
                                : tier === 'low'
                                  ? 'text-amber-600'
                                  : 'text-slate-500 group-hover:text-[#1D4ED8]'
                            }`}
                          />
                          <span>{sector}</span>
                        </span>
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            tier === 'none'
                              ? 'px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-300 font-semibold'
                              : tier === 'low'
                                ? 'px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300 font-semibold'
                                : 'text-slate-700 font-semibold'
                          }`}
                        >
                          {count.toLocaleString()}
                        </span>
                      </div>
                      {tier === 'none' ? (
                        <div className="h-1.5 w-full bg-rose-100 rounded-sm overflow-hidden">
                          <div className="w-2 h-full bg-rose-600" />
                        </div>
                      ) : (
                        <AnimatedProgressBar
                          percent={widthPct}
                          delay={idx * 0.04}
                          heightClass="h-1.5"
                          trackClass={tier === 'low' ? 'bg-amber-100/80' : 'bg-[#E4EBF3]'}
                          fillClass={
                            tier === 'low'
                              ? 'bg-amber-500 group-hover:bg-amber-600'
                              : 'bg-[#1D4ED8]/90 group-hover:bg-[#0F172A]'
                          }
                        />
                      )}
                    </Link>
                  );
                })}
                </div>
              </div>
            </div>

            {/* RIGHT (7 Cols): Municipalities */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#1D4ED8] mb-1">
                    Local Government Units
                  </p>
                  <h3 className="font-display text-xl font-bold tracking-tight text-slate-950">
                    Municipalities
                  </h3>
                </div>

                <SpringSegmentedToggle<DistrictFilter>
                  layoutId="home-municipality-district-pill"
                  ariaLabel="Filter municipalities by district"
                  value={districtFilter}
                  onChange={setDistrictFilter}
                  size="sm"
                  options={[
                    { id: 'all', label: 'All' },
                    { id: '1st', label: '1st District' },
                    { id: '2nd', label: '2nd District' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {visibleLgus.map((lgu) => {
                  const count = municipalityCounts[lgu.name] ?? 0;
                  const tier = getFigureTier(count, maxMunicipalityCount, 3);
                  const isSelected = activeReachMunicipality === lgu.name;
                  return (
                    <button
                      key={lgu.name}
                      type="button"
                      onClick={() =>
                        setActiveReachMunicipality((prev) =>
                          prev === lgu.name ? 'all' : lgu.name
                        )
                      }
                      aria-pressed={isSelected}
                      className={`w-full text-left flex items-center justify-between px-4 py-3 rounded-lg border transition-all active:scale-[0.98] cursor-pointer group ${
                        isSelected
                          ? 'border-[#1D4ED8] bg-blue-50/70 ring-1 ring-[#1D4ED8]/20 shadow-xs'
                          : tier === 'none'
                            ? 'border-slate-300/90 border-l-[3px] border-l-rose-600 bg-[#F8FAFC] hover:bg-rose-50/40 hover:shadow-xs'
                            : tier === 'low'
                              ? 'border-slate-300/90 border-l-[3px] border-l-amber-500 bg-[#F8FAFC] hover:bg-amber-50/40 hover:shadow-xs'
                              : 'border-slate-300/90 bg-[#F8FAFC] hover:border-[#0F172A]/60 hover:bg-[#EEF3F9] hover:shadow-xs'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <MaterialIcon
                          name="location_on"
                          className={`w-4 h-4 transition-colors shrink-0 ${
                            isSelected
                              ? 'text-[#1D4ED8]'
                              : tier === 'none'
                                ? 'text-rose-600'
                                : tier === 'low'
                                  ? 'text-amber-600'
                                  : 'text-slate-400 group-hover:text-[#1D4ED8]'
                          }`}
                        />
                        <span
                          className={`font-semibold text-sm transition-colors truncate ${
                            isSelected
                              ? 'text-[#1D4ED8]'
                              : 'text-slate-900 group-hover:text-[#1D4ED8]'
                          }`}
                        >
                          {lgu.name}
                        </span>
                        {lgu.name === 'Digos City' && (
                          <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-[#1D4ED8] border border-blue-200 shrink-0">
                            Capital
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono text-xs font-semibold px-2 py-0.5 rounded tabular-nums transition-colors ${
                            isSelected
                              ? 'bg-[#1D4ED8] text-[#F8FAFC]'
                              : tier === 'none'
                                ? 'bg-rose-50 text-rose-700 border border-rose-300'
                                : tier === 'low'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-300'
                                  : 'text-slate-800 bg-[#E4EBF3] group-hover:bg-[#0F172A] group-hover:text-[#F8FAFC]'
                          }`}
                        >
                          {count.toLocaleString()}
                        </span>
                        <MaterialIcon
                          name="check"
                          className={`w-3.5 h-3.5 transition-opacity ${
                            isSelected ? 'text-[#1D4ED8] opacity-100' : 'opacity-0'
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence>
                {activeReachMunicipality !== 'all' && (
                  <motion.div
                    key="lgu-cross-filter-bar"
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                    className="bg-[#0F172A] text-[#F8FAFC] border border-slate-800 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm text-xs"
                  >
                    <div className="flex items-center gap-2 text-slate-200 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" />
                      <span className="truncate">
                        Reach charts below filtered to{' '}
                        <strong className="text-[#F8FAFC]">{activeReachMunicipality}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() =>
                          document
                            .getElementById('beneficiaries-trained')
                            ?.scrollIntoView({ behavior: 'smooth' })
                        }
                        className="px-2.5 py-1 rounded bg-[#1E293B] hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>Inspect Reach</span>
                        <MaterialIcon name="expand_more" className="w-3.5 h-3.5" />
                      </button>
                      <Link
                        href={`/assessment-centers?municipality=${encodeURIComponent(activeReachMunicipality)}`}
                        className="px-2.5 py-1 rounded bg-[#1D4ED8] hover:bg-[#1E40AF] text-[#F8FAFC] font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <span>Open Directory</span>
                        <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setActiveReachMunicipality('all')}
                        className="px-2 py-1 rounded text-slate-300 hover:text-[#F8FAFC] font-medium cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 3. BENEFICIARIES TRAINED ANALYTICS CHARTS */}
      <motion.section
        id="beneficiaries-trained"
        initial={prefersReducedMotion ? undefined : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
        className="relative overflow-hidden scroll-mt-16 w-full border-t border-slate-300/80 bg-[#E3EAF3] py-10 sm:py-14 lg:py-16"
      >
        {/* Beneficiaries Reach Background Image (Subdued Periphery Motif) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center bg-no-repeat opacity-25"
          style={{
            backgroundImage: "url('/reach-bg.jpg')",
            maskImage:
              'linear-gradient(to left, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.25) 55%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to left, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.25) 55%, transparent 100%)',
          }}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <HomeBeneficiariesCharts
            initialData={initialBeneficiaries}
            selectedMunicipality={activeReachMunicipality}
            onSelectMunicipality={setActiveReachMunicipality}
          />
        </div>
      </motion.section>

      {/* 4. SCHOLARSHIP EGACE ACCOMPLISHMENT */}
      <motion.section
        id="scholarship-egace"
        initial={prefersReducedMotion ? undefined : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
        className="relative scroll-mt-16 w-full border-t border-slate-300/80 bg-[#E9EEF5] py-10 sm:py-14 lg:py-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <HomeScholarshipEgace initialData={initialScholarshipEgace} />
        </div>
      </motion.section>
    </div>
  );
}
