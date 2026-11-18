import React, { Suspense } from 'react';
import DirectoryView from '@/components/DirectoryView';
import DirectorySkeleton from '@/components/DirectorySkeleton';

export const metadata = {
  title: 'Training Centers | TVET-Connect DavSur',
  description:
    'Accredited TVET training centers and registered WTR/RTP qualifications across Digos City and Davao del Sur.',
};

export default function TrainingCentersPage() {
  return (
    <div className="bg-slate-50 min-h-screen">
      <Suspense fallback={<DirectorySkeleton withMap />}>
        <DirectoryView mode="training" />
      </Suspense>
    </div>
  );
}
