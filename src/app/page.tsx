import React from 'react';
import HomeView from '@/components/HomeView';
import { getDirectoryInitialData, getPublicBeneficiaries } from '@/lib/public-server-data';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [initialData, initialBeneficiaries] = await Promise.all([
    getDirectoryInitialData('all'),
    getPublicBeneficiaries(),
  ]);

  return (
    <HomeView
      initialData={initialData}
      initialBeneficiaries={initialBeneficiaries}
    />
  );
}
