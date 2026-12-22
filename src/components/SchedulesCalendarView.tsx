'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import MaterialIcon from '@/components/MaterialIcon';
import CenteredModal from '@/components/common/CenteredModal';
import type { PublicAssessmentSchedule } from '@/lib/types';

interface SchedulesCalendarViewProps {
  schedules: PublicAssessmentSchedule[];
  onOpenCenterDrawer: (institutionId: string, centerName?: string) => void;
  onClearFilters: () => void;
  hasActiveFilters: boolean;
}

interface DayCenterGroup {
  key: string;
  institution_id: string;
  assessment_center: string;
  municipality: string;
  center_address: string;
  schedules: PublicAssessmentSchedule[];
  totalBatches: number;
  totalPax: number;
}

interface DayScheduleSummary {
  iso: string;
  totalBatches: number;
  totalPax: number;
  centers: DayCenterGroup[];
}

interface ScheduledMonthMeta {
  year: number;
  month: number; // 0-indexed
  key: string; // YYYY-MM
  label: string;
  dayCount: number;
  batchCount: number;
  firstDate: string;
}

interface CalendarCell {
  iso: string;
  year: number;
  month: number; // 0-indexed
  day: number;
  inCurrentMonth: boolean;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toLocalIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function formatIsoParts(year: number, monthZeroBased: number, day: number): string {
  return `${year}-${pad2(monthZeroBased + 1)}-${pad2(day)}`;
}

function parseIsoDateParts(
  iso: string
): { year: number; month: number; day: number } | null {
  if (!iso || typeof iso !== 'string') return null;
  const parts = iso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3) return null;
  const [year, month, day] = parts;
  if (!year || !month || !day || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return { year, month: month - 1, day };
}

function normalizeCenterKey(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function formatMonthTitle(year: number, monthZeroBased: number): string {
  return new Date(Date.UTC(year, monthZeroBased, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatMonthShortLabel(year: number, monthZeroBased: number): string {
  return new Date(Date.UTC(year, monthZeroBased, 1)).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatFullSelectedDate(iso: string): string {
  const parsed = parseIsoDateParts(iso);
  if (!parsed) return iso;
  return new Date(
    Date.UTC(parsed.year, parsed.month, parsed.day)
  ).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getUrgencyBadge(iso: string, todayIso: string): string | null {
  const a = parseIsoDateParts(iso);
  const b = parseIsoDateParts(todayIso);
  if (!a || !b) return null;
  const diffDays = Math.round(
    (Date.UTC(a.year, a.month, a.day) - Date.UTC(b.year, b.month, b.day)) /
      (1000 * 60 * 60 * 24)
  );
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays > 1 && diffDays <= 7) return `In ${diffDays}d`;
  return null;
}

function buildCalendarGrid(year: number, monthZeroBased: number): CalendarCell[] {
  const firstDayWeekday = new Date(Date.UTC(year, monthZeroBased, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthZeroBased + 1, 0)).getUTCDate();
  const daysInPrevMonth = new Date(Date.UTC(year, monthZeroBased, 0)).getUTCDate();

  const totalCells = firstDayWeekday + daysInMonth > 35 ? 42 : 35;
  const cells: CalendarCell[] = [];

  const prevYear = monthZeroBased === 0 ? year - 1 : year;
  const prevMonth = monthZeroBased === 0 ? 11 : monthZeroBased - 1;
  for (let i = firstDayWeekday - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    cells.push({
      iso: formatIsoParts(prevYear, prevMonth, day),
      year: prevYear,
      month: prevMonth,
      day,
      inCurrentMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      iso: formatIsoParts(year, monthZeroBased, day),
      year,
      month: monthZeroBased,
      day,
      inCurrentMonth: true,
    });
  }

  const nextYear = monthZeroBased === 11 ? year + 1 : year;
  const nextMonth = monthZeroBased === 11 ? 0 : monthZeroBased + 1;
  let nextDay = 1;
  while (cells.length < totalCells) {
    cells.push({
      iso: formatIsoParts(nextYear, nextMonth, nextDay),
      year: nextYear,
      month: nextMonth,
      day: nextDay,
      inCurrentMonth: false,
    });
    nextDay += 1;
  }

  return cells;
}

export default function SchedulesCalendarView({
  schedules,
  onOpenCenterDrawer,
  onClearFilters,
  hasActiveFilters,
}: SchedulesCalendarViewProps) {
  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);

  const schedulesByDate = useMemo(() => {
    const dateMap = new Map<string, Map<string, DayCenterGroup>>();

    for (const item of schedules) {
      const iso = item.assessment_date?.slice(0, 10);
      if (!iso) continue;

      let centerMap = dateMap.get(iso);
      if (!centerMap) {
        centerMap = new Map<string, DayCenterGroup>();
        dateMap.set(iso, centerMap);
      }

      const centerKey = normalizeCenterKey(item.assessment_center) || item.institution_id;
      let centerGroup = centerMap.get(centerKey);
      if (!centerGroup) {
        centerGroup = {
          key: centerKey,
          institution_id: item.institution_id,
          assessment_center: item.assessment_center,
          municipality: item.municipality,
          center_address: item.center_address,
          schedules: [],
          totalBatches: 0,
          totalPax: 0,
        };
        centerMap.set(centerKey, centerGroup);
      }

      centerGroup.schedules.push(item);
      centerGroup.totalBatches += 1;
      centerGroup.totalPax += item.candidate_count || 0;
    }

    const result = new Map<string, DayScheduleSummary>();
    for (const [iso, centerMap] of Array.from(dateMap.entries())) {
      const centers = Array.from(centerMap.values())
        .map((c) => {
          c.schedules.sort(
            (a, b) =>
              a.qualification_title.localeCompare(b.qualification_title) ||
              a.assessor_name.localeCompare(b.assessor_name) ||
              a.id.localeCompare(b.id)
          );
          return c;
        })
        .sort((a, b) => a.assessment_center.localeCompare(b.assessment_center));

      const totalBatches = centers.reduce((sum, c) => sum + c.totalBatches, 0);
      const totalPax = centers.reduce((sum, c) => sum + c.totalPax, 0);

      result.set(iso, {
        iso,
        totalBatches,
        totalPax,
        centers,
      });
    }

    return result;
  }, [schedules]);

  const sortedScheduledDates = useMemo(
    () => Array.from(schedulesByDate.keys()).sort(),
    [schedulesByDate]
  );

  const defaultFocusDate = useMemo(() => {
    const upcoming = sortedScheduledDates.find((d) => d >= todayIso);
    if (upcoming) return upcoming;
    if (sortedScheduledDates.length > 0) {
      return sortedScheduledDates[sortedScheduledDates.length - 1];
    }
    return todayIso;
  }, [sortedScheduledDates, todayIso]);

  const initialParts = parseIsoDateParts(defaultFocusDate) ?? {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    day: new Date().getDate(),
  };

  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);
  const [activeModalDate, setActiveModalDate] = useState<string | null>(null);

  const scheduledMonths = useMemo<ScheduledMonthMeta[]>(() => {
    const map = new Map<string, ScheduledMonthMeta>();
    for (const iso of sortedScheduledDates) {
      const parts = parseIsoDateParts(iso);
      if (!parts) continue;
      const key = `${parts.year}-${pad2(parts.month + 1)}`;
      const daySummary = schedulesByDate.get(iso);
      const batches = daySummary?.totalBatches ?? 0;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          year: parts.year,
          month: parts.month,
          key,
          label: formatMonthShortLabel(parts.year, parts.month),
          dayCount: 1,
          batchCount: batches,
          firstDate: iso,
        });
      } else {
        existing.dayCount += 1;
        existing.batchCount += batches;
      }
    }
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [sortedScheduledDates, schedulesByDate]);

  const currentMonthKey = `${viewYear}-${pad2(viewMonth + 1)}`;

  const monthStats = useMemo(() => {
    const centerKeys = new Set<string>();
    let activeDays = 0;
    let totalBatches = 0;
    let totalPax = 0;
    for (const [iso, summary] of Array.from(schedulesByDate.entries())) {
      if (!iso.startsWith(currentMonthKey)) continue;
      activeDays += 1;
      totalBatches += summary.totalBatches;
      totalPax += summary.totalPax;
      for (const c of summary.centers) {
        centerKeys.add(c.key);
      }
    }
    return {
      activeDays,
      uniqueCenters: centerKeys.size,
      totalBatches,
      totalPax,
    };
  }, [schedulesByDate, currentMonthKey]);

  const calendarCells = useMemo(
    () => buildCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const activeDaySummary = activeModalDate
    ? schedulesByDate.get(activeModalDate) ?? null
    : null;
  const urgencyBadge = activeModalDate
    ? getUrgencyBadge(activeModalDate, todayIso)
    : null;

  const nearestScheduledDate = useMemo(() => {
    if (sortedScheduledDates.length === 0) return null;
    const referenceDate = activeModalDate ?? `${currentMonthKey}-01`;
    const afterRef = sortedScheduledDates.find((d) => d >= referenceDate);
    if (afterRef) return afterRef;
    const upcoming = sortedScheduledDates.find((d) => d >= todayIso);
    return upcoming ?? sortedScheduledDates[sortedScheduledDates.length - 1];
  }, [sortedScheduledDates, activeModalDate, currentMonthKey, todayIso]);

  const jumpToMonth = (year: number, month: number) => {
    setViewYear(year);
    setViewMonth(month);
  };

  const jumpToDateAndOpenModal = (iso: string) => {
    const parts = parseIsoDateParts(iso);
    if (!parts) return;
    setViewYear(parts.year);
    setViewMonth(parts.month);
    setActiveModalDate(iso);
  };

  const handleSelectCell = (cell: CalendarCell) => {
    if (!cell.inCurrentMonth) {
      setViewYear(cell.year);
      setViewMonth(cell.month);
    }
    setActiveModalDate(cell.iso);
  };

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const todayParts = parseIsoDateParts(todayIso);
    if (todayParts) {
      setViewYear(todayParts.year);
      setViewMonth(todayParts.month);
    }
    setActiveModalDate(todayIso);
  };

  const handleOpenCenterFromDateModal = (
    institutionId: string,
    centerName: string
  ) => {
    setActiveModalDate(null);
    onOpenCenterDrawer(institutionId, centerName);
  };

  return (
    <div className="w-full">
      {/* FULL-WIDTH MONTHLY CALENDAR CARD */}
      <div className="w-full bg-[#F8FAFC] border border-slate-300/90 rounded-lg overflow-hidden shadow-2xs">
        {/* Calendar Navy Header */}
        <div className="bg-[#0F172A] text-[#F8FAFC] px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <MaterialIcon
                name="calendar_month"
                className="w-5 h-5 text-sky-400 shrink-0"
              />
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#F8FAFC]">
                {formatMonthTitle(viewYear, viewMonth)}
              </h2>
            </div>
            <p className="text-xs text-slate-300 mt-1 font-mono tabular-nums">
              <strong className="text-[#F8FAFC]">{monthStats.activeDays}</strong> active{' '}
              {monthStats.activeDays === 1 ? 'day' : 'days'} &middot;{' '}
              <strong className="text-[#F8FAFC]">{monthStats.uniqueCenters}</strong>{' '}
              {monthStats.uniqueCenters === 1 ? 'center' : 'centers'} &middot;{' '}
              <strong className="text-[#F8FAFC]">{monthStats.totalBatches}</strong>{' '}
              {monthStats.totalBatches === 1 ? 'batch' : 'batches'} &middot;{' '}
              <strong className="text-[#F8FAFC]">
                {monthStats.totalPax.toLocaleString()}
              </strong>{' '}
              pax
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Previous month"
              className="w-9 h-9 rounded bg-[#1E293B] border border-slate-700 hover:bg-slate-700 text-slate-100 flex items-center justify-center transition-colors cursor-pointer active:scale-[0.98]"
            >
              <MaterialIcon name="chevron_left" className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goToday}
              className="h-9 px-3.5 rounded bg-[#1E293B] border border-slate-700 hover:bg-slate-700 text-xs font-semibold text-slate-100 transition-colors cursor-pointer active:scale-[0.98]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Next month"
              className="w-9 h-9 rounded bg-[#1E293B] border border-slate-700 hover:bg-slate-700 text-slate-100 flex items-center justify-center transition-colors cursor-pointer active:scale-[0.98]"
            >
              <MaterialIcon name="chevron_right" className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Month Jump Bar */}
        {scheduledMonths.length > 0 && (
          <div className="bg-[#EEF3F9] border-b border-slate-200 px-4 sm:px-6 py-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1.5 shrink-0">
              Active Months
            </span>
            {scheduledMonths.map((m) => {
              const isActive = m.key === currentMonthKey;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => jumpToMonth(m.year, m.month)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer active:scale-[0.98] ${
                    isActive
                      ? 'bg-[#1D4ED8] text-[#F8FAFC] border-[#1D4ED8]'
                      : 'bg-[#F8FAFC] text-slate-700 border-slate-300/90 hover:border-[#0F172A]/60 hover:bg-[#E4EBF3]'
                  }`}
                >
                  <span>{m.label}</span>
                  <span
                    className={`font-mono tabular-nums text-[10px] px-1 py-px rounded ${
                      isActive
                        ? 'bg-blue-800/70 text-blue-100'
                        : 'bg-[#E4EBF3] text-slate-600'
                    }`}
                  >
                    {m.batchCount}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Notice when active month has no matching schedules */}
        {monthStats.activeDays === 0 && nearestScheduledDate && (
          <div className="px-4 sm:px-6 py-2.5 bg-amber-50 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <span>
              No assessments match your current filters in{' '}
              {formatMonthTitle(viewYear, viewMonth)}.
            </span>
            <button
              type="button"
              onClick={() => jumpToDateAndOpenModal(nearestScheduledDate)}
              className="px-2.5 py-1 rounded bg-[#0F172A] text-[#F8FAFC] text-[11px] font-semibold hover:bg-[#1E293B] transition-colors cursor-pointer shrink-0"
            >
              Jump to {formatFullSelectedDate(nearestScheduledDate)}
            </button>
          </div>
        )}

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 bg-[#E4EBF3] border-b border-slate-300/80">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-2.5 text-center text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-700"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Expanded Full-Width Day Grid */}
        <div className="grid grid-cols-7 bg-slate-200 gap-px">
          {calendarCells.map((cell) => {
            const summary = schedulesByDate.get(cell.iso);
            const hasSchedules = Boolean(summary && summary.centers.length > 0);
            const isActiveModal = cell.iso === activeModalDate;
            const isToday = cell.iso === todayIso;
            const previewCenters = summary ? summary.centers.slice(0, 2) : [];
            const extraCenterCount = summary
              ? summary.centers.length - previewCenters.length
              : 0;

            let cellBg = 'bg-[#F8FAFC] hover:bg-[#EEF3F9] text-slate-700';
            if (!cell.inCurrentMonth) {
              cellBg = 'bg-[#EEF3F9]/90 hover:bg-[#E4EBF3] text-slate-400';
            }
            if (hasSchedules && !isActiveModal) {
              cellBg = cell.inCurrentMonth
                ? 'bg-[#F8FAFC] hover:bg-[#DCE6F5] text-[#0F172A]'
                : 'bg-[#E4EBF3] hover:bg-[#DCE6F5] text-slate-600';
            }
            if (isActiveModal) {
              cellBg =
                'bg-[#0F172A] text-[#F8FAFC] ring-2 ring-inset ring-[#3B82F6] z-10';
            }

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => handleSelectCell(cell)}
                aria-pressed={isActiveModal}
                aria-label={`${formatFullSelectedDate(cell.iso)}${
                  hasSchedules
                    ? `, ${summary!.centers.length} assessment ${
                        summary!.centers.length === 1 ? 'center' : 'centers'
                      }, ${summary!.totalBatches} ${
                        summary!.totalBatches === 1 ? 'batch' : 'batches'
                      }`
                    : ', no assessments scheduled'
                }`}
                className={`relative min-h-[82px] sm:min-h-[112px] lg:min-h-[126px] p-1.5 sm:p-2.5 text-left flex flex-col justify-between gap-1.5 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8] ${cellBg}`}
              >
                {/* Top accent bar for scheduled dates */}
                {hasSchedules && !isActiveModal && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-0 left-0 right-0 h-[3px] ${
                      cell.inCurrentMonth ? 'bg-[#1D4ED8]' : 'bg-blue-300'
                    }`}
                  />
                )}

                {/* Top row: Day number + Today / Center count badge */}
                <div className="flex items-start justify-between gap-1 w-full">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`font-mono tabular-nums text-xs sm:text-base leading-none ${
                        isActiveModal
                          ? 'font-bold text-[#F8FAFC]'
                          : isToday
                            ? 'font-bold text-[#1D4ED8]'
                            : hasSchedules && cell.inCurrentMonth
                              ? 'font-bold text-[#0F172A]'
                              : 'font-medium'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {isToday && (
                      <span
                        className={`inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded leading-none ${
                          isActiveModal
                            ? 'bg-[#1D4ED8] text-[#F8FAFC]'
                            : 'bg-blue-50 text-[#1D4ED8] border border-blue-200'
                        }`}
                      >
                        <span className="hidden sm:inline">Today</span>
                        <span className="sm:hidden w-1.5 h-1.5 rounded-full bg-current" />
                      </span>
                    )}
                  </div>

                  {hasSchedules && summary && (
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold leading-none shrink-0 ${
                        isActiveModal
                          ? 'bg-[#1D4ED8] text-[#F8FAFC] border-blue-400/60'
                          : cell.inCurrentMonth
                            ? 'bg-blue-50 text-[#1E3A8A] border-blue-200'
                            : 'bg-[#F8FAFC] text-slate-600 border-slate-300/80'
                      }`}
                    >
                      <span className="font-mono tabular-nums font-bold">
                        {summary.centers.length}
                      </span>
                      <span className="hidden lg:inline">
                        {summary.centers.length === 1 ? 'center' : 'centers'}
                      </span>
                      <span className="lg:hidden">C</span>
                    </span>
                  )}
                </div>

                {/* Middle: Center name previews on md+ screens */}
                {hasSchedules && summary ? (
                  <div className="hidden md:flex flex-col gap-1 w-full min-w-0 my-auto">
                    {previewCenters.map((center) => (
                      <div
                        key={center.key}
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-medium truncate ${
                          isActiveModal
                            ? 'bg-[#1E293B] border-slate-600 text-slate-100'
                            : cell.inCurrentMonth
                              ? 'bg-[#EEF3F9] border-slate-300/70 text-slate-800'
                              : 'bg-[#F8FAFC]/80 border-slate-300/60 text-slate-500'
                        }`}
                      >
                        {center.assessment_center}
                      </div>
                    ))}
                    {extraCenterCount > 0 && (
                      <span
                        className={`text-[10px] font-mono font-semibold px-1 ${
                          isActiveModal ? 'text-sky-300' : 'text-[#1D4ED8]'
                        }`}
                      >
                        +{extraCenterCount} more
                      </span>
                    )}
                  </div>
                ) : null}

                {/* Bottom summary */}
                {hasSchedules && summary ? (
                  <div
                    className={`text-[10px] font-mono tabular-nums truncate w-full ${
                      isActiveModal ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    <span className="hidden sm:inline">
                      {summary.totalBatches}{' '}
                      {summary.totalBatches === 1 ? 'batch' : 'batches'} &middot;{' '}
                      {summary.totalPax} pax
                    </span>
                    <span className="sm:hidden">{summary.totalBatches}b</span>
                  </div>
                ) : (
                  <span className="h-3.5" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        {/* Calendar Legend Footer */}
        <div className="bg-[#EEF3F9] border-t border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#1D4ED8]" />
              <span>Scheduled Date</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="px-1.5 py-px rounded border border-blue-200 bg-blue-50 text-[#1D4ED8] text-[9px] font-bold uppercase">
                Today
              </span>
              <span>Current Day</span>
            </span>
          </div>
          <span className="text-slate-500">
            Click any date to open all scheduled centers in a modal
          </span>
        </div>
      </div>

      {/* DATE DETAIL POPUP MODAL */}
      <AnimatePresence>
        {activeModalDate && (
          <CenteredModal
            key={activeModalDate}
            onClose={() => setActiveModalDate(null)}
            maxWidthClass="max-w-4xl"
            ariaLabelledBy="calendar-date-modal-title"
          >
            {/* Modal Dark Navy Header */}
            <div className="bg-[#0F172A] text-[#F8FAFC] px-5 py-4 flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-sky-300">
                    Selected Assessment Date
                  </span>
                  {urgencyBadge && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      <span>{urgencyBadge}</span>
                    </span>
                  )}
                </div>

                <h3
                  id="calendar-date-modal-title"
                  className="font-display text-lg sm:text-xl font-bold text-[#F8FAFC] leading-snug"
                >
                  {formatFullSelectedDate(activeModalDate)}
                </h3>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1E293B] border border-slate-700 text-slate-100">
                    <strong className="font-bold">
                      {activeDaySummary?.centers.length ?? 0}
                    </strong>
                    <span className="font-sans text-slate-300">
                      {(activeDaySummary?.centers.length ?? 0) === 1
                        ? 'Center'
                        : 'Centers'}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1E293B] border border-slate-700 text-slate-100">
                    <strong className="font-bold">
                      {activeDaySummary?.totalBatches ?? 0}
                    </strong>
                    <span className="font-sans text-slate-300">
                      {(activeDaySummary?.totalBatches ?? 0) === 1
                        ? 'Batch'
                        : 'Batches'}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1E293B] border border-slate-700 text-slate-100">
                    <strong className="font-bold">
                      {(activeDaySummary?.totalPax ?? 0).toLocaleString()}
                    </strong>
                    <span className="font-sans text-slate-300">Pax</span>
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveModalDate(null)}
                aria-label="Close date schedules modal"
                className="w-8 h-8 rounded bg-[#1E293B] border border-slate-700 hover:bg-slate-700 text-slate-200 hover:text-[#F8FAFC] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <MaterialIcon name="close" className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200 bg-[#F8FAFC]">
              {!activeDaySummary || activeDaySummary.centers.length === 0 ? (
                <div className="p-8 sm:p-10 text-center space-y-3">
                  <MaterialIcon
                    name="calendar_month"
                    className="w-9 h-9 text-slate-300 mx-auto"
                  />
                  <div className="space-y-1">
                    <p className="font-display text-base font-bold text-[#0F172A]">
                      No assessments scheduled
                    </p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      No accredited assessment centers have a recorded schedule on{' '}
                      {formatFullSelectedDate(activeModalDate)}
                      {hasActiveFilters ? ' matching your current filters' : ''}.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    {nearestScheduledDate && (
                      <button
                        type="button"
                        onClick={() => jumpToDateAndOpenModal(nearestScheduledDate)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#1D4ED8] hover:bg-[#1E40AF] text-[#F8FAFC] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
                        <span>Jump to Next Scheduled Date</span>
                      </button>
                    )}
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModalDate(null);
                          onClearFilters();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-slate-300 bg-[#EEF3F9] hover:bg-[#E4EBF3] text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <MaterialIcon name="restart_alt" className="w-3.5 h-3.5" />
                        <span>Reset Filters</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                activeDaySummary.centers.map((center) => (
                  <div key={center.key} className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="font-display text-sm sm:text-[15px] font-bold text-[#0F172A] leading-snug">
                          {center.assessment_center}
                        </h4>
                        {center.center_address && (
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                            {center.center_address}
                          </p>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E4EBF3] border border-slate-300/80 text-slate-800 text-[11px] font-medium shrink-0">
                        <MaterialIcon
                          name="location_on"
                          className="w-3 h-3 text-slate-500"
                        />
                        <span>{center.municipality}</span>
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {center.schedules.map((batch) => (
                        <div
                          key={batch.id}
                          className="rounded border border-slate-200/90 bg-[#EEF3F9] px-3 py-2 space-y-1"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-[#1D4ED8] leading-snug">
                              {batch.qualification_title}
                            </span>
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-slate-300/80 bg-[#F8FAFC] font-mono tabular-nums text-[10px] font-bold text-[#0F172A] shrink-0">
                              {batch.candidate_count} pax
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
                            {batch.modality && (
                              <>
                                <span className="font-medium text-slate-700">
                                  {batch.modality}
                                </span>
                                <span className="text-slate-300" aria-hidden="true">
                                  &middot;
                                </span>
                              </>
                            )}
                            <span>
                              Assessor:{' '}
                              <strong className="font-medium text-slate-800">
                                {batch.assessor_name}
                              </strong>
                            </span>
                            {batch.trep && (
                              <>
                                <span className="text-slate-300" aria-hidden="true">
                                  &middot;
                                </span>
                                <span>
                                  TREP:{' '}
                                  <strong className="font-medium text-slate-800">
                                    {batch.trep}
                                  </strong>
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        <strong className="text-slate-900">
                          {center.totalBatches}
                        </strong>{' '}
                        {center.totalBatches === 1 ? 'batch' : 'batches'} &middot;{' '}
                        <strong className="text-slate-900">
                          {center.totalPax}
                        </strong>{' '}
                        pax
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenCenterFromDateModal(
                            center.institution_id,
                            center.assessment_center
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                      >
                        <span>View All Center Schedules</span>
                        <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-2.5 border-t border-slate-300/80 bg-[#E4EBF3] text-[11px] text-slate-700 flex items-center justify-between shrink-0">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 motion-safe:animate-pulse" />
                <span>Live Sync</span>
              </span>
              <span>Select a center to inspect its full schedule</span>
            </div>
          </CenteredModal>
        )}
      </AnimatePresence>
    </div>
  );
}
