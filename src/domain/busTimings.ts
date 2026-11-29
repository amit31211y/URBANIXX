/**
 * Unique Per-Route & Per-Bus Timetable & Stop Arrival Clock Engine.
 *
 * Pure TypeScript — ensures every Davangere route (DVG-101..DVG-114) and every
 * vehicle has its own distinct headway, first/last bus hours, and exact stop-by-stop
 * scheduled & live arrival clock timings derived from real Haversine stop distances.
 */

import type { BusVehicleState, CityAiMode } from './types';

export interface RouteScheduleProfile {
  routeId: string;
  firstBus: string;
  lastBus: string;
  headwayMin: number;
  basePhaseOffsetMin: number;
  serviceTier: 'Express' | 'Ordinary' | 'Feeder' | 'Campus Loop';
}

export const DAVANGERE_ROUTE_SCHEDULES: Record<string, RouteScheduleProfile> = {
  'route-101': { routeId: 'route-101', firstBus: '05:45 AM', lastBus: '10:15 PM', headwayMin: 10, basePhaseOffsetMin: 2, serviceTier: 'Express' },
  'route-102': { routeId: 'route-102', firstBus: '06:00 AM', lastBus: '09:45 PM', headwayMin: 12, basePhaseOffsetMin: 5, serviceTier: 'Ordinary' },
  'route-103': { routeId: 'route-103', firstBus: '05:50 AM', lastBus: '10:00 PM', headwayMin: 9, basePhaseOffsetMin: 1, serviceTier: 'Campus Loop' },
  'route-104': { routeId: 'route-104', firstBus: '06:10 AM', lastBus: '09:30 PM', headwayMin: 15, basePhaseOffsetMin: 7, serviceTier: 'Ordinary' },
  'route-105': { routeId: 'route-105', firstBus: '06:15 AM', lastBus: '09:20 PM', headwayMin: 14, basePhaseOffsetMin: 4, serviceTier: 'Feeder' },
  'route-106': { routeId: 'route-106', firstBus: '05:55 AM', lastBus: '10:05 PM', headwayMin: 11, basePhaseOffsetMin: 3, serviceTier: 'Express' },
  'route-107': { routeId: 'route-107', firstBus: '06:20 AM', lastBus: '09:15 PM', headwayMin: 16, basePhaseOffsetMin: 9, serviceTier: 'Campus Loop' },
  'route-108': { routeId: 'route-108', firstBus: '06:05 AM', lastBus: '09:35 PM', headwayMin: 13, basePhaseOffsetMin: 6, serviceTier: 'Feeder' },
  'route-109': { routeId: 'route-109', firstBus: '06:15 AM', lastBus: '09:40 PM', headwayMin: 15, basePhaseOffsetMin: 11, serviceTier: 'Ordinary' },
  'route-110': { routeId: 'route-110', firstBus: '05:40 AM', lastBus: '10:20 PM', headwayMin: 18, basePhaseOffsetMin: 8, serviceTier: 'Express' },
  'route-111': { routeId: 'route-111', firstBus: '06:25 AM', lastBus: '09:50 PM', headwayMin: 12, basePhaseOffsetMin: 10, serviceTier: 'Campus Loop' },
  'route-112': { routeId: 'route-112', firstBus: '06:30 AM', lastBus: '09:10 PM', headwayMin: 17, basePhaseOffsetMin: 13, serviceTier: 'Campus Loop' },
  'route-113': { routeId: 'route-113', firstBus: '06:00 AM', lastBus: '09:55 PM', headwayMin: 8, basePhaseOffsetMin: 4, serviceTier: 'Feeder' },
  'route-114': { routeId: 'route-114', firstBus: '06:05 AM', lastBus: '09:45 PM', headwayMin: 11, basePhaseOffsetMin: 7, serviceTier: 'Ordinary' },
};

export interface StopClockEntry {
  stopId: string;
  scheduledClock: string;
  liveClock: string;
  bayLabel: string;
  kmMark: string;
  etaFromNowMin: number;
}

export interface BusJourneyTimings {
  profile: RouteScheduleProfile;
  delayMin: number;
  stopTimings: StopClockEntry[];
  upcomingDepartures: Array<{ inMin: number; clock: string; busHint: string }>;
}

export function formatLocalClock(epochMs: number): string {
  const d = new Date(epochMs);
  const hrs24 = d.getHours();
  const mins = d.getMinutes();
  const ampm = hrs24 >= 12 ? 'PM' : 'AM';
  const hrs12 = hrs24 % 12 || 12;
  return `${String(hrs12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${ampm}`;
}

function hashVehicleOffset(vehicleId: string): number {
  let h = 0;
  for (let i = 0; i < vehicleId.length; i += 1) {
    h = (h * 31 + vehicleId.charCodeAt(i)) % 97;
  }
  return h % 7;
}

/**
 * Computes completely distinct, realistic per-route & per-bus scheduled/live
 * stop timings and next 4 departures anchored to `nowEpochMs`.
 */
export function computeBusJourneyTimings(
  bus: BusVehicleState,
  aiMode: CityAiMode,
  nowEpochMs: number
): BusJourneyTimings {
  const profile: RouteScheduleProfile = DAVANGERE_ROUTE_SCHEDULES[bus.routeId] ?? {
    routeId: bus.routeId,
    firstBus: '06:00 AM',
    lastBus: '09:30 PM',
    headwayMin: 14,
    basePhaseOffsetMin: 3,
    serviceTier: 'Ordinary',
  };

  const vehOffset = hashVehicleOffset(bus.vehicleId);
  const routeNum = parseInt(bus.routeNumber.replace(/\D/g, ''), 10) || 101;
  const delayMin = aiMode === 'smart_ai' ? 0 : 3 + ((routeNum + vehOffset) % 6);
  const effSpeedKmh = Math.max(
    12,
    aiMode === 'smart_ai' ? (bus.speedKmh ?? 28) + 4 : Math.max(13, (bus.speedKmh ?? 24) - 8)
  );

  const timeline = bus.stopTimeline;
  const totalRouteMeters = Math.max(
    1000,
    timeline[timeline.length - 1]?.distanceFromStartMeters ?? 5000
  );
  const currentMeters = bus.progressRatio * totalRouteMeters;

  const stopTimings: StopClockEntry[] = timeline.map((st, idx) => {
    const deltaMeters = st.distanceFromStartMeters - currentMeters;
    const schedDeltaMin = Math.round((deltaMeters / 1000 / 26) * 60 + idx * 0.6);
    const liveDeltaMin =
      Math.round((deltaMeters / 1000 / effSpeedKmh) * 60 + idx * 0.8) + (st.passed ? 0 : delayMin);

    return {
      stopId: st.stopId,
      scheduledClock: formatLocalClock(nowEpochMs + schedDeltaMin * 60_000),
      liveClock: formatLocalClock(nowEpochMs + liveDeltaMin * 60_000),
      bayLabel: `Bay ${((routeNum + idx) % 4) + 1}`,
      kmMark: (st.distanceFromStartMeters / 1000).toFixed(1),
      etaFromNowMin: Math.max(0, liveDeltaMin),
    };
  });

  // Compute next 4 unique upcoming departures aligned to this route's exact headway & phase
  const firstGap = Math.max(
    3,
    ((profile.basePhaseOffsetMin + vehOffset + (bus.direction === 'inbound' ? 4 : 0)) %
      profile.headwayMin) +
      2
  );
  const upcomingDepartures = [0, 1, 2, 3].map((slot) => {
    const inMin = firstGap + slot * profile.headwayMin;
    const plateNum = 100 + ((routeNum * 7 + slot * 13) % 850);
    return {
      inMin,
      clock: formatLocalClock(nowEpochMs + inMin * 60_000),
      busHint: `KA-17-F-${plateNum}`,
    };
  });

  return {
    profile,
    delayMin,
    stopTimings,
    upcomingDepartures,
  };
}
