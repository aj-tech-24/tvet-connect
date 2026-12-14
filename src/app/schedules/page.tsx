import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { getPublicSchedulesPayload } from '@/lib/public-server-data';
import PublicSchedulesView from '@/components/PublicSchedulesView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Schedules & CACS Status | TVET-Connect DavSur',
  description:
    'Live Competency Assessment and Certification System (CACS) batch status, open assessment slots, and upcoming TVI training schedules in Davao del Sur.',
};

export default async function SchedulesPage() {
  const { assessmentSchedules, trainingSchedules, summary } =
    await getPublicSchedulesPayload();

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-xs text-slate-500">
          Loading schedules and CACS status...
        </div>
      }
    >
      <PublicSchedulesView
        initialAssessmentSchedules={assessmentSchedules}
        initialTrainingSchedules={trainingSchedules}
        initialSummary={summary}
      />
    </Suspense>
  );
}
