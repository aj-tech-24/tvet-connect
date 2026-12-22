import React from 'react';
import HomeView from '@/components/HomeView';
import { getDirectoryInitialData, getPublicBeneficiaries } from '@/lib/public-server-data';
import { getPublicScholarshipEgace } from '@/lib/scholarship-egace-sheets';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [initialData, initialBeneficiaries, initialScholarshipEgace] = await Promise.all([
    getDirectoryInitialData('all'),
    getPublicBeneficiaries(),
    getPublicScholarshipEgace(),
  ]);

  return (
    <HomeView
      initialData={initialData}
      initialBeneficiaries={initialBeneficiaries}
      initialScholarshipEgace={initialScholarshipEgace}
    />
  );
}
