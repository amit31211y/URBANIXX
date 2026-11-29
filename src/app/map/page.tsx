import React from 'react';
import { SpatialHudShell } from '@/components/SpatialHudShell';
import { listReports } from '@/lib/communityStore';
import { listLostFound } from '@/lib/lostFoundStore';
import { listUtilityNotices } from '@/lib/utilityOutageStore';
import { getWasteRuntimeState } from '@/lib/wasteStore';

export const dynamic = 'force-dynamic';

export default async function CityMapPage() {
  const [initialReports, initialLostFound, initialWasteState, initialUtilityNotices] =
    await Promise.all([
      listReports(),
      listLostFound(),
      getWasteRuntimeState(),
      listUtilityNotices(),
    ]);

  return (
    <SpatialHudShell
      initialReports={initialReports}
      initialLostFound={initialLostFound}
      initialWasteMissedTickets={initialWasteState.missedTickets}
      initialWasteOpsState={initialWasteState.opsState}
      initialGvpHotspots={initialWasteState.gvpHotspots}
      initialUtilityNotices={initialUtilityNotices}
    />
  );
}
