import React, { Suspense } from 'react';
import DirectoryView from '@/components/DirectoryView';
import DirectorySkeleton from '@/components/DirectorySkeleton';

export const metadata = {
  title: 'CBTVET Centers | TVET-Connect DavSur',
  description:
    'Community-Based TVET Centers and interactive map across Digos City and Davao del Sur.',
};

export default function CbtvetCentersPage() {
  return (
    <div className="bg-slate-50 min-h-screen">
      <Suspense fallback={<DirectorySkeleton withMap />}>
        <DirectoryView mode="cbtvet" />
      </Suspense>
    </div>
  );
}
