import React, { Suspense } from 'react';
import DirectoryView from '@/components/DirectoryView';
import DirectorySkeleton from '@/components/DirectorySkeleton';
import { getDirectoryInitialData } from '@/lib/public-server-data';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Training Centers | TVET-Connect DavSur',
  description:
    'Accredited TVET training centers and registered WTR/RTP qualifications across Digos City and Davao del Sur.',
};

export default async function TrainingCentersPage() {
  const initialData = await getDirectoryInitialData('training');

  return (
    <div className="bg-slate-50 min-h-screen">
      <Suspense fallback={<DirectorySkeleton withMap />}>
        <DirectoryView mode="training" initialData={initialData} />
      </Suspense>
    </div>
  );
}
