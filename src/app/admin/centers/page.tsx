'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  MapPin,
  Phone,
  User,
  Plus,
  X,
  Pencil,
  Trash2,
  Compass,
  CalendarCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatReadableDate } from '@/lib/date-utils';
import { invalidateTvetQueries } from '@/lib/hooks/useTvetData';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { useHybridLoadMore } from '@/lib/hooks/useHybridLoadMore';
import { LoadMoreTrigger } from '@/components/common/LoadMoreTrigger';
import {
  EvidenceUploadField,
  EvidenceBadgeButton,
  EvidencePreviewModal,
  ValidityQuickPresets,
  computeExtendedDate,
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

interface RawCenterRecord {
  accreditation_id: string | null;
  institution_id: string;
  assessment_center: string;
  address: string;
  latitude?: number;
  longitude?: number;
  center_manager?: string;
  telephone?: string;
  center_evidence_file_id?: string | null;
  center_evidence_name?: string | null;
  center_evidence_mime?: string | null;
  sector?: string | null;
  qualification_title?: string | null;
  accreditation_number?: string | null;
  date_accredited?: string | null;
  valid_until?: string | null;
  evidence_file_id?: string | null;
  evidence_name?: string | null;
  evidence_mime?: string | null;
  renewal_notes?: string | null;
  status_badge: 'Active' | 'Expiring Soon' | 'Expired';
}

interface QualificationItem {
  accreditation_id: string;
  institution_id: string;
  qualification_title: string;
  sector: string;
  accreditation_number: string;
  date_accredited?: string;
  valid_until: string;
  evidence_file_id?: string | null;
  evidence_name?: string | null;
  evidence_mime?: string | null;
  renewal_notes?: string | null;
  status_badge: 'Active' | 'Expiring Soon' | 'Expired';
}

interface GroupedAssessmentCenter {
  id: string;
  institution_id: string;
  assessment_center: string;
  address: string;
  latitude?: number;
  longitude?: number;
  center_manager?: string;
  telephone?: string;
  evidence_file_id?: string | null;
  evidence_name?: string | null;
  evidence_mime?: string | null;
  sectors: string[];
  totalQualifications: number;
  activeCount: number;
  expiringCount: number;
  expiredCount: number;
  overallStatus: 'Active' | 'Expiring Soon' | 'Expired';
  qualifications: QualificationItem[];
}

interface CenterFormState {
  institution_id?: string;
  assessment_center: string;
  address: string;
  center_manager: string;
  telephone: string;
  latitude: string;
  longitude: string;
  qualification_title: string;
  sector: string;
  accreditation_number: string;
  date_accredited: string;
  valid_until: string;
  evidence: UploadedEvidenceMeta | null;
}

interface QualificationFormState {
  accreditation_id?: string;
  institution_id: string;
  centerName: string;
  qualification_title: string;
  sector: string;
  accreditation_number: string;
  date_accredited: string;
  valid_until: string;
  renewal_notes: string;
  evidence: UploadedEvidenceMeta | null;
}

type DeleteTarget =
  | { kind: 'center'; id: string; label: string }
  | { kind: 'qualification'; id: string; label: string };

const EMPTY_CENTER_FORM: CenterFormState = {
  assessment_center: '',
  address: '',
  center_manager: '',
  telephone: '',
  latitude: '',
  longitude: '',
  qualification_title: '',
  sector: 'Metals and Engineering',
  accreditation_number: '',
  date_accredited: new Date().toISOString().slice(0, 10),
  valid_until: '',
  evidence: null,
};

export default function AdminCentersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Expiring Soon' | 'Expired'>('all');
  const [selectedCenterId, setSelectedCenterId] = useState<string | null>(null);

  // CRUD Modal states
  const [centerModal, setCenterModal] = useState<{
    mode: 'create' | 'edit';
    form: CenterFormState;
  } | null>(null);
  const [qualModal, setQualModal] = useState<{
    mode: 'create' | 'edit';
    form: QualificationFormState;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [previewEvidence, setPreviewEvidence] = useState<UploadedEvidenceMeta | null>(null);
  const [saving, setSaving] = useState(false);

  const {
    data: rawCenters = [],
    isLoading: loading,
    refetch: fetchCenters,
  } = useQuery<RawCenterRecord[]>({
    queryKey: ['admin-centers', debouncedSearch],
    queryFn: async () => {
      const res = await fetch(
        `/api/admin/centers?search=${encodeURIComponent(debouncedSearch)}&limit=1000`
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
        else if (qualModal) setQualModal(null);
        else if (centerModal) setCenterModal(null);
        else setSelectedCenterId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewEvidence, deleteTarget, qualModal, centerModal]);

  const groupedCenters = useMemo<GroupedAssessmentCenter[]>(() => {
    const map = new Map<string, GroupedAssessmentCenter>();

    rawCenters.forEach((c) => {
      const key = c.institution_id || c.assessment_center.trim().toLowerCase();
      const hasQual = Boolean(c.accreditation_id && c.qualification_title);

      const qualItem: QualificationItem | null = hasQual
        ? {
            accreditation_id: c.accreditation_id!,
            institution_id: c.institution_id,
            qualification_title: c.qualification_title!,
            sector: c.sector || 'General TVET',
            accreditation_number: c.accreditation_number || '',
            date_accredited: c.date_accredited || undefined,
            valid_until: c.valid_until || '',
            evidence_file_id: c.evidence_file_id || null,
            evidence_name: c.evidence_name || null,
            evidence_mime: c.evidence_mime || null,
            renewal_notes: c.renewal_notes || null,
            status_badge: c.status_badge,
          }
        : null;

      if (!map.has(key)) {
        map.set(key, {
          id: key,
          institution_id: c.institution_id,
          assessment_center: c.assessment_center,
          address: c.address || 'Davao del Sur',
          latitude: c.latitude,
          longitude: c.longitude,
          center_manager: c.center_manager,
          telephone: c.telephone,
          evidence_file_id: c.center_evidence_file_id || null,
          evidence_name: c.center_evidence_name || null,
          evidence_mime: c.center_evidence_mime || null,
          sectors: hasQual && c.sector ? [c.sector] : [],
          totalQualifications: qualItem ? 1 : 0,
          activeCount: qualItem && c.status_badge === 'Active' ? 1 : 0,
          expiringCount: qualItem && c.status_badge === 'Expiring Soon' ? 1 : 0,
          expiredCount: qualItem && c.status_badge === 'Expired' ? 1 : 0,
          overallStatus: qualItem ? c.status_badge : 'Active',
          qualifications: qualItem ? [qualItem] : [],
        });
      } else {
        const existing = map.get(key)!;
        if (qualItem) {
          existing.totalQualifications += 1;
          if (c.status_badge === 'Active') existing.activeCount += 1;
          else if (c.status_badge === 'Expiring Soon') existing.expiringCount += 1;
          else if (c.status_badge === 'Expired') existing.expiredCount += 1;

          if (c.sector && !existing.sectors.includes(c.sector)) {
            existing.sectors.push(c.sector);
          }
          existing.qualifications.push(qualItem);
        }

        if (!existing.center_manager && c.center_manager) existing.center_manager = c.center_manager;
        if (!existing.telephone && c.telephone) existing.telephone = c.telephone;
        if (!existing.latitude && c.latitude) existing.latitude = c.latitude;
        if (!existing.longitude && c.longitude) existing.longitude = c.longitude;

        if (existing.expiringCount > 0) {
          existing.overallStatus = 'Expiring Soon';
        } else if (existing.activeCount > 0 || existing.totalQualifications === 0) {
          existing.overallStatus = 'Active';
        } else {
          existing.overallStatus = 'Expired';
        }
      }
    });

    return Array.from(map.values()).sort((a, b) =>
      a.assessment_center.localeCompare(b.assessment_center)
    );
  }, [rawCenters]);

  const filteredCenters = useMemo(() => {
    return groupedCenters.filter((center) => {
      if (statusFilter === 'all') return true;
      return center.overallStatus === statusFilter;
    });
  }, [groupedCenters, statusFilter]);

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
    totalItems: filteredCenters.length,
    initialBatchSize: 20,
    batchIncrement: 20,
    maxAutoBatches: 2,
    scrollThreshold: 200,
  });

  const displayedCenters = useMemo(
    () => filteredCenters.slice(0, visibleCount),
    [filteredCenters, visibleCount]
  );

  const filteredTotalAccreditations = useMemo(
    () => filteredCenters.reduce((acc, c) => acc + c.totalQualifications, 0),
    [filteredCenters]
  );

  const stats = useMemo(() => {
    const uniqueInstitutions = groupedCenters.length;
    let totalSlots = 0;
    let active = 0;
    let expiring = 0;
    let expired = 0;

    rawCenters.forEach((c) => {
      if (!c.accreditation_id) return;
      totalSlots++;
      if (c.status_badge === 'Active') active++;
      else if (c.status_badge === 'Expiring Soon') expiring++;
      else if (c.status_badge === 'Expired') expired++;
    });

    return { totalSlots, uniqueInstitutions, active, expiring, expired };
  }, [rawCenters, groupedCenters]);

  const selectedCenter = useMemo(() => {
    if (!selectedCenterId) return null;
    return groupedCenters.find((c) => c.id === selectedCenterId) || null;
  }, [groupedCenters, selectedCenterId]);

  const openCreateCenterModal = () => {
    setCenterModal({ mode: 'create', form: { ...EMPTY_CENTER_FORM } });
  };

  const openEditCenterModal = (center: GroupedAssessmentCenter) => {
    setCenterModal({
      mode: 'edit',
      form: {
        institution_id: center.institution_id,
        assessment_center: center.assessment_center,
        address: center.address,
        center_manager: center.center_manager || '',
        telephone: center.telephone || '',
        latitude: center.latitude !== undefined && center.latitude !== null ? String(center.latitude) : '',
        longitude: center.longitude !== undefined && center.longitude !== null ? String(center.longitude) : '',
        qualification_title: '',
        sector: 'Metals and Engineering',
        accreditation_number: '',
        date_accredited: '',
        valid_until: '',
        evidence: center.evidence_file_id
          ? {
              id: center.evidence_file_id,
              file_name: center.evidence_name || 'Center Evidence',
              mime_type: center.evidence_mime || 'application/pdf',
            }
          : null,
      },
    });
  };

  const openAddQualModal = (center: GroupedAssessmentCenter) => {
    setQualModal({
      mode: 'create',
      form: {
        institution_id: center.institution_id,
        centerName: center.assessment_center,
        qualification_title: '',
        sector: center.sectors[0] || 'Metals and Engineering',
        accreditation_number: '',
        date_accredited: new Date().toISOString().slice(0, 10),
        valid_until: '',
        renewal_notes: '',
        evidence: null,
      },
    });
  };

  const openEditQualModal = (
    center: GroupedAssessmentCenter,
    qual: QualificationItem,
    isQuickRenew = false
  ) => {
    setQualModal({
      mode: 'edit',
      form: {
        accreditation_id: qual.accreditation_id,
        institution_id: center.institution_id,
        centerName: center.assessment_center,
        qualification_title: qual.qualification_title,
        sector: qual.sector,
        accreditation_number: qual.accreditation_number,
        date_accredited: isQuickRenew
          ? new Date().toISOString().slice(0, 10)
          : qual.date_accredited
            ? qual.date_accredited.slice(0, 10)
            : '',
        valid_until: isQuickRenew
          ? computeExtendedDate(qual.valid_until, 2)
          : qual.valid_until
            ? qual.valid_until.slice(0, 10)
            : '',
        renewal_notes: qual.renewal_notes || '',
        evidence: qual.evidence_file_id
          ? {
              id: qual.evidence_file_id,
              file_name: qual.evidence_name || 'Certificate Evidence',
              mime_type: qual.evidence_mime || 'application/pdf',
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
      const res = await fetch('/api/admin/centers', {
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
          isCreate ? 'Assessment center created' : 'Assessment center updated',
          { description: centerModal.form.assessment_center }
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

  const handleSaveQualification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qualModal) return;
    const isCreate = qualModal.mode === 'create';
    if (isCreate && !qualModal.form.evidence) {
      toast.error('Certification evidence required', {
        description: 'Please upload a certificate scan or PDF to verify the new qualification.',
      });
      return;
    }

    setSaving(true);
    try {
      const { evidence, ...rest } = qualModal.form;
      const res = await fetch('/api/admin/centers', {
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
          isCreate ? 'Qualification added' : 'Qualification updated',
          { description: qualModal.form.qualification_title }
        );
        setQualModal(null);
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

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const param =
        deleteTarget.kind === 'center'
          ? `institution_id=${encodeURIComponent(deleteTarget.id)}`
          : `accreditation_id=${encodeURIComponent(deleteTarget.id)}`;
      const res = await fetch(`/api/admin/centers?${param}`, { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        toast.success(
          deleteTarget.kind === 'center'
            ? 'Assessment center deleted'
            : 'Qualification deleted',
          { description: deleteTarget.label }
        );
        if (deleteTarget.kind === 'center' && selectedCenterId === deleteTarget.id) {
          setSelectedCenterId(null);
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
      <datalist id="admin-sector-options">
        {COMMON_SECTORS.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {/* 1. COMPACT HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
          Assessment Centers
        </h1>

        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search center, qualification, code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-8 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-md focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => fetchCenters()}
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
              label: 'All Centers',
              value: stats.uniqueInstitutions,
              sub: `${stats.totalSlots} accreditations`,
            },
            {
              key: 'Active',
              label: 'Active',
              value: stats.active,
              sub: 'Valid > 60 days',
            },
            {
              key: 'Expiring Soon',
              label: 'Expiring (≤60d)',
              value: stats.expiring,
              sub: 'Needs renewal',
            },
            {
              key: 'Expired',
              label: 'Expired',
              value: stats.expired,
              sub: 'Past validity',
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
      </div>

      {/* 3. CENTERS TABLE WITH CRUD ACTIONS */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">
            Showing <strong className="text-slate-900">{filteredCenters.length}</strong> centers (
            {filteredTotalAccreditations} qualifications)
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
                <th className="py-2.5 px-4">Center Name</th>
                <th className="py-2.5 px-4">Address &amp; Manager</th>
                <th className="py-2.5 px-4">Sector</th>
                <th className="py-2.5 px-4">Status</th>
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
              ) : filteredCenters.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    No assessment centers match the current filter.
                  </td>
                </tr>
              ) : (
                displayedCenters.map((center) => (
                  <tr
                    key={center.id}
                    onClick={() => setSelectedCenterId(center.id)}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span>{center.assessment_center}</span>
                        <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px] font-mono font-medium tabular-nums">
                          {center.totalQualifications} qual.
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-slate-600 max-w-xs">
                      <div className="truncate" title={center.address}>
                        {center.address}
                      </div>
                      {center.center_manager && (
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          Mgr: {center.center_manager}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      {center.sectors.length > 0 ? (
                        <div className="flex items-center gap-1.5">
                          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px] font-medium">
                            {center.sectors[0]}
                          </span>
                          {center.sectors.length > 1 && (
                            <span className="text-[11px] text-slate-500 font-mono">
                              +{center.sectors.length - 1}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">No qualifications</span>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          center.overallStatus === 'Active'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : center.overallStatus === 'Expiring Soon'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {center.overallStatus}
                      </span>
                    </td>

                    <td
                      className="py-3 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openAddQualModal(center)}
                          className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                          title="Add qualification"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Qual</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditCenterModal(center)}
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
                              id: center.institution_id,
                              label: center.assessment_center,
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
          currentCount={displayedCenters.length}
          totalCount={filteredCenters.length}
          remainingCount={remainingCount}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          isWaitingForManualClick={isWaitingForManualClick}
          onLoadMore={loadNextBatch}
          onLoadAll={loadAll}
          entityName="assessment centers"
          sentinelRef={sentinelRef as React.RefObject<HTMLDivElement>}
        />
      </div>

      {/* 4. SLIDE-OVER DRAWER FOR QUALIFICATIONS CRUD */}
      {selectedCenter && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            onClick={() => setSelectedCenterId(null)}
            className="absolute inset-0 bg-slate-900/50"
          />
          <div className="fixed inset-y-0 right-0 z-10 w-full max-w-3xl bg-white shadow-xl border-l border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      selectedCenter.overallStatus === 'Active'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : selectedCenter.overallStatus === 'Expiring Soon'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    {selectedCenter.overallStatus}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditCenterModal(selectedCenter)}
                    className="h-6 px-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3 text-slate-500" />
                    <span>Edit Center</span>
                  </button>
                  {selectedCenter.evidence_file_id && (
                    <EvidenceBadgeButton
                      fileId={selectedCenter.evidence_file_id}
                      fileName={selectedCenter.evidence_name}
                      mimeType={selectedCenter.evidence_mime}
                      onPreview={setPreviewEvidence}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({
                        kind: 'center',
                        id: selectedCenter.institution_id,
                        label: selectedCenter.assessment_center,
                      })
                    }
                    className="h-6 px-2 bg-white hover:bg-red-50 text-red-700 border border-slate-300 hover:border-red-200 rounded text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete Center</span>
                  </button>
                </div>

                <h2 className="text-lg font-bold text-slate-900 leading-snug">
                  {selectedCenter.assessment_center}
                </h2>

                <div className="flex items-center gap-3 text-xs text-slate-500 mt-1.5 flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{selectedCenter.address}</span>
                  </span>
                  {selectedCenter.center_manager && (
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <span>{selectedCenter.center_manager}</span>
                    </span>
                  )}
                  {selectedCenter.telephone && (
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>{selectedCenter.telephone}</span>
                    </span>
                  )}
                  {selectedCenter.latitude && selectedCenter.longitude && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded">
                      <Compass className="w-3 h-3 text-slate-400" />
                      <span>
                        {Number(selectedCenter.latitude).toFixed(4)},{' '}
                        {Number(selectedCenter.longitude).toFixed(4)}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedCenterId(null)}
                className="h-8 w-8 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Accredited Qualifications ({selectedCenter.qualifications.length})
                </h3>
                <button
                  type="button"
                  onClick={() => openAddQualModal(selectedCenter)}
                  className="h-8 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Qualification</span>
                </button>
              </div>

              {selectedCenter.qualifications.length === 0 ? (
                <div className="border border-dashed border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
                  No qualifications recorded yet. Click &ldquo;Add Qualification&rdquo; to register one.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3.5">Qualification</th>
                        <th className="py-2.5 px-3.5">Accreditation No.</th>
                        <th className="py-2.5 px-3.5">Valid Until</th>
                        <th className="py-2.5 px-3.5">Status</th>
                        <th className="py-2.5 px-3.5">Evidence</th>
                        <th className="py-2.5 px-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {selectedCenter.qualifications.map((qual) => (
                        <tr key={qual.accreditation_id} className="hover:bg-slate-50">
                          <td className="py-3 px-3.5 font-medium text-slate-900 max-w-[200px]">
                            <div>{qual.qualification_title}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{qual.sector}</div>
                            {qual.date_accredited && (
                              <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                                Issued: {formatReadableDate(qual.date_accredited)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3.5 font-mono text-blue-700 font-medium whitespace-nowrap">
                            {qual.accreditation_number}
                          </td>
                          <td className="py-3 px-3.5 font-mono whitespace-nowrap tabular-nums">
                            {formatReadableDate(qual.valid_until)}
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                qual.status_badge === 'Active'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : qual.status_badge === 'Expiring Soon'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-red-50 text-red-700 border border-red-200'
                              }`}
                            >
                              {qual.status_badge}
                            </span>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <EvidenceBadgeButton
                              fileId={qual.evidence_file_id}
                              fileName={qual.evidence_name}
                              mimeType={qual.evidence_mime}
                              onPreview={setPreviewEvidence}
                            />
                          </td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {qual.status_badge !== 'Active' && (
                                <button
                                  type="button"
                                  onClick={() => openEditQualModal(selectedCenter, qual, true)}
                                  className="h-7 px-2 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-medium inline-flex items-center gap-1"
                                  title="Renew validity"
                                >
                                  <CalendarCheck className="w-3 h-3" />
                                  <span>Renew</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditQualModal(selectedCenter, qual)}
                                className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                              >
                                <Pencil className="w-3 h-3 text-slate-500" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    kind: 'qualification',
                                    id: qual.accreditation_id,
                                    label: `${qual.qualification_title} (${qual.accreditation_number})`,
                                  })
                                }
                                className="h-7 w-7 rounded border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-500 hover:text-red-600 inline-flex items-center justify-center"
                                title="Delete qualification"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. CREATE / EDIT ASSESSMENT CENTER MODAL */}
      {centerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCenter}
            className="bg-white rounded-lg max-w-lg w-full shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 text-sm">
                {centerModal.mode === 'create'
                  ? 'Add Assessment Center'
                  : 'Edit Assessment Center'}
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
                  Center / Institution Name *
                </label>
                <input
                  type="text"
                  required
                  value={centerModal.form.assessment_center}
                  onChange={(e) =>
                    setCenterModal({
                      ...centerModal,
                      form: { ...centerModal.form, assessment_center: e.target.value },
                    })
                  }
                  placeholder="e.g. Provincial Training Center - Digos"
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
                  placeholder="e.g. Brgy. Tres de Mayo, Digos City, Davao del Sur"
                  className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Center Manager</label>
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
                    placeholder="(082) 553-2411"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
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
                    placeholder="6.7497"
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
                    placeholder="125.3572"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {centerModal.mode === 'create' && (
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="font-semibold text-slate-800">
                    Initial Accredited Qualification (Optional)
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">
                        Qualification Title
                      </label>
                      <input
                        type="text"
                        value={centerModal.form.qualification_title}
                        onChange={(e) =>
                          setCenterModal({
                            ...centerModal,
                            form: { ...centerModal.form, qualification_title: e.target.value },
                          })
                        }
                        placeholder="e.g. SMAW NC II"
                        className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">Sector</label>
                      <input
                        type="text"
                        list="admin-sector-options"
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

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">
                        Accreditation No.
                      </label>
                      <input
                        type="text"
                        required={Boolean(centerModal.form.qualification_title.trim())}
                        value={centerModal.form.accreditation_number}
                        onChange={(e) =>
                          setCenterModal({
                            ...centerModal,
                            form: { ...centerModal.form, accreditation_number: e.target.value },
                          })
                        }
                        placeholder="AC-SMAW0211..."
                        className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">
                        Date Accredited
                      </label>
                      <input
                        type="date"
                        value={centerModal.form.date_accredited}
                        onChange={(e) =>
                          setCenterModal({
                            ...centerModal,
                            form: { ...centerModal.form, date_accredited: e.target.value },
                          })
                        }
                        className="w-full h-9 px-2.5 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">Valid Until</label>
                      <input
                        type="date"
                        required={Boolean(centerModal.form.qualification_title.trim())}
                        value={centerModal.form.valid_until}
                        onChange={(e) =>
                          setCenterModal({
                            ...centerModal,
                            form: { ...centerModal.form, valid_until: e.target.value },
                          })
                        }
                        className="w-full h-9 px-2.5 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200">
                <EvidenceUploadField
                  label="Certification Evidence"
                  required={centerModal.mode === 'create'}
                  helperText={
                    centerModal.mode === 'create'
                      ? 'Required to certify this new Assessment Center'
                      : 'Attach or replace accreditation certificate if needed'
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

      {/* 6. ADD / EDIT QUALIFICATION MODAL */}
      {qualModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveQualification}
            className="bg-white rounded-lg max-w-md w-full shadow-xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-slate-900 text-sm">
                  {qualModal.mode === 'create'
                    ? 'Add Accredited Qualification'
                    : 'Edit Qualification'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate max-w-xs">
                  {qualModal.form.centerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQualModal(null)}
                className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs overflow-y-auto max-h-[70vh]">
              <div>
                <label className="font-medium text-slate-700 block mb-1">
                  Qualification Title *
                </label>
                <input
                  type="text"
                  required
                  value={qualModal.form.qualification_title}
                  onChange={(e) =>
                    setQualModal({
                      ...qualModal,
                      form: { ...qualModal.form, qualification_title: e.target.value },
                    })
                  }
                  placeholder="e.g. Carpentry NC II"
                  className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1">Sector *</label>
                <input
                  type="text"
                  required
                  list="admin-sector-options"
                  value={qualModal.form.sector}
                  onChange={(e) =>
                    setQualModal({
                      ...qualModal,
                      form: { ...qualModal.form, sector: e.target.value },
                    })
                  }
                  className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1">
                  Accreditation Number *
                </label>
                <input
                  type="text"
                  required
                  value={qualModal.form.accreditation_number}
                  onChange={(e) =>
                    setQualModal({
                      ...qualModal,
                      form: { ...qualModal.form, accreditation_number: e.target.value },
                    })
                  }
                  placeholder="AC-CAR021124..."
                  className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Date Accredited</label>
                  <input
                    type="date"
                    value={qualModal.form.date_accredited}
                    onChange={(e) =>
                      setQualModal({
                        ...qualModal,
                        form: { ...qualModal.form, date_accredited: e.target.value },
                      })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Valid Until *</label>
                  <input
                    type="date"
                    required
                    value={qualModal.form.valid_until}
                    onChange={(e) =>
                      setQualModal({
                        ...qualModal,
                        form: { ...qualModal.form, valid_until: e.target.value },
                      })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {qualModal.mode === 'edit' && (
                <ValidityQuickPresets
                  currentValidUntil={qualModal.form.valid_until}
                  onSelectDate={(iso) =>
                    setQualModal({
                      ...qualModal,
                      form: { ...qualModal.form, valid_until: iso },
                    })
                  }
                />
              )}

              <EvidenceUploadField
                label="Certification Evidence"
                required={qualModal.mode === 'create'}
                helperText={
                  qualModal.mode === 'create'
                    ? 'Required to certify this new qualification accreditation'
                    : 'Attach renewed certificate scan or PDF if needed'
                }
                value={qualModal.form.evidence}
                onChange={(ev) =>
                  setQualModal({
                    ...qualModal,
                    form: { ...qualModal.form, evidence: ev },
                  })
                }
              />

              {qualModal.mode === 'edit' && (
                <div>
                  <label className="font-medium text-slate-700 block mb-1">
                    Verification / Renewal Note{' '}
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={qualModal.form.renewal_notes}
                    onChange={(e) =>
                      setQualModal({
                        ...qualModal,
                        form: { ...qualModal.form, renewal_notes: e.target.value },
                      })
                    }
                    placeholder="e.g. Renewed per RO-XI memo"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQualModal(null)}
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
                  : qualModal.mode === 'create'
                    ? 'Add Qualification'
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
                  ? 'Delete Assessment Center?'
                  : 'Delete Qualification?'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Remove <strong className="text-slate-900">{deleteTarget.label}</strong>?{' '}
                {deleteTarget.kind === 'center'
                  ? 'All assessment accreditations under this center will be permanently removed.'
                  : 'This accreditation record will be permanently removed.'}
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
