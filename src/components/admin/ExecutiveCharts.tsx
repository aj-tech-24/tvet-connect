'use client';

import React, { useState, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  Sector,
  LabelList,
} from 'recharts';
import {
  AnimatedProgressBar,
  INFOGRAPHIC_PALETTE,
  MOTION_EASE,
  SpringSegmentedToggle,
} from '@/components/common/MotionPrimitives';

interface ExecutiveChartsProps {
  statsData: any;
}

type SectorMetricMode = 'programs' | 'centers' | 'practitioners' | 'all';

function CustomChartTooltip({ active, payload, label }: any) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-slate-900 text-white px-3 py-2 rounded-md shadow-lg text-xs border border-slate-700 max-w-xs">
        <p className="font-semibold text-slate-100 mb-1">{label || payload[0]?.name}</p>
        <div className="space-y-1">
          {payload.map((entry: any, index: number) => (
            <div key={`item-${index}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-300">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: entry.color || entry.fill }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {Number(entry.value || 0).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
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

function EmptyChartBox({ title, height = 'h-56' }: { title: string; height?: string }) {
  return (
    <div
      className={`${height} w-full flex items-center justify-center p-6 text-center border border-dashed border-slate-200 rounded-md bg-slate-50/50`}
    >
      <p className="text-xs font-medium text-slate-500">{title}</p>
    </div>
  );
}

export default function ExecutiveCharts({ statsData }: ExecutiveChartsProps) {
  const [sectorMetric, setSectorMetric] = useState<SectorMetricMode>('programs');
  const [donutView, setDonutView] = useState<'delivery' | 'status' | 'classification'>('delivery');
  const [activeDonutIndex, setActiveDonutIndex] = useState<number | null>(null);
  const [geoView, setGeoView] = useState<'district' | 'municipality'>('district');

  // Chart 1: Untruncated TVET Sector Distribution
  const sectorRows = useMemo(() => {
    if (!statsData?.sectorDistribution) return [];
    return statsData.sectorDistribution.slice(0, 8).map((s: any) => ({
      sector: s.sector as string,
      programs: parseInt(s.program_count || '0', 10),
      centers: parseInt(s.assessment_accreditation_count || '0', 10),
      practitioners: parseInt(s.practitioner_count || '0', 10),
    }));
  }, [statsData]);

  const sectorMaxima = useMemo(() => {
    let maxPrograms = 1;
    let maxCenters = 1;
    let maxPractitioners = 1;
    let sumPrograms = 0;
    let sumCenters = 0;
    let sumPractitioners = 0;

    for (const row of sectorRows) {
      if (row.programs > maxPrograms) maxPrograms = row.programs;
      if (row.centers > maxCenters) maxCenters = row.centers;
      if (row.practitioners > maxPractitioners) maxPractitioners = row.practitioners;
      sumPrograms += row.programs;
      sumCenters += row.centers;
      sumPractitioners += row.practitioners;
    }

    return {
      maxPrograms,
      maxCenters,
      maxPractitioners,
      sumPrograms,
      sumCenters,
      sumPractitioners,
    };
  }, [sectorRows]);

  const sortedSectorRows = useMemo(() => {
    const copy = [...sectorRows];
    if (sectorMetric === 'programs') {
      copy.sort((a, b) => b.programs - a.programs);
    } else if (sectorMetric === 'centers') {
      copy.sort((a, b) => b.centers - a.centers);
    } else if (sectorMetric === 'practitioners') {
      copy.sort((a, b) => b.practitioners - a.practitioners);
    } else {
      copy.sort(
        (a, b) =>
          b.programs + b.centers + b.practitioners -
          (a.programs + a.centers + a.practitioners)
      );
    }
    return copy;
  }, [sectorRows, sectorMetric]);

  // Chart 2: Registry Breakdown
  const donutData = useMemo(() => {
    if (!statsData) return { data: [], unitLabel: 'Records', total: 0 };

    if (donutView === 'delivery') {
      const pub = statsData.totals?.publicPrograms ?? 0;
      const priv = statsData.totals?.privatePrograms ?? 0;
      const total = pub + priv;
      return {
        unitLabel: 'Programs',
        total,
        data:
          total > 0
            ? [
                { name: 'Private TVIs', value: priv, color: '#0F172A' },
                { name: 'Public / State TVIs', value: pub, color: '#1D4ED8' },
              ]
            : [],
      };
    }

    if (donutView === 'status') {
      const wtr = statsData.totals?.wtrPrograms ?? 0;
      const rtp = statsData.totals?.rtpPrograms ?? 0;
      const total = wtr + rtp;
      return {
        unitLabel: 'Programs',
        total,
        data:
          total > 0
            ? [
                { name: 'WTR', value: wtr, color: '#1D4ED8' },
                { name: 'RTP', value: rtp, color: '#475569' },
              ]
            : [],
      };
    }

    const classList = statsData.classifications || [];
    const total = classList.reduce(
      (acc: number, curr: any) => acc + parseInt(curr.count || '0', 10),
      0
    );

    return {
      unitLabel: 'Institutions',
      total,
      data: classList.map((c: any, i: number) => ({
        name: c.classification,
        value: parseInt(c.count || '0', 10),
        color: INFOGRAPHIC_PALETTE[i % INFOGRAPHIC_PALETTE.length],
      })),
    };
  }, [statsData, donutView]);

  // Chart 3: Expiry Forecast
  const forecastData = useMemo(() => {
    if (!statsData?.expiryForecast || statsData.expiryForecast.length === 0) {
      return [];
    }
    return statsData.expiryForecast.map((f: any) => ({
      month: f.month_label,
      ac: parseInt(f.ac_count || '0', 10),
      practitioner: parseInt(f.practitioner_count || '0', 10),
      total: parseInt(f.total_count || '0', 10),
    }));
  }, [statsData]);

  // Chart 4: Geographic Distribution
  const geoData = useMemo(() => {
    if (geoView === 'district') {
      const districts = statsData?.districtDistribution || [];
      return districts.map((d: any) => ({
        name:
          d.district === 'Unassigned'
            ? 'Regional'
            : /district/i.test(String(d.district))
              ? String(d.district)
              : `District ${d.district}`,
        trainingCenters: parseInt(d.training_centers || '0', 10),
        assessmentCenters: parseInt(d.assessment_centers || '0', 10),
      }));
    }
    const munis = statsData?.municipalityDistribution || [];
    return munis.slice(0, 9).map((m: any) => ({
      name: m.municipality === 'Santa Cruz' ? 'Sta. Cruz' : m.municipality,
      trainingCenters: parseInt(m.training_centers || '0', 10),
      assessmentCenters: parseInt(m.assessment_centers || '0', 10),
    }));
  }, [statsData, geoView]);

  const activeDonutSlice =
    activeDonutIndex !== null && donutData.data[activeDonutIndex]
      ? donutData.data[activeDonutIndex]
      : null;

  return (
    <div className="space-y-4">
      {/* ROW 1: Sector Distribution (8 cols) + Registry Breakdown (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* LEFT (8 cols): Sector Distribution */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h2 className="font-display text-sm font-bold text-[#0F172A] tracking-tight">
              Sector Distribution
            </h2>

            <SpringSegmentedToggle<SectorMetricMode>
              layoutId="admin-sector-metric-toggle"
              ariaLabel="Sector metric view"
              value={sectorMetric}
              onChange={setSectorMetric}
              options={[
                { id: 'programs', label: 'Programs' },
                { id: 'centers', label: 'Centers' },
                { id: 'practitioners', label: 'Practitioners' },
                { id: 'all', label: 'All' },
              ]}
            />
          </div>

          {sectorMetric === 'all' && (
            <div className="flex flex-wrap items-center gap-4 py-2 text-xs text-slate-600 border-b border-slate-100">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0F172A] inline-block" />
                <span>Programs</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#1D4ED8] inline-block" />
                <span>Centers</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#64748B] inline-block" />
                <span>Practitioners</span>
              </span>
            </div>
          )}

          {sortedSectorRows.length === 0 ? (
            <div className="pt-4">
              <EmptyChartBox title="No sector data" />
            </div>
          ) : (
            <div className="divide-y divide-slate-100 pt-1">
              {sortedSectorRows.map((row, idx) => {
                if (sectorMetric === 'all') {
                  const progPct =
                    row.programs > 0
                      ? Math.max(3, Math.round((row.programs / sectorMaxima.maxPrograms) * 100))
                      : 0;
                  const ctrPct =
                    row.centers > 0
                      ? Math.max(3, Math.round((row.centers / sectorMaxima.maxCenters) * 100))
                      : 0;
                  const pracPct =
                    row.practitioners > 0
                      ? Math.max(
                          3,
                          Math.round((row.practitioners / sectorMaxima.maxPractitioners) * 100)
                        )
                      : 0;

                  return (
                    <div key={row.sector} className="py-2.5 space-y-1.5">
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-xs font-medium text-slate-900 leading-snug">
                          {row.sector}
                        </span>
                        <div className="flex items-center gap-3 text-xs font-mono tabular-nums shrink-0">
                          <span className="text-[#0F172A]">
                            <span className="inline-block w-1.5 h-1.5 rounded-xs bg-[#0F172A] mr-1 align-middle" />
                            {row.programs.toLocaleString()}
                          </span>
                          <span className="text-[#1D4ED8]">
                            <span className="inline-block w-1.5 h-1.5 rounded-xs bg-[#1D4ED8] mr-1 align-middle" />
                            {row.centers.toLocaleString()}
                          </span>
                          <span className="text-slate-600">
                            <span className="inline-block w-1.5 h-1.5 rounded-xs bg-[#64748B] mr-1 align-middle" />
                            {row.practitioners.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <AnimatedProgressBar
                          percent={progPct}
                          fillClass="bg-[#0F172A]"
                          heightClass="h-1.5"
                          delay={idx * 0.03}
                        />
                        <AnimatedProgressBar
                          percent={ctrPct}
                          fillClass="bg-[#1D4ED8]"
                          heightClass="h-1.5"
                          delay={idx * 0.03 + 0.04}
                        />
                        <AnimatedProgressBar
                          percent={pracPct}
                          fillClass="bg-[#64748B]"
                          heightClass="h-1.5"
                          delay={idx * 0.03 + 0.08}
                        />
                      </div>
                    </div>
                  );
                }

                const val =
                  sectorMetric === 'programs'
                    ? row.programs
                    : sectorMetric === 'centers'
                      ? row.centers
                      : row.practitioners;
                const maxVal =
                  sectorMetric === 'programs'
                    ? sectorMaxima.maxPrograms
                    : sectorMetric === 'centers'
                      ? sectorMaxima.maxCenters
                      : sectorMaxima.maxPractitioners;
                const sumVal =
                  sectorMetric === 'programs'
                    ? sectorMaxima.sumPrograms
                    : sectorMetric === 'centers'
                      ? sectorMaxima.sumCenters
                      : sectorMaxima.sumPractitioners;
                const barFillClass =
                  sectorMetric === 'programs'
                    ? idx < 3
                      ? 'bg-[#1D4ED8]'
                      : 'bg-[#0F172A]'
                    : sectorMetric === 'centers'
                      ? 'bg-[#1D4ED8]'
                      : 'bg-[#334155]';
                const widthPct = val > 0 ? Math.max(2, Math.round((val / maxVal) * 100)) : 0;
                const sharePct = sumVal > 0 ? ((val / sumVal) * 100).toFixed(1) : '0.0';

                return (
                  <div key={row.sector} className="py-2.5 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="text-xs font-medium text-slate-900 leading-snug inline-flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex items-center justify-center w-4 h-4 rounded text-[10px] font-mono font-bold shrink-0 ${
                            idx < 3
                              ? 'bg-[#1D4ED8] text-white'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="truncate">{row.sector}</span>
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-700 shrink-0">
                        <strong className="font-semibold text-[#0F172A]">
                          {val.toLocaleString()}
                        </strong>
                        <span className="text-slate-400 ml-1.5">({sharePct}%)</span>
                      </span>
                    </div>
                    <AnimatedProgressBar
                      percent={widthPct}
                      fillClass={barFillClass}
                      heightClass="h-2"
                      delay={idx * 0.035}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT (4 cols): Registry Breakdown */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h2 className="font-display text-sm font-bold text-[#0F172A] tracking-tight">
                Registry Breakdown
              </h2>

              <SpringSegmentedToggle<'delivery' | 'status' | 'classification'>
                layoutId="admin-donut-view-toggle"
                ariaLabel="Registry breakdown angle"
                value={donutView}
                onChange={(val) => {
                  setDonutView(val);
                  setActiveDonutIndex(null);
                }}
                options={[
                  { id: 'delivery', label: 'Delivery' },
                  { id: 'status', label: 'Status' },
                  { id: 'classification', label: 'Types' },
                ]}
              />
            </div>

            {donutData.data.length === 0 ? (
              <div className="pt-4">
                <EmptyChartBox title="No breakdown data" />
              </div>
            ) : (
              <div className="pt-3 space-y-4">
                <div className="relative h-44 w-full flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip content={<CustomChartTooltip />} />
                      <Pie
                        activeIndex={activeDonutIndex ?? undefined}
                        activeShape={renderActiveDonutShape}
                        data={donutData.data}
                        innerRadius={52}
                        outerRadius={72}
                        paddingAngle={2}
                        dataKey="value"
                        onMouseEnter={(_, index) => setActiveDonutIndex(index)}
                        onMouseLeave={() => setActiveDonutIndex(null)}
                        animationDuration={500}
                      >
                        {donutData.data.map((entry: any, index: number) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={entry.color}
                            opacity={
                              activeDonutIndex === null || activeDonutIndex === index ? 1 : 0.45
                            }
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>

                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
                    <AnimatePresence mode="wait">
                      {activeDonutSlice ? (
                        <motion.div
                          key={`slice-${activeDonutSlice.name}`}
                          initial={{ opacity: 0, scale: 0.92 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.92 }}
                          transition={{ duration: 0.14, ease: MOTION_EASE }}
                          className="flex flex-col items-center"
                        >
                          <span className="text-lg font-bold text-[#1D4ED8] font-mono tabular-nums leading-none">
                            {activeDonutSlice.value.toLocaleString()}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-600 mt-1 max-w-[96px] truncate">
                            {activeDonutSlice.name}
                          </span>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="slice-total"
                          initial={{ opacity: 0, scale: 0.92 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.92 }}
                          transition={{ duration: 0.14, ease: MOTION_EASE }}
                          className="flex flex-col items-center"
                        >
                          <span className="text-xl font-bold text-[#0F172A] font-mono tabular-nums leading-none">
                            {donutData.total.toLocaleString()}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 mt-1">
                            {donutData.unitLabel}
                          </span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">
                          Category
                        </th>
                        <th scope="col" className="px-3 py-2 font-medium text-right">
                          Count
                        </th>
                        <th scope="col" className="px-3 py-2 font-medium text-right">
                          Share
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {donutData.data.map((entry: any, idx: number) => {
                        const pct =
                          donutData.total > 0
                            ? ((entry.value / donutData.total) * 100).toFixed(1)
                            : '0.0';
                        const isRowHighlighted = activeDonutIndex === idx;
                        return (
                          <tr
                            key={`${entry.name}-${idx}`}
                            onMouseEnter={() => setActiveDonutIndex(idx)}
                            onMouseLeave={() => setActiveDonutIndex(null)}
                            className={`transition-colors cursor-default ${
                              isRowHighlighted ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'
                            }`}
                          >
                            <td className="px-3 py-2 text-slate-800 font-medium">
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                                  style={{ backgroundColor: entry.color }}
                                />
                                <span className="truncate max-w-[160px]" title={entry.name}>
                                  {entry.name}
                                </span>
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {entry.value.toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-500 tabular-nums">
                              {pct}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* ROW 2: Expiry Forecast (7 cols) + Geographic Distribution (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
            <h2 className="font-display text-sm font-bold text-[#0F172A] tracking-tight">
              Expiry Forecast (12M)
            </h2>
          </div>

          {forecastData.length === 0 || forecastData.every((f: any) => f.total === 0) ? (
            <EmptyChartBox title="No upcoming expirations in next 12 months" />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={forecastData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="colorAcClean" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.24} />
                      <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.01} />
                    </linearGradient>
                    <linearGradient id="colorPracClean" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#334155" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#334155" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} iconType="square" />
                  <Area
                    type="monotone"
                    dataKey="ac"
                    name="Assessment Centers"
                    stroke="#1D4ED8"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorAcClean)"
                  />
                  <Area
                    type="monotone"
                    dataKey="practitioner"
                    name="Practitioners"
                    stroke="#334155"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorPracClean)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
            <h2 className="font-display text-sm font-bold text-[#0F172A] tracking-tight">
              Geographic Distribution
            </h2>

            <SpringSegmentedToggle<'district' | 'municipality'>
              layoutId="admin-geo-view-toggle"
              ariaLabel="Geographic grouping"
              value={geoView}
              onChange={setGeoView}
              options={[
                { id: 'district', label: 'Districts' },
                { id: 'municipality', label: 'Municipalities' },
              ]}
            />
          </div>

          {geoData.length === 0 ||
          geoData.every(
            (g: any) => g.trainingCenters === 0 && g.assessmentCenters === 0
          ) ? (
            <EmptyChartBox title="No geographic data" />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={geoData}
                  margin={{ top: 18, right: 8, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: '#334155', fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    angle={geoView === 'municipality' ? -25 : 0}
                    textAnchor={geoView === 'municipality' ? 'end' : 'middle'}
                    height={geoView === 'municipality' ? 46 : 28}
                  />
                  <YAxis hide />
                  <Tooltip content={<CustomChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '4px' }} iconType="square" />
                  <Bar
                    dataKey="trainingCenters"
                    name="Training Centers"
                    fill="#0F172A"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={32}
                  >
                    <LabelList
                      dataKey="trainingCenters"
                      position="top"
                      formatter={(v: number) => (v > 0 ? v : '')}
                      style={{ fontSize: 10, fill: '#0F172A', fontWeight: 700 }}
                    />
                  </Bar>
                  <Bar
                    dataKey="assessmentCenters"
                    name="Assessment Centers"
                    fill="#1D4ED8"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={32}
                  >
                    <LabelList
                      dataKey="assessmentCenters"
                      position="top"
                      formatter={(v: number) => (v > 0 ? v : '')}
                      style={{ fontSize: 10, fill: '#1D4ED8', fontWeight: 700 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
