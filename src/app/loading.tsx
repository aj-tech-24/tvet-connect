import React from 'react';

export default function HomeLoading() {
  return (
    <div className="w-full bg-[#FFFFFF] animate-pulse">
      {/* Hero Skeleton */}
      <div className="w-full bg-[#F8FAFC] border-b border-slate-200 py-12 lg:py-16 px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="h-4 bg-slate-200 rounded w-56" />
            <div className="h-11 bg-slate-200 rounded w-5/6" />
            <div className="h-5 bg-slate-100 rounded w-3/4" />
            <div className="h-12 bg-white border border-slate-200 rounded-xl w-full" />
            <div className="flex gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-7 bg-white border border-slate-200 rounded-md w-24" />
              ))}
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="bg-white rounded-xl border border-slate-200 h-72" />
          </div>
        </div>
      </div>

      {/* Bento Skeleton */}
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-3 gap-6">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-64 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="h-10 w-10 bg-slate-100 rounded-lg" />
            <div className="h-6 bg-slate-200 rounded w-1/2" />
            <div className="h-4 bg-slate-100 rounded w-full" />
            <div className="h-4 bg-slate-100 rounded w-3/4" />
          </div>
        ))}
      </div>
    </div>
  );
}
