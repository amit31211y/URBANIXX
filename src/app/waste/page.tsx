import React from 'react';
import { WastePortalClient } from '@/components/WastePortalClient';
import { getWasteRuntimeState } from '@/lib/wasteStore';

export const dynamic = 'force-dynamic';

export default async function WastePortalPage() {
  const wasteState = await getWasteRuntimeState();
  return (
    <WastePortalClient
      initialMissedTickets={wasteState.missedTickets}
      initialOpsState={wasteState.opsState}
      initialGvpHotspots={wasteState.gvpHotspots}
    />
  );
}
