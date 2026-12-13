'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AnimatedNumber,
  AnimatedProgressBar,
  StaggerGroup,
  StaggerItem,
} from '@/components/common/MotionPrimitives';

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
      const res = await fetch('/api/admin/stats');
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
        fetch('/api/admin/stats?fresh=true'),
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
  const acTotal = statsData?.totals?.assessmentCenters ?? 0;
  const acActive = statsData?.totals?.assessmentActive ?? 0;
  const acQuals = statsData?.totals?.assessmentQualifications ?? 0;
  const acActivePct = acQuals > 0 ? Math.min(100, Math.round((acActive / acQuals) * 100)) : 100;

  const regPrograms = statsData?.totals?.registeredPrograms ?? 0;
  const wtrPrograms = statsData?.totals?.wtrPrograms ?? 0;
  const rtpPrograms = statsData?.totals?.rtpPrograms ?? 0;
  const wtrSharePct = regPrograms > 0 ? Math.min(100, Math.round((wtrPrograms / regPrograms) * 100)) : 0;

  return (
    <div className="space-y-4 pb-8">
      {/* 1. COMPACT HEADER */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#0F172A] tracking-tight">
            Executive Overview
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live provincial TVET registry metrics, sector distribution, and accreditation forecast.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/import"
            className="h-9 px-3.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Import TMIS Excel</span>
          </Link>
        </div>
      </div>

      {/* 2. 4-COLUMN METRIC STRIP */}
      <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Assessment Centers (30% Deep Slate Anchor) */}
        <StaggerItem className="bg-[#0F172A] text-white border border-slate-800 rounded-xl p-4 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                Assessment Centers
              </span>
              <Link
                href="/admin/centers"
                className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded-xs"
              >
                Manage &rarr;
              </Link>
            </div>
            <div
              className={`font-display text-3xl font-extrabold text-white tabular-nums mt-1.5 transition-opacity ${syncingClass}`}
            >
              <AnimatedNumber value={acTotal} />
            </div>
            <div className="mt-2.5">
              <AnimatedProgressBar
                percent={acActivePct}
                fillClass="bg-[#3B82F6]"
                trackClass="bg-slate-800"
                heightClass="h-1.5"
              />
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-800 text-xs text-slate-300 flex items-center justify-between gap-2 tabular-nums">
            <span>{acQuals.toLocaleString()} qualifications</span>
            <span className="text-blue-300 font-medium">{acActive.toLocaleString()} active</span>
          </div>
        </StaggerItem>

        {/* Card 2: Training Programs */}
        <StaggerItem className="bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 hover:shadow-xs transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Training Programs
              </span>
              <Link
                href="/admin/programs"
                className="text-xs font-semibold text-[#1D4ED8] hover:underline outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-xs"
              >
                Manage &rarr;
              </Link>
            </div>
            <div
              className={`font-display text-3xl font-extrabold text-[#0F172A] tabular-nums mt-1.5 transition-opacity ${syncingClass}`}
            >
              <AnimatedNumber value={regPrograms} />
            </div>
            <div className="mt-2.5">
              <AnimatedProgressBar
                percent={wtrSharePct}
                fillClass="bg-[#1D4ED8]"
                heightClass="h-1.5"
                delay={0.08}
              />
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-600 flex items-center justify-between gap-2 tabular-nums">
            <span>
              {(statsData?.totals?.trainingCenters ?? 0).toLocaleString()} institutions
            </span>
            <span>
              {wtrPrograms.toLocaleString()} WTR / {rtpPrograms.toLocaleString()} RTP
            </span>
          </div>
        </StaggerItem>

        {/* Card 3: Assessors & Trainers */}
        <StaggerItem className="bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 hover:shadow-xs transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Assessors &amp; Trainers
              </span>
              <Link
                href="/admin/practitioners"
                className="text-xs font-semibold text-[#1D4ED8] hover:underline outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-xs"
              >
                Manage &rarr;
              </Link>
            </div>
            <div
              className={`font-display text-3xl font-extrabold text-[#0F172A] tabular-nums mt-1.5 transition-opacity ${syncingClass}`}
            >
              <AnimatedNumber value={statsData?.totals?.practitioners ?? 0} />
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
        </StaggerItem>

        {/* Card 4: Renewal Queue */}
        <StaggerItem className="bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 hover:shadow-xs transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Renewal Queue
              </span>
              <Link
                href="/admin/renewals"
                className="text-xs font-semibold text-[#1D4ED8] hover:underline outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-xs"
              >
                View Queue &rarr;
              </Link>
            </div>
            <div
              className={`font-display text-3xl font-extrabold tabular-nums mt-1.5 transition-opacity ${
                urgentTotal > 0 ? 'text-red-700' : 'text-[#0F172A]'
              } ${syncingClass}`}
            >
              <AnimatedNumber value={totalRenewalCount} />
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-600 flex items-center justify-between gap-2 tabular-nums">
            {totalRenewalCount === 0 ? (
              <span className="text-emerald-700 font-medium">All current</span>
            ) : (
              <>
                {urgentTotal > 0 ? (
                  <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 font-semibold border border-red-100">
                    {urgentTotal.toLocaleString()} critical
                  </span>
                ) : (
                  <span className="text-slate-500">0 critical</span>
                )}

                {warningCount > 0 ? (
                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold border border-amber-100">
                    {warningCount.toLocaleString()} expiring
                  </span>
                ) : (
                  <span className="text-slate-500">0 expiring</span>
                )}
              </>
            )}
          </div>
        </StaggerItem>
      </StaggerGroup>

      {/* 3. CHARTS */}
      <ExecutiveCharts statsData={statsData} />
    </div>
  );
}
