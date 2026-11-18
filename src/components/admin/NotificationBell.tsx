'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Check,
  CheckCheck,
  Clock,
  AlertTriangle,
  FileCheck2,
  CalendarCheck,
  Activity,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatReadableDate } from '@/lib/date-utils';
import { invalidateTvetQueries } from '@/lib/hooks/useTvetData';
import {
  EvidenceUploadField,
  ValidityQuickPresets,
  computeExtendedDate,
  UploadedEvidenceMeta,
} from '@/components/admin/EvidenceControls';

const READ_STORAGE_KEY = 'tvet_admin_read_notifications_v1';

type NotifTab = 'all' | 'unread' | 'renewals' | 'activity';

interface NotificationItem {
  id: string;
  kind: 'renewal' | 'activity';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  subtitle: string;
  meta: string;
  href: string;
  rawAlert?: any;
}

interface QuickRenewState {
  record: any;
  accreditation_number: string;
  date_accredited: string;
  valid_until: string;
  renewal_notes: string;
  evidence: UploadedEvidenceMeta | null;
}

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return formatReadableDate(iso);
}

function formatAuditActionLabel(action: string): string {
  const map: Record<string, string> = {
    RENEW_ACCREDITATION_VALIDITY: 'Accreditation validity renewed',
    UPLOAD_CERTIFICATION_EVIDENCE: 'Certification evidence uploaded',
    CREATE_ASSESSMENT_CENTER: 'Assessment center created',
    ADD_CENTER_QUALIFICATION: 'Center qualification added',
    UPDATE_CENTER_RECORD: 'Assessment center updated',
    DELETE_CENTER_QUALIFICATION: 'Center qualification removed',
    DELETE_ASSESSMENT_CENTER: 'Assessment center removed',
    CREATE_TRAINING_CENTER: 'Training center created',
    ADD_TRAINING_PROGRAM: 'Registered course added',
    UPDATE_TRAINING_PROGRAM: 'Training course updated',
    UPDATE_TRAINING_CENTER: 'Training center updated',
    DELETE_TRAINING_PROGRAM: 'Training course removed',
    DELETE_TRAINING_CENTER: 'Training center removed',
    CREATE_PRACTITIONER: 'Practitioner added',
    ADD_PRACTITIONER_ACCREDITATION: 'Practitioner accreditation added',
    UPDATE_PRACTITIONER: 'Practitioner updated',
    UPDATE_PRACTITIONER_ACCREDITATION: 'Practitioner accreditation updated',
    DELETE_PRACTITIONER: 'Practitioner removed',
    DELETE_PRACTITIONER_ACCREDITATION: 'Practitioner accreditation removed',
  };
  if (map[action]) return map[action];
  return action
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function extractAuditSummary(log: any): string {
  const meta = log?.metadata;
  if (meta && typeof meta === 'object') {
    const detail =
      meta.qualification_title ||
      meta.course_name ||
      meta.assessment_center ||
      meta.institution_name ||
      meta.full_name ||
      meta.file_name ||
      meta.accreditation_number;
    if (detail) return String(detail);
  }
  return log?.target_table ? `Table: ${log.target_table}` : 'Registry update';
}

interface NotificationBellProps {
  expiryData: any;
  onOpenChange?: (isOpen: boolean) => void;
}

export default function NotificationBell({
  expiryData,
  onOpenChange,
}: NotificationBellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NotifTab>('all');
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [quickRenew, setQuickRenew] = useState<QuickRenewState | null>(null);
  const [saving, setSaving] = useState(false);

  // Hydrate persisted read notification IDs from localStorage
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(READ_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setReadIds(new Set(parsed.filter((x) => typeof x === 'string')));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persistReadIds = useCallback((next: Set<string>) => {
    setReadIds(next);
    try {
      // Keep the most recent 600 read IDs so localStorage stays tiny
      const trimmed = Array.from(next).slice(-600);
      window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Fetch recent curator activity logs (only meaningful mutations)
  const { data: auditLogs = [] } = useQuery<any[]>({
    queryKey: ['admin-audit-logs'],
    queryFn: async () => {
      const res = await fetch('/api/admin/audit-logs');
      const json = await res.json();
      return json.success && Array.isArray(json.data) ? json.data : [];
    },
    staleTime: 3 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  // Close popover on route change
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!isOpen && !quickRenew) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (quickRenew) return;
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (quickRenew) setQuickRenew(null);
        else setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, quickRenew]);

  const togglePopover = () => {
    const next = !isOpen;
    setIsOpen(next);
    onOpenChange?.(next);
  };

  // Build unified notifications list
  const renewalNotifications = useMemo<NotificationItem[]>(() => {
    const alerts: any[] = expiryData?.alerts || [];
    return alerts.map((alert) => {
      const days = Number(alert.days_remaining ?? 0);
      const isExpired = alert.urgency === 'expired' || days < 0;
      const isCritical = !isExpired && (alert.urgency === 'critical' || days <= 30);
      const validKey = alert.valid_until ? String(alert.valid_until).slice(0, 10) : '';
      const qParam = alert.accreditation_number || alert.entity_name || '';

      return {
        id: `alert:${alert.id}:${validKey}`,
        kind: 'renewal',
        severity: isExpired || isCritical ? 'critical' : 'warning',
        title: alert.entity_name || 'Accredited Record',
        subtitle: alert.qualification || 'Qualification',
        meta: isExpired
          ? `Expired ${Math.abs(days)}d ago`
          : days === 0
            ? 'Expires today'
            : `Expires in ${days}d`,
        href: `/admin/renewals?q=${encodeURIComponent(qParam)}`,
        rawAlert: alert,
      };
    });
  }, [expiryData]);

  const activityNotifications = useMemo<NotificationItem[]>(() => {
    return auditLogs
      .filter((log) => log?.action && log.action !== 'VIEW_PII_VAULT')
      .slice(0, 20)
      .map((log) => ({
        id: `audit:${log.id}`,
        kind: 'activity',
        severity: 'info',
        title: formatAuditActionLabel(log.action),
        subtitle: extractAuditSummary(log),
        meta: formatRelativeTime(log.created_at),
        href: '/admin/audit',
      }));
  }, [auditLogs]);

  const allNotifications = useMemo<NotificationItem[]>(() => {
    // Surface top urgent renewals + recent activity together in All view
    const urgent = renewalNotifications.filter((n) => n.severity === 'critical').slice(0, 15);
    const warnings = renewalNotifications.filter((n) => n.severity === 'warning').slice(0, 10);
    const acts = activityNotifications.slice(0, 10);
    return [...urgent, ...acts, ...warnings];
  }, [renewalNotifications, activityNotifications]);

  const unreadCount = useMemo(() => {
    let count = 0;
    const seen = new Set<string>();
    for (const item of [...renewalNotifications, ...activityNotifications]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      if (!readIds.has(item.id)) count++;
    }
    return count;
  }, [renewalNotifications, activityNotifications, readIds]);

  const visibleNotifications = useMemo(() => {
    if (activeTab === 'renewals') return renewalNotifications.slice(0, 30);
    if (activeTab === 'activity') return activityNotifications;
    if (activeTab === 'unread') {
      const combined: NotificationItem[] = [];
      const seen = new Set<string>();
      for (const item of [...renewalNotifications, ...activityNotifications]) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        if (!readIds.has(item.id)) combined.push(item);
      }
      return combined.slice(0, 30);
    }
    return allNotifications;
  }, [activeTab, renewalNotifications, activityNotifications, allNotifications, readIds]);

  const markRead = (id: string) => {
    if (readIds.has(id)) return;
    const next = new Set(readIds);
    next.add(id);
    persistReadIds(next);
  };

  const markAllRead = () => {
    const next = new Set(readIds);
    renewalNotifications.forEach((n) => next.add(n.id));
    activityNotifications.forEach((n) => next.add(n.id));
    persistReadIds(next);
    toast.success('All notifications marked as read');
  };

  const handleOpenNotification = (item: NotificationItem) => {
    markRead(item.id);
    setIsOpen(false);
    router.push(item.href);
  };

  const openQuickRenewModal = (item: NotificationItem, e: React.MouseEvent) => {
    e.stopPropagation();
    markRead(item.id);
    const rec = item.rawAlert;
    if (!rec) return;

    setIsOpen(false);
    setQuickRenew({
      record: rec,
      accreditation_number: rec.accreditation_number || '',
      date_accredited: new Date().toISOString().slice(0, 10),
      valid_until: computeExtendedDate(rec.valid_until, 2),
      renewal_notes: rec.renewal_notes || '',
      evidence: rec.evidence_file_id
        ? {
            id: rec.evidence_file_id,
            file_name: rec.evidence_name || 'Attached Evidence',
            mime_type: rec.evidence_mime || 'application/pdf',
          }
        : null,
    });
  };

  const handleSubmitQuickRenew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickRenew) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/expiry-alerts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: quickRenew.record.id,
          type: quickRenew.record.type,
          valid_until: quickRenew.valid_until,
          date_accredited: quickRenew.date_accredited,
          accreditation_number: quickRenew.accreditation_number,
          renewal_notes: quickRenew.renewal_notes,
          evidence_file_id: quickRenew.evidence?.id || null,
          evidence_name: quickRenew.evidence?.file_name || null,
          evidence_mime: quickRenew.evidence?.mime_type || null,
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success('Validity updated', {
          description: `${quickRenew.record.qualification} extended to ${formatReadableDate(
            quickRenew.valid_until
          )}.`,
        });
        setQuickRenew(null);
        invalidateTvetQueries(queryClient);
      } else {
        toast.error('Update failed', { description: json.error });
      }
    } catch (err: any) {
      toast.error('Network error', { description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const summary = expiryData?.summary || {};
  const urgentCount = (summary.expiredCount ?? 0) + (summary.criticalCount ?? 0);
  const warningCount = summary.warningCount ?? 0;

  return (
    <>
      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={togglePopover}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          aria-label="Notifications"
          title={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
          className={`relative h-8 w-8 rounded-md border flex items-center justify-center transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            isOpen
              ? 'border-slate-400 bg-slate-100 text-slate-900'
              : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900'
          }`}
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 bg-amber-100 text-amber-900 border border-amber-300 font-mono font-semibold text-[10px] px-1 rounded tabular-nums leading-tight">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        {/* NOTIFICATION POPOVER PANEL */}
        {isOpen && (
          <div
            role="dialog"
            aria-label="Notifications"
            className="absolute right-0 mt-1.5 w-[360px] sm:w-[410px] max-w-[calc(100vw-1.5rem)] bg-white rounded-lg shadow-xl border border-slate-200 z-50 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">Notifications</span>
                {unreadCount > 0 && (
                  <span className="bg-blue-50 text-blue-700 border border-blue-200 font-mono text-[11px] font-semibold px-1.5 py-0.2 rounded tabular-nums">
                    {unreadCount} unread
                  </span>
                )}
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
            </div>

            {/* Filter Tabs */}
            <div className="px-3 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'unread', label: `Unread (${unreadCount})` },
                  { id: 'renewals', label: `Renewals (${renewalNotifications.length})` },
                  { id: 'activity', label: 'Activity' },
                ] as const
              ).map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 font-semibold border border-slate-200 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Notification Feed */}
            <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100">
              {visibleNotifications.length === 0 ? (
                <div className="py-10 px-6 text-center space-y-1.5">
                  <CheckCheck className="w-6 h-6 text-emerald-600 mx-auto" />
                  <p className="text-xs font-semibold text-slate-800">
                    {activeTab === 'unread' ? 'All caught up' : 'No notifications'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {activeTab === 'unread'
                      ? 'You have read all current alerts and activity updates.'
                      : 'New expiry alerts and registry changes will appear here.'}
                  </p>
                </div>
              ) : (
                visibleNotifications.map((item) => {
                  const isUnread = !readIds.has(item.id);
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleOpenNotification(item)}
                      className={`px-4 py-3 flex items-start gap-3 cursor-pointer transition-colors hover:bg-slate-50 ${
                        isUnread ? 'bg-blue-50/25' : 'bg-white'
                      }`}
                    >
                      {/* Icon */}
                      <div
                        className={`mt-0.5 w-7 h-7 rounded-md flex items-center justify-center shrink-0 border ${
                          item.severity === 'critical'
                            ? 'bg-red-50 border-red-200 text-red-600'
                            : item.severity === 'warning'
                              ? 'bg-amber-50 border-amber-200 text-amber-700'
                              : 'bg-slate-100 border-slate-200 text-slate-600'
                        }`}
                      >
                        {item.kind === 'renewal' ? (
                          item.severity === 'critical' ? (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )
                        ) : item.title.toLowerCase().includes('evidence') ? (
                          <FileCheck2 className="w-3.5 h-3.5" />
                        ) : (
                          <Activity className="w-3.5 h-3.5" />
                        )}
                      </div>

                      {/* Content */}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`text-xs leading-snug line-clamp-1 ${
                              isUnread
                                ? 'font-semibold text-slate-900'
                                : 'font-medium text-slate-700'
                            }`}
                          >
                            {item.title}
                          </span>
                          {isUnread && (
                            <span
                              className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1"
                              title="Unread"
                            />
                          )}
                        </div>

                        <p className="text-[11px] text-slate-600 line-clamp-1">
                          {item.subtitle}
                        </p>

                        <div className="pt-1 flex items-center justify-between gap-2">
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              item.severity === 'critical'
                                ? 'text-red-700 font-medium'
                                : item.severity === 'warning'
                                  ? 'text-amber-800 font-medium'
                                  : 'text-slate-400'
                            }`}
                          >
                            {item.meta}
                          </span>

                          <div
                            className="flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isUnread && (
                              <button
                                type="button"
                                onClick={() => markRead(item.id)}
                                className="h-6 px-1.5 rounded text-[11px] text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 inline-flex items-center"
                                title="Mark as read"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                            )}
                            {item.kind === 'renewal' && (
                              <button
                                type="button"
                                onClick={(e) => openQuickRenewModal(item, e)}
                                className="h-6 px-2 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-medium inline-flex items-center gap-1"
                              >
                                <CalendarCheck className="w-3 h-3" />
                                <span>Renew</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
              <span className="text-slate-500 tabular-nums">
                {urgentCount} critical &middot; {warningCount} expiring
              </span>
              <Link
                href="/admin/renewals"
                onClick={() => setIsOpen(false)}
                className="font-medium text-blue-700 hover:underline"
              >
                Renewal Queue &rarr;
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* QUICK RENEWAL MODAL (Triggerable directly from any notification item) */}
      {quickRenew && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitQuickRenew}
            className="bg-white rounded-lg max-w-md w-full shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="font-semibold text-slate-900 text-sm">
                  Renew Accreditation Validity
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {quickRenew.record.entity_name} &middot; {quickRenew.record.qualification}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickRenew(null)}
                className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs overflow-y-auto">
              <div className="px-3 py-2 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="text-slate-600">Current expiry</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatReadableDate(quickRenew.record.valid_until)}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="font-medium text-slate-700">New Valid Until *</label>
                  <ValidityQuickPresets
                    currentValidUntil={quickRenew.record.valid_until}
                    onSelectDate={(iso) =>
                      setQuickRenew({ ...quickRenew, valid_until: iso })
                    }
                  />
                </div>
                <input
                  type="date"
                  required
                  value={quickRenew.valid_until}
                  onChange={(e) =>
                    setQuickRenew({ ...quickRenew, valid_until: e.target.value })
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
                    value={quickRenew.accreditation_number}
                    onChange={(e) =>
                      setQuickRenew({
                        ...quickRenew,
                        accreditation_number: e.target.value,
                      })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Date Renewed</label>
                  <input
                    type="date"
                    value={quickRenew.date_accredited}
                    onChange={(e) =>
                      setQuickRenew({ ...quickRenew, date_accredited: e.target.value })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <EvidenceUploadField
                label="Renewal Supporting Evidence"
                required={false}
                helperText="Attach renewed certificate scan or PDF if available"
                value={quickRenew.evidence}
                onChange={(ev) => setQuickRenew({ ...quickRenew, evidence: ev })}
              />

              <div>
                <label className="font-medium text-slate-700 block mb-1">
                  Verification Note{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={quickRenew.renewal_notes}
                  onChange={(e) =>
                    setQuickRenew({ ...quickRenew, renewal_notes: e.target.value })
                  }
                  placeholder="e.g. Verified against updated RO-XI registry"
                  className="w-full h-9 px-3 border border-slate-300 rounded-md focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuickRenew(null)}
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
    </>
  );
}
