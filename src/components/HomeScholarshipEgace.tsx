'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  ReferenceLine,
} from 'recharts';
import MaterialIcon from '@/components/MaterialIcon';
import {
  AnimatedNumber,
  MOTION_EASE,
  SpringSegmentedToggle,
} from '@/components/common/MotionPrimitives';
import {
  formatEgaceCount,
  formatEgaceRate,
  getEgaceRateTone,
  type ScholarshipEgaceDataset,
  type ScholarshipEgaceRow,
} from '@/lib/scholarship-egace-utils';

type ComparisonMode = 'headcount' | 'rates';

interface ComparisonDatum {
  program: string;
  raw: ScholarshipEgaceRow;
  slots: number;
  enrolled: number;
  graduates: number;
  certified: number;
  employed: number;
  utilizationRatePlot: number;
  completionRatePlot: number;
  assessmentRatePlot: number;
  certificationRatePlot: number;
  employmentRatePlot: number;
}

const SERIES_COLORS = {
  slots: '#0F172A',
  enrolled: '#1D4ED8',
  graduates: '#0284C7',
  assessed: '#475569',
  certified: '#059669',
  employed: '#D97706',
} as const;

const HEADCOUNT_SERIES = [
  { key: 'slots', label: 'Slots (NQMs)', color: SERIES_COLORS.slots },
  { key: 'enrolled', label: 'Enrolled', color: SERIES_COLORS.enrolled },
  { key: 'graduates', label: 'Graduates', color: SERIES_COLORS.graduates },
  { key: 'certified', label: 'Certified', color: SERIES_COLORS.certified },
  { key: 'employed', label: 'Employed', color: SERIES_COLORS.employed },
] as const;

const RATE_SERIES = [
  {
    key: 'utilizationRatePlot',
    label: '% Utilization',
    color: SERIES_COLORS.slots,
  },
  {
    key: 'completionRatePlot',
    label: '% Completion',
    color: SERIES_COLORS.enrolled,
  },
  {
    key: 'assessmentRatePlot',
    label: '% Assessment',
    color: SERIES_COLORS.graduates,
  },
  {
    key: 'certificationRatePlot',
    label: '% Certification',
    color: SERIES_COLORS.certified,
  },
  {
    key: 'employmentRatePlot',
    label: '% Employment',
    color: SERIES_COLORS.employed,
  },
] as const;

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ComparisonDatum }>;
  mode: ComparisonMode;
}

function EgaceComparisonTooltip({ active, payload, mode }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload?.raw;
  if (!row) return null;

  const headcountItems = [
    { label: 'Slots (NQMs)', value: formatEgaceCount(row.slots), color: SERIES_COLORS.slots },
    { label: 'Enrolled', value: formatEgaceCount(row.enrolled), color: SERIES_COLORS.enrolled },
    { label: 'Graduates', value: formatEgaceCount(row.graduates), color: SERIES_COLORS.graduates },
    { label: 'Assessed', value: formatEgaceCount(row.assessed), color: SERIES_COLORS.assessed },
    { label: 'Certified', value: formatEgaceCount(row.certified), color: SERIES_COLORS.certified },
    { label: 'Employed', value: formatEgaceCount(row.employed), color: SERIES_COLORS.employed },
  ];

  const rateItems = [
    { label: 'Utilization', value: formatEgaceRate(row.utilizationRate) },
    { label: 'Completion', value: formatEgaceRate(row.completionRate) },
    { label: 'Assessment', value: formatEgaceRate(row.assessmentRate) },
    { label: 'Certification', value: formatEgaceRate(row.certificationRate) },
    { label: 'Employment', value: formatEgaceRate(row.employmentRate) },
  ];

  return (
    <div className="bg-[#0F172A] text-[#F8FAFC] border border-slate-700 rounded-md p-3 shadow-xl text-xs min-w-[230px]">
      <div className="flex items-center justify-between gap-3 pb-2 mb-2 border-b border-slate-700/80">
        <span className="font-display font-bold text-[#F8FAFC]">{row.program}</span>
        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
          {mode === 'headcount' ? 'Headcount' : 'Rates %'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-1 mb-2">
        {headcountItems.map((item) => (
          <div key={item.label} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span
                className="w-2 h-2 rounded-xs shrink-0 border border-slate-600/70"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.label}</span>
            </span>
            <span className="font-mono tabular-nums font-semibold text-[#F8FAFC]">
              {item.value}
            </span>
          </div>
        ))}
      </div>

      <div className="pt-2 border-t border-slate-700/80 space-y-1">
        <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400 mb-1">
          <span>
            Ongoing:{' '}
            <strong className="font-mono tabular-nums text-amber-300">
              {formatEgaceCount(row.ongoing)}
            </strong>
          </span>
          <span>
            Dropped:{' '}
            <strong className="font-mono tabular-nums text-rose-300">
              {formatEgaceCount(row.dropped)}
            </strong>
          </span>
        </div>
        {rateItems.map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between gap-4 text-[11px]"
          >
            <span className="text-slate-300">% {item.label}</span>
            <span className="font-mono tabular-nums font-semibold text-sky-300">
              {item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HomeScholarshipEgace({
  initialData,
}: {
  initialData?: ScholarshipEgaceDataset | null;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [selectedProgram, setSelectedProgram] = useState<string>('overall');
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('headcount');

  const { data, isLoading, isFetching, error, refetch } =
    useQuery<ScholarshipEgaceDataset | null>({
      queryKey: ['pub-scholarship-egace'],
      queryFn: async () => {
        const res = await fetch('/api/scholarship-egace');
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(
            (typeof json?.error === 'string' && json.error) ||
              'Failed to load Scholarship EGACE dataset'
          );
        }
        if (!json?.success || !json?.data) return null;
        return json.data as ScholarshipEgaceDataset;
      },
      initialData: initialData ?? undefined,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    });

  const activeRow = useMemo<ScholarshipEgaceRow | null>(() => {
    if (!data) return null;
    if (selectedProgram === 'overall') return data.overall;
    return (
      data.programs.find((p) => p.program === selectedProgram) ?? data.overall
    );
  }, [data, selectedProgram]);

  const comparisonData = useMemo<ComparisonDatum[]>(() => {
    if (!data) return [];
    return data.programs.map((row) => ({
      program: row.program,
      raw: row,
      slots: row.slots,
      enrolled: row.enrolled,
      graduates: row.graduates,
      certified: row.certified,
      employed: row.employed,
      utilizationRatePlot:
        row.utilizationRate !== null && Number.isFinite(row.utilizationRate)
          ? Math.max(0, row.utilizationRate)
          : 0,
      completionRatePlot:
        row.completionRate !== null && Number.isFinite(row.completionRate)
          ? Math.max(0, row.completionRate)
          : 0,
      assessmentRatePlot:
        row.assessmentRate !== null && Number.isFinite(row.assessmentRate)
          ? Math.max(0, row.assessmentRate)
          : 0,
      certificationRatePlot:
        row.certificationRate !== null && Number.isFinite(row.certificationRate)
          ? Math.max(0, row.certificationRate)
          : 0,
      employmentRatePlot:
        row.employmentRate !== null && Number.isFinite(row.employmentRate)
          ? Math.max(0, row.employmentRate)
          : 0,
    }));
  }, [data]);

  const toggleProgram = (programName: string) => {
    setSelectedProgram((prev) => (prev === programName ? 'overall' : programName));
  };

  if (isLoading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-80 rounded bg-[#D8E1EC] animate-pulse" />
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
    );
  }

  if (!data || !activeRow) {
    const diagnosticMessage =
      error instanceof Error && error.message
        ? error.message
        : 'Unable to load live physical accomplishment records from the consolidated sheet right now. Please try refreshing the page shortly.';

    return (
      <div className="rounded-lg border border-slate-300/90 bg-[#F8FAFC] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <MaterialIcon
            name="error_outline"
            className="w-5 h-5 text-amber-600 shrink-0 mt-0.5"
          />
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-slate-900">
              Scholarship EGACE Data Unavailable
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 break-words">
              {diagnosticMessage}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-[#F8FAFC] text-xs font-semibold transition-colors cursor-pointer shrink-0 active:scale-[0.98]"
        >
          <MaterialIcon name="restart_alt" className="w-4 h-4" />
          <span>{isFetching ? 'Retrying...' : 'Retry'}</span>
        </button>
      </div>
    );
  }

  const { overall, programs } = data;
  const maxStageValue = Math.max(
    activeRow.slots,
    activeRow.enrolled,
    activeRow.graduates,
    activeRow.assessed,
    activeRow.certified,
    activeRow.employed,
    0
  );

  const pipelineStages = [
    {
      id: 'slots',
      label: 'Approved Slots (NQMs)',
      count: activeRow.slots,
      rate: null as number | null,
      rateLabel: 'Target Base',
      color: SERIES_COLORS.slots,
    },
    {
      id: 'enrolled',
      label: 'Enrolled',
      count: activeRow.enrolled,
      rate: activeRow.utilizationRate,
      rateLabel: 'Utilization',
      color: SERIES_COLORS.enrolled,
    },
    {
      id: 'graduates',
      label: 'Graduates',
      count: activeRow.graduates,
      rate: activeRow.completionRate,
      rateLabel: 'Completion',
      color: SERIES_COLORS.graduates,
    },
    {
      id: 'assessed',
      label: 'Assessed',
      count: activeRow.assessed,
      rate: activeRow.assessmentRate,
      rateLabel: 'Assessment',
      color: SERIES_COLORS.assessed,
    },
    {
      id: 'certified',
      label: 'Certified',
      count: activeRow.certified,
      rate: activeRow.certificationRate,
      rateLabel: 'Certification',
      color: SERIES_COLORS.certified,
    },
    {
      id: 'employed',
      label: 'Employed',
      count: activeRow.employed,
      rate: activeRow.employmentRate,
      rateLabel: 'Employment',
      color: SERIES_COLORS.employed,
    },
  ];

  const kpiCards = [
    {
      label: 'Enrolled',
      value: overall.enrolled,
      rate: overall.utilizationRate,
      rateCaption: 'Utilization',
      icon: 'groups' as const,
    },
    {
      label: 'Graduates',
      value: overall.graduates,
      rate: overall.completionRate,
      rateCaption: 'Completion',
      icon: 'school' as const,
    },
    {
      label: 'Assessed',
      value: overall.assessed,
      rate: overall.assessmentRate,
      rateCaption: 'Assessment',
      icon: 'fact_check' as const,
    },
    {
      label: 'Certified',
      value: overall.certified,
      rate: overall.certificationRate,
      rateCaption: 'Certification',
      icon: 'verified' as const,
    },
    {
      label: 'Employed',
      value: overall.employed,
      rate: overall.employmentRate,
      rateCaption: 'Employment',
      icon: 'badge' as const,
    },
  ];

  const activeSeries = comparisonMode === 'headcount' ? HEADCOUNT_SERIES : RATE_SERIES;

  return (
    <div className="space-y-6">
      {/* SECTION HEADER + PROVINCIAL TRAINING STATUS BREAKDOWN */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#1D4ED8]">
            <MaterialIcon name="bar_chart" className="w-3.5 h-3.5 shrink-0" />
            <span>Scholarship EGACE Accomplishment</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
            TESDA Davao del Sur Scholarship Outcomes
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Physical accomplishment headcounts and conversion rates across 10 scholarship
            programs for <strong className="text-slate-900">{overall.program}</strong>{' '}
            (slots, enrollment, graduation, assessment, certification, and employment).
          </p>
        </div>

        {/* Compact Provincial Ongoing / Dropped Breakdown Pill */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            aria-label="Provincial ongoing and dropped training status"
            className="inline-flex items-center gap-3 px-3 py-2 rounded border border-slate-300/90 bg-[#F8FAFC] text-xs"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Training Status
            </span>
            <span className="h-4 w-px bg-slate-300" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
              <span className="font-medium">Ongoing:</span>
              <span className="font-mono tabular-nums font-bold text-slate-950">
                {formatEgaceCount(overall.ongoing)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />
              <span className="font-medium">Dropped:</span>
              <span className="font-mono tabular-nums font-bold text-slate-950">
                {formatEgaceCount(overall.dropped)}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* 1. PROVINCIAL SUMMARY KPI STRIP (Row B25 — Davao del Sur Overall) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Lead Secondary Navy Anchor: Approved Slots (NQMs) */}
        <div className="rounded-lg border border-slate-800 bg-[#0F172A] text-[#F8FAFC] p-4 flex flex-col justify-between min-h-[120px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-300">
              Approved Slots (NQMs)
            </span>
            <MaterialIcon name="analytics" className="w-4 h-4 text-sky-400 shrink-0" />
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight leading-none text-[#F8FAFC]">
              <AnimatedNumber value={overall.slots} durationMs={850} />
            </div>
            <div className="mt-2 text-[11px] text-slate-300">
              10 scholarship programs
            </div>
          </div>
        </div>

        {/* Remaining 5 EGACE Headline Cards */}
        {kpiCards.map((card) => {
          const tone = getEgaceRateTone(card.rate);
          return (
            <div
              key={card.label}
              className="rounded-lg border border-slate-300/90 bg-[#F8FAFC] p-4 flex flex-col justify-between min-h-[120px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500">
                  {card.label}
                </span>
                <MaterialIcon
                  name={card.icon}
                  className="w-4 h-4 text-[#1D4ED8] shrink-0"
                />
              </div>
              <div className="mt-2">
                <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight leading-none text-slate-950">
                  <AnimatedNumber value={card.value} durationMs={850} />
                </div>
                <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold font-mono tabular-nums leading-none ${tone.badgeClass}`}
                  >
                    {formatEgaceRate(card.rate)}
                  </span>
                  <span className="text-[11px] text-slate-500 truncate">
                    {card.rateCaption}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. INTERACTIVE EGACE PIPELINE / CONVERSION CHART */}
      <div className="rounded-lg border border-slate-300/90 bg-[#F8FAFC] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-[#EEF3F9] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display text-base font-bold text-slate-950">
                EGACE Conversion Pipeline
              </h3>
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#0F172A] text-[#F8FAFC] text-[10px] font-semibold tracking-wide">
                {selectedProgram === 'overall'
                  ? `${overall.program} (Overall)`
                  : activeRow.program}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Stepped progression from approved slots through employment outcome.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {/* Active Scope Ongoing / Dropped Pill */}
            <div className="inline-flex items-center gap-2.5 px-2.5 py-1.5 rounded border border-slate-300/90 bg-[#F8FAFC] text-[11px]">
              <span className="inline-flex items-center gap-1 text-slate-700">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                <span>Ongoing:</span>
                <strong className="font-mono tabular-nums text-slate-950">
                  {formatEgaceCount(activeRow.ongoing)}
                </strong>
              </span>
              <span className="h-3 w-px bg-slate-300" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 text-slate-700">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0" />
                <span>Dropped:</span>
                <strong className="font-mono tabular-nums text-slate-950">
                  {formatEgaceCount(activeRow.dropped)}
                </strong>
              </span>
            </div>

            {/* Dropdown Selector */}
            <label className="sr-only" htmlFor="egace-program-select">
              Select scholarship program for EGACE pipeline
            </label>
            <select
              id="egace-program-select"
              value={selectedProgram}
              onChange={(e) => setSelectedProgram(e.target.value)}
              className="h-8 px-2.5 pr-7 rounded border border-slate-300 bg-[#F8FAFC] text-xs font-semibold text-slate-900 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              <option value="overall">{overall.program} (Overall)</option>
              {programs.map((p) => (
                <option key={p.program} value={p.program}>
                  {p.program}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick-Select Program Pills */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200 bg-[#F8FAFC] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedProgram('overall')}
            className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] active:scale-[0.98] ${
              selectedProgram === 'overall'
                ? 'bg-[#0F172A] text-[#F8FAFC] border-[#0F172A]'
                : 'bg-[#EEF3F9] text-slate-700 border-slate-300/80 hover:bg-[#E4EBF3] hover:text-slate-950'
            }`}
          >
            Overall
          </button>
          {programs.map((p) => {
            const isActive = selectedProgram === p.program;
            const isEmpty =
              p.slots === 0 &&
              p.enrolled === 0 &&
              p.graduates === 0 &&
              p.assessed === 0 &&
              p.certified === 0 &&
              p.employed === 0;
            return (
              <button
                key={p.program}
                type="button"
                onClick={() => toggleProgram(p.program)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] active:scale-[0.98] ${
                  isActive
                    ? 'bg-[#1D4ED8] text-[#F8FAFC] border-[#1D4ED8]'
                    : isEmpty
                      ? 'bg-[#EEF3F9] text-slate-400 border-slate-200 hover:bg-[#E4EBF3] hover:text-slate-600'
                      : 'bg-[#EEF3F9] text-slate-700 border-slate-300/80 hover:bg-[#E4EBF3] hover:text-slate-950'
                }`}
              >
                {p.program}
                {isEmpty ? ' (0)' : ''}
              </button>
            );
          })}
        </div>

        {/* Horizontal Stepped Pipeline Bars */}
        <div className="p-4 sm:p-5">
          {maxStageValue === 0 ? (
            <div className="rounded border border-slate-200 bg-[#EEF3F9] px-4 py-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                No allocated slots recorded for {activeRow.program} yet.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                All EGACE headcount metrics are 0 and conversion rates are N/A.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pipelineStages.map((stage, idx) => {
                const widthPct = Math.min(
                  100,
                  Math.max(0, (stage.count / maxStageValue) * 100)
                );
                const tone = getEgaceRateTone(stage.rate);
                const exceedsBase =
                  stage.rate !== null && Number.isFinite(stage.rate) && stage.rate > 100;

                return (
                  <div
                    key={stage.id}
                    className="grid grid-cols-1 sm:grid-cols-[180px_1fr_140px] gap-1.5 sm:gap-4 items-center"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-[#E4EBF3] border border-slate-300/80 font-mono tabular-nums text-[10px] font-bold text-slate-700 shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-semibold text-slate-800 truncate">
                        {stage.label}
                      </span>
                    </div>

                    <div className="relative h-7 rounded bg-[#E4EBF3] border border-slate-200/90 overflow-hidden">
                      <motion.div
                        initial={false}
                        animate={{ width: `${widthPct}%` }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { duration: 0.32, ease: MOTION_EASE }
                        }
                        className="h-full rounded-r-xs flex items-center justify-end pr-2"
                        style={{ backgroundColor: stage.color }}
                      >
                        {widthPct >= 18 && (
                          <span className="font-mono tabular-nums text-[11px] font-bold text-[#F8FAFC]">
                            {formatEgaceCount(stage.count)}
                          </span>
                        )}
                      </motion.div>
                      {widthPct < 18 && (
                        <span
                          className="absolute top-1/2 -translate-y-1/2 font-mono tabular-nums text-[11px] font-bold text-slate-900"
                          style={{ left: `calc(${widthPct}% + 8px)` }}
                        >
                          {formatEgaceCount(stage.count)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center sm:justify-end gap-1.5">
                      {stage.id === 'slots' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded border border-slate-300/80 bg-[#EEF3F9] text-[10px] font-semibold text-slate-600">
                          {stage.rateLabel}
                        </span>
                      ) : (
                        <>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded border font-mono tabular-nums text-[11px] font-semibold leading-none ${tone.badgeClass}`}
                          >
                            {formatEgaceRate(stage.rate)}
                          </span>
                          <span
                            className="text-[10px] font-medium text-slate-500 whitespace-nowrap"
                            title={
                              exceedsBase
                                ? 'Exceeds 100% of current-period graduates (includes prior-period placements).'
                                : undefined
                            }
                          >
                            {stage.rateLabel}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Rate bases: Utilization = Enrolled &divide; Slots &middot; Completion =
              Graduates &divide; Enrolled &middot; Assessment = Assessed &divide;
              Graduates &middot; Certification = Certified &divide; Assessed &middot;
              Employment = Employed &divide; Graduates
            </span>
            {activeRow.employmentRate !== null && activeRow.employmentRate > 100 && (
              <span className="font-medium text-emerald-700">
                Note: Bar width capped at 100%; exact rate shown ({formatEgaceRate(activeRow.employmentRate)}).
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 3. PROGRAM-BY-PROGRAM COMPARISON CHART (B6:B15) */}
      <div className="rounded-lg border border-slate-300/90 bg-[#F8FAFC] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-[#EEF3F9] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display text-base font-bold text-slate-950">
                Program-by-Program Comparison
              </h3>
              {selectedProgram !== 'overall' && (
                <button
                  type="button"
                  onClick={() => setSelectedProgram('overall')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#1D4ED8]/40 bg-blue-50 text-[#1E3A8A] text-[10px] font-semibold cursor-pointer hover:bg-blue-100 transition-colors"
                >
                  <span>Filtered: {selectedProgram}</span>
                  <MaterialIcon name="close" className="w-3 h-3" />
                </button>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Click any program bar to filter the EGACE conversion pipeline above.
            </p>
          </div>

          <SpringSegmentedToggle<ComparisonMode>
            layoutId="egace-comparison-mode"
            ariaLabel="Comparison chart metric view"
            options={[
              { id: 'headcount', label: 'Headcount' },
              { id: 'rates', label: 'Rates (%)' },
            ]}
            value={comparisonMode}
            onChange={setComparisonMode}
            size="xs"
          />
        </div>

        <div className="p-4 sm:p-5">
          {/* Legend Row */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mb-3 text-[11px] font-medium text-slate-700">
            {activeSeries.map((s) => (
              <span key={s.key} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span>{s.label}</span>
              </span>
            ))}
            {comparisonMode === 'rates' && (
              <span className="inline-flex items-center gap-1.5 text-slate-500 ml-auto">
                <span className="w-4 border-t border-dashed border-slate-400" />
                <span>100% Benchmark</span>
              </span>
            )}
          </div>

          <div className="w-full h-[320px] sm:h-[360px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonData}
                margin={{ top: 10, right: 12, left: 0, bottom: 20 }}
                barGap={2}
                barCategoryGap="18%"
                onClick={(state) => {
                  const label = state?.activeLabel;
                  if (typeof label === 'string' && label.length > 0) {
                    toggleProgram(label);
                  }
                }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#CBD5E1"
                />
                <XAxis
                  dataKey="program"
                  tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={48}
                />
                <YAxis
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val: number) =>
                    comparisonMode === 'rates'
                      ? `${val}%`
                      : val >= 1000
                        ? `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k`
                        : String(val)
                  }
                />
                <Tooltip
                  cursor={{ fill: 'rgba(15, 23, 42, 0.06)' }}
                  content={<EgaceComparisonTooltip mode={comparisonMode} />}
                />
                {comparisonMode === 'rates' && (
                  <ReferenceLine
                    y={100}
                    stroke="#64748B"
                    strokeDasharray="4 4"
                    strokeWidth={1.25}
                  />
                )}
                {activeSeries.map((series) => (
                  <Bar
                    key={series.key}
                    dataKey={series.key}
                    name={series.label}
                    fill={series.color}
                    radius={[2, 2, 0, 0]}
                    maxBarSize={18}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const prog = (barData as { program?: unknown })?.program;
                      if (typeof prog === 'string' && prog.length > 0) {
                        toggleProgram(prog);
                      }
                    }}
                  >
                    {comparisonData.map((entry) => {
                      const isHighlighted =
                        selectedProgram === 'overall' ||
                        selectedProgram === entry.program;
                      return (
                        <Cell
                          key={`${series.key}-${entry.program}`}
                          fill={series.color}
                          fillOpacity={isHighlighted ? 1 : 0.3}
                        />
                      );
                    })}
                  </Bar>
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
