import { NextResponse } from 'next/server';
import { DAVANGERE_AREAS_ATLAS } from '@/data/davangereAtlas';
import { BUS_ROUTES, BUS_STOP_PASSPORTS, DAVANGERE_LANDMARKS, DEMO_AMBULANCE_FLEET } from '@/data/davangereGeo';
import { listReports } from '@/lib/communityStore';
import { listLostFound } from '@/lib/lostFoundStore';
import { listRepairHistory } from '@/lib/repairMemoryStore';
import { listUtilityNotices } from '@/lib/utilityOutageStore';
import { getWasteRuntimeState } from '@/lib/wasteStore';
import { sbHealthCheck } from '@/lib/supabaseDb';

export const dynamic = 'force-dynamic';

/**
 * Live Backend System Health & Spatial Coverage Telemetry API.
 * Exposes persistence backend status (Supabase Postgres+PostGIS vs local fallback),
 * geospatial dataset coverage, and latency.
 */
export async function GET() {
  const startedAt = Date.now();
  const [reports, lostFound, wasteState, utilities, repairMemory, dbStatus] = await Promise.all([
    listReports(),
    listLostFound(),
    getWasteRuntimeState(),
    listUtilityNotices(),
    listRepairHistory(),
    sbHealthCheck(),
  ]);

  const elapsedMs = Math.max(1, Date.now() - startedAt);
  const openReports = reports.filter((r) => r.status !== 'resolved' && !r.isAuthorityNotice).length;
  const activeGvps = wasteState.gvpHotspots.filter((g) => g.status !== 'cleared_verified').length;
  const activeOutages = utilities.filter((u) => u.status !== 'restored').length;

  return NextResponse.json(
    {
      status: 'operational',
      service: 'URBANIX CityPulse Platform',
      dataMode: dbStatus.mode,
      persistence: dbStatus,
      latencyMs: elapsedMs,
      checkedAtIso: new Date().toISOString(),
      coverage: {
        areasAndLayouts: DAVANGERE_AREAS_ATLAS.length,
        mappedRoadsAndLanes: DAVANGERE_AREAS_ATLAS.reduce(
          (acc, a) => acc + a.mainRoads.length + a.crossesAndLanes.length,
          0
        ),
        landmarks3d: DAVANGERE_LANDMARKS.length,
        busRoutes: BUS_ROUTES.length,
        busStops: BUS_STOP_PASSPORTS.length,
        ambulanceUnits: DEMO_AMBULANCE_FLEET.length,
      },
      liveStore: {
        civicReports: reports.length,
        openCivicReports: openReports,
        lostFoundItems: lostFound.length,
        wasteMissedTickets: wasteState.missedTickets.length,
        activeGvpHotspots: activeGvps,
        activeUtilityOutages: activeOutages,
        repairMemoryRecords: repairMemory.length,
      },
    },
    { status: 200 }
  );
}
