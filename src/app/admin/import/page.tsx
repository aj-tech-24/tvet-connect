'use client';

import React, { useState, useMemo } from 'react';
import { UploadCloud, FileSpreadsheet, Database, CheckCircle2, AlertTriangle, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import type { ParseResult, TmisImportFileType } from '@/lib/tmis-parser';
import { invalidateTvetQueries } from '@/lib/hooks/useTvetData';

type SelectedImportType = 'AUTO' | TmisImportFileType;

export default function AdminImportPage() {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [selectedFileType, setSelectedFileType] = useState<SelectedImportType>('AUTO');
  const [beneficiariesImportMode, setBeneficiariesImportMode] = useState<'replace' | 'upsert'>('replace');
  const [cbtvetImportMode, setCbtvetImportMode] = useState<'replace' | 'upsert'>('upsert');
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [importSuccessMessage, setImportSuccessMessage] = useState('');
  const [importErrorMessage, setImportErrorMessage] = useState('');

  // Live Real-Time Progress Bar State
  const [uploadProgress, setUploadProgress] = useState<{
    isUploading: boolean;
    total: number;
    current: number;
    percent: number;
    currentEntity: string;
    currentBatch: number;
    totalBatches: number;
    logs: string[];
  }>({
    isUploading: false,
    total: 0,
    current: 0,
    percent: 0,
    currentEntity: '',
    currentBatch: 0,
    totalBatches: 0,
    logs: []
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setImportSuccessMessage('');
    setImportErrorMessage('');
    const arrayBuffer = await selectedFile.arrayBuffer();
    setFileBuffer(arrayBuffer);

    const manualType = selectedFileType === 'AUTO' ? undefined : selectedFileType;
    const { parseTMISWorkbook } = await import('@/lib/tmis-parser');
    const result = parseTMISWorkbook(arrayBuffer, manualType);
    setParseResult(result);
    toast.info(`Parsed ${result.totalRows} rows (${result.validRows} valid)`);
  };

  const handleFileTypeChange = async (newType: SelectedImportType) => {
    setSelectedFileType(newType);
    if (fileBuffer) {
      const manualType = newType === 'AUTO' ? undefined : newType;
      const { parseTMISWorkbook } = await import('@/lib/tmis-parser');
      const result = parseTMISWorkbook(fileBuffer, manualType);
      setParseResult(result);
    }
  };

  const beneficiariesSummary = useMemo(() => {
    if (!parseResult || parseResult.fileType !== 'BENEFICIARIES_BY_BARANGAY') return null;
    let totalBeneficiaries = 0;
    let zeroCount = 0;
    const byMuni = new Map<string, { municipality: string; district: string; barangays: number; total: number }>();

    for (const row of parseResult.data) {
      const count = Number(row.beneficiaries_trained || 0);
      totalBeneficiaries += count;
      if (count === 0) zeroCount += 1;
      const key = row.municipality as string;
      const existing = byMuni.get(key);
      if (existing) {
        existing.barangays += 1;
        existing.total += count;
      } else {
        byMuni.set(key, {
          municipality: key,
          district: row.district || '1st',
          barangays: 1,
          total: count,
        });
      }
    }

    return {
      totalBeneficiaries,
      zeroCount,
      lguRows: Array.from(byMuni.values()).sort((a, b) => b.total - a.total),
    };
  }, [parseResult]);

  const handleCommitImport = async () => {
    if (!parseResult || !parseResult.data || parseResult.data.length === 0) {
      toast.error('No parsed data available to sync.');
      return;
    }
    setImporting(true);
    setImportSuccessMessage('');
    setImportErrorMessage('');

    const records = parseResult.data;
    const batchSize = parseResult.fileType === 'BENEFICIARIES_BY_BARANGAY' ? 500 : 100;
    const totalBatches = Math.ceil(records.length / batchSize);
    let totalImported = 0;
    let totalSkipped = 0;

    setUploadProgress({
      isUploading: true,
      total: records.length,
      current: 0,
      percent: 0,
      currentEntity: 'Establishing vectorized database connection...',
      currentBatch: 0,
      totalBatches,
      logs: [`Initiated vectorized batch sync for ${records.length} records (${totalBatches} chunks).`]
    });

    try {
      for (let b = 0; b < totalBatches; b++) {
        const batchStart = b * batchSize;
        const batchEnd = Math.min(batchStart + batchSize, records.length);
        const batchData = records.slice(batchStart, batchEnd);

        const currentName =
          batchData[0]?.name ||
          batchData[0]?.institution_name ||
          batchData[0]?.full_name ||
          (batchData[0]?.municipality && batchData[0]?.barangay
            ? `${batchData[0].municipality} — ${batchData[0].barangay}`
            : `Record ${batchStart + 1}`);

        setUploadProgress(prev => ({
          ...prev,
          currentBatch: b + 1,
          currentEntity: currentName,
          logs: [
            `Ingesting chunk ${b + 1}/${totalBatches} (${batchStart + 1} to ${batchEnd}): "${currentName}"`,
            ...prev.logs.slice(0, 10)
          ]
        }));

        const res = await fetch('/api/admin/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileType: parseResult.fileType,
            ...(parseResult.fileType === 'BENEFICIARIES_BY_BARANGAY'
              ? {
                  importMode: beneficiariesImportMode,
                  replaceExisting: beneficiariesImportMode === 'replace' && b === 0,
                }
              : parseResult.fileType === 'CBTVET_CENTERS'
                ? {
                    importMode: cbtvetImportMode,
                    replaceExisting: cbtvetImportMode === 'replace' && b === 0,
                  }
                : {}),
            data: batchData,
          }),
        });

        const resJson = await res.json();
        if (resJson.success) {
          totalImported += resJson.importedCount;
          totalSkipped += (resJson.skippedCount || 0);
        } else {
          throw new Error(resJson.error || `Chunk ${b + 1} failed`);
        }

        const processedSoFar = batchEnd;
        const percent = Math.min(100, Math.round((processedSoFar / records.length) * 100));

        setUploadProgress(prev => ({
          ...prev,
          current: processedSoFar,
          percent,
          logs: [
            `✓ Chunk ${b + 1}/${totalBatches} committed: +${resJson.importedCount} records synced.`,
            ...prev.logs.slice(0, 10)
          ]
        }));
      }

      setUploadProgress(prev => ({
        ...prev,
        percent: 100,
        current: records.length,
        currentEntity: 'Synchronization Complete!',
        logs: [
          `★ Successfully synchronized all ${totalImported} records into PostgreSQL!`,
          ...prev.logs.slice(0, 10)
        ]
      }));

      const msg = `Successfully imported ${totalImported} records into database.`;
      setImportSuccessMessage(msg);
      toast.success('TMIS Database Sync Completed', { description: msg });

      setParseResult(null);
      setFile(null);
      setFileBuffer(null);

      // Invalidate React Query Cache so all client screens refresh instantly
      invalidateTvetQueries(queryClient);
    } catch (e: any) {
      setImportErrorMessage('Database Sync Stopped: ' + e.message);
      toast.error('Sync Error', { description: e.message });
      setUploadProgress(prev => ({
        ...prev,
        logs: [`✗ Error: ${e.message}`, ...prev.logs.slice(0, 10)]
      }));
    } finally {
      setImporting(false);
      setTimeout(() => {
        setUploadProgress(prev => ({ ...prev, isUploading: false }));
      }, 5000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
        <div className="flex items-center space-x-2 text-xs font-bold text-tesda-blue uppercase tracking-wider mb-1">
          <UploadCloud className="w-4 h-4 text-tesda-blue" />
          <span>Automated ETL Importer</span>
        </div>
        <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
          Smart TMIS Excel Spreadsheet Ingestion
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Upload raw Excel spreadsheets exported from TMIS. The engine automatically detects headers, repairs swapped coordinates, normalizes corrupt attributes, and syncs directly into Supabase.
        </p>
      </div>

      {/* Target Dataset Selector & Upload Card */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
        {/* Module Picker */}
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
          <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
            Target Dataset / Module:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-xs">
            <button
              type="button"
              onClick={() => handleFileTypeChange('AUTO')}
              className={`p-2.5 rounded-xl border font-bold text-left transition-all ${
                selectedFileType === 'AUTO' ? 'bg-tesda-navy text-white border-tesda-navy' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Auto-Detect from File
            </button>
            <button
              type="button"
              onClick={() => handleFileTypeChange('ASSESSMENT_CENTERS')}
              className={`p-2.5 rounded-xl border font-bold text-left transition-all ${
                selectedFileType === 'ASSESSMENT_CENTERS' ? 'bg-tesda-navy text-white border-tesda-navy' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Assessment Centers (GIS)
            </button>
            <button
              type="button"
              onClick={() => handleFileTypeChange('TRAINING_COMPENDIUM')}
              className={`p-2.5 rounded-xl border font-bold text-left transition-all ${
                selectedFileType === 'TRAINING_COMPENDIUM' ? 'bg-tesda-navy text-white border-tesda-navy' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Training Compendium
            </button>
            <button
              type="button"
              onClick={() => handleFileTypeChange('PRACTITIONERS')}
              className={`p-2.5 rounded-xl border font-bold text-left transition-all ${
                selectedFileType === 'PRACTITIONERS' ? 'bg-tesda-navy text-white border-tesda-navy' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Assessors &amp; Trainers (PII)
            </button>
            <button
              type="button"
              onClick={() => handleFileTypeChange('BENEFICIARIES_BY_BARANGAY')}
              className={`p-2.5 rounded-xl border font-bold text-left transition-all flex items-center gap-1.5 ${
                selectedFileType === 'BENEFICIARIES_BY_BARANGAY' ? 'bg-tesda-navy text-white border-tesda-navy' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Beneficiaries Trained</span>
            </button>
            <button
              type="button"
              onClick={() => handleFileTypeChange('CBTVET_CENTERS')}
              className={`p-2.5 rounded-xl border font-bold text-left transition-all ${
                selectedFileType === 'CBTVET_CENTERS' ? 'bg-tesda-navy text-white border-tesda-navy' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              CBTVET Centers
            </button>
          </div>
        </div>

        {/* Upload Zone */}
        <div className="border-2 border-dashed border-slate-300 rounded-2xl p-8 text-center hover:border-tesda-blue transition-colors cursor-pointer relative bg-slate-50">
          <input
            type="file"
            accept=".xlsx, .xls, .csv"
            onChange={handleFileUpload}
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
          />
          <div className="space-y-2">
            <FileSpreadsheet className="w-10 h-10 text-tesda-blue mx-auto" />
            <div className="font-bold text-slate-800 text-sm">
              {file ? file.name : 'Choose TMIS Excel file or drag & drop here'}
            </div>
            <p className="text-xs text-slate-400">
              Accepts Assessment Centers (.xlsx), Training Compendium (.xlsx), Assessors &amp; Trainers (.xlsx), Beneficiaries Trained (.xlsx), or CBTVET Centers (.xlsx)
            </p>
          </div>
        </div>

        {/* Live Real Progress Bar */}
        {uploadProgress.isUploading && (
          <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-2xl space-y-4 border border-slate-700 animate-in fade-in duration-200">
            <div className="flex justify-between items-center">
              <div className="flex items-center space-x-2.5">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                </span>
                <span className="font-extrabold text-xs uppercase tracking-wider text-emerald-400">
                  Live Database Ingestion in Progress
                </span>
              </div>
              <span className="text-2xl font-black font-mono text-white">{uploadProgress.percent}%</span>
            </div>

            <div className="w-full bg-slate-800 rounded-full h-3.5 overflow-hidden p-0.5 border border-slate-700">
              <div 
                className="bg-gradient-to-r from-tesda-blue via-sky-400 to-emerald-400 h-full rounded-full transition-all duration-300 ease-out shadow-md"
                style={{ width: `${Math.max(3, uploadProgress.percent)}%` }}
              />
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center text-xs text-slate-300 gap-2 pt-1 border-t border-slate-800">
              <div>
                Processing: <strong className="text-white font-mono">{uploadProgress.current}</strong> of <strong className="text-white font-mono">{uploadProgress.total}</strong> records
                {uploadProgress.totalBatches > 1 && (
                  <span className="text-slate-400 ml-2">(Chunk {uploadProgress.currentBatch} of {uploadProgress.totalBatches})</span>
                )}
              </div>
              <div className="text-slate-400 truncate max-w-md">
                Current Entity: <span className="text-sky-300 font-semibold">{uploadProgress.currentEntity || 'Connecting...'}</span>
              </div>
            </div>

            <div className="bg-slate-950 rounded-xl p-3 border border-slate-800/80 font-mono text-[11px] text-slate-300 max-h-32 overflow-y-auto space-y-1">
              {uploadProgress.logs.map((log, idx) => (
                <div key={idx} className="flex items-start space-x-2">
                  <span className="text-emerald-400 font-bold">›</span>
                  <span className="text-slate-300">{log}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {importSuccessMessage && !uploadProgress.isUploading && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-emerald-800 text-xs font-semibold flex items-center space-x-2">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-600" />
            <span>{importSuccessMessage}</span>
          </div>
        )}

        {importErrorMessage && !uploadProgress.isUploading && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-800 text-xs font-semibold flex items-center space-x-2">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 text-red-600" />
            <span>{importErrorMessage}</span>
          </div>
        )}
      </div>

      {/* Parse Result Pre-Commit Preview */}
      {parseResult && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-tesda-blue bg-blue-50 px-2.5 py-1 rounded border border-blue-100">
                Target Table: {parseResult.fileType}
              </span>
              <h3 className="text-sm font-black text-slate-900 mt-1">
                Pre-Commit Inspection ({parseResult.validRows} valid rows ready to sync)
              </h3>
            </div>

            <button
              onClick={handleCommitImport}
              disabled={importing || parseResult.validRows === 0}
              className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <Database className="w-4 h-4" />
              <span>{importing ? 'Synchronizing with PostgreSQL...' : `Sync ${parseResult.validRows} Records to Database`}</span>
            </button>
          </div>

          {/* Hygiene Metrics */}
          {parseResult.fileType === 'BENEFICIARIES_BY_BARANGAY' && beneficiariesSummary ? (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                <div>
                  <span className="font-bold text-slate-800">Sync Mode:</span>{' '}
                  <span className="text-slate-500">
                    Sheet <code className="font-mono text-slate-700">{parseResult.selectedSheet}</code> selected automatically
                  </span>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setBeneficiariesImportMode('replace')}
                    className={`px-3 py-1 rounded-md font-bold transition-colors ${
                      beneficiariesImportMode === 'replace'
                        ? 'bg-tesda-navy text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Replace Snapshot
                  </button>
                  <button
                    type="button"
                    onClick={() => setBeneficiariesImportMode('upsert')}
                    className={`px-3 py-1 rounded-md font-bold transition-colors ${
                      beneficiariesImportMode === 'upsert'
                        ? 'bg-tesda-navy text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Upsert / Merge
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-lg font-black text-slate-900 font-mono">
                    {beneficiariesSummary.totalBeneficiaries.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium">Total Beneficiaries</div>
                </div>
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                  <div className="text-lg font-black text-emerald-700 font-mono">{parseResult.validRows}</div>
                  <div className="text-[11px] text-emerald-600 font-medium">Barangays Ready</div>
                </div>
                <div className="p-3 bg-blue-50 rounded-xl border border-blue-200">
                  <div className="text-lg font-black text-tesda-blue font-mono">
                    {beneficiariesSummary.lguRows.length}
                  </div>
                  <div className="text-[11px] text-blue-600 font-medium">LGUs Detected</div>
                </div>
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
                  <div className="text-lg font-black text-amber-700 font-mono">
                    {beneficiariesSummary.zeroCount}
                  </div>
                  <div className="text-[11px] text-amber-600 font-medium">Zero-Trained Barangays</div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 border-b border-slate-200">
                  Pre-Commit LGU Subtotal Preview
                </div>
                <div className="overflow-x-auto max-h-56 overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50/70 text-[11px] text-slate-500 uppercase border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2 font-semibold">Municipality / City</th>
                        <th className="px-4 py-2 font-semibold text-right">Barangays</th>
                        <th className="px-4 py-2 font-semibold text-right">Beneficiaries Trained</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {beneficiariesSummary.lguRows.map((lgu) => (
                        <tr key={lgu.municipality} className="hover:bg-slate-50">
                          <td className="px-4 py-2 font-semibold text-slate-800">{lgu.municipality}</td>
                          <td className="px-4 py-2 text-right font-mono text-slate-600">{lgu.barangays}</td>
                          <td className="px-4 py-2 text-right font-mono font-bold text-slate-900">
                            {lgu.total.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : parseResult.fileType === 'CBTVET_CENTERS' ? (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                <div>
                  <span className="font-bold text-slate-800">Sync Mode:</span>{' '}
                  <span className="text-slate-500">
                    Sheet <code className="font-mono text-slate-700">{parseResult.selectedSheet}</code> selected automatically
                  </span>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setCbtvetImportMode('upsert')}
                    className={`px-3 py-1 rounded-md font-bold transition-colors ${
                      cbtvetImportMode === 'upsert'
                        ? 'bg-tesda-navy text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Upsert / Merge
                  </button>
                  <button
                    type="button"
                    onClick={() => setCbtvetImportMode('replace')}
                    className={`px-3 py-1 rounded-md font-bold transition-colors ${
                      cbtvetImportMode === 'replace'
                        ? 'bg-tesda-navy text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Replace Snapshot
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 border-b border-slate-200">
                  Pre-Commit CBTVET Centers Preview ({parseResult.validRows})
                </div>
                <div className="overflow-x-auto max-h-56 overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50/70 text-[11px] text-slate-500 uppercase border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2 font-semibold">Center Name</th>
                        <th className="px-4 py-2 font-semibold">Category</th>
                        <th className="px-4 py-2 font-semibold">Address</th>
                        <th className="px-4 py-2 font-semibold">Contact</th>
                        <th className="px-4 py-2 font-semibold">Focal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parseResult.data.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="px-4 py-2 font-semibold text-slate-800">{row.name}</td>
                          <td className="px-4 py-2 text-slate-600">{row.category}</td>
                          <td className="px-4 py-2 text-slate-600 max-w-xs truncate">{row.address}</td>
                          <td className="px-4 py-2 font-mono text-slate-600">{row.contact_number || '—'}</td>
                          <td className="px-4 py-2 text-slate-700">{row.focal_person || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="text-lg font-black text-slate-900 font-mono">{parseResult.totalRows}</div>
                <div className="text-[11px] text-slate-500 font-medium">Rows Detected</div>
              </div>
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                <div className="text-lg font-black text-emerald-700 font-mono">{parseResult.validRows}</div>
                <div className="text-[11px] text-emerald-600 font-medium">Valid Records</div>
              </div>
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
                <div className="text-lg font-black text-amber-700 font-mono">{parseResult.swappedCoordsCount}</div>
                <div className="text-[11px] text-amber-600 font-medium">Swapped Lat/Long Fixed</div>
              </div>
              <div className="p-3 bg-blue-50 rounded-xl border border-blue-200">
                <div className="text-lg font-black text-tesda-blue font-mono">{parseResult.trainersDetectedCount}</div>
                <div className="text-[11px] text-blue-600 font-medium">Trainers Differentiated</div>
              </div>
            </div>
          )}

          {/* Warnings List */}
          {parseResult.warnings.length > 0 && (
            <div className="bg-amber-50 rounded-xl p-4 border border-amber-200 text-xs text-amber-900 space-y-1 max-h-36 overflow-y-auto">
              <div className="font-bold flex items-center space-x-1.5 mb-1 text-amber-800">
                <AlertTriangle className="w-4 h-4" />
                <span>Data Hygiene Audit Trail ({parseResult.warnings.length} items repaired)</span>
              </div>
              {parseResult.warnings.slice(0, 10).map((w, idx) => (
                <div key={idx} className="font-mono text-[11px]">{w}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
