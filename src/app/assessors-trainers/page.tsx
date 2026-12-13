import React, { Suspense } from 'react';
import DirectoryView from '@/components/DirectoryView';
import DirectorySkeleton from '@/components/DirectorySkeleton';
import { getDirectoryInitialData } from '@/lib/public-server-data';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Assessors & Trainers | TVET-Connect DavSur',
  description:
    'TESDA-certified competency assessors and accredited TVET trainers across Digos City and Davao del Sur.',
};

export default async function AssessorsTrainersPage() {
  const initialData = await getDirectoryInitialData('assessor');

  return (
    <div className="bg-slate-50 min-h-screen">
      <Suspense fallback={<DirectorySkeleton />}>
        <DirectoryView mode="assessor" initialData={initialData} />
      </Suspense>
    </div>
  );
}
