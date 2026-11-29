import React from 'react';
import { CityPulseDashboardClient } from '@/components/CityPulseDashboardClient';
import { listReports } from '@/lib/communityStore';
import { listUtilityNotices } from '@/lib/utilityOutageStore';
import { getWasteRuntimeState } from '@/lib/wasteStore';

export const dynamic = 'force-dynamic';

export default async function CityPulsePage() {
  const [reports, wasteState, utilityNotices] = await Promise.all([
    listReports(),
    getWasteRuntimeState(),
    listUtilityNotices(),
  ]);

  return (
    <CityPulseDashboardClient
      initialReports={reports}
      initialMissedTickets={wasteState.missedTickets}
      initialOpsState={wasteState.opsState}
      initialGvpHotspots={wasteState.gvpHotspots}
      initialUtilityNotices={utilityNotices}
      initialNowEpochMs={Date.now()}
    />
  );
}
