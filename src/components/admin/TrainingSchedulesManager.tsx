'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  CalendarDays,
  Building2,
  Users,
  Trash2,
  X,
  Eye,
  EyeOff,
  GraduationCap,
  Clock,
  ShieldCheck,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Pencil,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatReadableDate } from '@/lib/date-utils';
import { useDebounce } from '@/lib/hooks/useDebounce';
import {
  AnimatedNumber,
  SpringSegmentedToggle,
  StaggerGroup,
  StaggerItem,
} from '@/components/common/MotionPrimitives';

interface TrainingScheduleRow {
  id: string;
  institution_id: string;
  qualification_id: string;
  practitioner_id?: string | null;
  batch_code?: string | null;
  scholarship_type: string;
  start_date: string;
  end_date: string;
  schedule_days: string;
  slot_capacity: number;
  enrolled_count: number;
  status: 'Enrolling' | 'Ongoing' | 'Completed' | 'Cancelled' | 'Postponed';
  enrollment_requirements?: string | null;
  is_public: boolean;
  training_center: string;
  center_address: string;
  qualification_title: string;
  trainer_name?: string | null;
}

interface TviCenterOption {
  id: string;
  training_center: string;
  address: string;
  qualifications: { id: string; title: string; sector?: string; status?: string }[];
}

interface TrainerOption {
  id: string;
  full_name: string;
  company_name?: string | null;
}

const SCHOLARSHIP_TYPES = ['Regular', 'TWSP', 'STEP', 'PESFA', 'UAQTEA'] as const;
const TRAINING_STATUSES = ['Enrolling', 'Ongoing', 'Completed', 'Cancelled', 'Postponed'] as const;

export default function TrainingSchedulesManager() {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('list');
  const [currentMonthDate, setCurrentMonthDate] = useState(() => new Date());
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [statusFilter, setStatusFilter] = useState('all');
  const [scholarshipFilter, setScholarshipFilter] = useState('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<TrainingScheduleRow | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [institutionId, setInstitutionId] = useState('');
  const [qualificationId, setQualificationId] = useState('');
  const [practitionerId, setPractitionerId] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [scholarshipType, setScholarshipType] = useState('TWSP');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 21);
    return d.toISOString().split('T')[0];
  });
  const [scheduleDays, setScheduleDays] = useState('Mon-Fri · 8:00 AM - 5:00 PM');
  const [slotCapacity, setSlotCapacity] = useState(25);
  const [enrolledCount, setEnrolledCount] = useState(0);
  const [status, setStatus] = useState<TrainingScheduleRow['status']>('Enrolling');
  const [requirements, setRequirements] = useState('');
  const [isPublic, setIsPublic] = useState(true);

  const { data: schedules = [], isLoading, refetch } = useQuery<TrainingScheduleRow[]>({
    queryKey: ['admin-training-schedules', debouncedSearch, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const res = await fetch(`/api/admin/training-schedules?${params.toString()}`);
      const json = await res.json();
      return json.success ? json.data : [];
    },
    staleTime: 60 * 1000,
  });

  const filteredSchedules = useMemo(() => {
    if (scholarshipFilter === 'all') return schedules;
    return schedules.filter((s) => s.scholarship_type === scholarshipFilter);
  }, [schedules, scholarshipFilter]);

  const { data: optionsData } = useQuery({
    queryKey: ['admin-training-schedule-options'],
    queryFn: async () => {
      const res = await fetch('/api/admin/training-schedules/options');
      const json = await res.json();
      return json.success
        ? (json.data as { centers: TviCenterOption[]; trainers: TrainerOption[] })
        : { centers: [], trainers: [] };
    },
    staleTime: 5 * 60 * 1000,
  });

  const centers = useMemo(() => optionsData?.centers || [], [optionsData]);
  const trainers = useMemo(() => optionsData?.trainers || [], [optionsData]);
  const selectedCenterQuals = useMemo(() => {
    return centers.find((c) => c.id === institutionId)?.qualifications || [];
  }, [centers, institutionId]);

  const kpis = useMemo(() => {
    const enrolling = filteredSchedules.filter((s) => s.status === 'Enrolling').length;
    const ongoing = filteredSchedules.filter((s) => s.status === 'Ongoing').length;
    const totalCapacity = filteredSchedules.reduce((acc, s) => acc + (s.slot_capacity || 0), 0);
    const totalEnrolled = filteredSchedules.reduce((acc, s) => acc + (s.enrolled_count || 0), 0);
    const openSlots = Math.max(0, totalCapacity - totalEnrolled);
    return { enrolling, ongoing, totalCapacity, openSlots };
  }, [filteredSchedules]);

  const calendarDays = useMemo(() => {
    const year = currentMonthDate.getFullYear();
    const month = currentMonthDate.getMonth();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const days: {
      dateNumber: number;
      dateString: string;
      isCurrentMonth: boolean;
      isToday: boolean;
      events: TrainingScheduleRow[];
    }[] = [];

    for (let i = firstDayIndex - 1; i >= 0; i--) {
      days.push({
        dateNumber: daysInPrevMonth - i,
        dateString: '',
        isCurrentMonth: false,
        isToday: false,
        events: [],
      });
    }

    const todayStr = new Date().toISOString().split('T')[0];
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayEvents = filteredSchedules.filter((s) => s.start_date === dateStr);
      days.push({
        dateNumber: day,
        dateString: dateStr,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        events: dayEvents,
      });
    }

    const remaining = 42 - days.length;
    for (let i = 1; i <= remaining; i++) {
      days.push({
        dateNumber: i,
        dateString: '',
        isCurrentMonth: false,
        isToday: false,
        events: [],
      });
    }
    return days;
  }, [currentMonthDate, filteredSchedules]);

  const openCreate = () => {
    setEditingRow(null);
    setInstitutionId('');
    setQualificationId('');
    setPractitionerId('');
    setBatchCode('');
    setScholarshipType('TWSP');
    setScheduleDays('Mon-Fri · 8:00 AM - 5:00 PM');
    setSlotCapacity(25);
    setEnrolledCount(0);
    setStatus('Enrolling');
    setRequirements('');
    setIsPublic(true);
    setIsModalOpen(true);
  };

  const openEdit = (row: TrainingScheduleRow) => {
    setEditingRow(row);
    setInstitutionId(row.institution_id);
    setQualificationId(row.qualification_id);
    setPractitionerId(row.practitioner_id || '');
    setBatchCode(row.batch_code || '');
    setScholarshipType(row.scholarship_type || 'Regular');
    setStartDate(row.start_date);
    setEndDate(row.end_date);
    setScheduleDays(row.schedule_days || 'Mon-Fri · 8:00 AM - 5:00 PM');
    setSlotCapacity(row.slot_capacity);
    setEnrolledCount(row.enrolled_count);
    setStatus(row.status);
    setRequirements(row.enrollment_requirements || '');
    setIsPublic(row.is_public);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        institution_id: institutionId,
        training_program_id: qualificationId,
        practitioner_id: practitionerId || null,
        batch_code: batchCode || null,
        scholarship_type: scholarshipType,
        start_date: startDate,
        end_date: endDate,
        schedule_days: scheduleDays,
        slot_capacity: slotCapacity,
        enrolled_count: enrolledCount,
        status,
        enrollment_requirements: requirements || null,
        is_public: isPublic,
      };
      const url = editingRow
        ? `/api/admin/training-schedules/${editingRow.id}`
        : '/api/admin/training-schedules';
      const res = await fetch(url, {
        method: editingRow ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to save training schedule');
      }
      toast.success(editingRow ? 'Training schedule updated' : 'Training schedule created');
      setIsModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['admin-training-schedules'] });
    } catch (err: any) {
      toast.error(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/training-schedules/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Delete failed');
      toast.success('Training schedule deleted');
      queryClient.invalidateQueries({ queryKey: ['admin-training-schedules'] });
    } catch (err: any) {
      toast.error(err.message || 'Delete failed');
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. UNIFIED 4-CARD KPI STRIP (60-30-10) */}
      <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StaggerItem className="bg-[#0F172A] text-white border border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-300 text-[11px] font-semibold uppercase tracking-wider">
            <span>Enrolling Batches</span>
            <Clock className="w-4 h-4 text-blue-400" />
          </div>
          <div className="font-display text-2xl sm:text-3xl font-extrabold text-white mt-2">
            <AnimatedNumber value={kpis.enrolling} />
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Open for trainee intake</p>
        </StaggerItem>

        <StaggerItem className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs hover:border-slate-300 transition-colors">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold uppercase tracking-wider">
            <span>Ongoing Cohorts</span>
            <GraduationCap className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A] mt-2">
            <AnimatedNumber value={kpis.ongoing} />
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Active classes in session</p>
        </StaggerItem>

        <StaggerItem className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs hover:border-slate-300 transition-colors">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold uppercase tracking-wider">
            <span>Training Capacity</span>
            <Users className="w-4 h-4 text-[#1D4ED8]" />
          </div>
          <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A] mt-2">
            <AnimatedNumber value={kpis.totalCapacity} />
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Total cohort seats across TVIs</p>
        </StaggerItem>

        <StaggerItem className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs hover:border-slate-300 transition-colors">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold uppercase tracking-wider">
            <span>Available Seats</span>
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
          </div>
          <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A] mt-2">
            <AnimatedNumber value={kpis.openSlots} />
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Remaining public training slots</p>
        </StaggerItem>
      </StaggerGroup>

      {/* 2. UNIFIED FILTER + VIEW CONTROLS BAR */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search TVI, qualification, batch code..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="all">All Statuses</option>
              {TRAINING_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={scholarshipFilter}
              onChange={(e) => setScholarshipFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="all">All Programs</option>
              {SCHOLARSHIP_TYPES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SpringSegmentedToggle<'calendar' | 'list'>
              layoutId="admin-train-view-pill"
              ariaLabel="Training schedule view mode"
              value={viewMode}
              onChange={setViewMode}
              variant="blue"
              size="sm"
              options={[
                { id: 'calendar', label: 'Calendar' },
                { id: 'list', label: 'Roster List' },
              ]}
            />

            <button
              type="button"
              onClick={() => refetch()}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={openCreate}
              className="h-9 px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>New Training Batch</span>
            </button>
          </div>
        </div>

        {/* 3. CALENDAR OR ROSTER LIST */}
        {viewMode === 'calendar' ? (
          <div>
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {currentMonthDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
                </h2>
                <span className="text-xs text-slate-500">
                  ({filteredSchedules.length} batch{filteredSchedules.length === 1 ? '' : 'es'})
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setCurrentMonthDate(
                      (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                    )
                  }
                  aria-label="Previous month"
                  className="w-8 h-8 rounded-md border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentMonthDate(new Date())}
                  className="h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentMonthDate(
                      (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                    )
                  }
                  aria-label="Next month"
                  className="w-8 h-8 rounded-md border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-100/60 text-center text-xs font-semibold text-slate-600 py-2">
              <span>Sun</span>
              <span>Mon</span>
              <span>Tue</span>
              <span>Wed</span>
              <span>Thu</span>
              <span>Fri</span>
              <span>Sat</span>
            </div>

            <div className="grid grid-cols-7 auto-rows-fr bg-slate-200 gap-px">
              {calendarDays.map((day, idx) => (
                <div
                  key={idx}
                  className={`min-h-[110px] p-2 bg-white flex flex-col ${
                    !day.isCurrentMonth ? 'bg-slate-50/70 text-slate-400' : ''
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-xs font-semibold w-6 h-6 flex items-center justify-center rounded-full ${
                        day.isToday
                          ? 'bg-[#1D4ED8] text-white'
                          : day.isCurrentMonth
                            ? 'text-slate-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {day.dateNumber}
                    </span>
                    {day.events.length > 0 && (
                      <span className="text-[10px] font-mono font-semibold text-[#1D4ED8]">
                        {day.events.length} start
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    {day.events.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => openEdit(ev)}
                        className="w-full text-left px-1.5 py-1 rounded bg-blue-50/90 hover:bg-blue-100 border border-blue-200/80 text-[10px] leading-tight transition-colors"
                      >
                        <div className="font-bold text-[#0F172A] truncate">
                          {ev.qualification_title}
                        </div>
                        <div className="text-[#1D4ED8] truncate">
                          {ev.scholarship_type} &middot; {ev.training_center}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : isLoading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Loading training schedules...
          </div>
        ) : filteredSchedules.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <GraduationCap className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-800">No training schedules yet</p>
            <p className="text-xs text-slate-500">
              Publish upcoming TVI training batches so the public can view open enrollment slots.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Start &amp; Duration</th>
                  <th className="py-2.5 px-3">Training Center (TVI)</th>
                  <th className="py-2.5 px-3">Qualification &amp; Batch</th>
                  <th className="py-2.5 px-3">Assigned Trainer</th>
                  <th className="py-2.5 px-3">Slots</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSchedules.map((row) => {
                  const openSlots = Math.max(0, row.slot_capacity - row.enrolled_count);
                  return (
                    <tr key={row.id} className="hover:bg-blue-50/20 transition-colors">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatReadableDate(row.start_date)}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          to {formatReadableDate(row.end_date)}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 max-w-[220px]">
                        <div className="font-semibold text-slate-900 truncate flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{row.training_center}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{row.schedule_days}</div>
                      </td>

                      <td className="py-2.5 px-3 max-w-[220px]">
                        <div className="font-semibold text-blue-900 truncate">
                          {row.qualification_title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#1D4ED8] font-semibold">
                            {row.scholarship_type}
                          </span>
                          {row.batch_code && (
                            <span className="font-mono text-slate-600">{row.batch_code}</span>
                          )}
                          {!row.is_public ? (
                            <span className="inline-flex items-center gap-0.5 text-slate-400">
                              <EyeOff className="w-3 h-3" /> Hidden
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-emerald-600">
                              <Eye className="w-3 h-3" /> Public
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 max-w-[180px]">
                        <div className="font-semibold text-slate-900 truncate">
                          {row.trainer_name || 'TBA'}
                        </div>
                        <div className="text-[11px] text-slate-500">TVET Trainer</div>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-slate-800">
                          {row.enrolled_count}/{row.slot_capacity}
                        </div>
                        <span className="text-[11px] text-emerald-700 font-medium">
                          {openSlots} open
                        </span>
                      </td>

                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            row.status === 'Enrolling'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : row.status === 'Ongoing'
                                ? 'bg-blue-50 text-[#1D4ED8] border-blue-200'
                                : row.status === 'Cancelled'
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            className="h-7 px-2.5 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(row.id)}
                            aria-label="Delete training schedule"
                            className="h-7 w-7 rounded border border-slate-200 text-red-600 hover:bg-red-50 inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-sm text-slate-900">
                {editingRow ? 'Edit Training Batch Schedule' : 'Create Training Batch Schedule'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-3.5 text-xs max-h-[80vh] overflow-y-auto">
              {!editingRow && (
                <>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Training Center (TVI) *</label>
                    <select
                      required
                      value={institutionId}
                      onChange={(e) => {
                        setInstitutionId(e.target.value);
                        setQualificationId('');
                      }}
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="">-- Select Training Center --</option>
                      {centers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.training_center}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Registered Qualification *</label>
                    <select
                      required
                      value={qualificationId}
                      disabled={!institutionId}
                      onChange={(e) => setQualificationId(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100"
                    >
                      <option value="">-- Select Qualification --</option>
                      {selectedCenterQuals.map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Assigned Trainer (Optional)</label>
                    <select
                      value={practitionerId}
                      onChange={(e) => setPractitionerId(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="">-- Unassigned / TBA --</option>
                      {trainers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Batch Code</label>
                  <input
                    type="text"
                    value={batchCode}
                    onChange={(e) => setBatchCode(e.target.value)}
                    placeholder="e.g. TWSP-2026-04"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Scholarship / Program</label>
                  <select
                    value={scholarshipType}
                    onChange={(e) => setScholarshipType(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                  >
                    {SCHOLARSHIP_TYPES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">End Date *</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Capacity</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={slotCapacity}
                    onChange={(e) => setSlotCapacity(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Enrolled</label>
                  <input
                    type="number"
                    min={0}
                    max={slotCapacity}
                    value={enrolledCount}
                    onChange={(e) => setEnrolledCount(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TrainingScheduleRow['status'])}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                  >
                    {TRAINING_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Class Schedule</label>
                <input
                  type="text"
                  value={scheduleDays}
                  onChange={(e) => setScheduleDays(e.target.value)}
                  placeholder="Mon-Fri · 8:00 AM - 5:00 PM"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Enrollment Requirements (Public)</label>
                <textarea
                  rows={2}
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  placeholder="e.g. PSA Birth Certificate, Form 137, 2x2 ID Picture, Barangay Clearance"
                  className="w-full p-2.5 rounded-lg border border-slate-300"
                />
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#1D4ED8]"
                />
                <span className="font-medium text-slate-700">
                  Publish this training batch on the public Schedules page
                </span>
              </label>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingRow ? 'Save Changes' : 'Create Training Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
