'use client';

import React, { useEffect } from 'react';
import { AlertCircle, RefreshCw, Home } from 'lucide-react';
import Link from 'next/link';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled runtime error:', error);
  }, [error]);

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16 bg-slate-50">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto border border-red-200">
          <AlertCircle className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl font-black text-slate-900">
            System Communication Interrupted
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            An unexpected error occurred while communicating with the provincial registry. Your session remains secure.
          </p>
          {error.message && (
            <div className="p-3 bg-red-50/50 rounded-xl border border-red-100 text-[11px] font-mono text-red-700 text-left truncate">
              {error.message}
            </div>
          )}
        </div>

        <div className="flex justify-center space-x-3">
          <button
            onClick={() => reset()}
            className="px-5 py-2.5 bg-tesda-blue hover:bg-tesda-darkblue text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center space-x-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry Operation</span>
          </button>
          <Link
            href="/"
            className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center space-x-2"
          >
            <Home className="w-4 h-4" />
            <span>Return Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
