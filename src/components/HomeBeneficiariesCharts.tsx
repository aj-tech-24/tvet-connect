'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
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
} from 'recharts';
import MaterialIcon from '@/components/MaterialIcon';
import type { BeneficiariesDatasetResponse } from '@/lib/beneficiaries-utils';

type DonutMode = 'coverage' | 'municipality';

const LGU_DONUT_PALETTE = [
  '#1D4ED8',
  '#0F172A',
  '#0284C7',
  '#0D9488',
  '#2563EB',
  '#0369A1',
  '#0F766E',
  '#475569',
  '#3B82F6',
  '#64748B',
];

function BeneficiariesTooltip({ active, payload, label }: any) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  return (
    <div className="bg-slate-900 text-white px-3 py-2.5 rounded-lg shadow-xl text-xs border border-slate-700 max-w-xs">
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
            <span className="font-mono font-semibold text-emerald-300 tabular-nums">
              {item.reachedCount} / {item.barangayCount}
            </span>
          </div>
        )}
        {item?.topBarangay && (
          <div className="flex items-center justify-between gap-4 text-[11px] text-slate-300">
            <span>Top Barangay</span>
            <span className="font-medium text-blue-300 truncate max-w-[140px]">
              {item.topBarangay} ({Number(item.topBarangayCount || 0).toLocaleString()})
            </span>
          </div>
        )}
        {item?.municipality && item?.barangay && (
          <div className="pt-1 mt-1 border-t border-slate-700/80 text-[11px] text-slate-400">
            {item.municipality}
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
        innerRadius={innerRadius - 1}
        outerRadius={outerRadius + 4}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
      />
    </g>
  );
};

export default function HomeBeneficiariesCharts() {
  const [selectedMunicipality, setSelectedMunicipality] = useState<string>('all');
  const [donutMode, setDonutMode] = useState<DonutMode>('municipality');
  const [activeDonutIdx, setActiveDonutIdx] = useState<number | null>(null);
  const [showAllInLgu, setShowAllInLgu] = useState<boolean>(false);

  const { data: dataset, isLoading, isError } = useQuery<BeneficiariesDatasetResponse>({
    queryKey: ['pub-beneficiaries'],
    queryFn: async () => {
      const res = await fetch('/api/beneficiaries');
      const json = await res.json();
      if (!json.success) {
        throw new Error(json.error || 'Failed to load beneficiaries analytics');
      }
      return json.data as BeneficiariesDatasetResponse;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const municipalityBars = useMemo(() => {
    return dataset?.byMunicipality || [];
  }, [dataset]);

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
            color: LGU_DONUT_PALETTE[idx % LGU_DONUT_PALETTE.length],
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
        { name: '0 Beneficiaries Recorded', value: unreached, color: '#CBD5E1' },
      ].filter((i) => i.value > 0),
    };
  }, [dataset, donutMode]);

  const barangayChartData = useMemo(() => {
    if (!dataset?.barangays) return [];
    let filtered = dataset.barangays;
    if (selectedMunicipality !== 'all') {
      filtered = filtered.filter((b) => b.municipality === selectedMunicipality);
    }

    const sorted = [...filtered].sort(
      (a, b) => b.beneficiariesTrained - a.beneficiariesTrained
    );
    const limit =
      selectedMunicipality !== 'all' && showAllInLgu ? sorted.length : 12;

    return sorted.slice(0, limit).map((b) => ({
      ...b,
      label:
        selectedMunicipality === 'all'
          ? `${b.barangay} (${b.municipality === 'Digos City' ? 'Digos' : b.municipality})`
          : b.barangay,
    }));
  }, [dataset, selectedMunicipality, showAllInLgu]);

  const barangayChartHeight = Math.max(300, barangayChartData.length * 28 + 36);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-slate-200 bg-slate-50 animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 h-80 rounded-xl border border-slate-200 bg-slate-50 animate-pulse" />
          <div className="lg:col-span-5 h-80 rounded-xl border border-slate-200 bg-slate-50 animate-pulse" />
        </div>
      </div>
    );
  }

  if (isError || !dataset || dataset.summary.totalBarangays === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
        <MaterialIcon name="analytics" className="w-7 h-7 text-slate-400 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-700">
          Beneficiaries analytics dataset is not populated yet.
        </p>
        <p className="text-xs text-slate-500 mt-1">
          An administrator can upload the Consolidated Excel workbook from the Admin Importer to publish these charts.
        </p>
      </div>
    );
  }

  const { summary } = dataset;

  return (
    <div className="space-y-6">
      {/* Section Heading */}
      <div>
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8] mb-1">
          <MaterialIcon name="bar_chart" className="w-4 h-4" />
          <span>Provincial Training Reach</span>
        </div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          Beneficiaries Trained Across Davao del Sur
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Consolidated barangay-level beneficiary distribution across Digos City and all 9 municipalities.
        </p>
      </div>

      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span>Total Beneficiaries</span>
            <MaterialIcon name="school" className="w-4 h-4 text-[#1D4ED8]" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono text-slate-950 tabular-nums">
            {summary.totalBeneficiaries.toLocaleString()}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Trained across province</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span>Barangays Reached</span>
            <MaterialIcon name="verified" className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold font-mono text-slate-950 tabular-nums">
              {summary.barangaysReached.toLocaleString()}
            </span>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              / {summary.totalBarangays.toLocaleString()}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-emerald-700 font-medium tabular-nums">
            {summary.coveragePercent}% barangay coverage
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span>LGUs Covered</span>
            <MaterialIcon name="location_on" className="w-4 h-4 text-[#1D4ED8]" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono text-slate-950 tabular-nums">
            {summary.lguCount}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">1 City &middot; 9 Municipalities</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span>Leading LGU</span>
            <MaterialIcon name="analytics" className="w-4 h-4 text-[#D71313]" />
          </div>
          <div className="mt-2 text-lg sm:text-xl font-bold text-slate-950 truncate">
            {summary.topMunicipality || '—'}
          </div>
          <p className="mt-1 text-[11px] font-mono text-slate-600 tabular-nums">
            {summary.topMunicipalityCount.toLocaleString()} beneficiaries trained
          </p>
        </div>
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Chart 1: Municipality / City Bar Chart */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Beneficiaries by Municipality / City
              </h3>
              <p className="text-xs text-slate-500">
                Click any LGU bar to inspect its barangay breakdown below.
              </p>
            </div>
            {selectedMunicipality !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedMunicipality('all')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-50 text-[#1D4ED8] border border-blue-200 hover:bg-blue-100 cursor-pointer"
              >
                <span>Filtered: {selectedMunicipality}</span>
                <MaterialIcon name="close" className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="w-full h-72 sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={municipalityBars}
                margin={{ top: 24, right: 12, left: -4, bottom: 24 }}
                onClick={(state: any) => {
                  const clicked = state?.activeLabel;
                  if (clicked) {
                    setSelectedMunicipality((prev) => {
                      const next = prev === clicked ? 'all' : clicked;
                      if (next !== 'all') setShowAllInLgu(true);
                      return next;
                    });
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="municipality"
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                  interval={0}
                  angle={-25}
                  textAnchor="end"
                  height={52}
                />
                <YAxis
                  domain={[0, (dataMax: number) => Math.max(10, Math.ceil(dataMax * 1.14))]}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => Number(v).toLocaleString()}
                />
                <Tooltip content={<BeneficiariesTooltip />} cursor={{ fill: 'rgba(29, 78, 216, 0.06)' }} />
                <Bar
                  dataKey="totalBeneficiaries"
                  name="Beneficiaries Trained"
                  radius={[6, 6, 0, 0]}
                  className="cursor-pointer"
                >
                  <LabelList
                    dataKey="totalBeneficiaries"
                    position="top"
                    offset={6}
                    formatter={(value: any) => Number(value || 0).toLocaleString()}
                    style={{
                      fill: '#0F172A',
                      fontSize: 11,
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  />
                  {municipalityBars.map((entry) => {
                    const isSelected =
                      selectedMunicipality === 'all' ||
                      selectedMunicipality === entry.municipality;
                    return (
                      <Cell
                        key={entry.municipality}
                        fill={
                          selectedMunicipality === entry.municipality
                            ? '#0F172A'
                            : isSelected
                              ? '#1D4ED8'
                              : '#CBD5E1'
                        }
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Municipality / City Share & Barangay Reach Donut */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {donutMode === 'coverage'
                  ? 'Barangay Reach Coverage'
                  : 'Municipality / City Share'}
              </h3>
              <p className="text-xs text-slate-500">
                {donutMode === 'coverage'
                  ? 'Barangays with vs. without trained beneficiaries'
                  : 'Share of trained beneficiaries per LGU'}
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setDonutMode('municipality');
                  setActiveDonutIdx(null);
                }}
                className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  donutMode === 'municipality'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                By LGU
              </button>
              <button
                type="button"
                onClick={() => {
                  setDonutMode('coverage');
                  setActiveDonutIdx(null);
                }}
                className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  donutMode === 'coverage'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Coverage
              </button>
            </div>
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
                  innerRadius={58}
                  outerRadius={84}
                  paddingAngle={2}
                  activeIndex={activeDonutIdx ?? undefined}
                  activeShape={renderActiveDonutShape}
                  onMouseEnter={(_, idx) => setActiveDonutIdx(idx)}
                  onMouseLeave={() => setActiveDonutIdx(null)}
                >
                  {donutSeries.items.map((item) => (
                    <Cell key={item.name} fill={item.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip content={<BeneficiariesTooltip />} />
              </PieChart>
            </ResponsiveContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xl font-bold font-mono text-slate-900 tabular-nums">
                {donutSeries.total.toLocaleString()}
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                {donutSeries.centerLabel}
              </span>
            </div>
          </div>

          <div
            className={`pt-2 border-t border-slate-100 ${
              donutMode === 'municipality'
                ? 'grid grid-cols-2 gap-x-4 gap-y-1.5'
                : 'space-y-2'
            }`}
          >
            {donutSeries.items.map((item) => {
              const pct =
                donutSeries.total > 0
                  ? Math.round((item.value / donutSeries.total) * 1000) / 10
                  : 0;
              return (
                <div
                  key={item.name}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="flex items-center gap-1.5 text-slate-700 font-medium min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                    {item.value.toLocaleString()}{' '}
                    <span className="text-slate-400 font-normal">({pct}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Full-Width Chart: Barangay Breakdown & LGU Drill-Down */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {selectedMunicipality === 'all'
                ? 'Top Barangays by Beneficiaries Trained'
                : `${selectedMunicipality} — Barangay Breakdown`}
            </h3>
            <p className="text-xs text-slate-500">
              {selectedMunicipality === 'all'
                ? 'Showing top 12 barangays across the selected scope. Choose a municipality to drill down.'
                : `Showing ${barangayChartData.length} barangays in ${selectedMunicipality}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedMunicipality !== 'all' && (
              <button
                type="button"
                onClick={() => setShowAllInLgu((prev) => !prev)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {showAllInLgu ? 'Show Top 12' : 'Show All Barangays'}
              </button>
            )}

            <div className="relative">
              <select
                aria-label="Filter barangay chart by municipality"
                value={selectedMunicipality}
                onChange={(e) => {
                  setSelectedMunicipality(e.target.value);
                  if (e.target.value !== 'all') setShowAllInLgu(true);
                }}
                className="pl-3 pr-8 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#1D4ED8] cursor-pointer"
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
        </div>

        <div className="w-full" style={{ height: `${barangayChartHeight}px` }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={barangayChartData}
              layout="vertical"
              margin={{ top: 4, right: 56, left: 12, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
              <XAxis
                type="number"
                domain={[0, (dataMax: number) => Math.max(10, Math.ceil(dataMax * 1.12))]}
                tick={{ fill: '#64748B', fontSize: 11 }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
                tickFormatter={(v) => Number(v).toLocaleString()}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={170}
                tick={{ fill: '#334155', fontSize: 11, fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={<BeneficiariesTooltip />}
                cursor={{ fill: 'rgba(29, 78, 216, 0.06)' }}
              />
              <Bar
                dataKey="beneficiariesTrained"
                name="Beneficiaries Trained"
                fill="#1D4ED8"
                radius={[0, 6, 6, 0]}
                barSize={18}
              >
                <LabelList
                  dataKey="beneficiariesTrained"
                  position="right"
                  offset={8}
                  formatter={(value: any) => Number(value || 0).toLocaleString()}
                  style={{
                    fill: '#0F172A',
                    fontSize: 11,
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
