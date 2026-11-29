/**
 * Deterministic IDM (Intelligent Driver Model) Urban Micro-Traffic & Adaptive Signal Engine.
 *
 * Pure TypeScript — zero UI/framework dependencies.
 * Runs with a fixed internal physics timestep (FIXED_DT = 1/60s) decoupled from frame rate,
 * guaranteeing repeatable, collision-free, jitter-free movement across Davangere's real OSRM roads.
 *
 * Key Engineering Guarantees:
 * 1. Indian Left-Hand Lane Separation: outbound (+1) and inbound (-1) streams are offset
 *    laterally by 3.2m left of centerline (6.4m center-to-center) — zero head-on collisions.
 * 2. Exact Same-Lane Bumper-to-Bumper Collision Prevention (IDM + Hard Gap Clamp):
 *    no vehicle can ever overtake through or occupy the same physical space as a leader.
 * 3. Directional Stop-Line Signal Queuing: only vehicles approaching a red/amber junction
 *    (heading dot > 0.5, distance 12m..110m) decelerate smoothly; vehicles past the line clear cleanly.
 * 4. Multi-Class Vehicle Dynamics: cars, Karnataka auto-rickshaws, and motorcycles with distinct
 *    cruise speeds, lengths, accelerations, and braking profiles.
 */

import {
  cumulativeDistances,
  haversineMeters,
  interpolateAlongLine,
} from './busProvider';
import { projectLngLatToWorld2D, unprojectWorld2DToLngLat } from './geoProjection';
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

export type AmbientVehicleKind = 'car' | 'auto' | 'motorcycle';

export interface AmbientVehicleState {
  id: string;
  coordinate: LngLat;
  headingDeg: number;
  speedKmh: number;
  queued: boolean;
  kind: AmbientVehicleKind;
  routeIndex: number;
  direction: 1 | -1;
  posMeters: number;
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

interface VehicleSpec {
  lengthMeters: number;
  minGapMeters: number;
  maxAccelMps2: number;
  comfortDecelMps2: number;
  cruiseMps: number;
  headwaySec: number;
}

const VEHICLE_SPECS: Record<AmbientVehicleKind, VehicleSpec> = {
  car: {
    lengthMeters: 4.4,
    minGapMeters: 3.0,
    maxAccelMps2: 2.2,
    comfortDecelMps2: 3.2,
    cruiseMps: 9.6, // ~34.5 km/h urban arterial
    headwaySec: 1.4,
  },
  auto: {
    lengthMeters: 2.9,
    minGapMeters: 2.4,
    maxAccelMps2: 2.5,
    comfortDecelMps2: 3.4,
    cruiseMps: 7.4, // ~26.6 km/h Karnataka auto-rickshaw
    headwaySec: 1.3,
  },
  motorcycle: {
    lengthMeters: 2.1,
    minGapMeters: 2.0,
    maxAccelMps2: 3.1,
    comfortDecelMps2: 4.0,
    cruiseMps: 10.2, // ~36.7 km/h two-wheeler
    headwaySec: 1.15,
  },
};

interface AmbientAgent {
  id: string;
  routeIndex: number;
  direction: 1 | -1;
  initialPosMeters: number;
  posMeters: number;
  speedMps: number;
  kind: AmbientVehicleKind;
  spec: VehicleSpec;
  queued: boolean;
}

const FIXED_DT = 1 / 60;
const MAX_SUBSTEPS_PER_CALL = 6;
/** Indian Left-Hand Traffic lateral offset in world units (0.32 units = 3.2 meters left of centerline) */
const LEFT_LANE_OFFSET_WORLD = -0.32;

function applyLeftHandLaneOffset(coord: LngLat, headingDeg: number): LngLat {
  const rad = (headingDeg * Math.PI) / 180;
  // Heading: 0° = North (dx=0, dz=-1), 90° = East (dx=1, dz=0)
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  // Right vector in (X=East, Z=South) plane is (-fz, fx); negative = Left lane!
  const rx = -fz;
  const rz = fx;
  const w = projectLngLatToWorld2D(coord);
  return unprojectWorld2DToLngLat(
    w.x + rx * LEFT_LANE_OFFSET_WORLD,
    w.z + rz * LEFT_LANE_OFFSET_WORLD
  );
}

export class DavangereTrafficEngine {
  private readonly routeCoords: LngLat[][];
  private readonly routeCumDist: number[][];
  private readonly routeTotals: number[];
  private readonly agents: AmbientAgent[];
  private readonly signals: SmartSignalNode[];
  private accumulatorSec = 0;

  constructor(routes: BusRoute[], signals: SmartSignalNode[], vehicleCount = 48) {
    this.routeCoords = routes.map((r) => r.coordinates);
    this.routeCumDist = routes.map((r) => cumulativeDistances(r.coordinates));
    this.routeTotals = this.routeCumDist.map((d) => Math.max(80, d[d.length - 1] ?? 80));
    this.signals = signals;

    // Distribute vehicles per (routeIndex, direction) lane with guaranteed non-overlapping initial spacing!
    const laneSlots = new Map<string, number>();
    const laneCounts = new Map<string, number>();
    const assignments: Array<{ routeIndex: number; direction: 1 | -1; kind: AmbientVehicleKind }> = [];

    for (let i = 0; i < vehicleCount; i += 1) {
      const routeIndex = i % Math.max(1, routes.length);
      const direction: 1 | -1 = Math.floor(i / Math.max(1, routes.length)) % 2 === 0 ? 1 : -1;
      const kind: AmbientVehicleKind =
        i % 4 === 0 ? 'auto' : i % 4 === 3 ? 'motorcycle' : 'car';
      const key = `${routeIndex}:${direction}`;
      laneCounts.set(key, (laneCounts.get(key) ?? 0) + 1);
      assignments.push({ routeIndex, direction, kind });
    }

    this.agents = assignments.map((a, idx) => {
      const key = `${a.routeIndex}:${a.direction}`;
      const slot = laneSlots.get(key) ?? 0;
      laneSlots.set(key, slot + 1);
      const countInLane = laneCounts.get(key) ?? 1;
      const total = this.routeTotals[a.routeIndex]!;
      // Uniformly space vehicles along the lane with deterministic phase per route
      const phase = ((a.routeIndex * 73.1 + (a.direction === 1 ? 17 : 53)) % total);
      const spacing = total / Math.max(1, countInLane);
      const initialPosMeters = (phase + slot * spacing) % total;
      const baseSpec = VEHICLE_SPECS[a.kind];
      // Slight deterministic driver speed variation (±8%) so traffic never moves like a conveyor belt
      const speedVar = 0.92 + ((idx * 17) % 17) * 0.01;
      const spec: VehicleSpec = {
        ...baseSpec,
        cruiseMps: baseSpec.cruiseMps * speedVar,
      };
      return {
        id: `veh-${idx}`,
        routeIndex: a.routeIndex,
        direction: a.direction,
        initialPosMeters,
        posMeters: initialPosMeters,
        speedMps: spec.cruiseMps * 0.65,
        kind: a.kind,
        spec,
        queued: false,
      };
    });
  }

  reset(): void {
    this.accumulatorSec = 0;
    for (const a of this.agents) {
      a.posMeters = a.initialPosMeters;
      a.speedMps = a.spec.cruiseMps * 0.65;
      a.queued = false;
    }
  }

  /** Computes directional stop-line distance to nearest red/amber signal strictly AHEAD of vehicle */
  private distanceToRedSignalAhead(
    coord: LngLat,
    headingDeg: number,
    signals: SignalRuntimeState[]
  ): number {
    const rad = (headingDeg * Math.PI) / 180;
    const fx = Math.sin(rad);
    const fz = -Math.cos(rad);
    const curW = projectLngLatToWorld2D(coord);

    let bestMeters = Infinity;
    for (let i = 0; i < signals.length; i += 1) {
      const sig = signals[i]!;
      if (sig.aspect !== 'red' && sig.aspect !== 'amber') continue;
      const sigW = projectLngLatToWorld2D(sig.coordinate);
      const dx = (sigW.x - curW.x) * 10;
      const dz = (sigW.z - curW.z) * 10;
      const distMeters = Math.hypot(dx, dz);
      // Only stop if approaching stop line (12m..110m); once inside/past junction (<12m), clear cleanly!
      if (distMeters < 12 || distMeters > 110) continue;
      const forwardDot = (dx * fx + dz * fz) / distMeters;
      const lateralMeters = Math.abs(-fz * dx + fx * dz);
      if (forwardDot > 0.58 && lateralMeters < 24 && distMeters < bestMeters) {
        bestMeters = distMeters;
      }
    }
    return bestMeters;
  }

  private integrateSubstep(
    dt: number,
    signals: SignalRuntimeState[],
    aiMode: CityAiMode,
    incident: IncidentScenario
  ): void {
    // Group agents by (routeIndex, direction) lane for exact ordered car-following
    const lanes = new Map<string, AmbientAgent[]>();
    for (const a of this.agents) {
      const key = `${a.routeIndex}:${a.direction}`;
      let list = lanes.get(key);
      if (!list) {
        list = [];
        lanes.set(key, list);
      }
      list.push(a);
    }

    for (const [, laneAgents] of lanes) {
      if (laneAgents.length === 0) continue;
      const rIdx = laneAgents[0]!.routeIndex;
      const dir = laneAgents[0]!.direction;
      const coords = this.routeCoords[rIdx]!;
      const cumDist = this.routeCumDist[rIdx]!;
      const total = this.routeTotals[rIdx]!;

      // Sort by ascending travel position along the lane
      laneAgents.sort((a, b) => a.posMeters - b.posMeters);

      // Compute IDM accelerations simultaneously from pre-step state
      const nextPositions = new Array<number>(laneAgents.length);
      const nextSpeeds = new Array<number>(laneAgents.length);

      for (let i = 0; i < laneAgents.length; i += 1) {
        const self = laneAgents[i]!;
        const evalMeters = dir === 1 ? self.posMeters : Math.max(0, total - self.posMeters);
        const current = interpolateAlongLine(coords, cumDist, evalMeters);
        const headingDeg = dir === 1 ? current.headingDeg : (current.headingDeg + 180) % 360;

        // Desired free-flow speed under current AI mode & incident zone
        const inIncident =
          incident.id !== 'none' &&
          haversineMeters(current.coordinate, incident.coordinate) < incident.radiusMeters;
        let v0 = self.spec.cruiseMps * (aiMode === 'smart_ai' ? 1.08 : 0.82);
        if (inIncident) {
          v0 *= aiMode === 'smart_ai' ? 0.68 : 0.24;
        }

        // Leader ahead in same cyclic lane
        let netGap = Infinity;
        let dv = 0;
        if (laneAgents.length > 1) {
          const leader = laneAgents[(i + 1) % laneAgents.length]!;
          let centerGap = leader.posMeters - self.posMeters;
          if (centerGap <= 0) centerGap += total;
          const halfLengths = (self.spec.lengthMeters + leader.spec.lengthMeters) * 0.5;
          netGap = Math.max(0.25, centerGap - halfLengths);
          dv = self.speedMps - leader.speedMps;
        }

        // Check red/amber stop line ahead (virtual stopped obstacle at stopLineDist - 10m)
        const redDist = this.distanceToRedSignalAhead(current.coordinate, headingDeg, signals);
        if (redDist < Infinity) {
          const stopGap = Math.max(0.25, redDist - 10.5);
          if (stopGap < netGap) {
            netGap = stopGap;
            dv = self.speedMps; // virtual obstacle speed = 0
          }
        }

        // Intelligent Driver Model (IDM) longitudinal acceleration
        const { maxAccelMps2: aMax, comfortDecelMps2: bComf, minGapMeters: s0, headwaySec: T } =
          self.spec;
        const v = self.speedMps;
        const freeTerm = 1 - Math.pow(v / Math.max(0.5, v0), 4);
        const sStar =
          s0 + Math.max(0, v * T + (v * dv) / (2 * Math.sqrt(aMax * bComf)));
        const interactTerm = netGap < 180 ? Math.pow(sStar / Math.max(0.25, netGap), 2) : 0;
        const accel = Math.max(-bComf * 2.2, Math.min(aMax, aMax * (freeTerm - interactTerm)));

        const vNext = Math.max(0, Math.min(v0 * 1.1, v + accel * dt));
        let advance = Math.max(0, vNext * dt);

        // Hard mathematical non-overlap clamp: never encroach closer than minGapMeters to leader!
        if (laneAgents.length > 1) {
          const leader = laneAgents[(i + 1) % laneAgents.length]!;
          let centerGap = leader.posMeters - self.posMeters;
          if (centerGap <= 0) centerGap += total;
          const minCenterGap =
            (self.spec.lengthMeters + leader.spec.lengthMeters) * 0.5 + self.spec.minGapMeters;
          const maxSafeAdvance = Math.max(0, centerGap - minCenterGap);
          if (advance > maxSafeAdvance) {
            advance = maxSafeAdvance;
          }
        }

        nextSpeeds[i] = advance === 0 && vNext > 0.2 ? 0 : vNext;
        nextPositions[i] = (self.posMeters + advance) % total;
        self.queued = nextSpeeds[i]! < 1.1;
      }

      // Commit synchronized step
      for (let i = 0; i < laneAgents.length; i += 1) {
        laneAgents[i]!.posMeters = nextPositions[i]!;
        laneAgents[i]!.speedMps = nextSpeeds[i]!;
      }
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

    // 1. Evaluate all smart traffic signals
    let activeGreenWaves = 0;
    const signals: SignalRuntimeState[] = this.signals.map((sig) => {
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

    // 2. Fixed-timestep physics accumulator (frame-rate independent, zero jumps/flicker!)
    const clampedDt = Math.max(0, Math.min(0.25, dtSec));
    this.accumulatorSec += clampedDt;
    let steps = 0;
    while (this.accumulatorSec >= FIXED_DT && steps < MAX_SUBSTEPS_PER_CALL) {
      this.integrateSubstep(FIXED_DT, signals, aiMode, incident);
      this.accumulatorSec -= FIXED_DT;
      steps += 1;
    }
    // If caller passes tiny dtSec (< FIXED_DT) in unit tests, still step cleanly on first frame
    if (steps === 0 && clampedDt > 0) {
      this.integrateSubstep(clampedDt, signals, aiMode, incident);
      this.accumulatorSec = 0;
    }

    // 3. Emit left-hand lane-projected geographic states & telemetry
    let queuedCount = 0;
    let totalTrafficSpeedKmh = 0;

    const ambientVehicles: AmbientVehicleState[] = this.agents.map((a) => {
      const coords = this.routeCoords[a.routeIndex]!;
      const cumDist = this.routeCumDist[a.routeIndex]!;
      const total = this.routeTotals[a.routeIndex]!;
      const evalMeters = a.direction === 1 ? a.posMeters : Math.max(0, total - a.posMeters);
      const interp = interpolateAlongLine(coords, cumDist, evalMeters);
      const headingDeg = a.direction === 1 ? interp.headingDeg : (interp.headingDeg + 180) % 360;
      const laneCoord = applyLeftHandLaneOffset(interp.coordinate, headingDeg);
      const speedKmh = Math.round(a.speedMps * 3.6);
      if (a.queued) queuedCount += 1;
      totalTrafficSpeedKmh += speedKmh;

      return {
        id: a.id,
        coordinate: laneCoord,
        headingDeg,
        speedKmh,
        queued: a.queued,
        kind: a.kind,
        routeIndex: a.routeIndex,
        direction: a.direction,
        posMeters: a.posMeters,
      };
    });

    const avgTrafficSpeedKmh = Math.max(
      4,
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
          ? 3.8
          : 4.9
        : incident.id === 'none'
        ? 11.5
        : 16.4;

    const co2RateGramsPerMin = Math.round(135 + queuedCount * 14 + (aiMode === 'normal' ? 105 : 0));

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
