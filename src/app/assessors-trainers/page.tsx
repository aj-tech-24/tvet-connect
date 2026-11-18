import React, { Suspense } from 'react';
import DirectoryView from '@/components/DirectoryView';
import DirectorySkeleton from '@/components/DirectorySkeleton';

export const metadata = {
  title: 'Assessors & Trainers | TVET-Connect DavSur',
  description:
    'TESDA-certified competency assessors and accredited TVET trainers across Digos City and Davao del Sur.',
};

export default function AssessorsTrainersPage() {
  return (
    <div className="bg-slate-50 min-h-screen">
      <Suspense fallback={<DirectorySkeleton />}>
        <DirectoryView mode="assessor" />
      </Suspense>
    </div>
  );
}
