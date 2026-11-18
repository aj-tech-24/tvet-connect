import React from 'react';

export default function DirectorySkeleton({
  withSearch = true,
  withMap = false,
}: {
  withSearch?: boolean;
  withMap?: boolean;
}) {
  return (
    <div className="w-full min-h-screen bg-[#FFFFFF] flex flex-col animate-pulse">
      {/* Workspace Header Skeleton */}
      <div className="w-full bg-[#F8FAFC] border-b border-slate-200 px-6 lg:px-8 py-5 space-y-3">
        <div className="space-y-1.5">
          <div className="h-6 bg-slate-200 rounded w-52" />
          <div className="h-3.5 bg-slate-100 rounded w-80 max-w-full" />
        </div>
        {withSearch && <div className="h-10 bg-white border border-slate-200 rounded-md w-full" />}
      </div>

      {/* Main Split Skeleton */}
      <div className="w-full px-6 lg:px-8 py-6 flex-1 flex flex-col lg:flex-row gap-6 items-start">
        {/* Sidebar Skeleton */}
        <aside className="hidden lg:block w-60 xl:w-64 flex-shrink-0">
          <div className="bg-white rounded-lg p-4 border border-slate-200 space-y-4">
            <div className="h-4 bg-slate-200 rounded w-28" />
            <div className="space-y-2 pt-2 border-t border-slate-100">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="h-4 bg-slate-100 rounded w-full" />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-3 border-t border-slate-100">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="h-7 bg-slate-100 rounded" />
              ))}
            </div>
          </div>
        </aside>

        {/* Results + Optional Map Skeleton */}
        <div className="flex-1 min-w-0 w-full flex flex-col xl:flex-row gap-6 items-start">
          <div className="flex-1 min-w-0 w-full space-y-4">
            {/* Top Pagination Bar Skeleton */}
            <div className="h-11 bg-slate-50 border border-slate-200 rounded-lg px-4 flex items-center justify-between">
              <div className="h-3.5 bg-slate-200 rounded w-44" />
              <div className="h-7 bg-slate-200 rounded w-40" />
            </div>

            {/* Card List Skeleton */}
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-5 bg-slate-100 rounded w-28" />
                      <div className="h-5 bg-emerald-50 rounded w-16" />
                    </div>
                    <div className="h-4 bg-slate-100 rounded w-20" />
                  </div>
                  <div className="h-5 bg-slate-200 rounded w-3/5" />
                  <div className="h-4 bg-slate-100 rounded w-2/5" />
                  <div className="flex gap-1.5">
                    <div className="h-5 bg-slate-100 rounded w-28" />
                    <div className="h-5 bg-slate-100 rounded w-24" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {withMap && (
            <div className="w-full xl:w-[400px] 2xl:w-[440px] flex-shrink-0 h-[420px] bg-slate-100 rounded-lg border border-slate-200" />
          )}
        </div>
      </div>
    </div>
  );
}
