/**
 * Bus Position Providers (Mode A: Authorised Live vs Mode B: Demo Simulation).
 *
 * Pure TypeScript — no framework or database dependencies.
 *
 * Mode A (NullLiveBusProvider): returns UNAVAILABLE until DSCL / KSRTC provides
 *   an authorised live GPS API feed. Never scrapes private endpoints.
 * Mode B (DemoBusSimulationProvider): smoothly animates clearly labelled
 *   DEMO_SIMULATED vehicles along real Davangere road polylines with:
 *   - Realistic stop approach deceleration and dwell pauses at bus stops
 *   - Smooth glowing light-trail coordinates behind each vehicle
 *   - Accurate Haversine distances, headings, and stop timelines
 */

import type {
  BusMotionState,
  BusPositionProvider,
  BusRoute,
  BusStopPassport,
  BusStopProgress,
  BusVehicleState,
  LngLat,
} from './types';

export class NullLiveBusProvider implements BusPositionProvider {
  readonly providerName = 'DSCL / KSRTC Authorised Feed (Not Connected)';
  readonly isAuthorisedLive = false;
  readonly statusLabel = 'UNAVAILABLE' as const;

  getVehicles(): BusVehicleState[] {
    return [];
  }
}

export interface DemoVehicleSeed {
  vehicleId: string;
  busNumber: string;
  routeId: string;
  direction: 'outbound' | 'inbound';
  initialOffsetRatio: number; // 0..1
  speedKmh: number;
}

const EARTH_RADIUS_M = 6_371_000;
const DWELL_SECONDS_PER_STOP = 6;
const APPROACH_ZONE_METERS = 90;
const TRAIL_LENGTH_METERS = 240;

export function haversineMeters(a: LngLat, b: LngLat): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDegrees(a: LngLat, b: LngLat): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const dLng = toRad(b[0] - a[0]);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function cumulativeDistances(coords: LngLat[]): number[] {
  const distances: number[] = [0];
  for (let i = 1; i < coords.length; i += 1) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    distances.push(distances[i - 1]! + haversineMeters(prev, curr));
  }
  return distances;
}

export function interpolateAlongLine(
  coords: LngLat[],
  cumDist: number[],
  targetMeters: number
): { coordinate: LngLat; headingDeg: number } {
  if (coords.length === 0) {
    return { coordinate: [75.9152, 14.4596], headingDeg: 0 };
  }
  if (coords.length === 1) {
    return { coordinate: coords[0]!, headingDeg: 0 };
  }

  const total = cumDist[cumDist.length - 1] ?? 0;
  const clamped = Math.max(0, Math.min(total, targetMeters));

  for (let i = 1; i < coords.length; i += 1) {
    const segStart = cumDist[i - 1]!;
    const segEnd = cumDist[i]!;
    if (clamped <= segEnd || i === coords.length - 1) {
      const a = coords[i - 1]!;
      const b = coords[i]!;
      const segLen = segEnd - segStart;
      const t = segLen > 0 ? (clamped - segStart) / segLen : 0;
      return {
        coordinate: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
        headingDeg: bearingDegrees(a, b),
      };
    }
  }

  return { coordinate: coords[coords.length - 1]!, headingDeg: 0 };
}

function buildTrail(
  coords: LngLat[],
  cumDist: number[],
  currentMeters: number,
  trailLengthMeters: number
): LngLat[] {
  const startMeters = Math.max(0, currentMeters - trailLengthMeters);
  const steps = 6;
  const points: LngLat[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const m = startMeters + ((currentMeters - startMeters) * i) / steps;
    points.push(interpolateAlongLine(coords, cumDist, m).coordinate);
  }
  return points;
}

function projectStopOntoLine(
  stopCoord: LngLat,
  coords: LngLat[],
  cumDist: number[]
): number {
  let bestDist = Infinity;
  let bestMeters = 0;
  for (let i = 0; i < coords.length; i += 1) {
    const d = haversineMeters(stopCoord, coords[i]!);
    if (d < bestDist) {
      bestDist = d;
      bestMeters = cumDist[i]!;
    }
  }
  return bestMeters;
}

export class DemoBusSimulationProvider implements BusPositionProvider {
  readonly providerName = 'Davangere Corridor Demo Simulation';
  readonly isAuthorisedLive = false;
  readonly statusLabel = 'DEMO_SIMULATED' as const;

  private readonly routeMap: Map<string, BusRoute>;
  private readonly stopMap: Map<string, BusStopPassport>;
  private readonly seeds: DemoVehicleSeed[];

  constructor(routes: BusRoute[], stops: BusStopPassport[], seeds: DemoVehicleSeed[]) {
    this.routeMap = new Map(routes.map((r) => [r.id, r]));
    this.stopMap = new Map(stops.map((s) => [s.id, s]));
    this.seeds = seeds;
  }

  getVehicles(simulationSeconds: number): BusVehicleState[] {
    const nowIso = new Date().toISOString();

    return this.seeds
      .map((seed): BusVehicleState | null => {
        const route = this.routeMap.get(seed.routeId);
        if (!route || route.coordinates.length < 2) return null;

        const orderedCoords =
          seed.direction === 'outbound'
            ? route.coordinates
            : [...route.coordinates].reverse();

        const orderedStopIds =
          seed.direction === 'outbound' ? route.stopIds : [...route.stopIds].reverse();

        const cumDist = cumulativeDistances(orderedCoords);
        const totalMeters = Math.max(1, cumDist[cumDist.length - 1] ?? 1);
        const cruiseMps = (seed.speedKmh * 1000) / 3600;

        // Pre-compute stop distances sorted along the direction of travel
        const stopDistances = orderedStopIds
          .map((stopId) => {
            const stop = this.stopMap.get(stopId);
            if (!stop) return null;
            return {
              stop,
              meters: projectStopOntoLine(stop.coordinate, orderedCoords, cumDist),
            };
          })
          .filter((s): s is { stop: BusStopPassport; meters: number } => s !== null)
          .sort((a, b) => a.meters - b.meters);

        // Compute total cycle duration including dwell time at intermediate stops
        const travelSeconds = totalMeters / cruiseMps;
        const intermediateStops = stopDistances.slice(1, -1);
        const totalCycleSeconds =
          travelSeconds + intermediateStops.length * DWELL_SECONDS_PER_STOP;

        const cycleTime =
          ((seed.initialOffsetRatio * totalCycleSeconds + Math.max(0, simulationSeconds)) %
            totalCycleSeconds +
            totalCycleSeconds) %
          totalCycleSeconds;

        // Walk through travel + dwell schedule deterministically
        let elapsed = 0;
        let currentMeters = 0;
        let motionState: BusMotionState = 'moving';
        let currentStopName: string | null = null;
        let effectiveSpeedKmh = seed.speedKmh;

        let prevMeters = 0;
        let resolved = false;

        for (const item of intermediateStops) {
          const segDist = Math.max(0, item.meters - prevMeters);
          const segTravelTime = segDist / cruiseMps;

          if (cycleTime <= elapsed + segTravelTime) {
            const localT = cycleTime - elapsed;
            currentMeters = prevMeters + localT * cruiseMps;
            if (item.meters - currentMeters <= APPROACH_ZONE_METERS) {
              motionState = 'approaching_stop';
              effectiveSpeedKmh = Math.max(8, Math.round(seed.speedKmh * 0.45));
            }
            resolved = true;
            break;
          }
          elapsed += segTravelTime;

          // Dwell pause at this bus stop
          if (cycleTime <= elapsed + DWELL_SECONDS_PER_STOP) {
            currentMeters = item.meters;
            motionState = 'dwelling_at_stop';
            currentStopName = item.stop.name;
            effectiveSpeedKmh = 0;
            resolved = true;
            break;
          }
          elapsed += DWELL_SECONDS_PER_STOP;
          prevMeters = item.meters;
        }

        if (!resolved) {
          const localT = cycleTime - elapsed;
          currentMeters = Math.min(totalMeters, prevMeters + localT * cruiseMps);
        }

        const progressRatio = Math.max(0, Math.min(1, currentMeters / totalMeters));
        const { coordinate, headingDeg } = interpolateAlongLine(
          orderedCoords,
          cumDist,
          currentMeters
        );
        const trailCoordinates = buildTrail(
          orderedCoords,
          cumDist,
          currentMeters,
          TRAIL_LENGTH_METERS
        );

        let foundNext = false;
        const stopTimeline: BusStopProgress[] = stopDistances.map((item) => {
          const isCurrent =
            motionState === 'dwelling_at_stop' && currentStopName === item.stop.name;
          const passed = !isCurrent && item.meters < currentMeters - 10;
          const isNext = !isCurrent && !passed && !foundNext;
          if (isNext) foundNext = true;
          return {
            stopId: item.stop.id,
            stopName: item.stop.name,
            coordinate: item.stop.coordinate,
            distanceFromStartMeters: Math.round(item.meters),
            passed,
            isCurrent,
            isNext,
          };
        });

        const nextStop =
          stopTimeline.find((s) => s.isNext) ?? stopTimeline[stopTimeline.length - 1] ?? null;

        return {
          vehicleId: seed.vehicleId,
          busNumber: seed.busNumber,
          routeId: route.id,
          routeNumber: route.routeNumber,
          routeName: route.name,
          origin: seed.direction === 'outbound' ? route.origin : route.destination,
          destination: seed.direction === 'outbound' ? route.destination : route.origin,
          fareInrRange: route.fareInrRange,
          direction: seed.direction,
          coordinate,
          trailCoordinates,
          headingDeg,
          speedKmh: effectiveSpeedKmh,
          motionState,
          currentStopName,
          nextStopId: nextStop?.stopId ?? null,
          nextStopName: nextStop?.stopName ?? null,
          progressRatio,
          stopTimeline,
          lastUpdateIso: nowIso,
          statusLabel: 'DEMO_SIMULATED',
          isDemo: true,
        };
      })
      .filter((v): v is BusVehicleState => v !== null);
  }
}
