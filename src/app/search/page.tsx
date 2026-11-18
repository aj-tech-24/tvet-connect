import React, { Suspense } from 'react';
import { redirect } from 'next/navigation';
import DirectoryView from '@/components/DirectoryView';

export const metadata = {
  title: 'Search Registry | TVET-Connect DavSur',
  description:
    'Search accredited assessment centers, training centers, and certified assessors across Digos City and Davao del Sur.',
};

export default function SearchPage({
  searchParams,
}: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  // Redirect legacy /search?type=assessment|training|assessor URLs to their dedicated tabs
  const rawType = String(
    searchParams?.type ?? searchParams?.tab ?? searchParams?.category ?? ''
  )
    .toLowerCase()
    .trim();
  const hasKeywordQuery = Boolean(searchParams?.q || searchParams?.search);

  if (rawType && !hasKeywordQuery) {
    let dest = '';
    if (rawType === 'assessment' || rawType === 'assessment-centers') {
      dest = '/assessment-centers';
    } else if (
      rawType === 'training' ||
      rawType === 'training-centers' ||
      rawType === 'courses'
    ) {
      dest = '/training-centers';
    } else if (
      rawType === 'assessor' ||
      rawType === 'assessors' ||
      rawType === 'assessors-trainers'
    ) {
      dest = '/assessors-trainers';
    }

    if (dest) {
      const forwarded = new URLSearchParams();
      for (const [key, val] of Object.entries(searchParams || {})) {
        if (key === 'type' || key === 'tab' || key === 'category') continue;
        if (typeof val === 'string') forwarded.set(key, val);
        else if (Array.isArray(val)) val.forEach((v) => forwarded.append(key, v));
      }
      const qs = forwarded.toString();
      redirect(qs ? `${dest}?${qs}` : dest);
    }
  }

  return (
    <div className="bg-slate-50 min-h-screen">
      <Suspense
        fallback={
          <div className="w-full min-h-[60vh] flex flex-col items-center justify-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#1D4ED8] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-slate-500 font-medium">
              Loading Davao del Sur TVET Search...
            </p>
          </div>
        }
      >
        <DirectoryView mode="search" />
      </Suspense>
    </div>
  );
}
