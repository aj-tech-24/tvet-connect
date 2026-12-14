export default function SchedulesLoading() {
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Hero Banner Skeleton */}
      <div className="bg-[#0F172A] text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="animate-pulse space-y-4">
            <div className="h-4 w-44 rounded bg-slate-700/80" />
            <div className="h-9 w-80 max-w-full rounded-lg bg-slate-700" />
            <div className="h-4 w-full max-w-xl rounded bg-slate-800" />
          </div>
        </div>
      </div>

      {/* Main Filter & Center List Skeleton */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-wrap items-center gap-3 animate-pulse">
          <div className="h-10 flex-1 min-w-[220px] rounded-xl bg-slate-100" />
          <div className="h-10 w-48 rounded-xl bg-slate-100" />
          <div className="h-10 w-44 rounded-xl bg-slate-100" />
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden divide-y divide-slate-200">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div
              key={idx}
              className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 animate-pulse"
            >
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl bg-slate-200 shrink-0" />
                <div className="space-y-2 flex-1 max-w-md">
                  <div className="h-4 w-64 max-w-full rounded bg-slate-200" />
                  <div className="h-3 w-48 max-w-full rounded bg-slate-100" />
                </div>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="h-7 w-24 rounded-lg bg-blue-50" />
                <div className="h-7 w-20 rounded-lg bg-slate-100" />
                <div className="h-8 w-32 rounded-lg bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
