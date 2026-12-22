'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Sector,
  LabelList,
  ReferenceLine,
} from 'recharts';
import MaterialIcon from '@/components/MaterialIcon';
import {
  AnimatedNumber,
  AnimatedProgressBar,
  INFOGRAPHIC_PALETTE,
  MOTION_EASE,
  SpringSegmentedToggle,
  StaggerGroup,
  StaggerItem,
} from '@/components/common/MotionPrimitives';
import type { BeneficiariesDatasetResponse } from '@/lib/beneficiaries-utils';
import { normalizeMunicipalityKey } from '@/lib/dpa-mask';

type DonutMode = 'coverage' | 'municipality';

function BeneficiariesTooltip({ active, payload, label }: any) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  return (
    <div className="bg-[#0F172A] text-[#F8FAFC] px-3.5 py-2.5 rounded-md shadow-xl text-xs border border-slate-700/80 max-w-xs">
      <p className="font-semibold text-slate-100 mb-1.5">
        {label || item?.municipality || item?.name}
      </p>
      <div className="space-y-1">
        {payload.map((entry: any, idx: number) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || entry.fill || '#1D4ED8' }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono font-semibold text-white tabular-nums">
              {Number(entry.value || 0).toLocaleString()}
            </span>
          </div>
        ))}
        {typeof item?.reachedCount === 'number' && typeof item?.barangayCount === 'number' && (
          <div className="pt-1 mt-1 border-t border-slate-700/80 flex items-center justify-between gap-4 text-[11px] text-slate-300">
            <span>Barangays Reached</span>
            <span className="font-mono font-semibold text-blue-300 tabular-nums">
              {item.reachedCount} / {item.barangayCount}
            </span>
          </div>
        )}
        {item?.topBarangay && (
          <div className="flex items-center justify-between gap-4 text-[11px] text-slate-300">
            <span>Top Barangay</span>
            <span className="font-medium text-slate-200 truncate max-w-[150px]">
              {item.topBarangay} ({Number(item.topBarangayCount || 0).toLocaleString()})
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

const renderActiveDonutShape = (props: any) => {
  const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill } = props;
  return (
    <g>
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={innerRadius - 2}
        outerRadius={outerRadius + 6}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
      />
    </g>
  );
};

export default function HomeBeneficiariesCharts({
  initialData = null,
  selectedMunicipality: controlledMunicipality,
  onSelectMunicipality,
}: {
  initialData?: BeneficiariesDatasetResponse | null;
  selectedMunicipality?: string;
  onSelectMunicipality?: (muni: string) => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [selectedStatus, setSelectedStatus] = useState<string>(
    initialData?.activeStatus || 'Completed'
  );
  const [internalMunicipality, setInternalMunicipality] = useState<string>('all');
  const selectedMunicipality = controlledMunicipality ?? internalMunicipality;
  const setSelectedMunicipality = (next: string | ((prev: string) => string)) => {
    const resolved = typeof next === 'function' ? next(selectedMunicipality) : next;
    if (onSelectMunicipality) {
      onSelectMunicipality(resolved);
    } else {
      setInternalMunicipality(resolved);
    }
  };
  const [donutMode, setDonutMode] = useState<DonutMode>('municipality');
  const [activeDonutIdx, setActiveDonutIdx] = useState<number | null>(null);
  const [showAllInLgu, setShowAllInLgu] = useState<boolean>(false);
  const [showZeroOnly, setShowZeroOnly] = useState<boolean>(false);

  useEffect(() => {
    if (selectedMunicipality !== 'all') {
      setShowAllInLgu(true);
      setShowZeroOnly(false);
    }
  }, [selectedMunicipality]);

  const {
    data: dataset,
    isLoading,
    isFetching,
    isError,
  } = useQuery<BeneficiariesDatasetResponse | null>({
    queryKey: ['pub-beneficiaries', selectedStatus],
    queryFn: async () => {
      const res = await fetch(`/api/beneficiaries?status=${encodeURIComponent(selectedStatus)}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to load beneficiaries');
      }
      return json.data as BeneficiariesDatasetResponse;
    },
    initialData: selectedStatus === 'Completed' ? initialData : undefined,
    placeholderData: (prev) => prev,
    staleTime: 15 * 1000,
    refetchOnWindowFocus: false,
  });

  const statusOptions = useMemo(() => {
    const raw =
      dataset?.availableStatuses ||
      initialData?.availableStatuses || ['Completed'];
    const unique = Array.from(new Set(['Completed', ...raw]));
    return unique;
  }, [dataset?.availableStatuses, initialData?.availableStatuses]);

  const municipalityBars = useMemo(() => {
    return dataset?.byMunicipality || [];
  }, [dataset]);

  const provincialLguAverage = useMemo(() => {
    if (municipalityBars.length === 0) return 0;
    const sum = municipalityBars.reduce((acc, m) => acc + m.totalBeneficiaries, 0);
    return Math.round(sum / municipalityBars.length);
  }, [municipalityBars]);

  const donutSeries = useMemo(() => {
    if (!dataset) return { items: [], total: 0, centerLabel: '' };
    if (donutMode === 'municipality') {
      return {
        total: dataset.summary.totalBeneficiaries,
        centerLabel: 'Beneficiaries',
        items: dataset.byMunicipality
          .filter((m) => m.totalBeneficiaries > 0)
          .map((m, idx) => ({
            name: m.municipality,
            value: m.totalBeneficiaries,
            color: INFOGRAPHIC_PALETTE[idx % INFOGRAPHIC_PALETTE.length],
          })),
      };
    }

    const reached = dataset.summary.barangaysReached;
    const unreached = dataset.summary.barangaysZero;
    return {
      total: dataset.summary.totalBarangays,
      centerLabel: 'Barangays',
      items: [
        { name: 'With Trained Beneficiaries', value: reached, color: '#1D4ED8' },
        { name: '0 Beneficiaries Recorded', value: unreached, color: '#DC2626' },
      ].filter((i) => i.value > 0),
    };
  }, [dataset, donutMode]);

  const hoveredDonutItem =
    activeDonutIdx !== null && donutSeries.items[activeDonutIdx]
      ? donutSeries.items[activeDonutIdx]
      : null;

  const selectedMuniKey =
    selectedMunicipality === 'all'
      ? ''
      : normalizeMunicipalityKey(selectedMunicipality);

  const selectedMuniMeta = useMemo(() => {
    if (!selectedMuniKey || !dataset) return null;
    return (
      dataset.byMunicipality.find(
        (m) => normalizeMunicipalityKey(m.municipality) === selectedMuniKey
      ) || null
    );
  }, [dataset, selectedMuniKey]);

  const barangayRows = useMemo(() => {
    if (!dataset?.barangays) return [];
    let filtered = dataset.barangays;
    if (selectedMuniKey) {
      filtered = filtered.filter(
        (b) => normalizeMunicipalityKey(b.municipality) === selectedMuniKey
      );
    }
    if (showZeroOnly) {
      filtered = filtered.filter((b) => b.beneficiariesTrained === 0);
    }

    const sorted = [...filtered].sort((a, b) =>
      b.beneficiariesTrained !== a.beneficiariesTrained
        ? b.beneficiariesTrained - a.beneficiariesTrained
        : a.barangay.localeCompare(b.barangay)
    );

    if (showZeroOnly) return sorted;
    const limit = selectedMunicipality !== 'all' && showAllInLgu ? sorted.length : 12;
    return sorted.slice(0, limit);
  }, [dataset, selectedMunicipality, showAllInLgu, showZeroOnly]);

  const leaderboardScopeTotal = useMemo(() => {
    if (!dataset) return 1;
    if (selectedMuniMeta) return Math.max(1, selectedMuniMeta.totalBeneficiaries);
    return Math.max(1, dataset.summary.totalBeneficiaries);
  }, [dataset, selectedMuniMeta]);

  const maxBarangayCount = useMemo(() => {
    if (barangayRows.length === 0) return 1;
    return Math.max(1, ...barangayRows.map((b) => b.beneficiariesTrained));
  }, [barangayRows]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-lg border border-slate-300 bg-[#F8FAFC] animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 h-80 rounded-lg border border-slate-300 bg-[#F8FAFC] animate-pulse" />
          <div className="lg:col-span-5 h-80 rounded-lg border border-slate-300 bg-[#F8FAFC] animate-pulse" />
        </div>
      </div>
    );
  }

  if (isError || !dataset || dataset.summary.totalBarangays === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-400 bg-[#F8FAFC] p-8 text-center">
        <MaterialIcon name="analytics" className="w-7 h-7 text-slate-400 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-700">
          Beneficiaries analytics dataset is not populated yet.
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Live EGACE Google Sheets data is syncing or temporarily unavailable. Please refresh shortly.
        </p>
      </div>
    );
  }

  const { summary } = dataset;

  return (
    <div className="space-y-6">
      {/* Section Heading + Training Status Filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#1D4ED8] mb-1.5">
            <MaterialIcon name="bar_chart" className="w-4 h-4" />
            <span>Provincial Training Reach</span>
          </div>
          <h2 className="font-display text-2xl sm:text-[1.65rem] font-bold tracking-tight text-slate-950">
            Beneficiaries Trained Across Davao del Sur
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed max-w-2xl">
            Consolidated barangay-level beneficiary distribution across Digos City and all 9 municipalities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <label
              htmlFor="beneficiaries-status-filter"
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap"
            >
              Training Status
            </label>
            <div className="relative">
              <select
                id="beneficiaries-status-filter"
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setActiveDonutIdx(null);
                }}
                className="h-9 pl-3 pr-8 rounded border border-slate-300 bg-[#F8FAFC] text-xs font-semibold text-slate-900 shadow-2xs focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
              >
                {statusOptions.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
                <option value="All">All Statuses</option>
              </select>
              {isFetching && (
                <span
                  className="absolute right-7 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-[#1D4ED8] animate-ping pointer-events-none"
                  aria-hidden="true"
                />
              )}
            </div>
          </div>

          <a
            href="https://geomap-tesda-davsur.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded bg-[#0F172A] hover:bg-[#1D4ED8] text-[#F8FAFC] border border-slate-800 hover:border-[#1D4ED8] text-xs font-semibold shadow-2xs transition-all active:scale-[0.98] whitespace-nowrap"
          >
            <MaterialIcon name="map" className="w-4 h-4 text-sky-400" />
            <span>Detailed GeoMap</span>
            <MaterialIcon name="open_in_new" className="w-3.5 h-3.5 opacity-80" />
          </a>
        </div>
      </div>

      {/* 4-Card KPI Strip (30% Deep Slate Anchor + Off-White Cards + 10% Royal Blue Accent) */}
      <StaggerGroup className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StaggerItem>
          <div className="h-full rounded-lg border border-slate-800 bg-[#0F172A] text-[#F8FAFC] p-4 sm:p-5 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              <span>Total Beneficiaries</span>
              <MaterialIcon name="school" className="w-4 h-4 text-sky-400" />
            </div>
            <div className="mt-2.5 text-2xl sm:text-3xl font-bold text-[#F8FAFC] tracking-tight">
              <AnimatedNumber value={summary.totalBeneficiaries} />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Avg. <span className="font-mono text-slate-200">{provincialLguAverage.toLocaleString()}</span> per LGU
            </p>
          </div>
        </StaggerItem>

        <StaggerItem>
          <div className="h-full rounded-lg border border-slate-300/80 border-t-2 border-t-[#1D4ED8] bg-[#F8FAFC] p-4 sm:p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              <span>Barangays Reached</span>
              <MaterialIcon name="verified" className="w-4 h-4 text-[#1D4ED8]" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight">
                <AnimatedNumber value={summary.barangaysReached} />
              </span>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                / {summary.totalBarangays.toLocaleString()}
              </span>
            </div>
            <div className="mt-2 space-y-1">
              <AnimatedProgressBar
                percent={summary.coveragePercent}
                heightClass="h-1.5"
                trackClass="bg-[#E4EBF3]"
                fillClass="bg-[#1D4ED8]"
              />
              <p className="text-[11px] text-[#1D4ED8] font-semibold tabular-nums">
                <AnimatedNumber value={summary.coveragePercent} decimals={1} suffix="%" /> coverage
              </p>
            </div>
          </div>
        </StaggerItem>

        <StaggerItem>
          <div className="h-full rounded-lg border border-slate-300/80 border-t-2 border-t-[#0F172A] bg-[#F8FAFC] p-4 sm:p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              <span>LGUs Covered</span>
              <MaterialIcon name="location_on" className="w-4 h-4 text-slate-700" />
            </div>
            <div className="mt-2.5 text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight">
              <AnimatedNumber value={summary.lguCount} durationMs={650} />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-600">1 City &middot; 9 Municipalities</p>
          </div>
        </StaggerItem>

        <StaggerItem>
          <div className="h-full rounded-lg border border-slate-300/80 border-t-2 border-t-[#1D4ED8] bg-[#F8FAFC] p-4 sm:p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              <span>Leading LGU</span>
              <MaterialIcon name="analytics" className="w-4 h-4 text-[#1D4ED8]" />
            </div>
            <div className="mt-2.5 font-display text-lg sm:text-xl font-bold text-slate-950 truncate">
              {summary.topMunicipality || '—'}
            </div>
            <p className="mt-1.5 text-[11px] font-mono text-slate-700 tabular-nums">
              <AnimatedNumber value={summary.topMunicipalityCount} /> trained
            </p>
          </div>
        </StaggerItem>
      </StaggerGroup>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Chart 1: Municipality / City Bar Chart with Gradient Hierarchy & Provincial Average */}
        <div className="lg:col-span-7 rounded-lg border border-slate-300/90 bg-[#F8FAFC] p-4 sm:p-5 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-sm sm:text-[15px] font-bold text-slate-950">
                Beneficiaries by Municipality / City
              </h3>
              <p className="text-xs text-slate-500">
                Click any LGU bar to inspect its barangay breakdown below.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {provincialLguAverage > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-[#EEF3F9] border border-slate-300/80 text-[11px] font-medium text-slate-700 font-mono tabular-nums">
                  <span className="w-3 border-t border-dashed border-slate-500" />
                  <span>Avg: {provincialLguAverage.toLocaleString()}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-[#EEF3F9] border border-slate-300/80 text-[11px] font-medium text-slate-700">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Low (&lt;50% avg)</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-[#EEF3F9] border border-slate-300/80 text-[11px] font-medium text-slate-700">
                <span className="w-2 h-2 rounded-full bg-rose-600" />
                <span>None (0)</span>
              </span>
              {selectedMunicipality !== 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMunicipality('all');
                    setShowZeroOnly(false);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-[#0F172A] text-[#F8FAFC] hover:bg-[#1E293B] cursor-pointer transition-colors"
                >
                  <span>{selectedMunicipality}</span>
                  <MaterialIcon name="close" className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="w-full h-72 sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={municipalityBars}
                margin={{ top: 28, right: 12, left: 8, bottom: 24 }}
                onClick={(state: any) => {
                  const clicked = state?.activeLabel;
                  if (clicked) {
                    setShowZeroOnly(false);
                    setSelectedMunicipality((prev) => {
                      const isSame =
                        prev !== 'all' &&
                        normalizeMunicipalityKey(prev) === normalizeMunicipalityKey(clicked);
                      const next = isSame ? 'all' : clicked;
                      if (next !== 'all') setShowAllInLgu(true);
                      return next;
                    });
                  }
                }}
              >
                <defs>
                  <linearGradient id="tvetTopBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1D4ED8" />
                    <stop offset="100%" stopColor="#1E3A8A" />
                  </linearGradient>
                  <linearGradient id="tvetMidBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#60A5FA" />
                    <stop offset="100%" stopColor="#3B82F6" />
                  </linearGradient>
                  <linearGradient id="tvetSelectedBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0F172A" />
                    <stop offset="100%" stopColor="#1E293B" />
                  </linearGradient>
                  <linearGradient id="tvetLowBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F59E0B" />
                    <stop offset="100%" stopColor="#B45309" />
                  </linearGradient>
                  <linearGradient id="tvetNoneBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#EF4444" />
                    <stop offset="100%" stopColor="#B91C1C" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                <XAxis
                  dataKey="municipality"
                  tick={{ fill: '#334155', fontSize: 11, fontWeight: 500 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                  interval={0}
                  angle={-25}
                  textAnchor="end"
                  height={52}
                />
                <YAxis
                  hide
                  domain={[0, (dataMax: number) => Math.max(10, Math.ceil(dataMax * 1.18))]}
                />
                <Tooltip
                  content={<BeneficiariesTooltip />}
                  cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                />
                {provincialLguAverage > 0 && (
                  <ReferenceLine
                    y={provincialLguAverage}
                    stroke="#64748B"
                    strokeDasharray="4 4"
                    strokeWidth={1.25}
                  />
                )}
                <Bar
                  dataKey="totalBeneficiaries"
                  name="Beneficiaries Trained"
                  radius={[4, 4, 0, 0]}
                  minPointSize={4}
                  className="cursor-pointer"
                  animationDuration={prefersReducedMotion ? 0 : 700}
                >
                  <LabelList
                    dataKey="totalBeneficiaries"
                    position="top"
                    offset={7}
                    formatter={(value: any) => Number(value || 0).toLocaleString()}
                    style={{
                      fill: '#0F172A',
                      fontSize: 11,
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  />
                  {municipalityBars.map((entry, idx) => {
                    const isPicked =
                      selectedMuniKey !== '' &&
                      normalizeMunicipalityKey(entry.municipality) === selectedMuniKey;
                    const isDimmed = selectedMuniKey !== '' && !isPicked;
                    const isNone = entry.totalBeneficiaries <= 0;
                    const isLow =
                      !isNone &&
                      provincialLguAverage > 0 &&
                      entry.totalBeneficiaries < provincialLguAverage * 0.5;
                    const fill = isPicked
                      ? 'url(#tvetSelectedBarGrad)'
                      : isDimmed
                        ? '#CBD5E1'
                        : isNone
                          ? 'url(#tvetNoneBarGrad)'
                          : isLow
                            ? 'url(#tvetLowBarGrad)'
                            : idx < 3
                              ? 'url(#tvetTopBarGrad)'
                              : 'url(#tvetMidBarGrad)';
                    return <Cell key={entry.municipality} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Interactive Donut with Live Center Readout & Bidirectional Legend */}
        <div className="lg:col-span-5 rounded-lg border border-slate-300/90 bg-[#F8FAFC] p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <h3 className="font-display text-sm sm:text-[15px] font-bold text-slate-950">
                {donutMode === 'coverage'
                  ? 'Barangay Reach Coverage'
                  : 'Municipality / City Share'}
              </h3>
              <p className="text-xs text-slate-500">
                {donutMode === 'coverage'
                  ? 'Barangays with vs. without trained beneficiaries'
                  : 'Hover a slice or LGU to inspect its share'}
              </p>
            </div>

            <SpringSegmentedToggle
              layoutId="home-donut-mode-pill"
              value={donutMode}
              onChange={(next) => {
                setDonutMode(next);
                setActiveDonutIdx(null);
              }}
              options={[
                { id: 'municipality', label: 'By LGU' },
                { id: 'coverage', label: 'Coverage' },
              ]}
            />
          </div>

          <div className="relative w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart key={donutMode}>
                <Pie
                  data={donutSeries.items}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={84}
                  paddingAngle={2}
                  activeIndex={activeDonutIdx ?? undefined}
                  activeShape={renderActiveDonutShape}
                  onMouseEnter={(_, idx) => setActiveDonutIdx(idx)}
                  onMouseLeave={() => setActiveDonutIdx(null)}
                  onClick={(entry: any) => {
                    if (donutMode === 'municipality' && entry?.name) {
                      setShowZeroOnly(false);
                      setSelectedMunicipality((prev) => {
                        const next = prev === entry.name ? 'all' : entry.name;
                        if (next !== 'all') setShowAllInLgu(true);
                        return next;
                      });
                    }
                  }}
                  animationDuration={prefersReducedMotion ? 0 : 650}
                  className={donutMode === 'municipality' ? 'cursor-pointer' : ''}
                >
                  {donutSeries.items.map((item, idx) => (
                    <Cell
                      key={item.name}
                      fill={item.color}
                      fillOpacity={
                        activeDonutIdx === null || activeDonutIdx === idx ? 1 : 0.35
                      }
                      stroke="none"
                    />
                  ))}
                </Pie>
                <Tooltip content={<BeneficiariesTooltip />} />
              </PieChart>
            </ResponsiveContainer>

            {/* Live Dynamic Center Readout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-10">
              <AnimatePresence mode="wait">
                {hoveredDonutItem ? (
                  <motion.div
                    key={hoveredDonutItem.name}
                    initial={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.94 }}
                    transition={{ duration: 0.16, ease: MOTION_EASE }}
                    className="flex flex-col items-center"
                  >
                    <span className="text-lg font-bold font-mono text-[#1D4ED8] tabular-nums leading-tight">
                      {hoveredDonutItem.value.toLocaleString()}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-900 truncate max-w-[116px]">
                      {hoveredDonutItem.name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                      {donutSeries.total > 0
                        ? `${(Math.round((hoveredDonutItem.value / donutSeries.total) * 1000) / 10).toFixed(1)}%`
                        : '0%'}
                    </span>
                  </motion.div>
                ) : (
                  <motion.div
                    key="donut-total"
                    initial={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.94 }}
                    transition={{ duration: 0.16, ease: MOTION_EASE }}
                    className="flex flex-col items-center"
                  >
                    <span className="text-xl font-bold font-mono text-slate-950 tabular-nums leading-tight">
                      {donutSeries.total.toLocaleString()}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">
                      {donutSeries.centerLabel}
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Interactive Bidirectional Legend */}
          <div
            className={`pt-2.5 border-t border-slate-100 ${
              donutMode === 'municipality'
                ? 'grid grid-cols-2 gap-x-3 gap-y-1'
                : 'space-y-1.5'
            }`}
          >
            {donutSeries.items.map((item, idx) => {
              const pct =
                donutSeries.total > 0
                  ? Math.round((item.value / donutSeries.total) * 1000) / 10
                  : 0;
              const isHighlighted = activeDonutIdx === idx;
              return (
                <button
                  key={item.name}
                  type="button"
                  onMouseEnter={() => setActiveDonutIdx(idx)}
                  onMouseLeave={() => setActiveDonutIdx(null)}
                  onClick={() => {
                    if (donutMode === 'municipality') {
                      setShowZeroOnly(false);
                      setSelectedMunicipality((prev) => {
                        const next = prev === item.name ? 'all' : item.name;
                        if (next !== 'all') setShowAllInLgu(true);
                        return next;
                      });
                    }
                  }}
                  className={`flex items-center justify-between gap-2 text-xs px-1.5 py-1 rounded-md transition-colors text-left ${
                    donutMode === 'municipality' ? 'cursor-pointer' : 'cursor-default'
                  } ${
                    isHighlighted
                      ? 'bg-blue-50/80 text-[#1D4ED8]'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-medium min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0 text-[11px]">
                    {item.value.toLocaleString()}{' '}
                    <span className="text-slate-400 font-normal">({pct}%)</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Full-Width Section: Ranked Barangay Infographic Leaderboard */}
      <div className="rounded-lg border border-slate-300/90 bg-[#F8FAFC] shadow-xs overflow-hidden">
        <div className="bg-[#0F172A] text-[#F8FAFC] px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F8FAFC]">
              {showZeroOnly
                ? selectedMunicipality === 'all'
                  ? 'Unreached Barangays (0 Trained Recorded)'
                  : `${selectedMunicipality} — Unreached Barangays`
                : selectedMunicipality === 'all'
                  ? 'Top Barangays by Beneficiaries Trained'
                  : `${selectedMunicipality} — Barangay Leaderboard`}
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              {selectedMuniMeta
                ? `${selectedMuniMeta.totalBeneficiaries.toLocaleString()} trained across ${selectedMuniMeta.reachedCount} of ${selectedMuniMeta.barangayCount} barangays.`
                : 'Ranked barangay performance across Davao del Sur. Select an LGU to drill down.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {summary.barangaysZero > 0 && (
              <button
                type="button"
                onClick={() => setShowZeroOnly((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  showZeroOnly
                    ? 'bg-rose-600 text-[#F8FAFC] border-rose-500 hover:bg-rose-700'
                    : 'bg-[#1E293B] text-slate-200 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {!showZeroOnly && (
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                )}
                <span>
                  {showZeroOnly
                    ? 'Show Ranked Leaders'
                    : `${summary.barangaysZero} Unreached Barangays`}
                </span>
              </button>
            )}

            {selectedMunicipality !== 'all' && !showZeroOnly && (
              <button
                type="button"
                onClick={() => setShowAllInLgu((prev) => !prev)}
                className="px-2.5 py-1.5 rounded border border-slate-700 bg-[#1E293B] hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                {showAllInLgu ? 'Show Top 12' : 'Show All'}
              </button>
            )}

            <select
              aria-label="Filter barangay leaderboard by municipality"
              value={selectedMuniMeta?.municipality || 'all'}
              onChange={(e) => {
                setSelectedMunicipality(e.target.value);
                if (e.target.value !== 'all') setShowAllInLgu(true);
              }}
              className="pl-3 pr-8 py-1.5 rounded border border-slate-700 bg-[#1E293B] text-xs font-semibold text-[#F8FAFC] outline-none focus:border-sky-400 cursor-pointer"
            >
              <option value="all">All Davao del Sur (Top 12)</option>
              {dataset.byMunicipality.map((m) => (
                <option key={m.municipality} value={m.municipality}>
                  {m.municipality} ({m.totalBeneficiaries.toLocaleString()})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-4 sm:p-6">
        {!showZeroOnly && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pb-3 mb-3 border-b border-slate-200 text-[11px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#0F172A]" />
              <span>Leading</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#2563EB]" />
              <span>Active</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
              <span>Low</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-600" />
              <span>None (0)</span>
            </span>
          </div>
        )}

        {/* Ranked Infographic Bars */}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${selectedMunicipality}-${showZeroOnly}-${showAllInLgu}`}
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: MOTION_EASE }}
            className={
              showZeroOnly
                ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5'
                : 'space-y-2.5'
            }
          >
            {barangayRows.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 col-span-full">
                {showZeroOnly
                  ? `100% coverage! Every barangay in ${selectedMunicipality} has trained beneficiaries.`
                  : 'No barangay records found.'}
              </div>
            ) : showZeroOnly ? (
              barangayRows.map((row) => (
                <div
                  key={`${row.municipality}-${row.barangay}`}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded border border-rose-300/80 border-l-[3px] border-l-rose-600 bg-rose-50/45"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {row.barangay}
                    </div>
                    <div className="text-[11px] text-slate-600">{row.municipality}</div>
                  </div>
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 tabular-nums">
                    0
                  </span>
                </div>
              ))
            ) : (
              barangayRows.map((row, idx) => {
                const rank = idx + 1;
                const isNone = row.beneficiariesTrained <= 0;
                const isLow =
                  !isNone &&
                  (row.beneficiariesTrained <= 15 ||
                    row.beneficiariesTrained / maxBarangayCount < 0.2);
                const barPct = isNone
                  ? 0
                  : Math.max(3, Math.round((row.beneficiariesTrained / maxBarangayCount) * 100));
                const sharePct =
                  Math.round((row.beneficiariesTrained / leaderboardScopeTotal) * 1000) / 10;
                const isTopThree = rank <= 3 && !isNone;

                return (
                  <div
                    key={`${row.municipality}-${row.barangay}`}
                    className="grid grid-cols-[2rem_minmax(0,14rem)_1fr_auto] sm:grid-cols-[2.25rem_minmax(0,16rem)_1fr_5.5rem] items-center gap-2.5 sm:gap-4 py-1"
                  >
                    {/* Rank Badge */}
                    <span
                      className={`w-7 h-7 rounded font-mono text-[11px] font-bold inline-flex items-center justify-center tabular-nums shrink-0 ${
                        isNone
                          ? 'bg-rose-100 text-rose-800 border border-rose-300'
                          : isLow
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : rank === 1
                              ? 'bg-[#0F172A] text-[#F8FAFC]'
                              : isTopThree
                                ? 'bg-blue-50 text-[#1D4ED8] border border-blue-200'
                                : 'bg-[#E4EBF3] text-slate-700'
                      }`}
                    >
                      #{rank}
                    </span>

                    {/* Barangay Name + Inline LGU Tag */}
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                        {row.barangay}
                      </span>
                      {selectedMunicipality === 'all' && (
                        <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-[#E4EBF3] text-[10px] font-medium text-slate-700 shrink-0">
                          {row.municipality === 'Digos City' ? 'Digos' : row.municipality}
                        </span>
                      )}
                    </div>

                    {/* Animated Progress Bar */}
                    {isNone ? (
                      <div className="w-full h-3 bg-rose-100/80 rounded-sm overflow-hidden">
                        <div className="w-2 h-full bg-rose-600 rounded-sm" />
                      </div>
                    ) : (
                      <div
                        className={`w-full h-3 rounded-sm overflow-hidden ${
                          isLow ? 'bg-amber-100/80' : 'bg-[#E4EBF3]'
                        }`}
                      >
                        <motion.div
                          initial={prefersReducedMotion ? { width: `${barPct}%` } : { width: '0%' }}
                          animate={{ width: `${barPct}%` }}
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : {
                                  duration: 0.6,
                                  delay: Math.min(idx * 0.028, 0.35),
                                  ease: MOTION_EASE,
                                }
                          }
                          className={`h-full rounded-sm ${
                            isLow
                              ? 'bg-gradient-to-r from-amber-500 to-amber-600'
                              : rank === 1
                                ? 'bg-gradient-to-r from-[#0F172A] to-[#1D4ED8]'
                                : isTopThree
                                  ? 'bg-gradient-to-r from-[#1E3A8A] to-[#2563EB]'
                                  : 'bg-[#3B82F6]/85'
                          }`}
                        />
                      </div>
                    )}

                    {/* Exact Count & % Share */}
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <span
                        className={`text-xs sm:text-sm font-bold ${
                          isNone
                            ? 'text-rose-700'
                            : isLow
                              ? 'text-amber-800'
                              : 'text-slate-950'
                        }`}
                      >
                        {row.beneficiariesTrained.toLocaleString()}
                      </span>
                      <span className="hidden sm:inline text-[10px] text-slate-500 ml-1">
                        {sharePct}%
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </motion.div>
        </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
