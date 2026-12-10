'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import MaterialIcon from '@/components/MaterialIcon';

export default function NotFound() {
  const [lookupNumber, setLookupNumber] = useState('');
  const router = useRouter();

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (lookupNumber.trim()) {
      router.push(`/assessment-centers?q=${encodeURIComponent(lookupNumber.trim())}`);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-16 bg-slate-50">
      <div className="max-w-xl w-full text-center space-y-8">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-[#1D4ED8] shadow-sm">
          <MaterialIcon name="manage_search" className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <span className="text-xs font-mono uppercase tracking-wider text-slate-500 font-semibold">
            Error 404
          </span>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
            Page or Registry Record Not Found
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            The requested page or record does not exist or may have moved to the unified search workspace.
          </p>
        </div>

        <div className="bg-white rounded-xl p-6 border border-slate-200 max-w-md mx-auto text-left space-y-3">
          <label className="text-xs font-semibold text-slate-700 block">
            Search the TVET Registry
          </label>
          <form onSubmit={handleLookup} className="flex items-center gap-2">
            <div className="relative flex-1">
              <MaterialIcon
                name="search"
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="text"
                value={lookupNumber}
                onChange={(e) => setLookupNumber(e.target.value)}
                placeholder="Course, NC level, center, or municipality..."
                className="w-full h-9 pl-9 pr-3 text-xs rounded-md border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <button
              type="submit"
              className="h-9 px-4 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1"
            >
              <span>Search</span>
              <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-lg mx-auto text-xs">
          <Link
            href="/"
            className="p-3 bg-white rounded-lg border border-slate-200 hover:border-blue-300 transition-colors flex items-center justify-center gap-2 font-semibold text-slate-700 hover:text-[#1D4ED8]"
          >
            <MaterialIcon name="home" className="w-4 h-4 text-[#1D4ED8]" />
            <span>Home</span>
          </Link>
          <Link
            href="/assessment-centers"
            className="p-3 bg-white rounded-lg border border-slate-200 hover:border-blue-300 transition-colors flex items-center justify-center gap-2 font-semibold text-slate-700 hover:text-[#1D4ED8]"
          >
            <MaterialIcon name="domain" className="w-4 h-4 text-[#1D4ED8]" />
            <span>Assessment Centers</span>
          </Link>
          <Link
            href="/training-centers"
            className="p-3 bg-white rounded-lg border border-slate-200 hover:border-blue-300 transition-colors flex items-center justify-center gap-2 font-semibold text-slate-700 hover:text-[#1D4ED8]"
          >
            <MaterialIcon name="school" className="w-4 h-4 text-[#1D4ED8]" />
            <span>Training Centers</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
