import React from 'react';
import { UrbanixMobileApp } from '@/components/UrbanixMobileApp';
import { listReports } from '@/lib/communityStore';

export const dynamic = 'force-dynamic';

export default async function MobileAppPage() {
  const reports = await listReports();

  return (
    <main className="min-h-[100dvh] w-full bg-[#080d11]">
      <UrbanixMobileApp initialReports={reports} platform="android" />
    </main>
  );
}
