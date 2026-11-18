'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  MapPin,
  Phone,
  Plus,
  X,
  Pencil,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { invalidateTvetQueries } from '@/lib/hooks/useTvetData';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { useHybridLoadMore } from '@/lib/hooks/useHybridLoadMore';
import { LoadMoreTrigger } from '@/components/common/LoadMoreTrigger';
import {
  EvidenceUploadField,
  EvidenceBadgeButton,
  EvidencePreviewModal,
  UploadedEvidenceMeta,
} from '@/components/admin/EvidenceControls';

const COMMON_SECTORS = [
  'Metals and Engineering',
  'Automotive and Land Transportation',
  'Tourism (Hotel and Restaurant)',
  'Construction',
  'Agriculture, Forestry and Fishery',
  'Human Health / Health Care',
  'Information and Communication Technology',
  'Electrical and Electronics',
  'Social, Community Development and Other Services',
  'Processed Food and Beverages',
  'Garments',
];

interface RawProgramRow {
  program_id: string | null;
  institution_id: string;
  institution_name: string;
  address: string;
  telephone?: string;
  center_manager?: string;
  latitude?: number;
  longitude?: number;
  congressional_district?: string;
  institution_type?: string;
  institution_classification?: string;
  center_evidence_file_id?: string | null;
  center_evidence_name?: string | null;
  center_evidence_mime?: string | null;
  sector?: string | null;
  course_name?: string | null;
  duration?: string | null;
  program_reg_no?: string | null;
  date_issued?: string | null;
  status?: string | null;
  evidence_file_id?: string | null;
  evidence_name?: string | null;
  evidence_mime?: string | null;
}

interface CourseItem {
  program_id: string;
  institution_id: string;
  course_name: string;
  sector: string;
  duration?: string;
  program_reg_no: string;
  date_issued?: string;
  status: string;
  evidence_file_id?: string | null;
  evidence_name?: string | null;
  evidence_mime?: string | null;
}

interface GroupedInstitution {
  id: string;
  institution_id: string;
  institution_name: string;
  address: string;
  telephone?: string;
  center_manager?: string;
  latitude?: number;
  longitude?: number;
  congressional_district?: string;
  institution_type?: string;
  institution_classification?: string;
  evidence_file_id?: string | null;
  evidence_name?: string | null;
  evidence_mime?: string | null;
  sectors: string[];
  totalCourses: number;
  wtrCount: number;
  rtpCount: number;
  courses: CourseItem[];
}

interface CenterFormState {
  institution_id?: string;
  institution_name: string;
  address: string;
  telephone: string;
  center_manager: string;
  congressional_district: string;
  institution_type: string;
  institution_classification: string;
  latitude: string;
  longitude: string;
  course_name: string;
  sector: string;
  duration: string;
  program_reg_no: string;
  date_issued: string;
  status: string;
  evidence: UploadedEvidenceMeta | null;
}

interface CourseFormState {
  program_id?: string;
  institution_id: string;
  institutionName: string;
  course_name: string;
  sector: string;
  duration: string;
  program_reg_no: string;
  date_issued: string;
  status: string;
  evidence: UploadedEvidenceMeta | null;
}

type DeleteTarget =
  | { kind: 'center'; id: string; label: string }
  | { kind: 'course'; id: string; label: string };

const EMPTY_CENTER_FORM: CenterFormState = {
  institution_name: '',
  address: '',
  telephone: '',
  center_manager: '',
  congressional_district: 'District 1',
  institution_type: 'Private',
  institution_classification: 'TVI',
  latitude: '',
  longitude: '',
  course_name: '',
  sector: 'Tourism (Hotel and Restaurant)',
  duration: '',
  program_reg_no: '',
  date_issued: '',
  status: 'WTR',
  evidence: null,
};

export default function AdminProgramsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [statusFilter, setStatusFilter] = useState<'all' | 'WTR' | 'RTP'>('all');
  const [selectedInstitutionId, setSelectedInstitutionId] = useState<string | null>(null);

  const [centerModal, setCenterModal] = useState<{
    mode: 'create' | 'edit';
    form: CenterFormState;
  } | null>(null);
  const [courseModal, setCourseModal] = useState<{
    mode: 'create' | 'edit';
    form: CourseFormState;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [previewEvidence, setPreviewEvidence] = useState<UploadedEvidenceMeta | null>(null);
  const [saving, setSaving] = useState(false);

  const {
    data: rawPrograms = [],
    isLoading: loading,
    refetch: fetchPrograms,
  } = useQuery<RawProgramRow[]>({
    queryKey: ['admin-programs', debouncedSearch],
    queryFn: async () => {
      const res = await fetch(
        `/api/admin/programs?search=${encodeURIComponent(debouncedSearch)}&limit=1000`
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      return data.data || [];
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewEvidence) setPreviewEvidence(null);
        else if (deleteTarget) setDeleteTarget(null);
        else if (courseModal) setCourseModal(null);
        else if (centerModal) setCenterModal(null);
        else setSelectedInstitutionId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewEvidence, deleteTarget, courseModal, centerModal]);

  const groupedInstitutions = useMemo<GroupedInstitution[]>(() => {
    const map = new Map<string, GroupedInstitution>();

    rawPrograms.forEach((p) => {
      const key = p.institution_id || p.institution_name.trim().toLowerCase();
      const hasCourse = Boolean(p.program_id && p.course_name);
      const isWtr =
        (p.status || 'WTR') === 'WTR' || (p.status || '').toUpperCase().includes('WTR');

      const courseItem: CourseItem | null = hasCourse
        ? {
            program_id: p.program_id!,
            institution_id: p.institution_id,
            course_name: p.course_name!,
            sector: p.sector || 'General TVET',
            duration: p.duration || undefined,
            program_reg_no: p.program_reg_no || '',
            date_issued: p.date_issued || undefined,
            status: p.status || 'WTR',
            evidence_file_id: p.evidence_file_id || null,
            evidence_name: p.evidence_name || null,
            evidence_mime: p.evidence_mime || null,
          }
        : null;

      if (!map.has(key)) {
        map.set(key, {
          id: key,
          institution_id: p.institution_id,
          institution_name: p.institution_name,
          address: p.address || 'Davao del Sur',
          telephone: p.telephone,
          center_manager: p.center_manager,
          latitude: p.latitude,
          longitude: p.longitude,
          congressional_district: p.congressional_district,
          institution_type: p.institution_type,
          institution_classification: p.institution_classification,
          evidence_file_id: p.center_evidence_file_id || null,
          evidence_name: p.center_evidence_name || null,
          evidence_mime: p.center_evidence_mime || null,
          sectors: hasCourse && p.sector ? [p.sector] : [],
          totalCourses: courseItem ? 1 : 0,
          wtrCount: courseItem ? (isWtr ? 1 : 0) : 0,
          rtpCount: courseItem ? (isWtr ? 0 : 1) : 0,
          courses: courseItem ? [courseItem] : [],
        });
      } else {
        const existing = map.get(key)!;
        if (courseItem) {
          existing.totalCourses += 1;
          if (isWtr) existing.wtrCount += 1;
          else existing.rtpCount += 1;

          if (p.sector && !existing.sectors.includes(p.sector)) {
            existing.sectors.push(p.sector);
          }
          existing.courses.push(courseItem);
        }
      }
    });

    return Array.from(map.values()).sort((a, b) =>
      a.institution_name.localeCompare(b.institution_name)
    );
  }, [rawPrograms]);

  const filteredInstitutions = useMemo(() => {
    return groupedInstitutions.filter((inst) => {
      if (statusFilter === 'WTR' && inst.wtrCount === 0) return false;
      if (statusFilter === 'RTP' && inst.rtpCount === 0) return false;
      return true;
    });
  }, [groupedInstitutions, statusFilter]);

  const filteredTotalCourses = useMemo(
    () => filteredInstitutions.reduce((acc, inst) => acc + inst.totalCourses, 0),
    [filteredInstitutions]
  );

  const {
    visibleCount,
    hasMore,
    isWaitingForManualClick,
    isLoadingMore,
    loadNextBatch,
    loadAll,
    sentinelRef,
    remainingCount,
  } = useHybridLoadMore({
    totalItems: filteredInstitutions.length,
    initialBatchSize: 20,
    batchIncrement: 20,
    maxAutoBatches: 2,
    scrollThreshold: 200,
  });

  const displayedInstitutions = useMemo(
    () => filteredInstitutions.slice(0, visibleCount),
    [filteredInstitutions, visibleCount]
  );

  const stats = useMemo(() => {
    const uniqueInstitutions = groupedInstitutions.length;
    let totalPrograms = 0;
    let wtr = 0;
    let rtp = 0;

    rawPrograms.forEach((p) => {
      if (!p.program_id) return;
      totalPrograms++;
      if (p.status === 'WTR' || (p.status || '').toUpperCase().includes('WTR')) wtr++;
      else rtp++;
    });

    return { totalPrograms, uniqueInstitutions, wtr, rtp };
  }, [rawPrograms, groupedInstitutions]);

  const selectedInstitution = useMemo(() => {
    if (!selectedInstitutionId) return null;
    return groupedInstitutions.find((inst) => inst.id === selectedInstitutionId) || null;
  }, [groupedInstitutions, selectedInstitutionId]);

  const openCreateCenterModal = () => {
    setCenterModal({ mode: 'create', form: { ...EMPTY_CENTER_FORM } });
  };

  const openEditCenterModal = (inst: GroupedInstitution) => {
    setCenterModal({
      mode: 'edit',
      form: {
        institution_id: inst.institution_id,
        institution_name: inst.institution_name,
        address: inst.address,
        telephone: inst.telephone || '',
        center_manager: inst.center_manager || '',
        congressional_district: inst.congressional_district || '',
        institution_type: inst.institution_type || 'Private',
        institution_classification: inst.institution_classification || 'TVI',
        latitude: inst.latitude !== undefined && inst.latitude !== null ? String(inst.latitude) : '',
        longitude: inst.longitude !== undefined && inst.longitude !== null ? String(inst.longitude) : '',
        course_name: '',
        sector: 'Tourism (Hotel and Restaurant)',
        duration: '',
        program_reg_no: '',
        date_issued: '',
        status: 'WTR',
        evidence: inst.evidence_file_id
          ? {
              id: inst.evidence_file_id,
              file_name: inst.evidence_name || 'Center Evidence',
              mime_type: inst.evidence_mime || 'application/pdf',
            }
          : null,
      },
    });
  };

  const openAddCourseModal = (inst: GroupedInstitution) => {
    setCourseModal({
      mode: 'create',
      form: {
        institution_id: inst.institution_id,
        institutionName: inst.institution_name,
        course_name: '',
        sector: inst.sectors[0] || 'Tourism (Hotel and Restaurant)',
        duration: '',
        program_reg_no: '',
        date_issued: new Date().toISOString().slice(0, 10),
        status: 'WTR',
        evidence: null,
      },
    });
  };

  const openEditCourseModal = (inst: GroupedInstitution, course: CourseItem) => {
    const isRtp = (course.status || '').toUpperCase().includes('RTP');
    setCourseModal({
      mode: 'edit',
      form: {
        program_id: course.program_id,
        institution_id: inst.institution_id,
        institutionName: inst.institution_name,
        course_name: course.course_name,
        sector: course.sector,
        duration: course.duration || '',
        program_reg_no: course.program_reg_no || '',
        date_issued: course.date_issued ? course.date_issued.slice(0, 10) : '',
        status: isRtp ? 'Recognized TVET Program (RTP)' : 'WTR',
        evidence: course.evidence_file_id
          ? {
              id: course.evidence_file_id,
              file_name: course.evidence_name || 'Program Registration Evidence',
              mime_type: course.evidence_mime || 'application/pdf',
            }
          : null,
      },
    });
  };

  const handleSaveCenter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!centerModal) return;
    const isCreate = centerModal.mode === 'create';
    if (isCreate && !centerModal.form.evidence) {
      toast.error('Certification evidence required', {
        description: 'Please upload a certificate scan or PDF before saving new data.',
      });
      return;
    }

    setSaving(true);
    try {
      const { evidence, ...rest } = centerModal.form;
      const res = await fetch('/api/admin/programs', {
        method: isCreate ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...rest,
          evidence_file_id: evidence?.id ?? (isCreate ? null : undefined),
          evidence_name: evidence?.file_name ?? (isCreate ? null : undefined),
          evidence_mime: evidence?.mime_type ?? (isCreate ? null : undefined),
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(
          isCreate ? 'Training center created' : 'Training center updated',
          { description: centerModal.form.institution_name }
        );
        setCenterModal(null);
        invalidateTvetQueries(queryClient);
      } else {
        toast.error('Save failed', { description: json.error });
      }
    } catch (err: any) {
      toast.error('Network error', { description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseModal) return;
    const isCreate = courseModal.mode === 'create';
    if (isCreate && !courseModal.form.evidence) {
      toast.error('Certification evidence required', {
        description: 'Please upload a CTPR / registration certificate scan or PDF.',
      });
      return;
    }

    setSaving(true);
    try {
      const { evidence, ...rest } = courseModal.form;
      const res = await fetch('/api/admin/programs', {
        method: isCreate ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...rest,
          evidence_file_id: evidence?.id ?? (isCreate ? null : undefined),
          evidence_name: evidence?.file_name ?? (isCreate ? null : undefined),
          evidence_mime: evidence?.mime_type ?? (isCreate ? null : undefined),
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(
          isCreate ? 'Course added' : 'Course updated',
          { description: courseModal.form.course_name }
        );
        setCourseModal(null);
        invalidateTvetQueries(queryClient);
      } else {
        toast.error('Save failed', { description: json.error });
      }
    } catch (err: any) {
      toast.error('Network error', { description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (programId: string, currentStatus: string) => {
    const isWtr = currentStatus === 'WTR' || currentStatus.toUpperCase().includes('WTR');
    const newStatus = isWtr ? 'Recognized TVET Program (RTP)' : 'WTR';

    try {
      const res = await fetch('/api/admin/programs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ program_id: programId, status: newStatus }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success('Status updated', { description: newStatus });
        invalidateTvetQueries(queryClient);
      } else {
        toast.error('Update failed', { description: json.error });
      }
    } catch (e: any) {
      toast.error('Network error', { description: e.message });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const param =
        deleteTarget.kind === 'center'
          ? `institution_id=${encodeURIComponent(deleteTarget.id)}`
          : `program_id=${encodeURIComponent(deleteTarget.id)}`;
      const res = await fetch(`/api/admin/programs?${param}`, { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        toast.success(
          deleteTarget.kind === 'center' ? 'Training center deleted' : 'Course deleted',
          { description: deleteTarget.label }
        );
        if (deleteTarget.kind === 'center' && selectedInstitutionId === deleteTarget.id) {
          setSelectedInstitutionId(null);
        }
        setDeleteTarget(null);
        invalidateTvetQueries(queryClient);
      } else {
        toast.error('Delete failed', { description: json.error });
      }
    } catch (err: any) {
      toast.error('Network error', { description: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 pb-10">
      <datalist id="program-sector-options">
        {COMMON_SECTORS.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {/* 1. COMPACT HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
          Training Centers
        </h1>

        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search center, course, reg no..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-8 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-md focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => fetchPrograms()}
            className="h-8 w-8 rounded-md bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 flex items-center justify-center transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>

          <button
            type="button"
            onClick={openCreateCenterModal}
            className="h-8 px-3.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Center</span>
          </button>
        </div>
      </div>

      {/* 2. FILTER METRIC STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            {
              key: 'all',
              label: 'Training Centers',
              value: stats.uniqueInstitutions,
              sub: `${stats.totalPrograms} courses`,
            },
            {
              key: 'WTR',
              label: 'WTR Courses',
              value: stats.wtr,
              sub: 'With Training Reg.',
            },
            {
              key: 'RTP',
              label: 'RTP Courses',
              value: stats.rtp,
              sub: 'Recognized TVET',
            },
          ] as const
        ).map((card) => {
          const active = statusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setStatusFilter(card.key)}
              className={`text-left p-4 rounded-lg border transition-colors ${
                active
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
              }`}
            >
              <div
                className={`text-xs font-medium ${
                  active ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {card.label}
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums mt-1">
                {card.value.toLocaleString()}
              </div>
              <div
                className={`text-[11px] mt-1 tabular-nums ${
                  active ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {card.sub}
              </div>
            </button>
          );
        })}

        <div className="p-4 rounded-lg border border-slate-200 bg-white">
          <div className="text-xs font-medium text-slate-500">Total Courses</div>
          <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1">
            {stats.totalPrograms.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Registered compendium</div>
        </div>
      </div>

      {/* 3. TRAINING CENTERS TABLE WITH CRUD ACTIONS */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">
            Showing <strong className="text-slate-900">{filteredInstitutions.length}</strong>{' '}
            centers ({filteredTotalCourses} courses)
          </span>
          {statusFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Reset filter
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4">Training Center</th>
                <th className="py-2.5 px-4">Address &amp; Type</th>
                <th className="py-2.5 px-4">Sector</th>
                <th className="py-2.5 px-4">WTR / RTP</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-200 rounded w-48" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-56" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-28" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-16" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-28 ml-auto" /></td>
                  </tr>
                ))
              ) : filteredInstitutions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    No training centers match the current filter.
                  </td>
                </tr>
              ) : (
                displayedInstitutions.map((inst) => (
                  <tr
                    key={inst.id}
                    onClick={() => setSelectedInstitutionId(inst.id)}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span>{inst.institution_name}</span>
                        <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px] font-mono font-medium tabular-nums">
                          {inst.totalCourses} {inst.totalCourses === 1 ? 'course' : 'courses'}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-slate-600 max-w-xs">
                      <div className="truncate" title={inst.address}>
                        {inst.address}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {[inst.institution_type, inst.institution_classification]
                          .filter(Boolean)
                          .join(' · ') || 'TVI'}
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      {inst.sectors.length > 0 ? (
                        <div className="flex items-center gap-1.5">
                          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px] font-medium">
                            {inst.sectors[0]}
                          </span>
                          {inst.sectors.length > 1 && (
                            <span className="text-[11px] text-slate-500 font-mono">
                              +{inst.sectors.length - 1}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">No courses</span>
                      )}
                    </td>

                    <td className="py-3 px-4 font-mono text-[11px] text-slate-700 whitespace-nowrap tabular-nums">
                      {inst.wtrCount} WTR / {inst.rtpCount} RTP
                    </td>

                    <td
                      className="py-3 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openAddCourseModal(inst)}
                          className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                          title="Add course"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Course</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditCenterModal(inst)}
                          className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                          title="Edit center"
                        >
                          <Pencil className="w-3 h-3 text-slate-500" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              kind: 'center',
                              id: inst.institution_id,
                              label: inst.institution_name,
                            })
                          }
                          className="h-7 w-7 rounded border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-500 hover:text-red-600 inline-flex items-center justify-center transition-colors"
                          title="Delete center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <LoadMoreTrigger
          currentCount={displayedInstitutions.length}
          totalCount={filteredInstitutions.length}
          remainingCount={remainingCount}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          isWaitingForManualClick={isWaitingForManualClick}
          onLoadMore={loadNextBatch}
          onLoadAll={loadAll}
          entityName="training centers"
          sentinelRef={sentinelRef as React.RefObject<HTMLDivElement>}
        />
      </div>

      {/* 4. SLIDE-OVER DRAWER FOR COURSES CRUD */}
      {selectedInstitution && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            onClick={() => setSelectedInstitutionId(null)}
            className="absolute inset-0 bg-slate-900/50"
          />
          <div className="fixed inset-y-0 right-0 z-10 w-full max-w-3xl bg-white shadow-xl border-l border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  {selectedInstitution.institution_type && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                      {selectedInstitution.institution_type}
                    </span>
                  )}
                  {selectedInstitution.institution_classification && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-blue-50 text-blue-700 border border-blue-200">
                      {selectedInstitution.institution_classification}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditCenterModal(selectedInstitution)}
                    className="h-6 px-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3 text-slate-500" />
                    <span>Edit Center</span>
                  </button>
                  {selectedInstitution.evidence_file_id && (
                    <EvidenceBadgeButton
                      fileId={selectedInstitution.evidence_file_id}
                      fileName={selectedInstitution.evidence_name}
                      mimeType={selectedInstitution.evidence_mime}
                      onPreview={setPreviewEvidence}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({
                        kind: 'center',
                        id: selectedInstitution.institution_id,
                        label: selectedInstitution.institution_name,
                      })
                    }
                    className="h-6 px-2 bg-white hover:bg-red-50 text-red-700 border border-slate-300 hover:border-red-200 rounded text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete Center</span>
                  </button>
                </div>

                <h2 className="text-lg font-bold text-slate-900 leading-snug">
                  {selectedInstitution.institution_name}
                </h2>

                <div className="flex items-center gap-3 text-xs text-slate-500 mt-1.5 flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{selectedInstitution.address}</span>
                  </span>
                  {selectedInstitution.telephone && (
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>{selectedInstitution.telephone}</span>
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedInstitutionId(null)}
                className="h-8 w-8 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Registered Courses ({selectedInstitution.courses.length})
                </h3>
                <button
                  type="button"
                  onClick={() => openAddCourseModal(selectedInstitution)}
                  className="h-8 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Course</span>
                </button>
              </div>

              {selectedInstitution.courses.length === 0 ? (
                <div className="border border-dashed border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
                  No registered courses yet. Click &ldquo;Add Course&rdquo; to register one.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3.5">Course / Qualification</th>
                        <th className="py-2.5 px-3.5">Duration</th>
                        <th className="py-2.5 px-3.5">Reg. No.</th>
                        <th className="py-2.5 px-3.5">Status</th>
                        <th className="py-2.5 px-3.5">Evidence</th>
                        <th className="py-2.5 px-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {selectedInstitution.courses.map((course) => {
                        const isWtr =
                          course.status === 'WTR' ||
                          (course.status || '').toUpperCase().includes('WTR');
                        return (
                          <tr key={course.program_id} className="hover:bg-slate-50">
                            <td className="py-3 px-3.5 font-medium text-slate-900 max-w-[220px]">
                              <div>{course.course_name}</div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{course.sector}</div>
                              {course.date_issued && (
                                <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                                  Issued: {course.date_issued.slice(0, 10)}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3.5 font-mono text-slate-600 whitespace-nowrap">
                              {course.duration || '—'}
                            </td>
                            <td className="py-3 px-3.5 font-mono text-blue-700 font-medium whitespace-nowrap">
                              {course.program_reg_no}
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleStatus(course.program_id, course.status)
                                }
                                title="Click to toggle WTR / RTP"
                                className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold border transition-colors ${
                                  isWtr
                                    ? 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                                    : 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
                                }`}
                              >
                                {isWtr ? 'WTR' : 'RTP'}
                              </button>
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              <EvidenceBadgeButton
                                fileId={course.evidence_file_id}
                                fileName={course.evidence_name}
                                mimeType={course.evidence_mime}
                                onPreview={setPreviewEvidence}
                              />
                            </td>
                            <td className="py-3 px-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openEditCourseModal(selectedInstitution, course)
                                  }
                                  className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                                >
                                  <Pencil className="w-3 h-3 text-slate-500" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      kind: 'course',
                                      id: course.program_id,
                                      label: course.course_name,
                                    })
                                  }
                                  className="h-7 w-7 rounded border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-500 hover:text-red-600 inline-flex items-center justify-center"
                                  title="Delete course"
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
          </div>
        </div>
      )}

      {/* 5. CREATE / EDIT TRAINING CENTER MODAL */}
      {centerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCenter}
            className="bg-white rounded-lg max-w-lg w-full shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 text-sm">
                {centerModal.mode === 'create'
                  ? 'Add Training Center'
                  : 'Edit Training Center'}
              </h3>
              <button
                type="button"
                onClick={() => setCenterModal(null)}
                className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs overflow-y-auto">
              <div>
                <label className="font-medium text-slate-700 block mb-1">
                  Training Center Name *
                </label>
                <input
                  type="text"
                  required
                  value={centerModal.form.institution_name}
                  onChange={(e) =>
                    setCenterModal({
                      ...centerModal,
                      form: { ...centerModal.form, institution_name: e.target.value },
                    })
                  }
                  placeholder="e.g. CASUGA Integrated School of Agriculture, Inc."
                  className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1">Street Address *</label>
                <input
                  type="text"
                  required
                  value={centerModal.form.address}
                  onChange={(e) =>
                    setCenterModal({
                      ...centerModal,
                      form: { ...centerModal.form, address: e.target.value },
                    })
                  }
                  placeholder="e.g. Poblacion Uno, Bansalan, Davao del Sur"
                  className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">
                    Administrator / Manager
                  </label>
                  <input
                    type="text"
                    value={centerModal.form.center_manager}
                    onChange={(e) =>
                      setCenterModal({
                        ...centerModal,
                        form: { ...centerModal.form, center_manager: e.target.value },
                      })
                    }
                    placeholder="Full name"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Telephone / Mobile</label>
                  <input
                    type="text"
                    value={centerModal.form.telephone}
                    onChange={(e) =>
                      setCenterModal({
                        ...centerModal,
                        form: { ...centerModal.form, telephone: e.target.value },
                      })
                    }
                    placeholder="0917-702-8812"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Type</label>
                  <select
                    value={centerModal.form.institution_type}
                    onChange={(e) =>
                      setCenterModal({
                        ...centerModal,
                        form: { ...centerModal.form, institution_type: e.target.value },
                      })
                    }
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Private">Private</option>
                    <option value="Public">Public</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Classification</label>
                  <select
                    value={centerModal.form.institution_classification}
                    onChange={(e) =>
                      setCenterModal({
                        ...centerModal,
                        form: {
                          ...centerModal.form,
                          institution_classification: e.target.value,
                        },
                      })
                    }
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="TVI">TVI</option>
                    <option value="HEI">HEI</option>
                    <option value="PTC">PTC</option>
                    <option value="LUC">LUC</option>
                    <option value="SUC">SUC</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">District</label>
                  <select
                    value={centerModal.form.congressional_district}
                    onChange={(e) =>
                      setCenterModal({
                        ...centerModal,
                        form: { ...centerModal.form, congressional_district: e.target.value },
                      })
                    }
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="District 1">District 1</option>
                    <option value="District 2">District 2</option>
                    <option value="Region XI">Region XI</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">
                    Latitude (Optional)
                  </label>
                  <input
                    type="number"
                    step="0.0000001"
                    value={centerModal.form.latitude}
                    onChange={(e) =>
                      setCenterModal({
                        ...centerModal,
                        form: { ...centerModal.form, latitude: e.target.value },
                      })
                    }
                    placeholder="6.7858"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">
                    Longitude (Optional)
                  </label>
                  <input
                    type="number"
                    step="0.0000001"
                    value={centerModal.form.longitude}
                    onChange={(e) =>
                      setCenterModal({
                        ...centerModal,
                        form: { ...centerModal.form, longitude: e.target.value },
                      })
                    }
                    placeholder="125.2142"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {centerModal.mode === 'create' && (
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="font-semibold text-slate-800">
                    Initial Registered Course (Optional)
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">Course Title</label>
                      <input
                        type="text"
                        value={centerModal.form.course_name}
                        onChange={(e) =>
                          setCenterModal({
                            ...centerModal,
                            form: { ...centerModal.form, course_name: e.target.value },
                          })
                        }
                        placeholder="e.g. Cookery NC II"
                        className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">Sector</label>
                      <input
                        type="text"
                        list="program-sector-options"
                        value={centerModal.form.sector}
                        onChange={(e) =>
                          setCenterModal({
                            ...centerModal,
                            form: { ...centerModal.form, sector: e.target.value },
                          })
                        }
                        className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">Reg. No.</label>
                      <input
                        type="text"
                        value={centerModal.form.program_reg_no}
                        onChange={(e) =>
                          setCenterModal({
                            ...centerModal,
                            form: { ...centerModal.form, program_reg_no: e.target.value },
                          })
                        }
                        placeholder="WTR-2024-..."
                        className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">Duration</label>
                      <input
                        type="text"
                        value={centerModal.form.duration}
                        onChange={(e) =>
                          setCenterModal({
                            ...centerModal,
                            form: { ...centerModal.form, duration: e.target.value },
                          })
                        }
                        placeholder="316 Hours"
                        className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">Status</label>
                      <select
                        value={centerModal.form.status}
                        onChange={(e) =>
                          setCenterModal({
                            ...centerModal,
                            form: { ...centerModal.form, status: e.target.value },
                          })
                        }
                        className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white focus:border-blue-600 focus:outline-none"
                      >
                        <option value="WTR">WTR</option>
                        <option value="Recognized TVET Program (RTP)">RTP</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200">
                <EvidenceUploadField
                  label="Certification / CTPR Evidence"
                  required={centerModal.mode === 'create'}
                  helperText={
                    centerModal.mode === 'create'
                      ? 'Required to certify this new Training Center'
                      : 'Attach or replace program registration proof if needed'
                  }
                  value={centerModal.form.evidence}
                  onChange={(ev) =>
                    setCenterModal({
                      ...centerModal,
                      form: { ...centerModal.form, evidence: ev },
                    })
                  }
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCenterModal(null)}
                className="h-8 px-3 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-md text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-8 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-md text-xs font-medium"
              >
                {saving
                  ? 'Saving...'
                  : centerModal.mode === 'create'
                    ? 'Create Center'
                    : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6. ADD / EDIT COURSE MODAL */}
      {courseModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCourse}
            className="bg-white rounded-lg max-w-md w-full shadow-xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-slate-900 text-sm">
                  {courseModal.mode === 'create' ? 'Add Registered Course' : 'Edit Course'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate max-w-xs">
                  {courseModal.form.institutionName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCourseModal(null)}
                className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="font-medium text-slate-700 block mb-1">
                  Course / Qualification Title *
                </label>
                <input
                  type="text"
                  required
                  value={courseModal.form.course_name}
                  onChange={(e) =>
                    setCourseModal({
                      ...courseModal,
                      form: { ...courseModal.form, course_name: e.target.value },
                    })
                  }
                  placeholder="e.g. Bread and Pastry Production NC II"
                  className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1">Sector *</label>
                <input
                  type="text"
                  required
                  list="program-sector-options"
                  value={courseModal.form.sector}
                  onChange={(e) =>
                    setCourseModal({
                      ...courseModal,
                      form: { ...courseModal.form, sector: e.target.value },
                    })
                  }
                  className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">
                    Registration No. *
                  </label>
                  <input
                    type="text"
                    required
                    value={courseModal.form.program_reg_no}
                    onChange={(e) =>
                      setCourseModal({
                        ...courseModal,
                        form: { ...courseModal.form, program_reg_no: e.target.value },
                      })
                    }
                    placeholder="WTR-2024-11..."
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Duration</label>
                  <input
                    type="text"
                    value={courseModal.form.duration}
                    onChange={(e) =>
                      setCourseModal({
                        ...courseModal,
                        form: { ...courseModal.form, duration: e.target.value },
                      })
                    }
                    placeholder="141 Hours"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Registration Type</label>
                  <select
                    value={courseModal.form.status}
                    onChange={(e) =>
                      setCourseModal({
                        ...courseModal,
                        form: { ...courseModal.form, status: e.target.value },
                      })
                    }
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="WTR">WTR</option>
                    <option value="Recognized TVET Program (RTP)">RTP</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Date Issued</label>
                  <input
                    type="date"
                    value={courseModal.form.date_issued}
                    onChange={(e) =>
                      setCourseModal({
                        ...courseModal,
                        form: { ...courseModal.form, date_issued: e.target.value },
                      })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <EvidenceUploadField
                label="CTPR / Registration Evidence"
                required={courseModal.mode === 'create'}
                helperText={
                  courseModal.mode === 'create'
                    ? 'Required to verify this new registered course'
                    : 'Attach updated CTPR certificate scan or PDF if needed'
                }
                value={courseModal.form.evidence}
                onChange={(ev) =>
                  setCourseModal({
                    ...courseModal,
                    form: { ...courseModal.form, evidence: ev },
                  })
                }
              />
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCourseModal(null)}
                className="h-8 px-3 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-md text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-8 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-md text-xs font-medium"
              >
                {saving
                  ? 'Saving...'
                  : courseModal.mode === 'create'
                    ? 'Add Course'
                    : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 7. DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-sm w-full shadow-xl border border-slate-200 overflow-hidden">
            <div className="p-5 space-y-2">
              <h3 className="font-semibold text-slate-900 text-sm">
                {deleteTarget.kind === 'center'
                  ? 'Delete Training Center?'
                  : 'Delete Registered Course?'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Remove <strong className="text-slate-900">{deleteTarget.label}</strong>?{' '}
                {deleteTarget.kind === 'center'
                  ? 'All registered courses under this training center will be permanently removed.'
                  : 'This registered course will be permanently removed.'}
              </p>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-8 px-3 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-md text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="h-8 px-3.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-md text-xs font-medium"
              >
                {saving ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. EVIDENCE PREVIEW MODAL */}
      <EvidencePreviewModal
        evidence={previewEvidence}
        onClose={() => setPreviewEvidence(null)}
      />
    </div>
  );
}
