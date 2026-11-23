'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  CalendarDays,
  ListFilter,
  Plus,
  RefreshCw,
  Search,
  Check,
  AlertCircle,
  Clock,
  Building2,
  UserCheck,
  Award,
  ChevronLeft,
  ChevronRight,
  X,
  Printer,
  Trash2,
  MapPin,
  Users,
  ShieldCheck,
  AlertTriangle,
  Pencil,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatReadableDate } from '@/lib/date-utils';
import { useDebounce } from '@/lib/hooks/useDebounce';

interface ScheduleItem {
  id: string;
  institution_id: string;
  qualification_id: string;
  practitioner_id: string;
  assessment_date: string;
  start_time: string;
  end_time: string;
  candidate_count: number;
  status: 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled' | 'Rescheduled';
  venue_notes?: string | null;
  cancellation_reason?: string | null;
  assessment_center: string;
  center_address: string;
  qualification_title: string;
  assessor_name: string;
  assessor_designation?: string;
  assessor_company?: string;
  assessor_accreditation_number?: string;
  assessor_valid_until?: string;
  center_accreditation_number?: string;
  center_valid_until?: string;
  created_at: string;
}

interface CenterOption {
  id: string;
  assessment_center: string;
  address: string;
  center_manager?: string;
  qualifications: {
    id: string;
    title: string;
    accreditation_number: string;
    valid_until: string;
    status: string;
  }[];
}

interface QualificationOption {
  id: string;
  title: string;
  sector?: string;
  center_count?: number;
  assessor_count?: number;
}

interface AssessorOption {
  id: string;
  full_name: string;
  present_designation?: string;
  company_name?: string;
  accreditation_number: string;
  valid_until: string;
  accreditation_status: 'Active' | 'Expiring Soon' | 'Expired';
  is_booked?: boolean;
  booking_conflict?: { center_name: string; time: string } | null;
}

export default function AssessmentSchedulingPage() {
  const queryClient = useQueryClient();

  // View state: 'calendar' or 'list'
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');

  // Month state for Calendar (default to current month)
  const [currentMonthDate, setCurrentMonthDate] = useState(() => new Date());

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 250);
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');
  const [selectedCenterFilter, setSelectedCenterFilter] = useState<string>('all');

  // Modal & Drawer states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedScheduleDetail, setSelectedScheduleDetail] = useState<ScheduleItem | null>(null);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancellationReason, setCancellationReason] = useState('');

  // Form state for creating a new schedule
  const [formCenterId, setFormCenterId] = useState('');
  const [formQualId, setFormQualId] = useState('');
  const [formAssessorId, setFormAssessorId] = useState('');
  const [formDate, setFormDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().split('T')[0];
  });
  const [formStartTime, setFormStartTime] = useState('08:00');
  const [formEndTime, setFormEndTime] = useState('17:00');
  const [formCandidates, setFormCandidates] = useState(10);
  const [formNotes, setFormNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Month string (YYYY-MM)
  const monthQueryString = useMemo(() => {
    const y = currentMonthDate.getFullYear();
    const m = String(currentMonthDate.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }, [currentMonthDate]);

  // Query: Assessment Schedules
  const {
    data: schedulesData,
    isLoading: schedulesLoading,
    refetch: refetchSchedules,
  } = useQuery({
    queryKey: ['admin-schedules', monthQueryString, selectedStatusFilter, selectedCenterFilter, debouncedSearch],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (viewMode === 'calendar') {
        params.set('month', monthQueryString);
      }
      if (selectedStatusFilter !== 'all') params.set('status', selectedStatusFilter);
      if (selectedCenterFilter !== 'all') params.set('institution_id', selectedCenterFilter);
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      params.set('limit', '500');

      const res = await fetch(`/api/admin/schedules?${params.toString()}`);
      const json = await res.json();
      return json.success ? (json.data as ScheduleItem[]) : [];
    },
    staleTime: 60 * 1000,
  });

  const schedulesList: ScheduleItem[] = useMemo(() => schedulesData || [], [schedulesData]);

  // Query: Centers and Qualifications Options
  const { data: optionsData } = useQuery({
    queryKey: ['admin-schedules-centers-options'],
    queryFn: async () => {
      const res = await fetch('/api/admin/schedules/options');
      const json = await res.json();
      return json.success
        ? {
            centers: (json.data?.centers as CenterOption[]) || [],
            allQualifications: (json.data?.allQualifications as QualificationOption[]) || [],
          }
        : { centers: [], allQualifications: [] };
    },
    staleTime: 5 * 60 * 1000,
  });

  const availableCenters: CenterOption[] = useMemo(() => optionsData?.centers || [], [optionsData]);
  const allQualifications: QualificationOption[] = useMemo(
    () => optionsData?.allQualifications || [],
    [optionsData]
  );

  // Qualifications accredited for the selected center
  const selectedCenterQualifications = useMemo(() => {
    if (!formCenterId) return [];
    const center = availableCenters.find((c) => c.id === formCenterId);
    return center?.qualifications || [];
  }, [availableCenters, formCenterId]);

  // Query: Assessors eligible for the selected qualification & date
  const { data: eligibleAssessorsData, isLoading: assessorsLoading } = useQuery({
    queryKey: ['admin-schedules-assessors', formQualId, formDate],
    queryFn: async () => {
      if (!formQualId) return [];
      const params = new URLSearchParams({
        qualification_id: formQualId,
        date: formDate,
      });
      const res = await fetch(`/api/admin/schedules/options?${params.toString()}`);
      const json = await res.json();
      return json.success ? (json.data?.assessors as AssessorOption[]) : [];
    },
    enabled: Boolean(formQualId),
  });

  const eligibleAssessors: AssessorOption[] = useMemo(
    () => eligibleAssessorsData || [],
    [eligibleAssessorsData]
  );

  // Selected Assessor details in form
  const selectedAssessorDetails = useMemo(() => {
    return eligibleAssessors.find((a) => a.id === formAssessorId);
  }, [eligibleAssessors, formAssessorId]);

  // Edit Schedule Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<ScheduleItem | null>(null);
  const [editCenterId, setEditCenterId] = useState('');
  const [editQualId, setEditQualId] = useState('');
  const [editAssessorId, setEditAssessorId] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editStartTime, setEditStartTime] = useState('08:00');
  const [editEndTime, setEditEndTime] = useState('17:00');
  const [editCandidates, setEditCandidates] = useState(10);
  const [editNotes, setEditNotes] = useState('');
  const [editStatus, setEditStatus] = useState<ScheduleItem['status']>('Scheduled');
  const [editCancellationReason, setEditCancellationReason] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Edit Modal: Qualifications accredited for the selected center
  const selectedEditCenterQualifications = useMemo(() => {
    if (!editCenterId) return [];
    const center = availableCenters.find((c) => c.id === editCenterId);
    return center?.qualifications || [];
  }, [availableCenters, editCenterId]);

  // Edit Modal: Query Assessors for editQualId and editDate
  const { data: editAssessorsData, isLoading: editAssessorsLoading } = useQuery({
    queryKey: ['admin-schedules-edit-assessors', editQualId, editDate],
    queryFn: async () => {
      if (!editQualId) return [];
      const params = new URLSearchParams({
        qualification_id: editQualId,
        date: editDate,
      });
      const res = await fetch(`/api/admin/schedules/options?${params.toString()}`);
      const json = await res.json();
      return json.success ? (json.data?.assessors as AssessorOption[]) : [];
    },
    enabled: Boolean(editQualId && isEditModalOpen),
  });

  const editAssessors: AssessorOption[] = useMemo(
    () => editAssessorsData || [],
    [editAssessorsData]
  );

  const selectedEditAssessorDetails = useMemo(() => {
    return editAssessors.find((a) => a.id === editAssessorId);
  }, [editAssessors, editAssessorId]);

  // Open Edit Modal
  const handleOpenEdit = (schedule: ScheduleItem) => {
    setEditingSchedule(schedule);
    setEditCenterId(schedule.institution_id);
    setEditQualId(schedule.qualification_id);
    setEditAssessorId(schedule.practitioner_id);
    setEditDate(schedule.assessment_date);
    setEditStartTime(schedule.start_time ? schedule.start_time.slice(0, 5) : '08:00');
    setEditEndTime(schedule.end_time ? schedule.end_time.slice(0, 5) : '17:00');
    setEditCandidates(schedule.candidate_count || 10);
    setEditNotes(schedule.venue_notes || '');
    setEditStatus(schedule.status);
    setEditCancellationReason(schedule.cancellation_reason || '');
    setIsEditModalOpen(true);
  };

  // Save Edit Handler
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSchedule) return;
    if (!editCenterId || !editQualId || !editAssessorId || !editDate) {
      toast.error('Please complete all required fields.');
      return;
    }

    if (
      selectedEditAssessorDetails?.is_booked &&
      selectedEditAssessorDetails.id !== editingSchedule.practitioner_id
    ) {
      toast.error('The selected assessor already has a schedule conflict on this date.');
      return;
    }

    setIsSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/schedules/${editingSchedule.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institution_id: editCenterId,
          qualification_id: editQualId,
          practitioner_id: editAssessorId,
          assessment_date: editDate,
          start_time: editStartTime,
          end_time: editEndTime,
          candidate_count: editCandidates,
          venue_notes: editNotes || null,
          status: editStatus,
          cancellation_reason: editStatus === 'Cancelled' ? editCancellationReason : null,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to update schedule');
      }

      toast.success('Assessment schedule updated successfully');
      setIsEditModalOpen(false);
      setEditingSchedule(null);
      queryClient.invalidateQueries({ queryKey: ['admin-schedules'] });

      // Refresh details drawer if the edited item was viewed
      if (selectedScheduleDetail && selectedScheduleDetail.id === editingSchedule.id) {
        const centerName =
          availableCenters.find((c) => c.id === editCenterId)?.assessment_center ||
          selectedScheduleDetail.assessment_center;
        const qualTitle =
          allQualifications.find((q) => q.id === editQualId)?.title ||
          selectedScheduleDetail.qualification_title;
        const assessorObj = editAssessors.find((a) => a.id === editAssessorId);

        setSelectedScheduleDetail((prev) =>
          prev
            ? {
                ...prev,
                institution_id: editCenterId,
                qualification_id: editQualId,
                practitioner_id: editAssessorId,
                assessment_date: editDate,
                start_time: editStartTime,
                end_time: editEndTime,
                candidate_count: editCandidates,
                venue_notes: editNotes,
                status: editStatus,
                cancellation_reason: editStatus === 'Cancelled' ? editCancellationReason : null,
                assessment_center: centerName,
                qualification_title: qualTitle,
                assessor_name: assessorObj?.full_name || prev.assessor_name,
                assessor_accreditation_number:
                  assessorObj?.accreditation_number || prev.assessor_accreditation_number,
                assessor_valid_until: assessorObj?.valid_until || prev.assessor_valid_until,
              }
            : null
        );
      }
    } catch (err: any) {
      toast.error(err.message || 'Error updating schedule');
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Top KPI metrics
  const stats = useMemo(() => {
    const total = schedulesList.length;
    const scheduled = schedulesList.filter((s) => s.status === 'Scheduled').length;
    const inProgress = schedulesList.filter((s) => s.status === 'In Progress').length;
    const completed = schedulesList.filter((s) => s.status === 'Completed').length;
    const candidatesTotal = schedulesList.reduce((acc, s) => acc + (s.candidate_count || 0), 0);
    const uniqueAssessors = new Set(schedulesList.map((s) => s.practitioner_id)).size;

    return { total, scheduled, inProgress, completed, candidatesTotal, uniqueAssessors };
  }, [schedulesList]);

  // Month navigation handlers
  const handlePrevMonth = () => {
    setCurrentMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };
  const handleNextMonth = () => {
    setCurrentMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };
  const handleTodayMonth = () => {
    setCurrentMonthDate(new Date());
  };

  // Calendar Day Grid Computation
  const calendarDays = useMemo(() => {
    const year = currentMonthDate.getFullYear();
    const month = currentMonthDate.getMonth();

    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const days = [];

    // Previous month filler days
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      days.push({
        dateNumber: daysInPrevMonth - i,
        dateString: '',
        isCurrentMonth: false,
        isToday: false,
        events: [] as ScheduleItem[],
      });
    }

    const todayStr = new Date().toISOString().split('T')[0];

    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayEvents = schedulesList.filter((s) => s.assessment_date === dateStr);

      days.push({
        dateNumber: day,
        dateString: dateStr,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        events: dayEvents,
      });
    }

    // Next month filler days to complete 35 or 42 grid
    const remaining = 42 - days.length;
    for (let i = 1; i <= (remaining >= 7 ? remaining - 7 : remaining); i++) {
      days.push({
        dateNumber: i,
        dateString: '',
        isCurrentMonth: false,
        isToday: false,
        events: [] as ScheduleItem[],
      });
    }

    return days;
  }, [currentMonthDate, schedulesList]);

  // Reset Create Form
  const resetForm = () => {
    setFormCenterId('');
    setFormQualId('');
    setFormAssessorId('');
    setFormNotes('');
    setFormCandidates(10);
  };

  // Create Schedule Submit
  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formCenterId) {
      toast.error('Please select an assessment center');
      return;
    }
    if (!formQualId) {
      toast.error('Please select an accredited qualification');
      return;
    }
    if (!formAssessorId) {
      toast.error('Please assign a certified assessor');
      return;
    }
    if (!formDate) {
      toast.error('Please select an assessment date');
      return;
    }

    if (selectedAssessorDetails?.is_booked) {
      toast.error('Assessor already has an active assessment on this date. Please resolve the conflict.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/admin/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institution_id: formCenterId,
          qualification_id: formQualId,
          practitioner_id: formAssessorId,
          assessment_date: formDate,
          start_time: formStartTime,
          end_time: formEndTime,
          candidate_count: formCandidates,
          venue_notes: formNotes || null,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to create assessment schedule');
      }

      toast.success('Assessment schedule created successfully');
      setIsCreateModalOpen(false);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ['admin-schedules'] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to create schedule');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Update Schedule Status
  const handleUpdateStatus = async (id: string, newStatus: ScheduleItem['status']) => {
    try {
      const res = await fetch(`/api/admin/schedules/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to update status');

      toast.success(`Schedule status marked as ${newStatus}`);
      queryClient.invalidateQueries({ queryKey: ['admin-schedules'] });
      if (selectedScheduleDetail && selectedScheduleDetail.id === id) {
        setSelectedScheduleDetail((prev) => (prev ? { ...prev, status: newStatus } : null));
      }
    } catch (err: any) {
      toast.error(err.message || 'Error updating status');
    }
  };

  // Submit Cancellation
  const handleConfirmCancel = async () => {
    if (!cancelTargetId) return;
    try {
      const res = await fetch(`/api/admin/schedules/${cancelTargetId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'Cancelled',
          cancellation_reason: cancellationReason || 'Cancelled by administrator',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to cancel schedule');

      toast.success('Schedule cancelled');
      setCancelTargetId(null);
      setCancellationReason('');
      queryClient.invalidateQueries({ queryKey: ['admin-schedules'] });
      if (selectedScheduleDetail && selectedScheduleDetail.id === cancelTargetId) {
        setSelectedScheduleDetail((prev) =>
          prev
            ? {
                ...prev,
                status: 'Cancelled',
                cancellation_reason: cancellationReason,
              }
            : null
        );
      }
    } catch (err: any) {
      toast.error(err.message || 'Error cancelling schedule');
    }
  };

  // Delete Schedule
  const handleDeleteSchedule = async (id: string) => {
    if (!window.confirm('Are you sure you want to permanently delete this assessment schedule?')) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/schedules/${id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to delete schedule');

      toast.success('Schedule deleted successfully');
      setSelectedScheduleDetail(null);
      queryClient.invalidateQueries({ queryKey: ['admin-schedules'] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete schedule');
    }
  };

  // Status Badge Helper
  const renderStatusBadge = (status: ScheduleItem['status']) => {
    let bg = 'bg-blue-50 text-blue-700 border-blue-200';
    if (status === 'In Progress') bg = 'bg-amber-50 text-amber-700 border-amber-200';
    if (status === 'Completed') bg = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'Cancelled') bg = 'bg-red-50 text-red-700 border-red-200';
    if (status === 'Rescheduled') bg = 'bg-purple-50 text-purple-700 border-purple-200';

    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${bg}`}>
        {status}
      </span>
    );
  };

  return (
    <div className="space-y-5 pb-12">
      {/* 1. TOP HEADER & PRIMARY ACTIONS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Assessment Scheduling</h1>
            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold">
              TESDA DavSur
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Coordinate certified TVET competency assessors with accredited assessment centers and designated qualifications.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* View mode toggle */}
          <div className="inline-flex items-center p-0.5 rounded-lg border border-slate-200 bg-slate-100">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'calendar'
                  ? 'bg-white text-[#1D4ED8] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'list'
                  ? 'bg-white text-[#1D4ED8] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
              <span>Roster List</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => refetchSchedules()}
            className="h-9 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              resetForm();
              setIsCreateModalOpen(true);
            }}
            className="h-9 px-3.5 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>New Schedule</span>
          </button>
        </div>
      </div>

      {/* 2. TOP METRIC STRIP (4 KPI Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Upcoming Sessions</span>
            <Clock className="w-4 h-4 text-[#1D4ED8]" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-2">{stats.scheduled}</div>
          <p className="text-[11px] text-slate-500 mt-1">Confirmed testing schedules</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Deployed Assessors</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-2">{stats.uniqueAssessors}</div>
          <p className="text-[11px] text-slate-500 mt-1">Certified practitioners active</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Candidate Capacity</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-2">{stats.candidatesTotal}</div>
          <p className="text-[11px] text-slate-500 mt-1">Total examinee slots assigned</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Completed Assessments</span>
            <ShieldCheck className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-2">{stats.completed}</div>
          <p className="text-[11px] text-slate-500 mt-1">Successfully concluded events</p>
        </div>
      </div>

      {/* 3. CALENDAR VIEW OR LIST ROSTER VIEW */}
      {viewMode === 'calendar' ? (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          {/* Calendar Month Navigation Header */}
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {currentMonthDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
              </h2>
              <span className="text-xs text-slate-500">
                ({schedulesList.length} session{schedulesList.length === 1 ? '' : 's'})
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                className="w-8 h-8 rounded-md border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleTodayMonth}
                className="h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next month"
                className="w-8 h-8 rounded-md border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Days of week header */}
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-100/60 text-center text-xs font-semibold text-slate-600 py-2">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 bg-slate-50/40">
            {calendarDays.map((day, idx) => (
              <div
                key={`cal-day-${idx}`}
                className={`min-h-[110px] p-2 flex flex-col justify-between transition-colors ${
                  day.isCurrentMonth ? 'bg-white hover:bg-blue-50/20' : 'bg-slate-50/60 text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-mono font-bold w-6 h-6 rounded-full flex items-center justify-center ${
                      day.isToday
                        ? 'bg-[#1D4ED8] text-white shadow-xs'
                        : day.isCurrentMonth
                          ? 'text-slate-800'
                          : 'text-slate-400'
                    }`}
                  >
                    {day.dateNumber}
                  </span>

                  {day.isCurrentMonth && (
                    <button
                      type="button"
                      onClick={() => {
                        resetForm();
                        setFormDate(day.dateString);
                        setIsCreateModalOpen(true);
                      }}
                      className="opacity-0 hover:opacity-100 text-[10px] text-blue-600 font-semibold p-1 transition-opacity"
                      title="Schedule on this date"
                    >
                      + Add
                    </button>
                  )}
                </div>

                {/* Event Pills */}
                <div className="space-y-1 mt-1.5 flex-1">
                  {day.events.slice(0, 2).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedScheduleDetail(item)}
                      className={`w-full text-left p-1.5 rounded text-[11px] leading-tight truncate transition-all block border ${
                        item.status === 'Completed'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:border-emerald-300'
                          : item.status === 'In Progress'
                            ? 'bg-amber-50 border-amber-200 text-amber-800 hover:border-amber-300'
                            : item.status === 'Cancelled'
                              ? 'bg-slate-100 border-slate-200 text-slate-500 line-through'
                              : 'bg-blue-50 border-blue-200 text-blue-900 hover:border-blue-300'
                      }`}
                    >
                      <div className="font-semibold truncate">{item.qualification_title}</div>
                      <div className="text-[10px] opacity-80 truncate">{item.assessor_name}</div>
                    </button>
                  ))}

                  {day.events.length > 2 && (
                    <span className="text-[10px] font-semibold text-slate-500 block text-right">
                      +{day.events.length - 2} more
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* LIST / TABLE VIEW */
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          {/* Filters Bar */}
          <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search center, qualification, assessor, notes..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-9 pl-9 pr-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-700 focus:outline-none focus:border-blue-600"
              >
                <option value="all">All Statuses</option>
                <option value="Scheduled">Scheduled</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <select
                value={selectedCenterFilter}
                onChange={(e) => setSelectedCenterFilter(e.target.value)}
                className="h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-700 max-w-[200px] truncate focus:outline-none focus:border-blue-600"
              >
                <option value="all">All Assessment Centers</option>
                {availableCenters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.assessment_center}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100/75 border-b border-slate-200 font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Date & Time</th>
                  <th className="py-2.5 px-3">Assessment Center</th>
                  <th className="py-2.5 px-3">Qualification</th>
                  <th className="py-2.5 px-3">Assessor / Practitioner</th>
                  <th className="py-2.5 px-3">Candidates</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedulesLoading ? (
                  <tr>
                    <td colSpan={7} className="text-center py-10 text-slate-500">
                      Loading assessment schedules...
                    </td>
                  </tr>
                ) : schedulesList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-slate-500">
                      No assessment schedules found matching the active criteria.
                    </td>
                  </tr>
                ) : (
                  schedulesList.map((item) => (
                    <tr key={item.id} className="hover:bg-blue-50/20 transition-colors">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatReadableDate(item.assessment_date)}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {item.start_time?.slice(0, 5)} - {item.end_time?.slice(0, 5)}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 max-w-[220px]">
                        <div className="font-semibold text-slate-900 truncate">{item.assessment_center}</div>
                        <div className="text-[11px] text-slate-500 truncate">{item.center_address}</div>
                      </td>

                      <td className="py-2.5 px-3 max-w-[200px]">
                        <div className="font-semibold text-blue-900 truncate">{item.qualification_title}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {item.center_accreditation_number || 'Accredited'}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 max-w-[200px]">
                        <div className="font-semibold text-slate-900 truncate">{item.assessor_name}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {item.assessor_designation || item.assessor_company || 'Certified Assessor'}
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <span className="font-mono font-bold text-slate-800">{item.candidate_count}</span>
                        <span className="text-slate-500 text-[11px]"> slots</span>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">{renderStatusBadge(item.status)}</td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item)}
                            className="h-7 px-2.5 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 font-medium text-xs transition-colors inline-flex items-center gap-1"
                            title="Edit schedule details"
                          >
                            <Pencil className="w-3 h-3 text-amber-700" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedScheduleDetail(item)}
                            className="h-7 px-2.5 rounded bg-slate-100 hover:bg-blue-100 text-blue-700 font-medium text-xs transition-colors"
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. MODAL: CREATE ASSESSMENT SCHEDULE */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-[#1D4ED8]" />
                <h3 className="font-bold text-slate-900 text-base">Schedule Competency Assessment</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSchedule} className="p-5 space-y-4 max-h-[calc(100vh-160px)] overflow-y-auto">
              {/* Step 1: Select Assessment Center */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  1. Assessment Center (Venue) <span className="text-red-500">*</span>
                </label>
                <select
                  value={formCenterId}
                  onChange={(e) => {
                    setFormCenterId(e.target.value);
                    setFormQualId('');
                    setFormAssessorId('');
                  }}
                  required
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                >
                  <option value="">-- Choose an Accredited Assessment Center --</option>
                  {availableCenters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.assessment_center} &middot; {c.address}
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 2: Select Qualification */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  2. Qualification to Assess <span className="text-red-500">*</span>
                </label>
                <select
                  value={formQualId}
                  onChange={(e) => {
                    setFormQualId(e.target.value);
                    setFormAssessorId('');
                  }}
                  required
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                >
                  <option value="">-- Choose Qualification to Assess --</option>
                  {selectedCenterQualifications.length > 0 && (
                    <optgroup label="Accredited for Selected Assessment Venue">
                      {selectedCenterQualifications.map((q) => (
                        <option key={`center-${q.id}`} value={q.id}>
                          {q.title} (Accredited: {q.accreditation_number})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label={selectedCenterQualifications.length > 0 ? "Other Registered Qualifications (Davao del Sur)" : "All Qualifications in Davao del Sur"}>
                    {allQualifications
                      .filter((aq) => !selectedCenterQualifications.some((cq) => cq.id === aq.id))
                      .map((q) => (
                        <option key={`all-${q.id}`} value={q.id}>
                          {q.title} {q.sector ? `[${q.sector}]` : ''}
                        </option>
                      ))}
                  </optgroup>
                </select>
              </div>

              {/* Step 3: Select Certified Assessor */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    3. Certified Assessor <span className="text-red-500">*</span>
                  </label>
                  {assessorsLoading && <span className="text-[11px] text-blue-600 animate-pulse">Loading certified assessors...</span>}
                </div>
                <select
                  value={formAssessorId}
                  onChange={(e) => setFormAssessorId(e.target.value)}
                  disabled={!formQualId || assessorsLoading}
                  required
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                >
                  <option value="">
                    {!formQualId
                      ? '-- First select a Qualification above --'
                      : eligibleAssessors.length === 0
                        ? '-- No certified assessors found for this qualification --'
                        : `-- Select Certified Assessor (${eligibleAssessors.length} available across province) --`}
                  </option>
                  {eligibleAssessors.map((a) => (
                    <option key={a.id} value={a.id} disabled={a.is_booked}>
                      {a.full_name} &middot; {a.company_name ? a.company_name : 'Independent Assessor'} ({a.accreditation_number}){a.is_booked ? ' [ALREADY BOOKED]' : ''}
                    </option>
                  ))}
                </select>

                <p className="mt-1.5 text-[11px] text-slate-500 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span><strong>Province-Wide Deployment:</strong> All certified TVET assessors across Davao del Sur are eligible. Assessors are independent practitioners and not limited to their affiliated institution.</span>
                </p>

                {/* Conflict / Compliance Banner */}
                {selectedAssessorDetails && (
                  <div className="mt-2 text-xs rounded-lg p-2.5 border transition-all">
                    {selectedAssessorDetails.is_booked ? (
                      <div className="bg-red-50 border-red-200 text-red-800 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block font-semibold">Scheduling Conflict Detected</strong>
                          Assessor is already booked at {selectedAssessorDetails.booking_conflict?.center_name} ({selectedAssessorDetails.booking_conflict?.time}). Please choose another date or assessor.
                        </div>
                      </div>
                    ) : selectedAssessorDetails.accreditation_status === 'Expiring Soon' ? (
                      <div className="bg-amber-50 border-amber-200 text-amber-800 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block font-semibold">Accreditation Expiring Soon</strong>
                          <span>{selectedAssessorDetails.full_name} &middot; {selectedAssessorDetails.company_name || 'Independent'} ({selectedAssessorDetails.accreditation_number}) &mdash; expires on {formatReadableDate(selectedAssessorDetails.valid_until)}. Valid for this assignment.</span>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-emerald-50 border-emerald-200 text-emerald-800 flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block font-semibold">Assessor Certified & Available</strong>
                          <span>{selectedAssessorDetails.full_name} &middot; {selectedAssessorDetails.company_name || 'Independent'} ({selectedAssessorDetails.accreditation_number}). No scheduling conflicts.</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Step 4: Date, Time & Candidate Capacity */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Assessment Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    required
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Time Window
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="time"
                      value={formStartTime}
                      onChange={(e) => setFormStartTime(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                    />
                    <span className="text-slate-400 text-xs">-</span>
                    <input
                      type="time"
                      value={formEndTime}
                      onChange={(e) => setFormEndTime(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Candidate Slots
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={formCandidates}
                    onChange={(e) => setFormCandidates(parseInt(e.target.value, 10) || 10)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 font-mono"
                  />
                </div>
              </div>

              {/* Step 5: Venue Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Venue Notes / Workshop Room (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Building C, Practical Assessment Workshop Area"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                />
              </div>

              {/* Submit Buttons */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || selectedAssessorDetails?.is_booked}
                  className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors shadow-xs"
                >
                  {isSubmitting ? 'Creating Schedule...' : 'Confirm Assessment Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. SLIDE-OVER / MODAL: SCHEDULE DETAILS */}
      {selectedScheduleDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-[#1D4ED8]" />
                <h3 className="font-bold text-slate-900 text-base">Assessment Schedule Slip</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedScheduleDetail(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[calc(100vh-160px)] overflow-y-auto text-xs">
              {/* Header Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Session Status
                  </span>
                  <div className="mt-1">{renderStatusBadge(selectedScheduleDetail.status)}</div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Scheduled Date & Time
                  </span>
                  <span className="font-bold text-slate-900 text-sm">
                    {formatReadableDate(selectedScheduleDetail.assessment_date)}
                  </span>
                  <span className="text-slate-500 block font-mono text-[11px]">
                    {selectedScheduleDetail.start_time?.slice(0, 5)} - {selectedScheduleDetail.end_time?.slice(0, 5)}
                  </span>
                </div>
              </div>

              {/* Assessment Center Details */}
              <div className="border border-slate-200 rounded-xl p-3.5 space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span>Assessment Venue</span>
                </span>
                <div className="font-bold text-slate-900 text-sm">{selectedScheduleDetail.assessment_center}</div>
                <div className="text-slate-600 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{selectedScheduleDetail.center_address}</span>
                </div>
                {selectedScheduleDetail.center_accreditation_number && (
                  <div className="text-[11px] text-slate-500 font-mono">
                    Venue Accreditation No: {selectedScheduleDetail.center_accreditation_number}
                  </div>
                )}
                {selectedScheduleDetail.venue_notes && (
                  <div className="mt-2 text-slate-700 bg-blue-50/40 p-2 rounded border border-blue-100">
                    <strong>Venue Notes:</strong> {selectedScheduleDetail.venue_notes}
                  </div>
                )}
              </div>

              {/* Qualification & Assessor Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-slate-200 rounded-xl p-3.5 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-blue-600" />
                    <span>Qualification</span>
                  </span>
                  <div className="font-bold text-slate-900 text-sm">{selectedScheduleDetail.qualification_title}</div>
                  <div className="text-slate-600">
                    Capacity: <strong className="font-mono">{selectedScheduleDetail.candidate_count}</strong> candidates
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-3.5 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Assigned Assessor</span>
                  </span>
                  <div className="font-bold text-slate-900 text-sm">{selectedScheduleDetail.assessor_name}</div>
                  {selectedScheduleDetail.assessor_accreditation_number && (
                    <div className="text-[11px] text-slate-500 font-mono">
                      Accred No: {selectedScheduleDetail.assessor_accreditation_number}
                    </div>
                  )}
                  {selectedScheduleDetail.assessor_valid_until && (
                    <div className="text-[11px] text-emerald-700">
                      Valid until: {formatReadableDate(selectedScheduleDetail.assessor_valid_until)}
                    </div>
                  )}
                </div>
              </div>

              {/* Status Action Buttons */}
              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const item = selectedScheduleDetail;
                      handleOpenEdit(item);
                    }}
                    className="h-8 px-2.5 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 font-medium inline-flex items-center gap-1 transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5 text-amber-700" />
                    <span>Edit Schedule</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="h-8 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1 transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Slip</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSchedule(selectedScheduleDetail.id)}
                    className="h-8 px-2.5 rounded border border-red-200 bg-white hover:bg-red-50 text-red-600 font-medium inline-flex items-center gap-1 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {selectedScheduleDetail.status === 'Scheduled' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(selectedScheduleDetail.id, 'In Progress')}
                      className="h-8 px-3 rounded bg-amber-500 hover:bg-amber-600 text-white font-semibold transition-colors"
                    >
                      Start Assessment
                    </button>
                  )}

                  {selectedScheduleDetail.status === 'In Progress' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(selectedScheduleDetail.id, 'Completed')}
                      className="h-8 px-3 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors"
                    >
                      Mark Completed
                    </button>
                  )}

                  {selectedScheduleDetail.status !== 'Cancelled' && selectedScheduleDetail.status !== 'Completed' && (
                    <button
                      type="button"
                      onClick={() => setCancelTargetId(selectedScheduleDetail.id)}
                      className="h-8 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium transition-colors"
                    >
                      Cancel...
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL: CANCELLATION PROMPT */}
      {cancelTargetId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-4">
            <h3 className="font-bold text-slate-900 text-sm">Cancel Assessment Schedule</h3>
            <p className="text-xs text-slate-500">
              Please specify the operational reason for cancelling this assessment session (e.g. Assessor unavailable, center power outage, candidate quorum not met).
            </p>
            <textarea
              rows={3}
              placeholder="Cancellation justification..."
              value={cancellationReason}
              onChange={(e) => setCancellationReason(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCancelTargetId(null);
                  setCancellationReason('');
                }}
                className="px-3 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="px-3.5 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. MODAL: EDIT ASSESSMENT SCHEDULE */}
      {isEditModalOpen && editingSchedule && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Pencil className="w-5 h-5 text-amber-600" />
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Edit Assessment Schedule</h3>
                  <p className="text-[11px] text-slate-500">
                    Modify session date, assigned assessor, candidate capacity, or operational status.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingSchedule(null);
                }}
                className="text-slate-400 hover:text-slate-700 p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4 max-h-[calc(100vh-160px)] overflow-y-auto">
              {/* Step 1: Assessment Center Venue */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  1. Assessment Center (Venue) <span className="text-red-500">*</span>
                </label>
                <select
                  value={editCenterId}
                  onChange={(e) => {
                    setEditCenterId(e.target.value);
                  }}
                  required
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                >
                  <option value="">-- Choose an Accredited Assessment Center --</option>
                  {availableCenters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.assessment_center} &middot; {c.address}
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 2: Qualification to Assess */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  2. Qualification to Assess <span className="text-red-500">*</span>
                </label>
                <select
                  value={editQualId}
                  onChange={(e) => {
                    setEditQualId(e.target.value);
                    setEditAssessorId('');
                  }}
                  required
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                >
                  <option value="">-- Choose Qualification to Assess --</option>
                  {selectedEditCenterQualifications.length > 0 && (
                    <optgroup label="Accredited for Selected Assessment Venue">
                      {selectedEditCenterQualifications.map((q) => (
                        <option key={`edit-center-${q.id}`} value={q.id}>
                          {q.title} (Accredited: {q.accreditation_number})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label={selectedEditCenterQualifications.length > 0 ? "Other Registered Qualifications (Davao del Sur)" : "All Qualifications in Davao del Sur"}>
                    {allQualifications
                      .filter((aq) => !selectedEditCenterQualifications.some((cq) => cq.id === aq.id))
                      .map((q) => (
                        <option key={`edit-all-${q.id}`} value={q.id}>
                          {q.title} {q.sector ? `[${q.sector}]` : ''}
                        </option>
                      ))}
                  </optgroup>
                </select>
              </div>

              {/* Step 3: Certified Assessor */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    3. Assigned Certified Assessor <span className="text-red-500">*</span>
                  </label>
                  {editAssessorsLoading && <span className="text-[11px] text-blue-600 animate-pulse">Loading certified assessors...</span>}
                </div>
                <select
                  value={editAssessorId}
                  onChange={(e) => setEditAssessorId(e.target.value)}
                  disabled={!editQualId || editAssessorsLoading}
                  required
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                >
                  <option value="">
                    {!editQualId
                      ? '-- First select a Qualification above --'
                      : editAssessors.length === 0
                        ? '-- No certified assessors found for this qualification --'
                        : `-- Select Certified Assessor (${editAssessors.length} available across province) --`}
                  </option>
                  {editAssessors.map((a) => {
                    const isSelfCurrent = a.id === editingSchedule.practitioner_id && editDate === editingSchedule.assessment_date;
                    const isBooked = a.is_booked && !isSelfCurrent;
                    return (
                      <option key={a.id} value={a.id} disabled={isBooked}>
                        {a.full_name} &middot; {a.company_name ? a.company_name : 'Independent Assessor'} ({a.accreditation_number}){isBooked ? ' [ALREADY BOOKED]' : isSelfCurrent ? ' (CURRENT)' : ''}
                      </option>
                    );
                  })}
                </select>

                <p className="mt-1.5 text-[11px] text-slate-500 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span><strong>Province-Wide Deployment:</strong> Certified assessors are not restricted to their registered institution and can be reassigned anywhere in Davao del Sur.</span>
                </p>

                {/* Conflict / Compliance Banner */}
                {selectedEditAssessorDetails && (
                  <div className="mt-2 text-xs rounded-lg p-2.5 border transition-all">
                    {selectedEditAssessorDetails.is_booked &&
                    !(selectedEditAssessorDetails.id === editingSchedule.practitioner_id && editDate === editingSchedule.assessment_date) ? (
                      <div className="bg-red-50 border-red-200 text-red-800 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block font-semibold">Scheduling Conflict Detected</strong>
                          Assessor is already booked at {selectedEditAssessorDetails.booking_conflict?.center_name} ({selectedEditAssessorDetails.booking_conflict?.time}). Please choose another date or assessor.
                        </div>
                      </div>
                    ) : selectedEditAssessorDetails.accreditation_status === 'Expiring Soon' ? (
                      <div className="bg-amber-50 border-amber-200 text-amber-800 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block font-semibold">Accreditation Expiring Soon</strong>
                          <span>{selectedEditAssessorDetails.full_name} &middot; {selectedEditAssessorDetails.company_name || 'Independent'} ({selectedEditAssessorDetails.accreditation_number}) &mdash; expires on {formatReadableDate(selectedEditAssessorDetails.valid_until)}. Valid for this assignment.</span>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-emerald-50 border-emerald-200 text-emerald-800 flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block font-semibold">Assessor Certified & Available</strong>
                          <span>{selectedEditAssessorDetails.full_name} &middot; {selectedEditAssessorDetails.company_name || 'Independent'} ({selectedEditAssessorDetails.accreditation_number}). No scheduling conflicts.</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Step 4: Date, Time & Candidate Capacity */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Assessment Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    required
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Time Window
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="time"
                      value={editStartTime}
                      onChange={(e) => setEditStartTime(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                    />
                    <span className="text-slate-400 text-xs">-</span>
                    <input
                      type="time"
                      value={editEndTime}
                      onChange={(e) => setEditEndTime(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Candidate Capacity <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={editCandidates}
                    onChange={(e) => setEditCandidates(parseInt(e.target.value) || 1)}
                    required
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 font-mono"
                  />
                </div>
              </div>

              {/* Step 5: Session Status & Cancellation Reason */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Session Status <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as any)}
                    required
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Rescheduled">Rescheduled</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>

                {editStatus === 'Cancelled' ? (
                  <div>
                    <label className="block text-xs font-bold text-red-700 uppercase tracking-wider mb-1">
                      Cancellation Reason <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Assessor emergency, typhoon signal"
                      value={editCancellationReason}
                      onChange={(e) => setEditCancellationReason(e.target.value)}
                      required
                      className="w-full h-9 px-3 rounded-lg border border-red-300 bg-red-50/30 text-xs text-slate-900 focus:outline-none focus:border-red-600"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Venue Notes / Room (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Workshop Lab 2, Building B"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                    />
                  </div>
                )}
              </div>

              {/* Venue Notes if Cancelled */}
              {editStatus === 'Cancelled' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Venue Notes / Room (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Workshop Lab 2, Building B"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                  />
                </div>
              )}

              {/* Submit Buttons */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditModalOpen(false);
                    setEditingSchedule(null);
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isSavingEdit ||
                    (selectedEditAssessorDetails?.is_booked &&
                      !(
                        selectedEditAssessorDetails.id === editingSchedule.practitioner_id &&
                        editDate === editingSchedule.assessment_date
                      ))
                  }
                  className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors shadow-xs"
                >
                  {isSavingEdit ? 'Saving Changes...' : 'Save Schedule Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
