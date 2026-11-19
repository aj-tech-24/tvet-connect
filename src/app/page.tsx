'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  motion,
  AnimatePresence,
  useReducedMotion,
  useScroll,
  useTransform,
  type Variants,
} from 'framer-motion';
import MaterialIcon, { MaterialIconName } from '@/components/MaterialIcon';
import { useDebounce } from '@/lib/hooks/useDebounce';
import {
  useDirectoryDataset,
  SECTORS_LIST,
  DAVSUR_MUNICIPALITIES,
  getRouteForCategory,
  matchesPrecomputedCorpus,
  parseSearchQueryTokens,
} from '@/lib/directory-data';
import { matchesMunicipalityFilter } from '@/lib/dpa-mask';

type ExplorerTab = 'assessment' | 'training' | 'assessor';
type DistrictFilter = 'all' | '1st' | '2nd';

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

export default function HomePage() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebounce(searchQuery, 180);
  const [selectedMunicipality, setSelectedMunicipality] = useState('all');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [activeTab, setActiveTab] = useState<ExplorerTab>('assessment');
  const [districtFilter, setDistrictFilter] = useState<DistrictFilter>('all');
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [isTickerPaused, setIsTickerPaused] = useState(false);

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const heroSpotlightRef = useRef<HTMLDivElement | null>(null);

  // Parallax fade & translation for full-viewport hero exit
  const { scrollY } = useScroll();
  const heroOpacity = useTransform(scrollY, [0, 450], [1, 0.85]);
  const heroY = useTransform(scrollY, [0, 450], [0, 40]);

  const {
    assessmentCenterItems,
    trainingCenterItems,
    groupedPractitioners,
    allItems,
    counts,
    sectorCounts,
    municipalityCounts,
    isLoading,
  } = useDirectoryDataset();

  const previewAssessmentCenters = assessmentCenterItems.slice(0, 5);
  const previewTrainingCenters = trainingCenterItems.slice(0, 5);
  const previewPractitioners = groupedPractitioners.slice(0, 5);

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

  const visibleLgus = useMemo(() => {
    if (districtFilter === 'all') return LGU_METADATA;
    return LGU_METADATA.filter((lgu) => lgu.district === districtFilter);
  }, [districtFilter]);

  const activeRowsEmpty =
    activeTab === 'assessment'
      ? previewAssessmentCenters.length === 0
      : activeTab === 'training'
        ? previewTrainingCenters.length === 0
        : previewPractitioners.length === 0;

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion || !heroSectionRef.current || !heroSpotlightRef.current)
      return;
    const rect = heroSectionRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    heroSpotlightRef.current.style.opacity = '1';
    heroSpotlightRef.current.style.background = `radial-gradient(540px circle at ${x}px ${y}px, rgba(29, 78, 216, 0.08), rgba(14, 165, 233, 0.02) 45%, transparent 75%)`;
  };

  const handleHeroPointerLeave = () => {
    if (heroSpotlightRef.current) {
      heroSpotlightRef.current.style.opacity = '0';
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
    router.push(`/search${qs ? `?${qs}` : ''}`);
  };

  const scrollToDirectory = () => {
    document.getElementById('directory-preview')?.scrollIntoView({ behavior: 'smooth' });
  };

  // Scroll reveal animation variants
  const sectionVariants: Variants = {
    hidden: { opacity: 0, y: prefersReducedMotion ? 0 : 24 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        ease: EASE_OUT_EXPO,
        when: 'beforeChildren',
      },
    },
  };

  const tabsContainerVariants: Variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: prefersReducedMotion ? 0 : 0.06,
      },
    },
  };

  const tabItemVariants: Variants = {
    hidden: { opacity: 0, y: prefersReducedMotion ? 0 : 8 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.3, ease: EASE_OUT_EXPO },
    },
  };

  const tableContainerVariants: Variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: prefersReducedMotion ? 0 : 0.05,
      },
    },
  };

  const tableRowVariants: Variants = {
    hidden: { opacity: 0, y: prefersReducedMotion ? 0 : 10 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.28, ease: EASE_OUT_EXPO },
    },
  };

  return (
    <div className="w-full bg-white overflow-x-hidden">
      {/* 1. FULL-VIEWPORT HERO + METRICS-FIRST REGISTRY SHOWCASE */}
      <section
        ref={heroSectionRef}
        onPointerMove={handleHeroPointerMove}
        onPointerLeave={handleHeroPointerLeave}
        className="relative w-full bg-[#F8FAFC] border-b border-slate-200/90 overflow-hidden min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-4rem)] lg:min-h-[calc(100dvh-4rem)] lg:h-[calc(100dvh-4rem)] flex flex-col justify-between"
      >
        {/* Subtle Architectural Grid Pattern */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(15, 23, 42, 0.04) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(15, 23, 42, 0.04) 1px, transparent 1px)
            `,
            backgroundSize: '48px 48px',
            maskImage:
              'radial-gradient(ellipse 90% 85% at 50% 45%, #000 35%, transparent 100%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 90% 85% at 50% 45%, #000 35%, transparent 100%)',
          }}
        />
        <div
          ref={heroSpotlightRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500"
        />

        {/* Hero Main Content Area */}
        <motion.div
          style={prefersReducedMotion ? undefined : { opacity: heroOpacity, y: heroY }}
          className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:py-6 my-auto w-full"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-8 xl:gap-12 items-center">
            {/* TIER 2 — LEFT (6 cols): Headline & Command Search */}
            <div className="lg:col-span-6 space-y-4 sm:space-y-5">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-500">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Davao del Sur &middot; Region XI</span>
              </div>

              <div className="space-y-1.5 sm:space-y-2.5">
                <h1 className="text-2xl sm:text-4xl lg:text-[2.6rem] xl:text-[2.85rem] font-extrabold tracking-tight text-slate-950 leading-tight">
                  Davao del Sur TVET Directory
                </h1>
                <p className="text-xs sm:text-sm lg:text-base text-slate-600 max-w-xl">
                  Accredited assessment venues, training institutions, and certified practitioners
                  across Digos City and all 9 municipalities.
                </p>
              </div>

              {/* Search Bar + Instant Match Dropdown */}
              <div className="relative">
                <form
                  onSubmit={handleSearchSubmit}
                  className={`w-full bg-white rounded-xl border transition-all duration-200 flex flex-col sm:flex-row items-stretch overflow-hidden ${
                    isSearchFocused
                      ? 'border-[#1D4ED8] ring-4 ring-[#1D4ED8]/10 shadow-md shadow-slate-900/5'
                      : 'border-slate-300/90 shadow-xs hover:border-slate-400'
                  }`}
                >
                  <div className="flex-1 flex items-center px-3 sm:px-3.5 min-w-0">
                    <MaterialIcon
                      name="search"
                      className={`w-4 h-4 mr-2 shrink-0 transition-colors ${
                        isSearchFocused ? 'text-[#1D4ED8]' : 'text-slate-400'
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
                      className="absolute left-0 right-0 top-full mt-2 z-30 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden"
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
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Popular Qualifications
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 py-0.5 flex-nowrap sm:flex-wrap">
                  {QUICK_SEARCH_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => router.push(`/search?q=${encodeURIComponent(chip)}`)}
                      className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:border-blue-300 hover:text-[#1D4ED8] text-xs font-medium text-slate-600 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0 sm:shrink"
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
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-md shadow-slate-900/[0.03] overflow-hidden transition-all duration-300">
                {/* Header: Status Beacon & Total Active Records Badge */}
                <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-slate-50/80 border-b border-slate-200/80 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight">
                      Registry Summary
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 text-[#1D4ED8] border border-blue-100 font-mono text-xs font-semibold">
                    <AnimatedCount value={counts.all} durationMs={900} />
                    <span className="text-slate-500 font-medium">records</span>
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
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono font-medium bg-blue-50 text-[#1D4ED8] border border-blue-200/80">
                        <AnimatedCount value={counts.programs} durationMs={900} /> courses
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
                <div className="px-4 py-3 sm:px-5 sm:py-3.5 bg-slate-50/60">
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
                            className="py-1 focus-visible:outline-none"
                          >
                            <span
                              className={`h-1 rounded-full transition-all block ${
                                isCurrent
                                  ? 'w-5 bg-[#1D4ED8]'
                                  : 'w-1.5 bg-slate-300 hover:bg-slate-400'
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
            className="group inline-flex flex-col items-center gap-1 text-[11px] font-medium tracking-wider uppercase text-slate-400 hover:text-[#1D4ED8] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md px-3 py-1 cursor-pointer"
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

      {/* 2. LIVE DIRECTORY PREVIEW (SCROLL-TRIGGERED ENTRANCE BELOW THE FOLD) */}
      <motion.section
        id="directory-preview"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.15 }}
        variants={sectionVariants}
        className="scroll-mt-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-4 sm:mb-5">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Directory Preview
          </h2>

          <motion.div
            variants={tabsContainerVariants}
            role="tablist"
            aria-label="Preview directory categories"
            className="inline-flex items-center gap-1 p-1 rounded-lg border border-slate-200 bg-slate-50 w-full sm:w-auto overflow-x-auto no-scrollbar"
          >
            {(
              [
                {
                  id: 'assessment',
                  label: 'Assessment Centers',
                  mobileLabel: 'Assessment',
                  count: counts.centers,
                  icon: 'domain' as MaterialIconName,
                },
                {
                  id: 'training',
                  label: 'Training Centers',
                  mobileLabel: 'Training',
                  count: counts.trainingCenters,
                  icon: 'school' as MaterialIconName,
                },
                {
                  id: 'assessor',
                  label: 'Assessors & Trainers',
                  mobileLabel: 'Assessors',
                  count: counts.assessors,
                  icon: 'badge' as MaterialIconName,
                },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <motion.button
                  key={tab.id}
                  variants={tabItemVariants}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-2.5 sm:px-3 py-1.5 rounded-md text-xs transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0 flex-1 sm:flex-initial ${
                    isActive
                      ? 'text-white font-semibold'
                      : 'text-slate-600 hover:text-slate-900 font-medium'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="homepage-explorer-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-md bg-[#1D4ED8]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center justify-center gap-1 sm:gap-1.5 w-full">
                    <MaterialIcon
                      name={tab.icon}
                      className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`}
                    />
                    <span>
                      <span className="inline sm:hidden">{tab.mobileLabel}</span>
                      <span className="hidden sm:inline">{tab.label}</span>
                    </span>
                    <span
                      className={`font-mono text-[10px] sm:text-[11px] tabular-nums ${
                        isActive ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {tab.count.toLocaleString()}
                    </span>
                  </span>
                </motion.button>
              );
            })}
          </motion.div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {activeTab === 'assessor' ? (
                  <tr>
                    <th scope="col" className="px-5 py-3">
                      Practitioner
                    </th>
                    <th scope="col" className="hidden md:table-cell px-5 py-3">
                      Qualification
                    </th>
                    <th scope="col" className="hidden sm:table-cell px-5 py-3">
                      Location
                    </th>
                    <th scope="col" className="hidden xl:table-cell px-5 py-3">
                      Status
                    </th>
                    <th scope="col" className="px-5 py-3 text-right">
                      <span className="sr-only">Action</span>
                    </th>
                  </tr>
                ) : (
                  <tr>
                    <th scope="col" className="px-5 py-3">
                      {activeTab === 'assessment' ? 'Center' : 'Training Center'}
                    </th>
                    <th scope="col" className="hidden sm:table-cell px-5 py-3">
                      Location
                    </th>
                    <th scope="col" className="hidden md:table-cell px-5 py-3">
                      Qualifications
                    </th>
                    <th scope="col" className="hidden xl:table-cell px-5 py-3">
                      Status
                    </th>
                    <th scope="col" className="px-5 py-3 text-right">
                      <span className="sr-only">Action</span>
                    </th>
                  </tr>
                )}
              </thead>

              <motion.tbody
                variants={tableContainerVariants}
                className="divide-y divide-slate-100 text-sm"
              >
                {isLoading && activeRowsEmpty ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <tr key={`skeleton-${idx}`}>
                      <td colSpan={5} className="px-5 py-3.5">
                        <div className="h-4 bg-slate-100 rounded w-3/4 animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : (
                  <>
                    {activeTab === 'assessment' &&
                      previewAssessmentCenters.map((item) => {
                        const visibleQuals = item.chips.slice(0, 2);
                        const extraQuals = item.chips.length - visibleQuals.length;
                        return (
                          <motion.tr
                            key={item.id}
                            variants={tableRowVariants}
                            className="hover:bg-slate-50/80 transition-colors group"
                          >
                            <td className="px-5 py-3.5 align-middle">
                              <div className="font-semibold text-slate-900 group-hover:text-[#1D4ED8] transition-colors">
                                {item.name}
                              </div>
                              <div className="sm:hidden text-xs text-slate-500 mt-0.5">
                                {item.municipality}
                              </div>
                            </td>
                            <td className="hidden sm:table-cell px-5 py-3.5 align-middle text-xs text-slate-600 whitespace-nowrap">
                              {item.municipality === 'Regional / Davao City'
                                ? 'Davao City'
                                : item.municipality}
                            </td>
                            <td className="hidden md:table-cell px-5 py-3.5 align-middle">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {visibleQuals.map((q, idx) => (
                                  <span
                                    key={`${item.id}-q-${idx}`}
                                    className="border border-slate-200 bg-slate-50 text-xs text-slate-700 rounded px-2 py-0.5 max-w-[220px] truncate"
                                    title={q}
                                  >
                                    {q}
                                  </span>
                                ))}
                                {extraQuals > 0 && (
                                  <span className="text-xs font-medium text-slate-500 tabular-nums">
                                    +{extraQuals}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="hidden xl:table-cell px-5 py-3.5 align-middle whitespace-nowrap">
                              {item.status === 'Expired' ? (
                                <span className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                                  Expired
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <MaterialIcon
                                    name="verified"
                                    className="w-3.5 h-3.5 text-emerald-600"
                                  />
                                  <span>Verified</span>
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5 align-middle text-right whitespace-nowrap">
                              <Link
                                href={`/assessment-centers?selected=${encodeURIComponent(item.id)}`}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                              >
                                <span>View</span>
                                <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
                              </Link>
                            </td>
                          </motion.tr>
                        );
                      })}

                    {activeTab === 'training' &&
                      previewTrainingCenters.map((item) => {
                        const visibleQuals = item.chips.slice(0, 2);
                        const extraQuals = item.chips.length - visibleQuals.length;
                        return (
                          <motion.tr
                            key={item.id}
                            variants={tableRowVariants}
                            className="hover:bg-slate-50/80 transition-colors group"
                          >
                            <td className="px-5 py-3.5 align-middle">
                              <div className="font-semibold text-slate-900 group-hover:text-[#1D4ED8] transition-colors">
                                {item.name}
                              </div>
                              <div className="sm:hidden text-xs text-slate-500 mt-0.5">
                                {item.municipality}
                              </div>
                            </td>
                            <td className="hidden sm:table-cell px-5 py-3.5 align-middle text-xs text-slate-600 whitespace-nowrap">
                              {item.municipality === 'Regional / Davao City'
                                ? 'Davao City'
                                : item.municipality}
                            </td>
                            <td className="hidden md:table-cell px-5 py-3.5 align-middle">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {visibleQuals.map((q, idx) => (
                                  <span
                                    key={`${item.id}-tq-${idx}`}
                                    className="border border-slate-200 bg-slate-50 text-xs text-slate-700 rounded px-2 py-0.5 max-w-[220px] truncate"
                                    title={q}
                                  >
                                    {q}
                                  </span>
                                ))}
                                {extraQuals > 0 && (
                                  <span className="text-xs font-medium text-slate-500 tabular-nums">
                                    +{extraQuals}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="hidden xl:table-cell px-5 py-3.5 align-middle whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <MaterialIcon
                                  name="verified"
                                  className="w-3.5 h-3.5 text-emerald-600"
                                />
                                <span>Verified</span>
                              </span>
                            </td>
                            <td className="px-5 py-3.5 align-middle text-right whitespace-nowrap">
                              <Link
                                href={`/training-centers?selected=${encodeURIComponent(item.id)}`}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                              >
                                <span>View</span>
                                <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
                              </Link>
                            </td>
                          </motion.tr>
                        );
                      })}

                    {activeTab === 'assessor' &&
                      previewPractitioners.map((item) => {
                        const primaryQual = item.courses[0]?.title || item.sector;
                        const extraQuals = Math.max(0, item.courses.length - 1);
                        return (
                          <motion.tr
                            key={item.id}
                            variants={tableRowVariants}
                            className="hover:bg-slate-50/80 transition-colors group"
                          >
                            <td className="px-5 py-3.5 align-middle">
                              <div className="font-semibold text-slate-900 group-hover:text-[#1D4ED8] transition-colors">
                                {item.name}
                              </div>
                              <div className="md:hidden text-xs text-slate-500 mt-0.5">
                                {primaryQual}
                              </div>
                            </td>
                            <td className="hidden md:table-cell px-5 py-3.5 align-middle">
                              <span className="text-xs font-medium text-slate-800">
                                {primaryQual}
                              </span>
                              {extraQuals > 0 && (
                                <span className="ml-1.5 text-xs text-slate-500 font-semibold tabular-nums">
                                  +{extraQuals}
                                </span>
                              )}
                            </td>
                            <td className="hidden sm:table-cell px-5 py-3.5 align-middle text-xs text-slate-600 whitespace-nowrap">
                              {item.municipality === 'Regional / Davao City'
                                ? 'Davao City'
                                : item.municipality}
                            </td>
                            <td className="hidden xl:table-cell px-5 py-3.5 align-middle whitespace-nowrap">
                              {item.status === 'Expired' ? (
                                <span className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                                  Expired
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <MaterialIcon
                                    name="verified"
                                    className="w-3.5 h-3.5 text-emerald-600"
                                  />
                                  <span>Verified</span>
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5 align-middle text-right whitespace-nowrap">
                              <Link
                                href={`/assessors-trainers?selected=${encodeURIComponent(item.id)}`}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                              >
                                <span>View</span>
                                <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
                              </Link>
                            </td>
                          </motion.tr>
                        );
                      })}
                  </>
                )}
              </motion.tbody>
            </table>
          </div>

          <Link
            href={getRouteForCategory(activeTab)}
            className="flex items-center justify-center gap-1.5 w-full bg-slate-50 hover:bg-blue-50/60 border-t border-slate-200 px-5 py-3 text-xs font-semibold text-[#1D4ED8] transition-colors group"
          >
            <span>
              View all{' '}
              {activeTab === 'assessment'
                ? `${counts.centers.toLocaleString()} Assessment Centers`
                : activeTab === 'training'
                  ? `${counts.trainingCenters.toLocaleString()} Training Centers`
                  : `${counts.assessors.toLocaleString()} Assessors & Trainers`}
            </span>
            <MaterialIcon
              name="arrow_forward"
              className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
            />
          </Link>
        </div>
      </motion.section>

      {/* 3. SECTORS & MUNICIPALITIES (SCROLL-TRIGGERED ENTRANCE) */}
      <motion.section
        id="provincial-coverage"
        initial={prefersReducedMotion ? undefined : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
        className="scroll-mt-20 w-full bg-[#F8FAFC] border-t border-slate-200/90 py-10 sm:py-14 lg:py-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
            {/* LEFT (5 Cols): Sectors */}
            <div className="lg:col-span-5 space-y-4">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                Sectors
              </h2>

              <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden shadow-xs">
                {SECTORS_LIST.map((sector) => {
                  const count = sectorCounts[sector] ?? 0;
                  const widthPct = Math.max(8, Math.round((count / maxSectorCount) * 100));
                  const sectorIcon = SECTOR_ICONS[sector];

                  return (
                    <Link
                      key={sector}
                      href={`/search?sector=${encodeURIComponent(sector)}`}
                      className="block px-4 py-3 hover:bg-slate-50/90 transition-colors group"
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="inline-flex items-center gap-2 font-semibold text-slate-800 group-hover:text-[#1D4ED8] transition-colors">
                          <MaterialIcon
                            name={sectorIcon}
                            className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] transition-colors shrink-0"
                          />
                          <span>{sector}</span>
                        </span>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {count.toLocaleString()}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${widthPct}%` }}
                          className="h-full bg-[#1D4ED8]/80 group-hover:bg-[#1D4ED8] rounded-full transition-all"
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* RIGHT (7 Cols): Municipalities */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  Municipalities
                </h2>

                <div className="inline-flex items-center gap-1 p-1 rounded-lg border border-slate-200 bg-white">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: '1st', label: '1st District' },
                      { id: '2nd', label: '2nd District' },
                    ] as const
                  ).map((d) => {
                    const isActive = districtFilter === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setDistrictFilter(d.id)}
                        className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-slate-900 text-white font-semibold'
                            : 'text-slate-600 hover:text-slate-900 font-medium'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {visibleLgus.map((lgu) => {
                  const count = municipalityCounts[lgu.name] ?? 0;
                  return (
                    <Link
                      key={lgu.name}
                      href={`/search?municipality=${encodeURIComponent(lgu.name)}`}
                      className="flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 bg-white hover:border-blue-600/40 hover:bg-blue-50/20 transition-all group"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <MaterialIcon
                          name="location_on"
                          className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] transition-colors shrink-0"
                        />
                        <span className="font-semibold text-sm text-slate-900 group-hover:text-[#1D4ED8] transition-colors truncate">
                          {lgu.name}
                        </span>
                        {lgu.name === 'Digos City' && (
                          <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-[#1D4ED8] border border-blue-200 shrink-0">
                            Capital
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 group-hover:bg-blue-100/70 group-hover:text-[#1D4ED8] px-2 py-0.5 rounded tabular-nums transition-colors">
                          {count.toLocaleString()}
                        </span>
                        <MaterialIcon
                          name="arrow_forward"
                          className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#1D4ED8] group-hover:translate-x-0.5 transition-all"
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </motion.section>
    </div>
  );
}
