'use client';

import React, { useState, useMemo } from 'react';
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
} from 'recharts';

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
                { name: 'RTP', value: rtp, color: '#0D9488' },
              ]
            : [],
      };
    }

    const classList = statsData.classifications || [];
    const palette = ['#0F172A', '#1D4ED8', '#0284C7', '#0D9488', '#475569', '#64748B'];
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
        color: palette[i % palette.length],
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

  return (
    <div className="space-y-4">
      {/* ROW 1: Sector Distribution (8 cols) + Registry Breakdown (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* LEFT (8 cols): Sector Distribution */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Sector Distribution</h2>

            <div
              role="tablist"
              aria-label="Sector metric view"
              className="inline-flex items-center bg-slate-100 p-0.5 rounded-md border border-slate-200 shrink-0"
            >
              {(
                [
                  { id: 'programs', label: 'Programs' },
                  { id: 'centers', label: 'Centers' },
                  { id: 'practitioners', label: 'Practitioners' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((tab) => {
                const active = sectorMetric === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSectorMetric(tab.id)}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      active
                        ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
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
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0D9488] inline-block" />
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
              {sortedSectorRows.map((row) => {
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
                          <span className="text-slate-900">
                            <span className="inline-block w-1.5 h-1.5 rounded-xs bg-[#0F172A] mr-1 align-middle" />
                            {row.programs.toLocaleString()}
                          </span>
                          <span className="text-blue-700">
                            <span className="inline-block w-1.5 h-1.5 rounded-xs bg-[#1D4ED8] mr-1 align-middle" />
                            {row.centers.toLocaleString()}
                          </span>
                          <span className="text-teal-700">
                            <span className="inline-block w-1.5 h-1.5 rounded-xs bg-[#0D9488] mr-1 align-middle" />
                            {row.practitioners.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div className="h-1.5 bg-slate-100 rounded-xs overflow-hidden">
                          <div
                            className="h-full bg-[#0F172A] rounded-xs transition-all duration-300"
                            style={{ width: `${progPct}%` }}
                          />
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-xs overflow-hidden">
                          <div
                            className="h-full bg-[#1D4ED8] rounded-xs transition-all duration-300"
                            style={{ width: `${ctrPct}%` }}
                          />
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-xs overflow-hidden">
                          <div
                            className="h-full bg-[#0D9488] rounded-xs transition-all duration-300"
                            style={{ width: `${pracPct}%` }}
                          />
                        </div>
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
                const barColor =
                  sectorMetric === 'programs'
                    ? '#0F172A'
                    : sectorMetric === 'centers'
                      ? '#1D4ED8'
                      : '#0D9488';
                const widthPct = val > 0 ? Math.max(2, Math.round((val / maxVal) * 100)) : 0;
                const sharePct = sumVal > 0 ? ((val / sumVal) * 100).toFixed(1) : '0.0';

                return (
                  <div key={row.sector} className="py-2.5 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="text-xs font-medium text-slate-900 leading-snug">
                        {row.sector}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-700 shrink-0">
                        <strong className="font-semibold text-slate-900">
                          {val.toLocaleString()}
                        </strong>
                        <span className="text-slate-400 ml-1.5">({sharePct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-xs overflow-hidden">
                      <div
                        className="h-full rounded-xs transition-all duration-300"
                        style={{ width: `${widthPct}%`, backgroundColor: barColor }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT (4 cols): Registry Breakdown */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900">Registry Breakdown</h2>

              <div
                role="tablist"
                aria-label="Registry breakdown angle"
                className="inline-flex items-center bg-slate-100 p-0.5 rounded-md border border-slate-200 shrink-0"
              >
                {(
                  [
                    { id: 'delivery', label: 'Delivery' },
                    { id: 'status', label: 'Status' },
                    { id: 'classification', label: 'Types' },
                  ] as const
                ).map((view) => {
                  const isActive = donutView === view.id;
                  return (
                    <button
                      key={view.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setDonutView(view.id)}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        isActive
                          ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {view.label}
                    </button>
                  );
                })}
              </div>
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
                        animationDuration={400}
                      >
                        {donutData.data.map((entry: any, index: number) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>

                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-xl font-bold text-slate-900 font-mono tabular-nums leading-none">
                      {donutData.total.toLocaleString()}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 mt-1">
                      {donutData.unitLabel}
                    </span>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-md overflow-hidden">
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
                        return (
                          <tr key={`${entry.name}-${idx}`} className="hover:bg-slate-50/70">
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
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Expiry Forecast (12M)</h2>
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
                      <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorPracClean" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0D9488" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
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
                    stroke="#0D9488"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorPracClean)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Geographic Distribution</h2>

            <div
              role="tablist"
              aria-label="Geographic grouping"
              className="inline-flex items-center bg-slate-100 p-0.5 rounded-md border border-slate-200 shrink-0"
            >
              {(
                [
                  { id: 'district', label: 'Districts' },
                  { id: 'municipality', label: 'Municipalities' },
                ] as const
              ).map((view) => {
                const isActive = geoView === view.id;
                return (
                  <button
                    key={view.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setGeoView(view.id)}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isActive
                        ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {view.label}
                  </button>
                );
              })}
            </div>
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
                  margin={{ top: 8, right: 8, left: -16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: '#334155', fontWeight: 500 }}
                    interval={0}
                    angle={geoView === 'municipality' ? -25 : 0}
                    textAnchor={geoView === 'municipality' ? 'end' : 'middle'}
                    height={geoView === 'municipality' ? 46 : 28}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip content={<CustomChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '4px' }} iconType="square" />
                  <Bar
                    dataKey="trainingCenters"
                    name="Training Centers"
                    fill="#0F172A"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="assessmentCenters"
                    name="Assessment Centers"
                    fill="#1D4ED8"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
