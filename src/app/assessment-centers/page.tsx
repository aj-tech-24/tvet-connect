import React, { Suspense } from 'react';
import DirectoryView from '@/components/DirectoryView';
import DirectorySkeleton from '@/components/DirectorySkeleton';
import { getDirectoryInitialData } from '@/lib/public-server-data';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Assessment Centers | TVET-Connect DavSur',
  description:
    'TESDA-accredited competency assessment centers and interactive map across Digos City and Davao del Sur.',
};

export default async function AssessmentCentersPage() {
  const initialData = await getDirectoryInitialData('assessment');

  return (
    <div className="bg-slate-50 min-h-screen">
      <Suspense fallback={<DirectorySkeleton withMap />}>
        <DirectoryView mode="assessment" initialData={initialData} />
      </Suspense>
    </div>
  );
}
