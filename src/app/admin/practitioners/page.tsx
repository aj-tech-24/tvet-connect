'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Plus,
  Trash2,
  RefreshCw,
  Download,
  X,
  Pencil,
  CalendarCheck,
  Building2,
  Check,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatReadableDate } from '@/lib/date-utils';
import { invalidateTvetQueries } from '@/lib/hooks/useTvetData';
import { useDebounce } from '@/lib/hooks/useDebounce';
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

interface PractitionerFormState {
  id?: string;
  full_name: string;
  home_address: string;
  sex: string;
  date_of_birth: string;
  educational_attainment: string;
  present_designation: string;
  company_name: string;
  is_assessor: boolean;
  is_trainer: boolean;
  qualification_title: string;
  sector: string;
  accreditation_number: string;
  date_accredited: string;
  valid_until: string;
  evidence: UploadedEvidenceMeta | null;
}

interface AccreditationFormState {
  accreditation_id?: string;
  practitioner_id: string;
  practitionerName: string;
  qualification_title: string;
  sector: string;
  accreditation_number: string;
  date_accredited: string;
  valid_until: string;
  renewal_notes: string;
  evidence: UploadedEvidenceMeta | null;
}

type DeleteTarget =
  | { kind: 'practitioner'; id: string; label: string }
  | { kind: 'accreditation'; id: string; label: string };

interface InstitutionSuggestion {
  id: string;
  name: string;
  address?: string | null;
  is_assessment_center: boolean;
  is_training_center: boolean;
}

function CompanySuggestionInput({
  value,
  onChange,
  suggestions,
}: {
  value: string;
  onChange: (val: string) => void;
  suggestions: InstitutionSuggestion[];
}) {
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return suggestions.slice(0, 40);
    const startsWithMatches: InstitutionSuggestion[] = [];
    const containsMatches: InstitutionSuggestion[] = [];
    for (const item of suggestions) {
      const nameLower = item.name.toLowerCase();
      const addrLower = (item.address || '').toLowerCase();
      if (nameLower.startsWith(q)) {
        startsWithMatches.push(item);
      } else if (nameLower.includes(q) || addrLower.includes(q)) {
        containsMatches.push(item);
      }
    }
    return [...startsWithMatches, ...containsMatches].slice(0, 40);
  }, [value, suggestions]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [value, open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const handleSelect = (item: InstitutionSuggestion) => {
    onChange(item.name);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown') {
        setOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) {
        setHighlightedIdx((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) {
        setHighlightedIdx((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === 'Enter' && filtered.length > 0) {
      e.preventDefault();
      const target = filtered[highlightedIdx] || filtered[0];
      if (target) handleSelect(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <input
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search registered AC / TVI or type custom..."
          autoComplete="off"
          className="w-full h-9 pl-3 pr-7 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
        />
        {value && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              onChange('');
              setOpen(true);
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            aria-label="Clear company"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden">
          <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[10px] font-medium text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Building2 className="w-3 h-3 text-slate-400" />
              <span>Registered Centers ({filtered.length})</span>
            </span>
            <span className="text-slate-400">AC / TVI</span>
          </div>

          {filtered.length === 0 ? (
            <div className="px-3 py-2.5 text-[11px] text-slate-500">
              No matching center in registry — will be saved as custom company.
            </div>
          ) : (
            <ul className="max-h-52 overflow-y-auto divide-y divide-slate-100">
              {filtered.map((item, idx) => {
                const isSelected =
                  value.trim().toLowerCase() === item.name.trim().toLowerCase();
                const isActive = idx === highlightedIdx;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelect(item);
                      }}
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      className={`w-full text-left px-2.5 py-2 transition-colors flex items-start justify-between gap-2 ${
                        isActive ? 'bg-slate-100' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-medium text-slate-900 truncate">
                            {item.name}
                          </span>
                          {isSelected && (
                            <Check className="w-3 h-3 text-blue-600 shrink-0" />
                          )}
                        </div>
                        {item.address && (
                          <div className="text-[10px] text-slate-500 truncate mt-0.5">
                            {item.address}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        {item.is_assessment_center && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            AC
                          </span>
                        )}
                        {item.is_training_center && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            TVI
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

const EMPTY_PRACTITIONER_FORM: PractitionerFormState = {
  full_name: '',
  home_address: '',
  sex: 'Female',
  date_of_birth: '',
  educational_attainment: '',
  present_designation: '',
  company_name: '',
  is_assessor: true,
  is_trainer: false,
  qualification_title: '',
  sector: 'Metals and Engineering',
  accreditation_number: '',
  date_accredited: new Date().toISOString().slice(0, 10),
  valid_until: '',
  evidence: null,
};

export default function AdminPractitionersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [roleFilter, setRoleFilter] = useState<'all' | 'assessor' | 'trainer'>('all');
  const [selectedPractitionerId, setSelectedPractitionerId] = useState<string | null>(null);

  const [practitionerModal, setPractitionerModal] = useState<{
    mode: 'create' | 'edit';
    form: PractitionerFormState;
  } | null>(null);
  const [accredModal, setAccredModal] = useState<{
    mode: 'create' | 'edit';
    form: AccreditationFormState;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [previewEvidence, setPreviewEvidence] = useState<UploadedEvidenceMeta | null>(null);
  const [saving, setSaving] = useState(false);

  const {
    data: practitioners = [],
    isLoading: loading,
    refetch: fetchPractitioners,
  } = useQuery<any[]>({
    queryKey: ['admin-practitioners', debouncedSearch],
    queryFn: async () => {
      const res = await fetch(
        `/api/admin/practitioners?search=${encodeURIComponent(debouncedSearch)}&limit=500`
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      return data.data || [];
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const { data: institutionSuggestions = [] } = useQuery<InstitutionSuggestion[]>({
    queryKey: ['admin-institution-suggestions'],
    queryFn: async () => {
      const res = await fetch('/api/admin/practitioners?mode=institutions');
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      return data.data || [];
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        if (previewEvidence) setPreviewEvidence(null);
        else if (deleteTarget) setDeleteTarget(null);
        else if (accredModal) setAccredModal(null);
        else if (practitionerModal) setPractitionerModal(null);
        else setSelectedPractitionerId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewEvidence, deleteTarget, accredModal, practitionerModal]);

  const filteredPractitioners = useMemo(() => {
    return practitioners.filter((p) => {
      if (roleFilter === 'assessor' && !p.is_assessor) return false;
      if (roleFilter === 'trainer' && !p.is_trainer) return false;
      return true;
    });
  }, [practitioners, roleFilter]);

  const stats = useMemo(() => {
    const total = practitioners.length;
    let assessors = 0;
    let trainers = 0;
    let totalAccreds = 0;

    practitioners.forEach((p) => {
      if (p.is_assessor) assessors++;
      if (p.is_trainer) trainers++;
      if (Array.isArray(p.accreditations)) {
        totalAccreds += p.accreditations.length;
      }
    });

    return { total, assessors, trainers, totalAccreds };
  }, [practitioners]);

  const selectedPractitioner = useMemo(() => {
    if (!selectedPractitionerId) return null;
    return practitioners.find((p) => p.id === selectedPractitionerId) || null;
  }, [practitioners, selectedPractitionerId]);

  const openCreatePractitionerModal = () => {
    setPractitionerModal({ mode: 'create', form: { ...EMPTY_PRACTITIONER_FORM } });
  };

  const openEditPractitionerModal = (p: any) => {
    setPractitionerModal({
      mode: 'edit',
      form: {
        id: p.id,
        full_name: p.full_name || '',
        home_address: p.home_address || '',
        sex: p.sex || 'Female',
        date_of_birth: p.date_of_birth ? String(p.date_of_birth).slice(0, 10) : '',
        educational_attainment: p.educational_attainment || '',
        present_designation: p.present_designation || '',
        company_name: p.company_name || '',
        is_assessor: Boolean(p.is_assessor),
        is_trainer: Boolean(p.is_trainer),
        qualification_title: '',
        sector: 'Metals and Engineering',
        accreditation_number: '',
        date_accredited: '',
        valid_until: '',
        evidence: p.evidence_file_id
          ? {
              id: p.evidence_file_id,
              file_name: p.evidence_name || 'Practitioner Evidence',
              mime_type: p.evidence_mime || 'application/pdf',
            }
          : null,
      },
    });
  };

  const openAddAccredModal = (p: any) => {
    const defaultSector =
      (Array.isArray(p.accreditations) && p.accreditations[0]?.sector) ||
      'Metals and Engineering';
    setAccredModal({
      mode: 'create',
      form: {
        practitioner_id: p.id,
        practitionerName: p.full_name,
        qualification_title: '',
        sector: defaultSector,
        accreditation_number: '',
        date_accredited: new Date().toISOString().slice(0, 10),
        valid_until: '',
        renewal_notes: '',
        evidence: null,
      },
    });
  };

  const openEditAccredModal = (p: any, a: any, isQuickRenew = false) => {
    setAccredModal({
      mode: 'edit',
      form: {
        accreditation_id: a.id,
        practitioner_id: p.id,
        practitionerName: p.full_name,
        qualification_title: a.qualification_title || '',
        sector: a.sector || 'General TVET',
        accreditation_number: a.accreditation_number || '',
        date_accredited: isQuickRenew
          ? new Date().toISOString().slice(0, 10)
          : a.date_accredited
            ? String(a.date_accredited).slice(0, 10)
            : '',
        valid_until: isQuickRenew
          ? computeExtendedDate(a.valid_until, 2)
          : a.valid_until
            ? String(a.valid_until).slice(0, 10)
            : '',
        renewal_notes: a.renewal_notes || '',
        evidence: a.evidence_file_id
          ? {
              id: a.evidence_file_id,
              file_name: a.evidence_name || 'Certificate Evidence',
              mime_type: a.evidence_mime || 'application/pdf',
            }
          : null,
      },
    });
  };

  const handleSavePractitioner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!practitionerModal) return;
    if (!practitionerModal.form.is_assessor && !practitionerModal.form.is_trainer) {
      toast.error('Select at least one role (Assessor or Trainer).');
      return;
    }
    const isCreate = practitionerModal.mode === 'create';
    if (isCreate && !practitionerModal.form.evidence) {
      toast.error('Certification evidence required', {
        description: 'Please upload a CA / NTTC certificate scan or PDF before saving new data.',
      });
      return;
    }

    setSaving(true);
    try {
      const { evidence, ...rest } = practitionerModal.form;
      const res = await fetch('/api/admin/practitioners', {
        method: isCreate ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...rest,
          evidence_file_id: evidence?.id ?? (isCreate ? null : undefined),
          evidence_name: evidence?.file_name ?? (isCreate ? null : undefined),
          evidence_mime: evidence?.mime_type ?? (isCreate ? null : undefined),
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(
          isCreate ? 'Practitioner created' : 'Practitioner updated',
          { description: practitionerModal.form.full_name }
        );
        setPractitionerModal(null);
        invalidateTvetQueries(queryClient);
      } else {
        toast.error('Save failed', { description: data.error });
      }
    } catch (e: any) {
      toast.error('Network error', { description: e.message });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAccreditation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accredModal) return;
    const isCreate = accredModal.mode === 'create';
    if (isCreate && !accredModal.form.evidence) {
      toast.error('Certification evidence required', {
        description: 'Please upload a certificate scan or PDF to verify this accreditation.',
      });
      return;
    }

    setSaving(true);
    try {
      const { evidence, ...rest } = accredModal.form;
      const res = await fetch('/api/admin/practitioners', {
        method: isCreate ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...rest,
          evidence_file_id: evidence?.id ?? (isCreate ? null : undefined),
          evidence_name: evidence?.file_name ?? (isCreate ? null : undefined),
          evidence_mime: evidence?.mime_type ?? (isCreate ? null : undefined),
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(
          isCreate ? 'Accreditation added' : 'Accreditation updated',
          { description: accredModal.form.qualification_title }
        );
        setAccredModal(null);
        invalidateTvetQueries(queryClient);
      } else {
        toast.error('Save failed', { description: data.error });
      }
    } catch (e: any) {
      toast.error('Network error', { description: e.message });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const param =
        deleteTarget.kind === 'practitioner'
          ? `id=${encodeURIComponent(deleteTarget.id)}`
          : `accreditation_id=${encodeURIComponent(deleteTarget.id)}`;
      const res = await fetch(`/api/admin/practitioners?${param}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        toast.success(
          deleteTarget.kind === 'practitioner'
            ? 'Practitioner deleted'
            : 'Accreditation deleted',
          { description: deleteTarget.label }
        );
        if (
          deleteTarget.kind === 'practitioner' &&
          selectedPractitionerId === deleteTarget.id
        ) {
          setSelectedPractitionerId(null);
        }
        setDeleteTarget(null);
        invalidateTvetQueries(queryClient);
      } else {
        toast.error('Delete failed', { description: data.error });
      }
    } catch (e: any) {
      toast.error('Network error', { description: e.message });
    } finally {
      setSaving(false);
    }
  };

  const exportUnredactedCSV = () => {
    if (filteredPractitioners.length === 0) {
      toast.error('No records to export');
      return;
    }
    const headers = [
      'Full Name',
      'Role',
      'Institution / Company',
      'Present Designation',
      'Home Address (Unredacted)',
      'Sex',
      'Date of Birth',
      'Education',
      'Accreditations Count',
      'Accreditation Codes & Validity',
    ];

    const rows = filteredPractitioners.map((p) => {
      const role =
        p.is_assessor && p.is_trainer
          ? 'Assessor & Trainer'
          : p.is_trainer
            ? 'TVET Trainer'
            : 'Competency Assessor';
      const accredsSummary = Array.isArray(p.accreditations)
        ? p.accreditations
            .map(
              (a: any) =>
                `${a.qualification_title} [${a.accreditation_number} - Valid: ${
                  a.valid_until ? String(a.valid_until).substring(0, 10) : 'N/A'
                }]`
            )
            .join('; ')
        : 'None';

      return [
        `"${p.full_name?.replace(/"/g, '""') || ''}"`,
        `"${role}"`,
        `"${p.company_name?.replace(/"/g, '""') || ''}"`,
        `"${p.present_designation?.replace(/"/g, '""') || ''}"`,
        `"${p.home_address?.replace(/"/g, '""') || ''}"`,
        `"${p.sex || ''}"`,
        `"${p.date_of_birth ? String(p.date_of_birth).substring(0, 10) : ''}"`,
        `"${p.educational_attainment?.replace(/"/g, '""') || ''}"`,
        Array.isArray(p.accreditations) ? p.accreditations.length : 0,
        `"${accredsSummary.replace(/"/g, '""')}"`,
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `DavSur_Practitioners_${new Date().toISOString().substring(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('CSV exported', {
      description: `${filteredPractitioners.length} records exported.`,
    });
  };

  return (
    <div className="space-y-4 pb-10">
      <datalist id="practitioner-sector-options">
        {COMMON_SECTORS.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {/* 1. COMPACT HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
          Assessors &amp; Trainers
        </h1>

        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name, institution, address..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-8 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-md focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => fetchPractitioners()}
            className="h-8 w-8 rounded-md bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 flex items-center justify-center transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>

          <button
            type="button"
            onClick={exportUnredactedCSV}
            className="h-8 px-3 rounded-md bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={openCreatePractitionerModal}
            className="h-8 px-3.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Practitioner</span>
          </button>
        </div>
      </div>

      {/* 2. FILTER METRIC STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            {
              key: 'all',
              label: 'All Practitioners',
              value: stats.total,
              sub: 'Unique individuals',
            },
            {
              key: 'assessor',
              label: 'Assessors (CA)',
              value: stats.assessors,
              sub: 'Competency assessors',
            },
            {
              key: 'trainer',
              label: 'Trainers (NTTC)',
              value: stats.trainers,
              sub: 'TVET trainers',
            },
          ] as const
        ).map((card) => {
          const active = roleFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setRoleFilter(card.key)}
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
          <div className="text-xs font-medium text-slate-500">Total Accreditations</div>
          <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1">
            {stats.totalAccreds.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Granted qualifications</div>
        </div>
      </div>

      {/* 3. PRACTITIONERS TABLE WITH CRUD ACTIONS */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">
            Showing <strong className="text-slate-900">{filteredPractitioners.length}</strong>{' '}
            practitioners
          </span>
          {roleFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setRoleFilter('all')}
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
                <th className="py-2.5 px-4">Full Name</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">Company / TVI</th>
                <th className="py-2.5 px-4">Residential Address</th>
                <th className="py-2.5 px-4">Demographics</th>
                <th className="py-2.5 px-4">Accreditations</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-200 rounded w-36" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-20" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-32" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-40" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-24" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-16" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-28 ml-auto" /></td>
                  </tr>
                ))
              ) : filteredPractitioners.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No practitioner records found.
                  </td>
                </tr>
              ) : (
                filteredPractitioners.map((p) => {
                  const accredCount = Array.isArray(p.accreditations)
                    ? p.accreditations.length
                    : 0;
                  const isBoth = p.is_assessor && p.is_trainer;

                  return (
                    <tr
                      key={p.id}
                      onClick={() => setSelectedPractitionerId(p.id)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        <div>{p.full_name}</div>
                        {p.present_designation && (
                          <div className="text-[11px] text-slate-400 font-normal">
                            {p.present_designation}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            isBoth
                              ? 'bg-slate-800 text-white'
                              : p.is_trainer
                                ? 'bg-teal-50 text-teal-800 border border-teal-200'
                                : 'bg-blue-50 text-blue-800 border border-blue-200'
                          }`}
                        >
                          {isBoth
                            ? 'CA & Trainer'
                            : p.is_trainer
                              ? 'Trainer'
                              : 'Assessor'}
                        </span>
                      </td>

                      <td
                        className="py-3 px-4 text-slate-700 max-w-[180px] truncate"
                        title={p.company_name}
                      >
                        {p.company_name || '—'}
                      </td>

                      <td
                        className="py-3 px-4 text-slate-600 max-w-[200px] truncate font-mono text-[11px]"
                        title={p.home_address}
                      >
                        {p.home_address || '—'}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                        <div>
                          {p.sex || '—'} &middot;{' '}
                          {p.date_of_birth ? formatReadableDate(p.date_of_birth) : '—'}
                        </div>
                        {p.educational_attainment && (
                          <div className="text-[11px] text-slate-400 truncate max-w-[140px]">
                            {p.educational_attainment}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="bg-slate-100 text-slate-700 font-medium px-2 py-0.5 rounded text-[11px] font-mono tabular-nums">
                          {accredCount}
                        </span>
                      </td>

                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAddAccredModal(p)}
                            className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                            title="Add accreditation"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Accred</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditPractitionerModal(p)}
                            className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                            title="Edit profile"
                          >
                            <Pencil className="w-3 h-3 text-slate-500" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'practitioner',
                                id: p.id,
                                label: p.full_name,
                              })
                            }
                            className="h-7 w-7 rounded border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-500 hover:text-red-600 inline-flex items-center justify-center"
                            title="Delete practitioner"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. SLIDE-OVER DRAWER FOR PRACTITIONER PROFILE + ACCREDITATIONS CRUD */}
      {selectedPractitioner && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            onClick={() => setSelectedPractitionerId(null)}
            className="absolute inset-0 bg-slate-900/50"
          />
          <div className="fixed inset-y-0 right-0 z-10 w-full max-w-2xl bg-white shadow-xl border-l border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-800">
                    {selectedPractitioner.is_assessor && selectedPractitioner.is_trainer
                      ? 'Assessor & Trainer'
                      : selectedPractitioner.is_trainer
                        ? 'TVET Trainer'
                        : 'Competency Assessor'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditPractitionerModal(selectedPractitioner)}
                    className="h-6 px-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3 text-slate-500" />
                    <span>Edit Profile</span>
                  </button>
                  {selectedPractitioner.evidence_file_id && (
                    <EvidenceBadgeButton
                      fileId={selectedPractitioner.evidence_file_id}
                      fileName={selectedPractitioner.evidence_name}
                      mimeType={selectedPractitioner.evidence_mime}
                      onPreview={setPreviewEvidence}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({
                        kind: 'practitioner',
                        id: selectedPractitioner.id,
                        label: selectedPractitioner.full_name,
                      })
                    }
                    className="h-6 px-2 bg-white hover:bg-red-50 text-red-700 border border-slate-300 hover:border-red-200 rounded text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </div>

                <h2 className="text-lg font-bold text-slate-900 leading-snug">
                  {selectedPractitioner.full_name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {[
                    selectedPractitioner.present_designation,
                    selectedPractitioner.company_name,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Independent Practitioner'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPractitionerId(null)}
                className="h-8 w-8 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {/* Unredacted Profile Metadata */}
              <dl className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50/50">
                <div className="px-4 py-2.5">
                  <dt className="text-slate-500">Residential Address (Unredacted)</dt>
                  <dd className="font-mono text-slate-900 font-medium mt-0.5">
                    {selectedPractitioner.home_address || '—'}
                  </dd>
                </div>
                <div className="grid grid-cols-2 divide-x divide-slate-100">
                  <div className="px-4 py-2.5">
                    <dt className="text-slate-500">Sex &amp; Birthdate</dt>
                    <dd className="text-slate-900 font-medium mt-0.5">
                      {selectedPractitioner.sex || '—'} &middot;{' '}
                      {selectedPractitioner.date_of_birth
                        ? formatReadableDate(selectedPractitioner.date_of_birth)
                        : '—'}
                    </dd>
                  </div>
                  <div className="px-4 py-2.5">
                    <dt className="text-slate-500">Education</dt>
                    <dd className="text-slate-900 font-medium mt-0.5">
                      {selectedPractitioner.educational_attainment || '—'}
                    </dd>
                  </div>
                </div>
              </dl>

              {/* Accreditations Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Accreditations (
                    {Array.isArray(selectedPractitioner.accreditations)
                      ? selectedPractitioner.accreditations.length
                      : 0}
                    )
                  </h3>
                  <button
                    type="button"
                    onClick={() => openAddAccredModal(selectedPractitioner)}
                    className="h-8 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Accreditation</span>
                  </button>
                </div>

                {!Array.isArray(selectedPractitioner.accreditations) ||
                selectedPractitioner.accreditations.length === 0 ? (
                  <div className="border border-dashed border-slate-200 rounded-lg p-6 text-center text-slate-500">
                    No accreditations recorded yet.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white">
                    {selectedPractitioner.accreditations.map((a: any, idx: number) => (
                      <div key={a.id || idx} className="p-3.5 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-slate-900">
                              {a.qualification_title}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                                a.status_badge === 'Active'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : a.status_badge === 'Expiring Soon'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-red-50 text-red-700 border border-red-200'
                              }`}
                            >
                              {a.status_badge}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-3 flex-wrap">
                            <span>{a.sector}</span>
                            <span className="font-mono text-blue-700 font-medium">
                              {a.accreditation_number}
                            </span>
                            <span className="font-mono tabular-nums">
                              Valid: {formatReadableDate(a.valid_until)}
                            </span>
                            {a.evidence_file_id && (
                              <EvidenceBadgeButton
                                fileId={a.evidence_file_id}
                                fileName={a.evidence_name}
                                mimeType={a.evidence_mime}
                                onPreview={setPreviewEvidence}
                              />
                            )}
                          </div>
                        </div>

                        <div className="inline-flex items-center gap-1.5 shrink-0">
                          {a.status_badge !== 'Active' && (
                            <button
                              type="button"
                              onClick={() => openEditAccredModal(selectedPractitioner, a, true)}
                              className="h-7 px-2 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-medium inline-flex items-center gap-1"
                              title="Renew validity"
                            >
                              <CalendarCheck className="w-3 h-3" />
                              <span>Renew</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditAccredModal(selectedPractitioner, a)}
                            className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3 text-slate-500" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'accreditation',
                                id: a.id,
                                label: `${a.qualification_title} (${a.accreditation_number})`,
                              })
                            }
                            className="h-7 w-7 rounded border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-500 hover:text-red-600 inline-flex items-center justify-center"
                            title="Delete accreditation"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. ADD / EDIT PRACTITIONER MODAL */}
      {practitionerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePractitioner}
            className="bg-white rounded-lg max-w-lg w-full shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 text-sm">
                {practitionerModal.mode === 'create'
                  ? 'Add Practitioner'
                  : 'Edit Practitioner'}
              </h3>
              <button
                type="button"
                onClick={() => setPractitionerModal(null)}
                className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs overflow-y-auto">
              <div>
                <label className="font-medium text-slate-700 block mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={practitionerModal.form.full_name}
                  onChange={(e) =>
                    setPractitionerModal({
                      ...practitionerModal,
                      form: { ...practitionerModal.form, full_name: e.target.value },
                    })
                  }
                  placeholder="e.g. Dela Cruz, Juan S."
                  className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                />
              </div>

              {/* Role Checkboxes */}
              <div>
                <span className="font-medium text-slate-700 block mb-1.5">Role Category *</span>
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={practitionerModal.form.is_assessor}
                      onChange={(e) =>
                        setPractitionerModal({
                          ...practitionerModal,
                          form: {
                            ...practitionerModal.form,
                            is_assessor: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>Competency Assessor (CA)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={practitionerModal.form.is_trainer}
                      onChange={(e) =>
                        setPractitionerModal({
                          ...practitionerModal,
                          form: {
                            ...practitionerModal.form,
                            is_trainer: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>TVET Trainer (NTTC)</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">
                    Present Designation
                  </label>
                  <input
                    type="text"
                    value={practitionerModal.form.present_designation}
                    onChange={(e) =>
                      setPractitionerModal({
                        ...practitionerModal,
                        form: {
                          ...practitionerModal.form,
                          present_designation: e.target.value,
                        },
                      })
                    }
                    placeholder="e.g. Senior Competency Assessor"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">
                    Company / Affiliated TVI
                  </label>
                  <CompanySuggestionInput
                    value={practitionerModal.form.company_name}
                    onChange={(val) =>
                      setPractitionerModal({
                        ...practitionerModal,
                        form: { ...practitionerModal.form, company_name: val },
                      })
                    }
                    suggestions={institutionSuggestions}
                  />
                </div>
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1">
                  Residential Address (Protected PII)
                </label>
                <input
                  type="text"
                  value={practitionerModal.form.home_address}
                  onChange={(e) =>
                    setPractitionerModal({
                      ...practitionerModal,
                      form: { ...practitionerModal.form, home_address: e.target.value },
                    })
                  }
                  placeholder="Street, Barangay, Municipality"
                  className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Sex</label>
                  <select
                    value={practitionerModal.form.sex}
                    onChange={(e) =>
                      setPractitionerModal({
                        ...practitionerModal,
                        form: { ...practitionerModal.form, sex: e.target.value },
                      })
                    }
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Birthdate</label>
                  <input
                    type="date"
                    value={practitionerModal.form.date_of_birth}
                    onChange={(e) =>
                      setPractitionerModal({
                        ...practitionerModal,
                        form: { ...practitionerModal.form, date_of_birth: e.target.value },
                      })
                    }
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Education</label>
                  <input
                    type="text"
                    value={practitionerModal.form.educational_attainment}
                    onChange={(e) =>
                      setPractitionerModal({
                        ...practitionerModal,
                        form: {
                          ...practitionerModal.form,
                          educational_attainment: e.target.value,
                        },
                      })
                    }
                    placeholder="BS Degree"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {practitionerModal.mode === 'create' && (
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="font-semibold text-slate-800">
                    Initial Accreditation (Optional)
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">
                        Qualification Title
                      </label>
                      <input
                        type="text"
                        value={practitionerModal.form.qualification_title}
                        onChange={(e) =>
                          setPractitionerModal({
                            ...practitionerModal,
                            form: {
                              ...practitionerModal.form,
                              qualification_title: e.target.value,
                            },
                          })
                        }
                        placeholder="e.g. Driving NC II"
                        className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">Sector</label>
                      <input
                        type="text"
                        list="practitioner-sector-options"
                        value={practitionerModal.form.sector}
                        onChange={(e) =>
                          setPractitionerModal({
                            ...practitionerModal,
                            form: { ...practitionerModal.form, sector: e.target.value },
                          })
                        }
                        className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">
                        Accreditation No.
                      </label>
                      <input
                        type="text"
                        required={Boolean(practitionerModal.form.qualification_title.trim())}
                        value={practitionerModal.form.accreditation_number}
                        onChange={(e) =>
                          setPractitionerModal({
                            ...practitionerModal,
                            form: {
                              ...practitionerModal.form,
                              accreditation_number: e.target.value,
                            },
                          })
                        }
                        placeholder="CA-DRV0211..."
                        className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">
                        Date Accredited
                      </label>
                      <input
                        type="date"
                        value={practitionerModal.form.date_accredited}
                        onChange={(e) =>
                          setPractitionerModal({
                            ...practitionerModal,
                            form: {
                              ...practitionerModal.form,
                              date_accredited: e.target.value,
                            },
                          })
                        }
                        className="w-full h-9 px-2.5 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 block mb-1">Valid Until</label>
                      <input
                        type="date"
                        required={Boolean(practitionerModal.form.qualification_title.trim())}
                        value={practitionerModal.form.valid_until}
                        onChange={(e) =>
                          setPractitionerModal({
                            ...practitionerModal,
                            form: { ...practitionerModal.form, valid_until: e.target.value },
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
                  label="CA / NTTC Certification Evidence"
                  required={practitionerModal.mode === 'create'}
                  helperText={
                    practitionerModal.mode === 'create'
                      ? 'Required to certify this new practitioner record'
                      : 'Attach or replace accreditation certificate if needed'
                  }
                  value={practitionerModal.form.evidence}
                  onChange={(ev) =>
                    setPractitionerModal({
                      ...practitionerModal,
                      form: { ...practitionerModal.form, evidence: ev },
                    })
                  }
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPractitionerModal(null)}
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
                  : practitionerModal.mode === 'create'
                    ? 'Create Practitioner'
                    : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6. ADD / EDIT ACCREDITATION MODAL */}
      {accredModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAccreditation}
            className="bg-white rounded-lg max-w-md w-full shadow-xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-slate-900 text-sm">
                  {accredModal.mode === 'create'
                    ? 'Add Practitioner Accreditation'
                    : 'Edit Accreditation'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate max-w-xs">
                  {accredModal.form.practitionerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAccredModal(null)}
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
                  value={accredModal.form.qualification_title}
                  onChange={(e) =>
                    setAccredModal({
                      ...accredModal,
                      form: { ...accredModal.form, qualification_title: e.target.value },
                    })
                  }
                  placeholder="e.g. Organic Agriculture Production NC II"
                  className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1">Sector *</label>
                <input
                  type="text"
                  required
                  list="practitioner-sector-options"
                  value={accredModal.form.sector}
                  onChange={(e) =>
                    setAccredModal({
                      ...accredModal,
                      form: { ...accredModal.form, sector: e.target.value },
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
                  value={accredModal.form.accreditation_number}
                  onChange={(e) =>
                    setAccredModal({
                      ...accredModal,
                      form: { ...accredModal.form, accreditation_number: e.target.value },
                    })
                  }
                  placeholder="CA-OAP0211..."
                  className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Date Accredited</label>
                  <input
                    type="date"
                    value={accredModal.form.date_accredited}
                    onChange={(e) =>
                      setAccredModal({
                        ...accredModal,
                        form: { ...accredModal.form, date_accredited: e.target.value },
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
                    value={accredModal.form.valid_until}
                    onChange={(e) =>
                      setAccredModal({
                        ...accredModal,
                        form: { ...accredModal.form, valid_until: e.target.value },
                      })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {accredModal.mode === 'edit' && (
                <ValidityQuickPresets
                  currentValidUntil={accredModal.form.valid_until}
                  onSelectDate={(iso) =>
                    setAccredModal({
                      ...accredModal,
                      form: { ...accredModal.form, valid_until: iso },
                    })
                  }
                />
              )}

              <EvidenceUploadField
                label="Certification Evidence"
                required={accredModal.mode === 'create'}
                helperText={
                  accredModal.mode === 'create'
                    ? 'Required to certify this new accreditation'
                    : 'Attach renewed certificate scan or PDF if needed'
                }
                value={accredModal.form.evidence}
                onChange={(ev) =>
                  setAccredModal({
                    ...accredModal,
                    form: { ...accredModal.form, evidence: ev },
                  })
                }
              />

              {accredModal.mode === 'edit' && (
                <div>
                  <label className="font-medium text-slate-700 block mb-1">
                    Verification / Renewal Note{' '}
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={accredModal.form.renewal_notes}
                    onChange={(e) =>
                      setAccredModal({
                        ...accredModal,
                        form: { ...accredModal.form, renewal_notes: e.target.value },
                      })
                    }
                    placeholder="e.g. Renewed per updated RO-XI roster"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAccredModal(null)}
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
                  : accredModal.mode === 'create'
                    ? 'Add Accreditation'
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
                {deleteTarget.kind === 'practitioner'
                  ? 'Delete Practitioner?'
                  : 'Delete Accreditation?'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Remove <strong className="text-slate-900">{deleteTarget.label}</strong>?{' '}
                {deleteTarget.kind === 'practitioner'
                  ? 'This practitioner and all associated accreditations will be permanently removed.'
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
