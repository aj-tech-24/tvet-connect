'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Plus, RefreshCw, Check } from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';

const ExecutiveCharts = dynamic(() => import('@/components/admin/ExecutiveCharts'), {
  ssr: false,
  loading: () => (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <div className="xl:col-span-8 h-96 bg-white border border-slate-200 rounded-lg animate-pulse" />
      <div className="xl:col-span-4 h-96 bg-white border border-slate-200 rounded-lg animate-pulse" />
    </div>
  ),
});

export default function AdminOverviewPage() {
  const queryClient = useQueryClient();
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced'>('idle');

  const { data: statsData } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: async () => {
      const res = await fetch('/api/stats');
      const json = await res.json();
      return json.success ? json.data : null;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  // Shared source of truth with AdminShell (layout.tsx) and /admin/renewals
  const { data: expiryData } = useQuery({
    queryKey: ['admin-expiry-alerts'],
    queryFn: async () => {
      const res = await fetch('/api/admin/expiry-alerts');
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to load expiry alerts');
      return json;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const expirySummary = expiryData?.summary || {};
  const totalRenewalCount: number = expirySummary.totalExpiringOrExpired ?? 0;
  const expiredCount: number = expirySummary.expiredCount ?? 0;
  const criticalCount: number = expirySummary.criticalCount ?? 0;
  const warningCount: number = expirySummary.warningCount ?? 0;
  const urgentTotal = expiredCount + criticalCount;

  async function handleSync() {
    if (syncStatus === 'syncing') return;
    setSyncStatus('syncing');
    try {
      await Promise.all([
        fetch('/api/stats?fresh=true'),
        fetch('/api/admin/expiry-alerts?fresh=true'),
      ]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-stats'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-expiry-alerts'] }),
      ]);
      setSyncStatus('synced');
      toast.success('Registry synchronized');
      setTimeout(() => {
        setSyncStatus('idle');
      }, 2200);
    } catch {
      setSyncStatus('idle');
      toast.error('Failed to synchronize data');
    }
  }

  const syncingClass = syncStatus === 'syncing' ? 'opacity-60' : 'opacity-100';

  return (
    <div className="space-y-4 pb-8">
      {/* 1. COMPACT HEADER */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Overview</h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSync}
            disabled={syncStatus === 'syncing'}
            className={`h-8 px-3 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              syncStatus === 'synced'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {syncStatus === 'syncing' ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-600" />
                <span>Syncing...</span>
              </>
            ) : syncStatus === 'synced' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Synced</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                <span>Sync Data</span>
              </>
            )}
          </button>

          <Link
            href="/admin/import"
            className="h-8 px-3.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Import TMIS Excel</span>
          </Link>
        </div>
      </div>

      {/* 2. 4-COLUMN METRIC STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Assessment Centers */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 hover:border-slate-300 transition-colors flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">Assessment Centers</span>
              <Link
                href="/admin/centers"
                className="text-xs font-medium text-blue-700 hover:underline outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-xs"
              >
                Manage &rarr;
              </Link>
            </div>
            <div
              className={`text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1 transition-opacity ${syncingClass}`}
            >
              {(statsData?.totals?.assessmentCenters ?? 0).toLocaleString()}
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-600 flex items-center justify-between gap-2 tabular-nums">
            <span>
              {(statsData?.totals?.assessmentQualifications ?? 0).toLocaleString()} qualifications
            </span>
            <span>{(statsData?.totals?.assessmentActive ?? 0).toLocaleString()} active</span>
          </div>
        </div>

        {/* Card 2: Training Programs */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 hover:border-slate-300 transition-colors flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">Training Programs</span>
              <Link
                href="/admin/programs"
                className="text-xs font-medium text-blue-700 hover:underline outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-xs"
              >
                Manage &rarr;
              </Link>
            </div>
            <div
              className={`text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1 transition-opacity ${syncingClass}`}
            >
              {(statsData?.totals?.registeredPrograms ?? 0).toLocaleString()}
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-600 flex items-center justify-between gap-2 tabular-nums">
            <span>
              {(statsData?.totals?.trainingCenters ?? 0).toLocaleString()} institutions
            </span>
            <span>
              {(statsData?.totals?.wtrPrograms ?? 0).toLocaleString()} WTR /{' '}
              {(statsData?.totals?.rtpPrograms ?? 0).toLocaleString()} RTP
            </span>
          </div>
        </div>

        {/* Card 3: Assessors & Trainers */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 hover:border-slate-300 transition-colors flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">Assessors &amp; Trainers</span>
              <Link
                href="/admin/practitioners"
                className="text-xs font-medium text-blue-700 hover:underline outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-xs"
              >
                Manage &rarr;
              </Link>
            </div>
            <div
              className={`text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1 transition-opacity ${syncingClass}`}
            >
              {(statsData?.totals?.practitioners ?? 0).toLocaleString()}
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-600 flex items-center justify-between gap-2 tabular-nums">
            <span>
              {(statsData?.totals?.practitionerAccreditations ?? 0).toLocaleString()} accred.
            </span>
            <span>
              {(statsData?.totals?.assessors ?? 0).toLocaleString()} CA /{' '}
              {(statsData?.totals?.trainers ?? 0).toLocaleString()} NTTC
            </span>
          </div>
        </div>

        {/* Card 4: Renewal Queue */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 hover:border-slate-300 transition-colors flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">Renewal Queue</span>
              <Link
                href="/admin/renewals"
                className="text-xs font-medium text-blue-700 hover:underline outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-xs"
              >
                View Queue &rarr;
              </Link>
            </div>
            <div
              className={`text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1 transition-opacity ${syncingClass}`}
            >
              {totalRenewalCount.toLocaleString()}
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-600 flex items-center justify-between gap-2 tabular-nums">
            {totalRenewalCount === 0 ? (
              <span className="text-slate-500">All current</span>
            ) : (
              <>
                {urgentTotal > 0 ? (
                  <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 font-medium">
                    {urgentTotal.toLocaleString()} critical
                  </span>
                ) : (
                  <span className="text-slate-500">0 critical</span>
                )}

                {warningCount > 0 ? (
                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 font-medium">
                    {warningCount.toLocaleString()} expiring
                  </span>
                ) : (
                  <span className="text-slate-500">0 expiring</span>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. CHARTS */}
      <ExecutiveCharts statsData={statsData} />
    </div>
  );
}
