import React from 'react';

export default function LoginLoading() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4">
      <div className="w-full max-w-[420px] bg-white border border-slate-200 rounded-xl p-7 space-y-5 animate-pulse">
        <div className="h-6 bg-slate-200 rounded w-44" />
        <div className="h-4 bg-slate-100 rounded w-64" />
        <div className="space-y-3 pt-2">
          <div className="h-10 bg-slate-100 rounded-md w-full" />
          <div className="h-10 bg-slate-100 rounded-md w-full" />
          <div className="h-10 bg-slate-200 rounded-md w-full" />
        </div>
      </div>
    </div>
  );
}
