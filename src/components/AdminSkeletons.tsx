'use client';

import React from 'react';

// Reusable shimmer skeleton blocks for admin loading states
function ShimmerBlock({ className }: { className?: string }) {
  return (
    <div className={`animate-pulse bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 bg-[length:200%_100%] rounded ${className}`}
      style={{ animation: 'shimmer 1.5s ease-in-out infinite' }}
    />
  );
}

export function AdminPageSkeleton() {
  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150">
      {/* Header Banner Skeleton */}
      <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-2xs">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="space-y-2.5 flex-1">
            <ShimmerBlock className="h-3 w-40" />
            <ShimmerBlock className="h-7 w-72" />
            <ShimmerBlock className="h-3 w-96 max-w-full" />
          </div>
          <div className="flex items-center space-x-2.5">
            <ShimmerBlock className="h-9 w-56 rounded-xl" />
            <ShimmerBlock className="h-9 w-9 rounded-xl" />
          </div>
        </div>
      </div>

      {/* KPI Cards Skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
            <ShimmerBlock className="h-8 w-16 mb-2" />
            <ShimmerBlock className="h-3 w-28 mb-3" />
            <ShimmerBlock className="h-3 w-20" />
          </div>
        ))}
      </div>

      {/* Table Skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-4 bg-slate-50/70 border-b border-slate-200">
          <ShimmerBlock className="h-3 w-48" />
        </div>
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center space-x-4 p-4">
              <ShimmerBlock className="h-4 w-40" />
              <ShimmerBlock className="h-4 w-48 hidden sm:block" />
              <ShimmerBlock className="h-4 w-24 hidden md:block" />
              <ShimmerBlock className="h-4 w-32 hidden lg:block" />
              <ShimmerBlock className="h-5 w-16 rounded-full" />
              <ShimmerBlock className="h-4 w-20 ml-auto" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function OverviewSkeleton() {
  return (
    <div className="space-y-5 pb-10 animate-in fade-in duration-150">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-3">
        <ShimmerBlock className="h-7 w-32" />
        <div className="flex items-center gap-2">
          <ShimmerBlock className="h-8 w-24 rounded-md" />
          <ShimmerBlock className="h-8 w-36 rounded-md" />
        </div>
      </div>

      {/* 4-Column Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white rounded-lg p-4 border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <ShimmerBlock className="h-3.5 w-28" />
              <ShimmerBlock className="h-3.5 w-14" />
            </div>
            <ShimmerBlock className="h-7 w-16 mb-3" />
            <div className="pt-2.5 border-t border-slate-100 flex justify-between">
              <ShimmerBlock className="h-3 w-24" />
              <ShimmerBlock className="h-3 w-20" />
            </div>
          </div>
        ))}
      </div>

      {/* Charts + Operational Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 bg-white rounded-lg p-5 border border-slate-200 h-96">
          <ShimmerBlock className="h-4 w-56 mb-4" />
          <ShimmerBlock className="h-72 w-full rounded-md" />
        </div>
        <div className="xl:col-span-4 bg-white rounded-lg p-5 border border-slate-200 h-96">
          <ShimmerBlock className="h-4 w-40 mb-4" />
          <ShimmerBlock className="h-72 w-full rounded-md" />
        </div>
      </div>
    </div>
  );
}
