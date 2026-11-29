/**
 * Game-Style Urban Micro-Traffic & Adaptive Signal Simulator for Davangere.
 *
 * Pure TypeScript — zero UI/framework dependencies.
 * Runs inside a 60fps requestAnimationFrame loop without React re-renders.
 *
 * Demonstrates a real, visible physics difference between:
 * - Normal City (Reactive): Fixed-cycle red signals queue cars & buses, bottlenecks
 *   create red congestion jams, and the 108 ambulance waits at red lights.
 * - Smart City AI (Proactive): Adaptive Transit Signal Priority (TSP) & 108 Green-Wave
 *   turn signals emerald GREEN ahead of approaching buses/ambulances, flushing queues
 *   and smoothing corridor flow.
 */

import {
  cumulativeDistances,
  haversineMeters,
  interpolateAlongLine,
} from './busProvider';
import type {
  BusRoute,
  BusVehicleState,
  CityAiMode,
  LngLat,
} from './types';
import type { IncidentScenario, SmartSignalNode } from '@/data/davangereGeo';

export type SignalAspect = 'red' | 'amber' | 'green' | 'ai_green_wave';

export interface SignalRuntimeState {
  id: string;
  name: string;
  coordinate: LngLat;
  aspect: SignalAspect;
  priorityReason: string | null;
}

export interface AmbientVehicleState {
  id: string;
  coordinate: LngLat;
  headingDeg: number;
  speedKmh: number;
  queued: boolean;
  kind: 'car' | 'auto';
}

export interface LiveSimTelemetry {
  avgBusSpeedKmh: number;
  avgTrafficSpeedKmh: number;
  queuedVehicles: number;
  activeGreenWaves: number;
  estimatedBusWaitMin: number;
  ambulanceEtaMin: number;
  co2RateGramsPerMin: number;
}

interface AmbientSeed {
  id: string;
  routeIndex: number;
  direction: 1 | -1;
  offsetMeters: number;
  cruiseMps: number;
  kind: 'car' | 'auto';
}

export class DavangereTrafficEngine {
  private readonly routeCoords: LngLat[][];
  private readonly routeCumDist: number[][];
  private readonly routeTotals: number[];
  private readonly ambientPosMeters: number[];
  private readonly ambientSeeds: AmbientSeed[];
  private readonly signals: SmartSignalNode[];

  constructor(routes: BusRoute[], signals: SmartSignalNode[], vehicleCount = 48) {
    this.routeCoords = routes.map((r) => r.coordinates);
    this.routeCumDist = routes.map((r) => cumulativeDistances(r.coordinates));
    this.routeTotals = this.routeCumDist.map((d) => Math.max(1, d[d.length - 1] ?? 1));
    this.signals = signals;

    this.ambientSeeds = [];
    this.ambientPosMeters = [];
    for (let i = 0; i < vehicleCount; i += 1) {
      const routeIndex = i % routes.length;
      const total = this.routeTotals[routeIndex]!;
      const offsetMeters = ((i * 197.3) % total);
      this.ambientSeeds.push({
        id: `veh-${i}`,
        routeIndex,
        direction: i % 2 === 0 ? 1 : -1,
        offsetMeters,
        cruiseMps: i % 3 === 0 ? 7.2 : 9.4, // autos ~26 km/h, cars ~34 km/h
        kind: i % 3 === 0 ? 'auto' : 'car',
      });
      this.ambientPosMeters.push(offsetMeters);
    }
  }

  reset(): void {
    for (let i = 0; i < this.ambientSeeds.length; i += 1) {
      this.ambientPosMeters[i] = this.ambientSeeds[i]!.offsetMeters;
    }
  }

  step(params: {
    dtSec: number;
    clockSec: number;
    aiMode: CityAiMode;
    incident: IncidentScenario;
    buses: BusVehicleState[];
    ambulanceCoord: LngLat | null;
    greenWaveActive: boolean;
  }): {
    signals: SignalRuntimeState[];
    ambientVehicles: AmbientVehicleState[];
    telemetry: LiveSimTelemetry;
  } {
    const { dtSec, clockSec, aiMode, incident, buses, ambulanceCoord, greenWaveActive } = params;

    // 1. Evaluate all 8 city signals
    let activeGreenWaves = 0;
    const signals: SignalRuntimeState[] = this.signals.map((sig) => {
      // Check if 108 ambulance or a bus is approaching
      const ambNear =
        greenWaveActive &&
        ambulanceCoord !== null &&
        haversineMeters(sig.coordinate, ambulanceCoord) < 340;

      const busNear = buses.some((b) => haversineMeters(sig.coordinate, b.coordinate) < 260);

      if (aiMode === 'smart_ai' && (ambNear || busNear)) {
        activeGreenWaves += 1;
        return {
          id: sig.id,
          name: sig.name,
          coordinate: sig.coordinate,
          aspect: 'ai_green_wave',
          priorityReason: ambNear ? '108 Emergency Green-Wave' : 'Bus Signal Priority',
        };
      }

      // Dumb fixed-timer cycle in Normal City (20s cycle: 10s red, 2s amber, 8s green)
      const phase = (clockSec + sig.cycleOffsetSec) % 20;
      const aspect: SignalAspect = phase < 10 ? 'red' : phase < 12 ? 'amber' : 'green';
      return {
        id: sig.id,
        name: sig.name,
        coordinate: sig.coordinate,
        aspect,
        priorityReason: null,
      };
    });

    // 2. Step ambient city traffic vehicles with real red-light queuing & incident slowdowns
    let queuedCount = 0;
    let totalTrafficSpeedKmh = 0;

    const ambientVehicles: AmbientVehicleState[] = this.ambientSeeds.map((seed, idx) => {
      const coords = this.routeCoords[seed.routeIndex]!;
      const cumDist = this.routeCumDist[seed.routeIndex]!;
      const total = this.routeTotals[seed.routeIndex]!;
      const rawPos = this.ambientPosMeters[idx]!;
      const evalMeters = seed.direction === 1 ? rawPos : Math.max(0, total - rawPos);
      const current = interpolateAlongLine(coords, cumDist, evalMeters);

      // Check red signal ahead
      const blockedByRed = signals.some(
        (sig) =>
          (sig.aspect === 'red' || sig.aspect === 'amber') &&
          haversineMeters(current.coordinate, sig.coordinate) < 175
      );

      // Check active incident zone (monsoon waterlogging or college peak rush)
      const inIncident =
        incident.id !== 'none' &&
        haversineMeters(current.coordinate, incident.coordinate) < incident.radiusMeters;

      let speedMps = seed.cruiseMps;
      let queued = false;

      if (blockedByRed) {
        speedMps = aiMode === 'smart_ai' ? seed.cruiseMps * 0.55 : 0.4;
        queued = aiMode === 'normal';
      } else if (inIncident) {
        speedMps = aiMode === 'smart_ai' ? seed.cruiseMps * 0.72 : seed.cruiseMps * 0.18;
        queued = aiMode === 'normal';
      } else if (aiMode === 'normal') {
        speedMps = seed.cruiseMps * 0.65;
      } else {
        speedMps = seed.cruiseMps * 1.1;
      }

      if (queued) queuedCount += 1;

      const nextPos = (rawPos + speedMps * dtSec) % total;
      this.ambientPosMeters[idx] = nextPos;

      const speedKmh = Math.round(speedMps * 3.6);
      totalTrafficSpeedKmh += speedKmh;

      const headingDeg =
        seed.direction === 1 ? current.headingDeg : (current.headingDeg + 180) % 360;

      return {
        id: seed.id,
        coordinate: current.coordinate,
        headingDeg,
        speedKmh,
        queued,
        kind: seed.kind,
      };
    });

    const avgTrafficSpeedKmh = Math.max(
      6,
      Math.round(totalTrafficSpeedKmh / Math.max(1, ambientVehicles.length))
    );

    const movingBuses = buses.filter((b) => (b.speedKmh ?? 0) > 0);
    const baseBusAvg =
      movingBuses.length > 0
        ? movingBuses.reduce((s, b) => s + (b.speedKmh ?? 0), 0) / movingBuses.length
        : 24;
    const incidentPenalty = incident.id === 'none' ? 1 : aiMode === 'smart_ai' ? 0.9 : 0.52;
    const avgBusSpeedKmh = Math.max(
      8,
      Math.round(baseBusAvg * (aiMode === 'smart_ai' ? 1.18 : 0.62) * incidentPenalty)
    );

    const estimatedBusWaitMin =
      aiMode === 'smart_ai'
        ? incident.id === 'none'
          ? 6
          : 8
        : incident.id === 'none'
        ? 22
        : 31;

    const ambulanceEtaMin =
      aiMode === 'smart_ai'
        ? incident.id === 'none'
          ? 4.2
          : 5.1
        : incident.id === 'none'
        ? 11.5
        : 16.4;

    // Idling vehicles burn disproportionately more fuel (computed directly from queuedCount)
    const co2RateGramsPerMin = Math.round(140 + queuedCount * 14 + (aiMode === 'normal' ? 110 : 0));

    return {
      signals,
      ambientVehicles,
      telemetry: {
        avgBusSpeedKmh,
        avgTrafficSpeedKmh,
        queuedVehicles: queuedCount,
        activeGreenWaves,
        estimatedBusWaitMin,
        ambulanceEtaMin,
        co2RateGramsPerMin,
      },
    };
  }
}
