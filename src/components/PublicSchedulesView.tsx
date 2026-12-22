'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import MaterialIcon from '@/components/MaterialIcon';
import PageHeader from '@/components/common/PageHeader';
import CenteredModal from '@/components/common/CenteredModal';
import SchedulesCalendarView from '@/components/SchedulesCalendarView';
import { formatReadableDate } from '@/lib/date-utils';
import { DAVSUR_MUNICIPALITIES, SECTORS_LIST } from '@/lib/directory-data';
import type {
  PublicAssessmentSchedule,
  PublicScheduleSummary,
  PublicTrainingSchedule,
} from '@/lib/types';
import {
  MOTION_EASE,
  SpringSegmentedToggle,
} from '@/components/common/MotionPrimitives';

type ScheduleViewMode = 'centers' | 'calendar';

interface PublicSchedulesViewProps {
  initialAssessmentSchedules: PublicAssessmentSchedule[];
  initialTrainingSchedules?: PublicTrainingSchedule[];
  initialSummary?: PublicScheduleSummary;
}

interface CenterScheduleGroup {
  institution_id: string;
  assessment_center: string;
  municipality: string;
  center_address: string;
  telephone?: string | null;
  schedules: PublicAssessmentSchedule[];
  totalBatches: number;
  totalPax: number;
  nextDate: string;
  minDate: string;
  maxDate: string;
  qualifications: string[];
}

function formatDateRangeLabel(minIso: string, maxIso: string): string {
  if (!minIso) return '';
  if (!maxIso || minIso === maxIso) return formatReadableDate(minIso);

  const [y1, m1, d1] = minIso.split('-').map(Number);
  const [y2, m2, d2] = maxIso.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) {
    return `${formatReadableDate(minIso)} – ${formatReadableDate(maxIso)}`;
  }

  const dt1 = new Date(Date.UTC(y1, m1 - 1, d1));
  const dt2 = new Date(Date.UTC(y2, m2 - 1, d2));
  const mon1 = dt1.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const mon2 = dt2.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });

  if (y1 === y2 && m1 === m2) {
    return `${mon1} ${d1} – ${d2}, ${y1}`;
  }
  if (y1 === y2) {
    return `${mon1} ${d1} – ${mon2} ${d2}, ${y1}`;
  }
  return `${mon1} ${d1}, ${y1} – ${mon2} ${d2}, ${y2}`;
}

interface ScheduleDateMeta {
  monthShort: string;
  dayNum: string;
  urgency: 'urgent' | 'upcoming' | 'past';
  urgencyLabel: string | null;
}

function getScheduleDateMeta(iso: string): ScheduleDateMeta {
  if (!iso) {
    return { monthShort: 'TBA', dayNum: '—', urgency: 'upcoming', urgencyLabel: null };
  }
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) {
    return { monthShort: 'TBA', dayNum: '—', urgency: 'upcoming', urgencyLabel: null };
  }
  const dtUtc = new Date(Date.UTC(y, m - 1, d));
  const monthShort = dtUtc
    .toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
    .toUpperCase();

  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((Date.UTC(y, m - 1, d) - todayUtc) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return { monthShort, dayNum: String(d), urgency: 'past', urgencyLabel: null };
  }
  if (diffDays === 0) {
    return { monthShort, dayNum: String(d), urgency: 'urgent', urgencyLabel: 'Today' };
  }
  if (diffDays === 1) {
    return { monthShort, dayNum: String(d), urgency: 'urgent', urgencyLabel: 'Tomorrow' };
  }
  if (diffDays <= 7) {
    return { monthShort, dayNum: String(d), urgency: 'urgent', urgencyLabel: `In ${diffDays}d` };
  }
  return { monthShort, dayNum: String(d), urgency: 'upcoming', urgencyLabel: null };
}

export default function PublicSchedulesView({
  initialAssessmentSchedules,
}: PublicSchedulesViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialCenter = searchParams.get('center') || 'all';
  const initialViewMode: ScheduleViewMode =
    searchParams.get('view') === 'calendar' ? 'calendar' : 'centers';

  const [viewMode, setViewMode] = useState<ScheduleViewMode>(initialViewMode);
  const [search, setSearch] = useState('');
  const [selectedMunicipality, setSelectedMunicipality] = useState('all');
  const [selectedSector, setSelectedSector] = useState('all');
  const [selectedModality, setSelectedModality] = useState('all');
  const [selectedCenterId, setSelectedCenterId] = useState(initialCenter);
  const [activeModalCenterId, setActiveModalCenterId] = useState<string | null>(
    initialCenter !== 'all' ? initialCenter : null
  );
  const [activeModalCenterName, setActiveModalCenterName] = useState<string | null>(null);
  const [modalSearch, setModalSearch] = useState('');

  // Keep viewMode aligned if URL query changes externally (e.g. browser back/forward)
  useEffect(() => {
    const paramView = searchParams.get('view');
    setViewMode(paramView === 'calendar' ? 'calendar' : 'centers');
  }, [searchParams]);

  // Real-time refresh every 30s so edits in Google Sheets appear automatically
  useEffect(() => {
    const timer = setInterval(() => {
      router.refresh();
    }, 30000);
    return () => clearInterval(timer);
  }, [router]);

  const handleViewModeChange = (next: ScheduleViewMode) => {
    setViewMode(next);
    const params = new URLSearchParams(searchParams.toString());
    if (next === 'calendar') {
      params.set('view', 'calendar');
    } else {
      params.delete('view');
    }
    const qs = params.toString();
    router.replace(qs ? `/schedules?${qs}` : '/schedules', { scroll: false });
  };

  // URL-synced center schedule drawer handlers
  const openCenterDrawer = (centerId: string, centerName?: string) => {
    setModalSearch('');
    setActiveModalCenterId(centerId);
    setActiveModalCenterName(centerName ?? null);
    const params = new URLSearchParams(searchParams.toString());
    params.set('center', centerId);
    router.replace(`/schedules?${params.toString()}`, { scroll: false });
  };

  const closeCenterDrawer = () => {
    setActiveModalCenterId(null);
    setActiveModalCenterName(null);
    setModalSearch('');
    const params = new URLSearchParams(searchParams.toString());
    if (params.has('center')) {
      params.delete('center');
      const qs = params.toString();
      router.replace(qs ? `/schedules?${qs}` : '/schedules', { scroll: false });
    }
  };

  const modalityOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of initialAssessmentSchedules) {
      if (s.modality && s.modality.trim()) set.add(s.modality.trim());
    }
    return Array.from(set).sort();
  }, [initialAssessmentSchedules]);

  const assessmentMetrics = useMemo(() => {
    const totalBatches = initialAssessmentSchedules.length;
    const totalPax = initialAssessmentSchedules.reduce(
      (acc, s) => acc + (s.candidate_count || 0),
      0
    );
    const totalCenters = new Set(initialAssessmentSchedules.map((s) => s.institution_id)).size;
    const totalAssessors = new Set(initialAssessmentSchedules.map((s) => s.assessor_name)).size;
    return { totalBatches, totalPax, totalCenters, totalAssessors };
  }, [initialAssessmentSchedules]);

  const filteredAssessments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialAssessmentSchedules.filter((item) => {
      if (selectedCenterId !== 'all' && item.institution_id !== selectedCenterId) return false;
      if (selectedMunicipality !== 'all' && item.municipality !== selectedMunicipality) return false;
      if (selectedSector !== 'all' && item.sector !== selectedSector) return false;
      if (selectedModality !== 'all' && (item.modality || '') !== selectedModality) return false;
      if (q) {
        const hay = `${item.qualification_title} ${item.assessment_center} ${item.municipality} ${item.trep || ''} ${item.modality || ''} ${item.assessor_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    initialAssessmentSchedules,
    search,
    selectedCenterId,
    selectedMunicipality,
    selectedSector,
    selectedModality,
  ]);

  // Group assessments by normalized Assessment Center name (merges any duplicate DB institution rows)
  const centerGroups = useMemo<CenterScheduleGroup[]>(() => {
    const normKey = (name: string) =>
      String(name || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
    const map = new Map<string, CenterScheduleGroup>();
    const todayIso = new Date().toISOString().split('T')[0];

    for (const item of filteredAssessments) {
      const key = normKey(item.assessment_center) || item.institution_id;
      let group = map.get(key);
      if (!group) {
        group = {
          institution_id: item.institution_id,
          assessment_center: item.assessment_center,
          municipality: item.municipality,
          center_address: item.center_address,
          telephone: item.telephone,
          schedules: [],
          totalBatches: 0,
          totalPax: 0,
          nextDate: item.assessment_date,
          minDate: item.assessment_date,
          maxDate: item.assessment_date,
          qualifications: [],
        };
        map.set(key, group);
      }
      group.schedules.push(item);
      group.totalBatches += 1;
      group.totalPax += item.candidate_count || 0;
    }

    const groups = Array.from(map.values()).map((g) => {
      g.schedules.sort(
        (a, b) =>
          a.assessment_date.localeCompare(b.assessment_date) ||
          a.qualification_title.localeCompare(b.qualification_title) ||
          a.assessor_name.localeCompare(b.assessor_name) ||
          a.id.localeCompare(b.id)
      );
      const upcoming = g.schedules.find((s) => s.assessment_date >= todayIso);
      g.nextDate = upcoming ? upcoming.assessment_date : g.schedules[0]?.assessment_date || '';
      g.minDate = g.schedules[0]?.assessment_date || '';
      g.maxDate = g.schedules[g.schedules.length - 1]?.assessment_date || g.minDate;
      g.qualifications = Array.from(new Set(g.schedules.map((s) => s.qualification_title)));
      return g;
    });

    groups.sort((a, b) => {
      if (a.nextDate !== b.nextDate) return a.nextDate.localeCompare(b.nextDate);
      return a.assessment_center.localeCompare(b.assessment_center);
    });

    return groups;
  }, [filteredAssessments]);

  const activeModalGroup = useMemo(() => {
    if (!activeModalCenterId && !activeModalCenterName) return null;
    const byId = centerGroups.find((g) => g.institution_id === activeModalCenterId);
    if (byId) return byId;
    if (activeModalCenterName) {
      const targetKey = activeModalCenterName.toLowerCase().replace(/[^a-z0-9]/g, '');
      const byName = centerGroups.find(
        (g) => g.assessment_center.toLowerCase().replace(/[^a-z0-9]/g, '') === targetKey
      );
      if (byName) return byName;
    }
    return null;
  }, [centerGroups, activeModalCenterId, activeModalCenterName]);

  const modalFilteredSchedules = useMemo(() => {
    if (!activeModalGroup) return [];
    const q = modalSearch.trim().toLowerCase();
    if (!q) return activeModalGroup.schedules;
    return activeModalGroup.schedules.filter((item) => {
      const hay = `${item.qualification_title} ${item.modality || ''} ${item.trep || ''} ${item.assessor_name} ${item.assessment_date} ${item.day_name || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [activeModalGroup, modalSearch]);

  const clearFilters = () => {
    setSearch('');
    setSelectedMunicipality('all');
    setSelectedSector('all');
    setSelectedModality('all');
    setSelectedCenterId('all');
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    selectedMunicipality !== 'all' ||
    selectedSector !== 'all' ||
    selectedModality !== 'all' ||
    selectedCenterId !== 'all';

  return (
    <div className="min-h-screen bg-[#E9EEF5] text-[#0F172A] pb-16">
      {/* 1. Unified Page Header */}
      <PageHeader
        eyebrow="Provincial Assessment Schedules"
        eyebrowIcon="fact_check"
        title="Assessment Schedules"
        count={centerGroups.length}
        subtitle="Browse accredited Assessment Centers or switch to Calendar View to inspect assessments by date across Davao del Sur."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-700/60 text-[11px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 motion-safe:animate-pulse" />
              <span>Live Sync</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1E293B] border border-slate-700 text-xs text-slate-200 font-mono tabular-nums">
              <strong className="font-semibold text-[#F8FAFC]">{assessmentMetrics.totalCenters}</strong>
              <span className="font-sans text-slate-400">Centers</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1E293B] border border-slate-700 text-xs text-slate-200 font-mono tabular-nums">
              <strong className="font-semibold text-[#F8FAFC]">{assessmentMetrics.totalBatches}</strong>
              <span className="font-sans text-slate-400">Batches</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1E293B] border border-slate-700 text-xs text-slate-200 font-mono tabular-nums">
              <strong className="font-semibold text-[#F8FAFC]">
                {assessmentMetrics.totalPax.toLocaleString()}
              </strong>
              <span className="font-sans text-slate-400">Pax</span>
            </span>
          </div>
        }
      />

      {/* 2. Sticky Filter Utility Bar */}
      <div className="sticky top-14 sm:top-16 z-20 w-full bg-[#E4EBF3]/95 backdrop-blur-sm border-b border-slate-300/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_0.9fr_auto] gap-2.5 items-center">
            <div className="relative">
              <MaterialIcon
                name="search"
                className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search center, qualification, TREP, assessor..."
                className="w-full h-9 pl-9 pr-3 rounded border border-slate-300 bg-[#F8FAFC] text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
              />
            </div>

            <select
              value={selectedMunicipality}
              onChange={(e) => setSelectedMunicipality(e.target.value)}
              aria-label="Filter by municipality"
              className="h-9 px-3 rounded border border-slate-300 bg-[#F8FAFC] text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 cursor-pointer"
            >
              <option value="all">All Municipalities / Cities</option>
              {DAVSUR_MUNICIPALITIES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select
              value={selectedSector}
              onChange={(e) => setSelectedSector(e.target.value)}
              aria-label="Filter by industry sector"
              className="h-9 px-3 rounded border border-slate-300 bg-[#F8FAFC] text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 cursor-pointer"
            >
              <option value="all">All Industry Sectors</option>
              {SECTORS_LIST.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={selectedModality}
              onChange={(e) => setSelectedModality(e.target.value)}
              aria-label="Filter by modality"
              className="h-9 px-3 rounded border border-slate-300 bg-[#F8FAFC] text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 cursor-pointer"
            >
              <option value="all">All Modalities</option>
              {modalityOptions.map((mod) => (
                <option key={mod} value={mod}>
                  {mod}
                </option>
              ))}
            </select>

            <div className="flex items-center justify-start sm:justify-end sm:col-span-2 lg:col-span-1">
              <SpringSegmentedToggle<ScheduleViewMode>
                layoutId="schedules-view-mode"
                ariaLabel="Switch schedules layout view"
                options={[
                  { id: 'centers', label: 'Centers' },
                  { id: 'calendar', label: 'Calendar' },
                ]}
                value={viewMode}
                onChange={handleViewModeChange}
                size="sm"
              />
            </div>
          </div>

          {hasActiveFilters && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap">
                <AnimatePresence mode="popLayout">
                  {search.trim() && (
                    <motion.button
                      key="sched-chip-q"
                      layout="position"
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.18, ease: MOTION_EASE }}
                      type="button"
                      onClick={() => setSearch('')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-blue-200 bg-blue-50 text-[#1D4ED8] font-medium shrink-0 cursor-pointer"
                    >
                      <span>&ldquo;{search.trim()}&rdquo;</span>
                      <MaterialIcon name="close" className="w-3.5 h-3.5" />
                    </motion.button>
                  )}
                  {selectedMunicipality !== 'all' && (
                    <motion.button
                      key="sched-chip-muni"
                      layout="position"
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.18, ease: MOTION_EASE }}
                      type="button"
                      onClick={() => setSelectedMunicipality('all')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-[#F8FAFC] text-slate-800 font-medium shrink-0 cursor-pointer"
                    >
                      <span>{selectedMunicipality}</span>
                      <MaterialIcon name="close" className="w-3.5 h-3.5 text-slate-500" />
                    </motion.button>
                  )}
                  {selectedSector !== 'all' && (
                    <motion.button
                      key="sched-chip-sector"
                      layout="position"
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.18, ease: MOTION_EASE }}
                      type="button"
                      onClick={() => setSelectedSector('all')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-[#F8FAFC] text-slate-800 font-medium shrink-0 cursor-pointer"
                    >
                      <span>{selectedSector}</span>
                      <MaterialIcon name="close" className="w-3.5 h-3.5 text-slate-500" />
                    </motion.button>
                  )}
                  {selectedModality !== 'all' && (
                    <motion.button
                      key="sched-chip-mod"
                      layout="position"
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.18, ease: MOTION_EASE }}
                      type="button"
                      onClick={() => setSelectedModality('all')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-[#F8FAFC] text-slate-800 font-medium shrink-0 cursor-pointer"
                    >
                      <span>{selectedModality}</span>
                      <MaterialIcon name="close" className="w-3.5 h-3.5 text-slate-500" />
                    </motion.button>
                  )}
                  {selectedCenterId !== 'all' && (
                    <motion.button
                      key="sched-chip-center"
                      layout="position"
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.18, ease: MOTION_EASE }}
                      type="button"
                      onClick={() => setSelectedCenterId('all')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-[#F8FAFC] text-slate-800 font-medium shrink-0 cursor-pointer"
                    >
                      <span>Filtered Center</span>
                      <MaterialIcon name="close" className="w-3.5 h-3.5 text-slate-500" />
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex items-center gap-3 shrink-0 ml-auto">
                <span className="text-slate-500 font-mono tabular-nums">
                  <strong className="text-slate-900">{centerGroups.length}</strong> centers &middot;{' '}
                  <strong className="text-slate-900">{filteredAssessments.length}</strong> batches
                </span>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-[#1D4ED8] font-semibold hover:underline cursor-pointer"
                >
                  Reset filters
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. CENTERS GRID OR INTERACTIVE CALENDAR VIEW */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-4">
        {viewMode === 'calendar' ? (
          <SchedulesCalendarView
            schedules={filteredAssessments}
            onOpenCenterDrawer={openCenterDrawer}
            onClearFilters={clearFilters}
            hasActiveFilters={hasActiveFilters}
          />
        ) : centerGroups.length === 0 ? (
          <div className="bg-[#F8FAFC] border border-slate-300/90 rounded-lg p-12 text-center space-y-2">
            <MaterialIcon name="domain" className="w-8 h-8 text-slate-300 mx-auto" />
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              No assessment centers match your filters
            </h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Try clearing your filters or browse all accredited{' '}
              <Link
                href="/assessment-centers"
                className="text-[#1D4ED8] font-semibold hover:underline"
              >
                Assessment Centers
              </Link>
              .
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {centerGroups.map((group) => {
              const visibleQuals = group.qualifications.slice(0, 3);
              const extraQuals = group.qualifications.length - visibleQuals.length;
              const dateMeta = getScheduleDateMeta(group.nextDate);

              return (
                <article
                  key={group.institution_id}
                  onClick={() => openCenterDrawer(group.institution_id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openCenterDrawer(group.institution_id);
                    }
                  }}
                  className="bg-[#F8FAFC] border border-slate-300/90 hover:border-[#0F172A]/60 hover:bg-[#EEF3F9] hover:shadow-sm rounded-lg p-4 sm:p-5 transition-all active:scale-[0.99] cursor-pointer group flex flex-col justify-between gap-3.5 outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {/* Next-Session Calendar Date Tile */}
                        <div className="w-12 h-12 rounded border border-slate-300 overflow-hidden shrink-0 flex flex-col text-center shadow-2xs">
                          <div
                            className={`h-4 text-[9px] font-bold uppercase tracking-wider leading-4 ${
                              dateMeta.urgency === 'urgent'
                                ? 'bg-[#1D4ED8] text-[#F8FAFC]'
                                : dateMeta.urgency === 'upcoming'
                                  ? 'bg-[#0F172A] text-[#F8FAFC]'
                                  : 'bg-slate-300 text-slate-700'
                            }`}
                          >
                            {dateMeta.monthShort}
                          </div>
                          <div className="flex-1 bg-[#F8FAFC] flex items-center justify-center font-mono text-base font-bold text-slate-950 tabular-nums leading-none">
                            {dateMeta.dayNum}
                          </div>
                        </div>

                        <div className="min-w-0">
                          <h2 className="font-display text-sm sm:text-[15px] font-bold text-[#0F172A] group-hover:text-[#1D4ED8] transition-colors leading-snug line-clamp-2">
                            {group.assessment_center}
                          </h2>
                          {group.center_address && (
                            <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                              {group.center_address}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E4EBF3] border border-slate-300/80 text-slate-800 text-[11px] font-medium">
                          <MaterialIcon name="location_on" className="w-3 h-3 text-slate-500" />
                          <span>{group.municipality}</span>
                        </span>
                        {dateMeta.urgencyLabel && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${
                              dateMeta.urgencyLabel === 'Today' || dateMeta.urgencyLabel === 'Tomorrow'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-blue-50 text-[#1D4ED8] border-blue-200'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                dateMeta.urgencyLabel === 'Today' || dateMeta.urgencyLabel === 'Tomorrow'
                                  ? 'bg-amber-500'
                                  : 'bg-[#1D4ED8]'
                              }`}
                            />
                            <span>{dateMeta.urgencyLabel}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {visibleQuals.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {visibleQuals.map((q) => (
                          <span
                            key={q}
                            className="text-[11px] px-2 py-0.5 rounded bg-[#E4EBF3] border border-slate-300/80 text-slate-800 max-w-[210px] truncate"
                          >
                            {q}
                          </span>
                        ))}
                        {extraQuals > 0 && (
                          <span className="text-[11px] font-mono font-medium text-slate-500 tabular-nums">
                            +{extraQuals} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono tabular-nums text-slate-600">
                      <span>
                        <strong className="text-slate-950">{group.totalBatches}</strong>{' '}
                        <span className="font-sans text-slate-500">
                          Batch{group.totalBatches === 1 ? '' : 'es'}
                        </span>
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        &middot;
                      </span>
                      <span>
                        <strong className="text-slate-950">{group.totalPax}</strong>{' '}
                        <span className="font-sans text-slate-500">Pax</span>
                      </span>
                      {group.minDate && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">
                            &middot;
                          </span>
                          <span className="text-[11px] font-medium text-slate-700">
                            {formatDateRangeLabel(group.minDate, group.maxDate)}
                          </span>
                        </>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] group-hover:translate-x-0.5 transition-transform shrink-0">
                      <span>View Schedules</span>
                      <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. URL-SYNCED CENTER SCHEDULES MODAL */}
      <AnimatePresence>
        {activeModalGroup && (
          <CenteredModal
            key={activeModalGroup.institution_id}
            onClose={closeCenterDrawer}
            maxWidthClass="max-w-6xl"
            ariaLabelledBy="center-schedules-modal-title"
          >
            {/* Modal Header */}
            <div className="bg-[#0F172A] text-[#F8FAFC] px-5 py-4 flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-blue-300 text-[11px] font-semibold">
                    <MaterialIcon name="location_on" className="w-3 h-3" />
                    <span>{activeModalGroup.municipality}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#1D4ED8] text-[#F8FAFC] text-[11px] font-mono font-semibold tabular-nums">
                    {activeModalGroup.totalBatches} Batch
                    {activeModalGroup.totalBatches === 1 ? '' : 'es'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 text-[11px] font-mono font-semibold tabular-nums">
                    {activeModalGroup.totalPax} Pax
                  </span>
                </div>
                <h2
                  id="center-schedules-modal-title"
                  className="font-display text-lg sm:text-xl font-bold text-[#F8FAFC] mt-1.5 leading-snug"
                >
                  {activeModalGroup.assessment_center}
                </h2>
                {activeModalGroup.center_address && (
                  <p className="text-xs text-slate-400 mt-0.5 truncate">
                    {activeModalGroup.center_address}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={closeCenterDrawer}
                aria-label="Close center schedules modal"
                className="w-8 h-8 rounded bg-[#1E293B] border border-slate-700 hover:bg-slate-700 text-slate-200 hover:text-[#F8FAFC] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <MaterialIcon name="close" className="w-4 h-4" />
              </button>
            </div>

            {/* Optional Search Bar when many schedules */}
            {activeModalGroup.schedules.length > 5 && (
              <div className="px-5 py-3 border-b border-slate-300/80 bg-[#E4EBF3] flex items-center justify-between gap-3 shrink-0">
                <div className="relative flex-1 max-w-sm">
                  <MaterialIcon
                    name="search"
                    className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={modalSearch}
                    onChange={(e) => setModalSearch(e.target.value)}
                    placeholder="Filter qualification, modality, TREP, or assessor..."
                    className="w-full h-8 pl-9 pr-3 rounded border border-slate-300 bg-[#F8FAFC] text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                  />
                </div>
                <span className="text-xs text-slate-600 font-mono tabular-nums">
                  {modalFilteredSchedules.length} of {activeModalGroup.schedules.length} shown
                </span>
              </div>
            )}

            {/* Drawer Table Body */}
            <div className="flex-1 overflow-auto bg-[#F8FAFC]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#1E293B] border-b border-slate-700 text-slate-200 text-[11px] uppercase tracking-wider sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">
                      Date of Assessment
                    </th>
                    <th className="py-3 px-3 font-semibold whitespace-nowrap">Day</th>
                    <th className="py-3 px-4 font-semibold">Qualification</th>
                    <th className="py-3 px-3 font-semibold whitespace-nowrap">Modality</th>
                    <th className="py-3 px-3 font-semibold text-center whitespace-nowrap">Pax</th>
                    <th
                      className="py-3 px-4 font-semibold whitespace-nowrap"
                      title="TESDA Representative"
                    >
                      TREP
                    </th>
                    <th className="py-3 px-4 font-semibold">Assessor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-[#F8FAFC]">
                  {modalFilteredSchedules.map((item) => {
                    const dayLabel =
                      item.day_name ||
                      new Date(`${item.assessment_date}T00:00:00`).toLocaleDateString('en-US', {
                        weekday: 'long',
                      });
                    return (
                      <tr key={item.id} className="hover:bg-blue-50/30 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap font-mono font-semibold text-[#0F172A] tabular-nums">
                          {formatReadableDate(item.assessment_date)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-slate-600">{dayLabel}</td>
                        <td className="py-3 px-4 font-semibold text-[#1D4ED8] min-w-[200px]">
                          {item.qualification_title}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                          {item.modality || '—'}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap font-mono font-bold text-[#0F172A] tabular-nums">
                          {item.candidate_count}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-800 font-medium">
                          {item.trep || '—'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-900">
                          {item.assessor_name}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Compact Footer Strip */}
            <div className="px-5 py-2.5 border-t border-slate-300/80 bg-[#E4EBF3] text-[11px] text-slate-700 flex items-center justify-between shrink-0">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 motion-safe:animate-pulse" />
                <span>Live Sync</span>
              </span>
              <span>RA 10173 Compliant &middot; Confirm slots directly with center</span>
            </div>
          </CenteredModal>
        )}
      </AnimatePresence>
    </div>
  );
}
