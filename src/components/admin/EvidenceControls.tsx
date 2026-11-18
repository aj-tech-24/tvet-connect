'use client';

import React, { useState, useRef } from 'react';
import {
  Upload,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  Eye,
  X,
  ExternalLink,
  Download,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';

export interface UploadedEvidenceMeta {
  id: string;
  file_name: string;
  mime_type: string;
}

interface EvidenceUploadFieldProps {
  label?: string;
  required?: boolean;
  helperText?: string;
  value: UploadedEvidenceMeta | null;
  onChange: (next: UploadedEvidenceMeta | null) => void;
}

export function EvidenceUploadField({
  label = 'Certification Evidence',
  required = false,
  helperText,
  value,
  onChange,
}: EvidenceUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/admin/evidence', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error('Upload failed', { description: json.error || 'Could not upload file' });
        return;
      }

      onChange({
        id: json.evidence.id,
        file_name: json.evidence.file_name,
        mime_type: json.evidence.mime_type,
      });
      toast.success('Evidence uploaded', { description: json.evidence.file_name });
    } catch (err: any) {
      toast.error('Upload error', { description: err.message });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="font-medium text-slate-700 text-xs">
          {label} {required ? <span className="text-red-600">*</span> : <span className="text-slate-400 font-normal">(Optional)</span>}
        </label>
        <span className="text-[11px] text-slate-400">PDF, JPG, PNG, WebP &middot; Max 8MB</span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".pdf,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileUpload(f);
        }}
      />

      {value ? (
        <div className="flex items-center justify-between gap-2 p-2.5 rounded-md border border-emerald-200 bg-emerald-50/50 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <div className="font-medium text-slate-900 truncate" title={value.file_name}>
                {value.file_name}
              </div>
              <div className="text-[11px] text-emerald-700">Evidence attached</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={`/api/admin/evidence/${value.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
            >
              <Eye className="w-3 h-3 text-slate-500" />
              <span>View</span>
            </a>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium"
            >
              Replace
            </button>
            {!required && (
              <button
                type="button"
                onClick={() => onChange(null)}
                className="h-7 w-7 rounded border border-slate-200 bg-white hover:bg-red-50 text-slate-500 hover:text-red-600 inline-flex items-center justify-center"
                title="Remove evidence"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files?.[0];
            if (f) handleFileUpload(f);
          }}
          onClick={() => !uploading && inputRef.current?.click()}
          className={`border border-dashed rounded-md p-3.5 text-center cursor-pointer transition-colors ${
            dragOver
              ? 'border-blue-600 bg-blue-50/50'
              : 'border-slate-300 bg-slate-50/60 hover:bg-slate-50 hover:border-slate-400'
          }`}
        >
          {uploading ? (
            <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-700">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Uploading evidence...</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1">
              <Upload className="w-4 h-4 text-slate-500" />
              <span className="text-xs font-medium text-slate-700">
                Click or drop certificate scan / PDF here
              </span>
              {helperText && (
                <span className="text-[11px] text-slate-500">{helperText}</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function computeExtendedDate(baseDateStr: string | undefined, addYears: number): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let anchor = today;
  if (baseDateStr) {
    const parsed = new Date(baseDateStr);
    if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > today.getTime()) {
      anchor = parsed;
    }
  }

  const target = new Date(anchor);
  target.setFullYear(target.getFullYear() + addYears);
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function ValidityQuickPresets({
  currentValidUntil,
  onSelectDate,
}: {
  currentValidUntil?: string;
  onSelectDate: (isoDate: string) => void;
}) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className="text-[11px] text-slate-500 mr-0.5">Quick extend:</span>
      {[1, 2, 3, 5].map((yrs) => (
        <button
          key={yrs}
          type="button"
          onClick={() => onSelectDate(computeExtendedDate(currentValidUntil, yrs))}
          className="h-6 px-2 rounded border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 text-[11px] font-mono font-medium text-slate-700 transition-colors"
        >
          +{yrs}Y
        </button>
      ))}
    </div>
  );
}

export function EvidenceBadgeButton({
  fileId,
  fileName,
  mimeType,
  onPreview,
}: {
  fileId?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  onPreview: (doc: UploadedEvidenceMeta) => void;
}) {
  if (!fileId) {
    return <span className="text-[11px] text-slate-400">No file</span>;
  }

  const isImage = (mimeType || '').startsWith('image/');
  const Icon = isImage ? ImageIcon : FileText;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onPreview({
          id: fileId,
          file_name: fileName || 'Certification Evidence',
          mime_type: mimeType || 'application/pdf',
        });
      }}
      className="h-6 px-2 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-800 text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
      title={fileName || 'View certification evidence'}
    >
      <Icon className="w-3 h-3 text-emerald-700 shrink-0" />
      <span>Proof</span>
    </button>
  );
}

export function EvidencePreviewModal({
  evidence,
  onClose,
}: {
  evidence: UploadedEvidenceMeta | null;
  onClose: () => void;
}) {
  if (!evidence) return null;

  const src = `/api/admin/evidence/${evidence.id}`;
  const isImage = (evidence.mime_type || '').startsWith('image/');

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg max-w-4xl w-full h-[85vh] shadow-xl border border-slate-200 flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 truncate">
              {evidence.file_name}
            </h3>
            <p className="text-[11px] text-slate-500">Certification Evidence Preview</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
            >
              <span>Open</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </a>
            <a
              href={`${src}?download=1`}
              className="h-8 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Download</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              aria-label="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-4">
          {isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt={evidence.file_name}
              className="max-w-full max-h-full object-contain rounded shadow-sm bg-white"
            />
          ) : (
            <iframe
              src={src}
              title={evidence.file_name}
              className="w-full h-full rounded border border-slate-200 bg-white"
            />
          )}
        </div>
      </div>
    </div>
  );
}
