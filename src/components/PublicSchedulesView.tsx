'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import MaterialIcon from '@/components/MaterialIcon';
import { formatReadableDate } from '@/lib/date-utils';
import { DAVSUR_MUNICIPALITIES, SECTORS_LIST } from '@/lib/directory-data';
import type {
  PublicAssessmentSchedule,
  PublicScheduleSummary,
  PublicTrainingSchedule,
} from '@/lib/types';
import { MOTION_EASE } from '@/components/common/MotionPrimitives';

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

export default function PublicSchedulesView({
  initialAssessmentSchedules,
}: PublicSchedulesViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const shouldReduceMotion = useReducedMotion();

  const initialCenter = searchParams.get('center') || 'all';

  const [search, setSearch] = useState('');
  const [selectedMunicipality, setSelectedMunicipality] = useState('all');
  const [selectedSector, setSelectedSector] = useState('all');
  const [selectedModality, setSelectedModality] = useState('all');
  const [selectedCenterId, setSelectedCenterId] = useState(initialCenter);
  const [activeModalCenterId, setActiveModalCenterId] = useState<string | null>(
    initialCenter !== 'all' ? initialCenter : null
  );
  const [modalSearch, setModalSearch] = useState('');

  // Real-time refresh every 30s so edits in Google Sheets appear automatically
  useEffect(() => {
    const timer = setInterval(() => {
      router.refresh();
    }, 30000);
    return () => clearInterval(timer);
  }, [router]);

  // Close modal on Escape key
  useEffect(() => {
    if (!activeModalCenterId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveModalCenterId(null);
        setModalSearch('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModalCenterId]);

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

  const activeModalGroup = useMemo(
    () => centerGroups.find((g) => g.institution_id === activeModalCenterId) || null,
    [centerGroups, activeModalCenterId]
  );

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

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] pb-16">
      {/* 1. Header Band (30% Deep Slate Anchor) */}
      <section className="bg-[#0F172A] text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-blue-400 mb-2">
                <MaterialIcon name="fact_check" className="w-4 h-4" />
                <span>Provincial Assessment Schedules</span>
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                Assessment Schedules
              </h1>
              <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">
                Select an accredited Assessment Center below to view its live competency assessment
                schedules across Davao del Sur.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Controls & Filters */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-7 space-y-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold text-[#0F172A]">
                Assessment Centers ({centerGroups.length})
              </span>
              <span className="text-xs text-slate-400">&middot;</span>
              <span className="text-xs text-slate-500">
                Click any center to view its schedules
              </span>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live Sync</span>
              </span>
              <span className="hidden sm:inline">RA 10173 Compliant</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative">
              <MaterialIcon
                name="search"
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search center, qualification, TREP, assessor..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <select
              value={selectedMunicipality}
              onChange={(e) => setSelectedMunicipality(e.target.value)}
              aria-label="Filter by municipality"
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1D4ED8]"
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
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1D4ED8]"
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
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="all">All Modalities</option>
              {modalityOptions.map((mod) => (
                <option key={mod} value={mod}>
                  {mod}
                </option>
              ))}
            </select>
          </div>

          {(search ||
            selectedMunicipality !== 'all' ||
            selectedSector !== 'all' ||
            selectedModality !== 'all' ||
            selectedCenterId !== 'all') && (
            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="text-slate-500">
                Showing <strong className="text-slate-900">{centerGroups.length}</strong> assessment
                center{centerGroups.length === 1 ? '' : 's'} (
                <strong className="text-slate-900">{filteredAssessments.length}</strong> schedules)
              </span>
              <button
                type="button"
                onClick={clearFilters}
                className="text-[#1D4ED8] font-semibold hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          )}
        </div>

        {/* 3. ASSESSMENT CENTERS GRID */}
        {centerGroups.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-2">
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
              const visibleQuals = group.qualifications.slice(0, 4);
              const extraQuals = group.qualifications.length - visibleQuals.length;

              return (
                <article
                  key={group.institution_id}
                  onClick={() => {
                    setModalSearch('');
                    setActiveModalCenterId(group.institution_id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setModalSearch('');
                      setActiveModalCenterId(group.institution_id);
                    }
                  }}
                  className="bg-white border border-slate-200 hover:border-[#1D4ED8]/50 hover:shadow-md hover:-translate-y-[1px] rounded-2xl p-5 shadow-2xs transition-all cursor-pointer group flex flex-col justify-between gap-4 outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-[#1D4ED8] transition-colors">
                          <MaterialIcon name="domain" className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="font-display text-base font-bold text-[#0F172A] group-hover:text-[#1D4ED8] transition-colors leading-snug">
                            {group.assessment_center}
                          </h2>
                          {group.center_address && (
                            <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                              {group.center_address}
                            </p>
                          )}
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-medium shrink-0">
                        <MaterialIcon name="location_on" className="w-3 h-3 text-slate-400" />
                        <span>{group.municipality}</span>
                      </span>
                    </div>

                    {visibleQuals.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {visibleQuals.map((q) => (
                          <span
                            key={q}
                            className="text-[11px] px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-700 max-w-[220px] truncate"
                          >
                            {q}
                          </span>
                        ))}
                        {extraQuals > 0 && (
                          <span className="text-[11px] font-semibold text-slate-500">
                            +{extraQuals} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[#1D4ED8] text-xs font-semibold tabular-nums">
                        {group.totalBatches} Schedule{group.totalBatches === 1 ? '' : 's'}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-mono font-semibold tabular-nums">
                        {group.totalPax}{' '}
                        <span className="font-sans font-normal text-slate-500">Pax</span>
                      </span>
                      {group.minDate && (
                        <span className="text-[11px] text-slate-500">
                          {group.minDate === group.maxDate ? 'Date:' : 'Dates:'}{' '}
                          <strong className="text-slate-800">
                            {formatDateRangeLabel(group.minDate, group.maxDate)}
                          </strong>
                        </span>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] group-hover:translate-x-0.5 transition-transform">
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

      {/* 4. CENTER SCHEDULES MODAL */}
      <AnimatePresence>
        {activeModalGroup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0.01 : 0.18 }}
            onClick={() => {
              setActiveModalCenterId(null);
              setModalSearch('');
            }}
            className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="center-schedules-modal-title"
          >
            <motion.div
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: shouldReduceMotion ? 0.01 : 0.22, ease: MOTION_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-[96vw] max-w-[1400px] h-[86vh] flex flex-col overflow-hidden"
            >
              {/* Modal Header */}
              <div className="bg-[#0F172A] text-white px-5 py-4 flex items-start justify-between gap-4 shrink-0">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-blue-300 text-[11px] font-semibold">
                      <MaterialIcon name="location_on" className="w-3 h-3" />
                      <span>{activeModalGroup.municipality}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#1D4ED8] text-white text-[11px] font-semibold tabular-nums">
                      {activeModalGroup.totalBatches} Schedule
                      {activeModalGroup.totalBatches === 1 ? '' : 's'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 text-[11px] font-mono font-semibold tabular-nums">
                      {activeModalGroup.totalPax} Pax
                    </span>
                  </div>
                  <h2
                    id="center-schedules-modal-title"
                    className="font-display text-lg sm:text-xl font-bold text-white mt-1.5 leading-snug"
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
                  onClick={() => {
                    setActiveModalCenterId(null);
                    setModalSearch('');
                  }}
                  aria-label="Close center schedules modal"
                  className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <MaterialIcon name="close" className="w-4 h-4" />
                </button>
              </div>

              {/* Optional Modal Search Bar when many schedules */}
              {activeModalGroup.schedules.length > 5 && (
                <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
                  <div className="relative flex-1 max-w-sm">
                    <MaterialIcon
                      name="search"
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={modalSearch}
                      onChange={(e) => setModalSearch(e.target.value)}
                      placeholder="Filter qualification, modality, TREP, or assessor..."
                      className="w-full h-8 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {modalFilteredSchedules.length} of {activeModalGroup.schedules.length} shown
                  </span>
                </div>
              )}

              {/* Modal Table Body */}
              <div className="flex-1 overflow-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 border-b border-slate-200 text-slate-600 text-[11px] uppercase tracking-wider sticky top-0 z-10">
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
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {modalFilteredSchedules.map((item) => {
                      const dayLabel =
                        item.day_name ||
                        new Date(`${item.assessment_date}T00:00:00`).toLocaleDateString('en-US', {
                          weekday: 'long',
                        });
                      return (
                        <tr key={item.id} className="hover:bg-blue-50/30 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap font-semibold text-[#0F172A]">
                            {formatReadableDate(item.assessment_date)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap text-slate-600">{dayLabel}</td>
                          <td className="py-3 px-4 font-semibold text-[#1D4ED8] min-w-[200px]">
                            {item.qualification_title}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                            {item.modality || '—'}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap font-mono font-bold text-[#0F172A]">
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
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
