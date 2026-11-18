'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  X,
  Copy,
  Phone,
  User,
  Download,
  CalendarCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatReadableDate } from '@/lib/date-utils';
import { invalidateTvetQueries } from '@/lib/hooks/useTvetData';
import {
  EvidenceUploadField,
  EvidenceBadgeButton,
  EvidencePreviewModal,
  ValidityQuickPresets,
  computeExtendedDate,
  UploadedEvidenceMeta,
} from '@/components/admin/EvidenceControls';

interface RenewalModalState {
  record: any;
  accreditation_number: string;
  date_accredited: string;
  valid_until: string;
  renewal_notes: string;
  evidence: UploadedEvidenceMeta | null;
}

export default function RenewalQueuePage() {
  const queryClient = useQueryClient();
  const [expiryFilter, setExpiryFilter] = useState<'all' | 'critical' | 'warning' | 'expired'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pageSize, setPageSize] = useState(15);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [renewalModal, setRenewalModal] = useState<RenewalModalState | null>(null);
  const [previewEvidence, setPreviewEvidence] = useState<UploadedEvidenceMeta | null>(null);
  const [saving, setSaving] = useState(false);

  // Pre-filter queue when opened from a Notification Bell item (?q=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    if (q) {
      setSearchQuery(q);
      setCurrentPage(1);
    }
  }, []);

  const {
    data: alertData,
    isLoading: loading,
    isFetching: refreshing,
  } = useQuery({
    queryKey: ['admin-expiry-alerts'],
    queryFn: async () => {
      const res = await fetch('/api/admin/expiry-alerts');
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      return data;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewEvidence) setPreviewEvidence(null);
        else if (renewalModal) setRenewalModal(null);
        else setSelectedRecord(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewEvidence, renewalModal]);

  const expiryAlerts = alertData?.alerts || [];
  const expirySummary = alertData?.summary || {};

  const refreshQueue = async () => {
    await fetch('/api/admin/expiry-alerts?fresh=true');
    invalidateTvetQueries(queryClient);
  };

  const filteredAlerts = useMemo(() => {
    return expiryAlerts.filter((item: any) => {
      const matchesFilter = expiryFilter === 'all' || item.urgency === expiryFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (item.entity_name || '').toLowerCase().includes(q) ||
        (item.qualification || '').toLowerCase().includes(q) ||
        (item.accreditation_number || '').toLowerCase().includes(q) ||
        (item.focal_person || '').toLowerCase().includes(q);

      return matchesFilter && matchesSearch;
    });
  }, [expiryAlerts, expiryFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredAlerts.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedAlerts = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAlerts.slice(start, start + pageSize);
  }, [filteredAlerts, safePage, pageSize]);

  const openRenewModal = (record: any) => {
    const defaultNextValidUntil = computeExtendedDate(record.valid_until, 2);
    setRenewalModal({
      record,
      accreditation_number: record.accreditation_number || '',
      date_accredited: new Date().toISOString().slice(0, 10),
      valid_until: defaultNextValidUntil,
      renewal_notes: record.renewal_notes || '',
      evidence: record.evidence_file_id
        ? {
            id: record.evidence_file_id,
            file_name: record.evidence_name || 'Attached Evidence',
            mime_type: record.evidence_mime || 'application/pdf',
          }
        : null,
    });
  };

  const handleSaveRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewalModal) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/expiry-alerts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: renewalModal.record.id,
          type: renewalModal.record.type,
          valid_until: renewalModal.valid_until,
          date_accredited: renewalModal.date_accredited,
          accreditation_number: renewalModal.accreditation_number,
          renewal_notes: renewalModal.renewal_notes,
          evidence_file_id: renewalModal.evidence?.id || null,
          evidence_name: renewalModal.evidence?.file_name || null,
          evidence_mime: renewalModal.evidence?.mime_type || null,
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success('Validity updated', {
          description: `${renewalModal.record.qualification} extended to ${formatReadableDate(
            renewalModal.valid_until
          )}.`,
        });
        setRenewalModal(null);
        setSelectedRecord(null);
        invalidateTvetQueries(queryClient);
      } else {
        toast.error('Renewal failed', { description: json.error });
      }
    } catch (err: any) {
      toast.error('Network error', { description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied', { description: text });
  };

  const exportCSV = () => {
    if (filteredAlerts.length === 0) {
      toast.error('No records to export');
      return;
    }
    const headers = [
      'Category',
      'Entity / Institution',
      'Qualification',
      'Accreditation Number',
      'Valid Until',
      'Days Remaining',
      'Urgency',
      'Focal Person',
      'Contact',
    ];
    const rows = filteredAlerts.map((a: any) => [
      `"${a.type}"`,
      `"${a.entity_name?.replace(/"/g, '""') || ''}"`,
      `"${a.qualification?.replace(/"/g, '""') || ''}"`,
      `"${a.accreditation_number || ''}"`,
      `"${a.valid_until ? String(a.valid_until).substring(0, 10) : ''}"`,
      a.days_remaining,
      `"${a.urgency}"`,
      `"${a.focal_person?.replace(/"/g, '""') || ''}"`,
      `"${a.contact || ''}"`,
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r: any[]) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `DavSur_Renewal_Queue_${new Date().toISOString().substring(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('CSV exported');
  };

  return (
    <div className="space-y-4 pb-10">
      {/* 1. COMPACT HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
          Renewal Queue
        </h1>

        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search center, practitioner, code..."
              className="w-full h-8 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-md focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={refreshQueue}
            disabled={refreshing}
            className="h-8 w-8 rounded-md bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 flex items-center justify-center"
            title="Refresh queue"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
          </button>

          <button
            type="button"
            onClick={exportCSV}
            className="h-8 px-3 rounded-md bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 2. FILTER METRIC STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            {
              key: 'all',
              label: 'All Pending',
              value: expirySummary?.totalExpiringOrExpired || 0,
              sub: '≤90 days & expired',
            },
            {
              key: 'critical',
              label: 'Critical (≤30d)',
              value: expirySummary?.criticalCount || 0,
              sub: 'Immediate renewal',
            },
            {
              key: 'warning',
              label: 'Expiring (31–90d)',
              value: expirySummary?.warningCount || 0,
              sub: 'Upcoming window',
            },
            {
              key: 'expired',
              label: 'Expired',
              value: expirySummary?.expiredCount || 0,
              sub: 'Overdue validity',
            },
          ] as const
        ).map((card) => {
          const active = expiryFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setExpiryFilter(card.key);
                setCurrentPage(1);
              }}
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

      {/* 3. RENEWAL QUEUE TABLE */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 text-xs text-slate-600">
          <span className="tabular-nums">
            Showing <strong className="text-slate-900">{filteredAlerts.length}</strong> records
          </span>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="h-7 px-2 bg-white border border-slate-300 rounded text-xs text-slate-700 font-medium focus:outline-none"
          >
            <option value={15}>15 / page</option>
            <option value={30}>30 / page</option>
            <option value={50}>50 / page</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
              <tr>
                <th className="py-2.5 px-4">Urgency</th>
                <th className="py-2.5 px-4">Entity / Holder</th>
                <th className="py-2.5 px-4">Qualification</th>
                <th className="py-2.5 px-4">Accreditation No.</th>
                <th className="py-2.5 px-4">Valid Until</th>
                <th className="py-2.5 px-4">Evidence</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-200 rounded w-16" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-200 rounded w-44" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-40" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-28" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-24" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-14" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-20 ml-auto" /></td>
                  </tr>
                ))
              ) : paginatedAlerts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No expiring or expired accreditations match this filter.
                  </td>
                </tr>
              ) : (
                paginatedAlerts.map((alert: any, idx: number) => {
                  const days = Number(alert.days_remaining ?? 0);
                  const urgencyBadge =
                    alert.urgency === 'expired' || days < 0 ? (
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700 border border-red-200">
                        Expired
                      </span>
                    ) : alert.urgency === 'critical' ? (
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700 border border-red-200">
                        Critical
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                        Expiring
                      </span>
                    );

                  return (
                    <tr
                      key={alert.id || idx}
                      onClick={() => setSelectedRecord(alert)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">{urgencyBadge}</td>
                      <td className="py-3 px-4 max-w-[220px]">
                        <div className="font-semibold text-slate-900 truncate">
                          {alert.entity_name}
                        </div>
                        <div className="text-[11px] text-slate-500">{alert.type}</div>
                      </td>
                      <td
                        className="py-3 px-4 font-medium text-slate-800 max-w-xs truncate"
                        title={alert.qualification}
                      >
                        {alert.qualification}
                      </td>
                      <td className="py-3 px-4 font-mono text-blue-700 font-medium whitespace-nowrap">
                        {alert.accreditation_number || '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                        <div className="font-mono font-medium text-slate-900">
                          {formatReadableDate(alert.valid_until)}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {days < 0 ? `${Math.abs(days)}d overdue` : `${days}d left`}
                        </div>
                      </td>
                      <td
                        className="py-3 px-4 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <EvidenceBadgeButton
                          fileId={alert.evidence_file_id}
                          fileName={alert.evidence_name}
                          mimeType={alert.evidence_mime}
                          onPreview={setPreviewEvidence}
                        />
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openRenewModal(alert)}
                          className="h-7 px-2.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
                        >
                          <CalendarCheck className="w-3 h-3" />
                          <span>Renew</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              Page <strong className="text-slate-900">{safePage}</strong> of{' '}
              <strong className="text-slate-900">{totalPages}</strong>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage === 1}
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                className="h-7 px-2.5 bg-white border border-slate-300 rounded text-slate-700 font-medium disabled:opacity-40 hover:bg-slate-50"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={safePage === totalPages}
                onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                className="h-7 px-2.5 bg-white border border-slate-300 rounded text-slate-700 font-medium disabled:opacity-40 hover:bg-slate-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. INSPECTION DRAWER */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            onClick={() => setSelectedRecord(null)}
            className="absolute inset-0 bg-slate-900/50"
          />
          <div className="fixed inset-y-0 right-0 z-10 w-full max-w-md bg-white shadow-xl border-l border-slate-200 flex flex-col justify-between">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                  {selectedRecord.type}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1.5 leading-snug">
                  {selectedRecord.entity_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="h-8 w-8 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs flex-1">
              <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-slate-500">Accreditation No.</div>
                  <div className="text-sm font-bold font-mono text-blue-700 mt-0.5">
                    {selectedRecord.accreditation_number || '—'}
                  </div>
                </div>
                {selectedRecord.accreditation_number && (
                  <button
                    type="button"
                    onClick={() => copyToClipboard(selectedRecord.accreditation_number)}
                    className="h-7 w-7 rounded border border-slate-300 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600"
                    title="Copy code"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <dl className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                <div className="px-4 py-2.5">
                  <dt className="text-slate-500">Qualification</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">
                    {selectedRecord.qualification}
                  </dd>
                </div>
                <div className="grid grid-cols-2 divide-x divide-slate-100">
                  <div className="px-4 py-2.5">
                    <dt className="text-slate-500">Current Valid Until</dt>
                    <dd className="font-mono font-semibold text-slate-900 mt-0.5">
                      {formatReadableDate(selectedRecord.valid_until)}
                    </dd>
                  </div>
                  <div className="px-4 py-2.5">
                    <dt className="text-slate-500">Status</dt>
                    <dd className="font-mono font-semibold text-amber-800 mt-0.5">
                      {selectedRecord.days_remaining < 0
                        ? `${Math.abs(selectedRecord.days_remaining)}d overdue`
                        : `${selectedRecord.days_remaining}d left`}
                    </dd>
                  </div>
                </div>
                {selectedRecord.focal_person && (
                  <div className="px-4 py-2.5 flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-slate-800 font-medium">
                      {selectedRecord.focal_person}
                    </span>
                  </div>
                )}
                {selectedRecord.contact && (
                  <div className="px-4 py-2.5 flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span className="font-mono text-slate-800">{selectedRecord.contact}</span>
                  </div>
                )}
                <div className="px-4 py-2.5 flex items-center justify-between">
                  <span className="text-slate-500">Certification Evidence</span>
                  <EvidenceBadgeButton
                    fileId={selectedRecord.evidence_file_id}
                    fileName={selectedRecord.evidence_name}
                    mimeType={selectedRecord.evidence_mime}
                    onPreview={setPreviewEvidence}
                  />
                </div>
                {selectedRecord.renewal_notes && (
                  <div className="px-4 py-2.5">
                    <dt className="text-slate-500">Last Renewal Note</dt>
                    <dd className="text-slate-700 mt-0.5">{selectedRecord.renewal_notes}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center gap-2">
              <button
                type="button"
                onClick={() => openRenewModal(selectedRecord)}
                className="flex-1 h-9 bg-slate-900 hover:bg-slate-800 text-white font-medium rounded-md text-xs inline-flex items-center justify-center gap-1.5"
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>Update Validity / Renew</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="h-9 px-3.5 bg-white hover:bg-slate-100 text-slate-700 font-medium rounded-md text-xs border border-slate-300"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. STREAMLINED RENEW / UPDATE VALIDITY MODAL */}
      {renewalModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRenewal}
            className="bg-white rounded-lg max-w-md w-full shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="font-semibold text-slate-900 text-sm">
                  Update Accreditation Validity
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {renewalModal.record.entity_name} &middot; {renewalModal.record.qualification}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRenewalModal(null)}
                className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs overflow-y-auto">
              <div className="px-3 py-2 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="text-slate-600">Current expiry</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatReadableDate(renewalModal.record.valid_until)}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="font-medium text-slate-700">New Valid Until *</label>
                  <ValidityQuickPresets
                    currentValidUntil={renewalModal.record.valid_until}
                    onSelectDate={(iso) =>
                      setRenewalModal({ ...renewalModal, valid_until: iso })
                    }
                  />
                </div>
                <input
                  type="date"
                  required
                  value={renewalModal.valid_until}
                  onChange={(e) =>
                    setRenewalModal({ ...renewalModal, valid_until: e.target.value })
                  }
                  className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">
                    Accreditation No.
                  </label>
                  <input
                    type="text"
                    value={renewalModal.accreditation_number}
                    onChange={(e) =>
                      setRenewalModal({
                        ...renewalModal,
                        accreditation_number: e.target.value,
                      })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">
                    Date Renewed
                  </label>
                  <input
                    type="date"
                    value={renewalModal.date_accredited}
                    onChange={(e) =>
                      setRenewalModal({
                        ...renewalModal,
                        date_accredited: e.target.value,
                      })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <EvidenceUploadField
                label="Renewal Supporting Evidence"
                required={false}
                helperText="Attach renewed TESDA certificate scan or PDF if available"
                value={renewalModal.evidence}
                onChange={(ev) => setRenewalModal({ ...renewalModal, evidence: ev })}
              />

              <div>
                <label className="font-medium text-slate-700 block mb-1">
                  Verification Note <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={renewalModal.renewal_notes}
                  onChange={(e) =>
                    setRenewalModal({ ...renewalModal, renewal_notes: e.target.value })
                  }
                  placeholder="e.g. Verified against updated RO-XI registry"
                  className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenewalModal(null)}
                className="h-8 px-3 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-md text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-8 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-md text-xs font-medium"
              >
                {saving ? 'Updating...' : 'Save Validity'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6. EVIDENCE PREVIEW MODAL */}
      <EvidencePreviewModal
        evidence={previewEvidence}
        onClose={() => setPreviewEvidence(null)}
      />
    </div>
  );
}
