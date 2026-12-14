'use client';

import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  X,
  ArrowRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import type { CacsSyncPreviewResult } from '@/lib/cacs-sheets-sync';

interface CacsGoogleSheetsSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function CacsGoogleSheetsSyncModal({
  isOpen,
  onClose,
}: CacsGoogleSheetsSyncModalProps) {
  const queryClient = useQueryClient();
  const [spreadsheetId, setSpreadsheetId] = useState('');
  const [range, setRange] = useState('CACS!A1:Z1000');
  const [authMode, setAuthMode] = useState<'service_account' | 'public_csv' | 'unconfigured'>(
    'unconfigured'
  );
  const [preview, setPreview] = useState<CacsSyncPreviewResult | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPreview(null);
    fetch('/api/admin/cacs-sync/preview')
      .then((r) => r.json())
      .then((json) => {
        if (json.success && json.data) {
          setSpreadsheetId(json.data.spreadsheetId || '');
          setRange(json.data.range || 'CACS!A1:Z1000');
          setAuthMode(json.data.authMode || 'unconfigured');
        }
      })
      .catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePreview = async () => {
    setLoadingPreview(true);
    try {
      const res = await fetch('/api/admin/cacs-sync/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spreadsheetId: spreadsheetId.trim() || undefined,
          range: range.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to fetch Google Sheet');
      }
      setPreview(json.data as CacsSyncPreviewResult);
      if (!json.data.configured) {
        toast.error('Please provide a valid Google Spreadsheet ID or set it in .env.');
      } else {
        toast.info(`Loaded ${json.data.summary.totalRows} rows from Google Sheets`);
      }
    } catch (err: any) {
      toast.error(err.message || 'Preview failed');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleCommit = async () => {
    if (!preview || preview.summary.matchedRows === 0) return;
    setCommitting(true);
    try {
      const res = await fetch('/api/admin/cacs-sync/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spreadsheetId: spreadsheetId.trim() || undefined,
          range: range.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Sync commit failed');
      }
      toast.success(json.message || 'CACS schedules synced from Google Sheets');
      queryClient.invalidateQueries({ queryKey: ['admin-schedules'] });
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Commit failed');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display font-bold text-sm text-[#0F172A]">
                Sync CACS Data from Google Sheets
              </h3>
              <p className="text-[11px] text-slate-500">
                Required columns: Date of Assessment, Day, Assessment Center, Qualification, Modality, Pax, TREP, Assessor
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto text-xs flex-1">
          {/* Connection Config */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                Google Sheet Connection
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  authMode === 'service_account'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : authMode === 'public_csv'
                      ? 'bg-blue-50 text-[#1D4ED8] border-blue-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {authMode === 'service_account'
                  ? 'Private Service Account Ready'
                  : authMode === 'public_csv'
                    ? 'Link-Shared CSV Mode'
                    : 'Configure .env or Enter Spreadsheet ID'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Spreadsheet ID
                </label>
                <input
                  type="text"
                  value={spreadsheetId}
                  onChange={(e) => setSpreadsheetId(e.target.value)}
                  placeholder="e.g. 1aBcDeFgHiJkLmNoPqRsTuVwXyZ1234567890"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tab &amp; Range
                </label>
                <input
                  type="text"
                  value={range}
                  onChange={(e) => setRange(e.target.value)}
                  placeholder="CACS!A1:Z1000"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handlePreview}
                disabled={loadingPreview}
                className="h-9 px-4 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingPreview ? 'animate-spin' : ''}`} />
                <span>{loadingPreview ? 'Fetching Sheet...' : 'Fetch & Preview Rows'}</span>
              </button>
            </div>
          </div>

          {/* Preview Results */}
          {preview && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-lg border border-slate-200 p-3 bg-white">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Total Rows</div>
                  <div className="text-lg font-bold font-mono text-slate-900">
                    {preview.summary.totalRows}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-200 p-3 bg-emerald-50/50">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">New Schedules</div>
                  <div className="text-lg font-bold font-mono text-emerald-800">
                    {preview.summary.toCreate}
                  </div>
                </div>
                <div className="rounded-lg border border-blue-200 p-3 bg-blue-50/50">
                  <div className="text-[10px] font-bold uppercase text-[#1D4ED8]">Will Update</div>
                  <div className="text-lg font-bold font-mono text-[#1D4ED8]">
                    {preview.summary.toUpdate}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-200 p-3 bg-amber-50/50">
                  <div className="text-[10px] font-bold uppercase text-amber-800">Unmatched</div>
                  <div className="text-lg font-bold font-mono text-amber-900">
                    {preview.summary.unmatchedRows}
                  </div>
                </div>
              </div>

              {preview.rows.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-72">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Date &amp; Day</th>
                        <th className="py-2 px-3">Assessment Center</th>
                        <th className="py-2 px-3">Qualification</th>
                        <th className="py-2 px-3">Modality / TREP</th>
                        <th className="py-2 px-3">Pax</th>
                        <th className="py-2 px-3">Assessor</th>
                        <th className="py-2 px-3">Match</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.rows.map((r) => (
                        <tr
                          key={r.rowNumber}
                          className={r.action === 'unmatched' ? 'bg-amber-50/40' : 'bg-white'}
                        >
                          <td className="py-2 px-3 whitespace-nowrap">
                            <div className="font-mono font-semibold text-slate-900">
                              {r.assessment_date || 'Invalid'}
                            </div>
                            <div className="text-slate-500">{r.day_name}</div>
                          </td>
                          <td className="py-2 px-3 max-w-[160px] truncate">
                            {r.matched_center_name || r.assessment_center_raw}
                          </td>
                          <td className="py-2 px-3 max-w-[160px] truncate">
                            {r.matched_qualification_title || r.qualification_raw}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span className="font-medium text-slate-800">{r.modality}</span>
                            <span className="block text-slate-500">{r.trep}</span>
                          </td>
                          <td className="py-2 px-3 font-mono font-bold">{r.pax}</td>
                          <td className="py-2 px-3 max-w-[140px] truncate">
                            {r.matched_assessor_name || r.assessor_raw}
                          </td>
                          <td className="py-2 px-3">
                            {r.action === 'unmatched' ? (
                              <span
                                title={r.warnings.join('; ')}
                                className="inline-flex items-center gap-1 text-amber-800 font-semibold"
                              >
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>{r.warnings[0] || 'Unmatched'}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold capitalize">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>{r.action}</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            RA 10173 Guardrail: Only batch-level schedule columns are read; candidate PII is ignored.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleCommit}
              disabled={committing || !preview || preview.summary.matchedRows === 0}
              className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <span>{committing ? 'Syncing...' : 'Sync Matched Rows'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
