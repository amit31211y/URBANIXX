/**
 * Waste Collection Vehicle Position Providers:
 * - Mode A: NullLiveWasteProvider (honestly returns UNAVAILABLE until authorised DSCL/DCC ICCC credentials exist)
 * - Mode B: DemoWasteSimulationProvider (clearly labelled DEMO DATA simulating door-to-door tippers & secondary compactors)
 *
 * Pure TypeScript — no UI or DB dependencies.
 */

import { cumulativeDistances, interpolateAlongLine } from './busProvider';
import { isGpsTimestampStale } from './wasteEtaEngine';
import type {
  CollectionVerificationState,
  WasteOperationalStatus,
  WasteOpsOverrideState,
  WasteVehicleSeed,
  WasteVehicleState,
  WasteWardStreet,
} from './wasteTypes';

export interface WastePositionProvider {
  readonly providerName: string;
  readonly isAuthorisedLive: boolean;
  readonly statusLabel: 'UNAVAILABLE' | 'DEMO_SIMULATED';
  getVehicles(
    simulationSeconds: number,
    nowEpochMs: number,
    overrides?: WasteOpsOverrideState,
    simulateStaleGps?: boolean
  ): WasteVehicleState[];
}

export class NullLiveWasteProvider implements WastePositionProvider {
  readonly providerName = 'DSCL / DCC One City One App ICCC SWM Feed (Not Authorised Publicly)';
  readonly isAuthorisedLive = false;
  readonly statusLabel = 'UNAVAILABLE' as const;

  getVehicles(): WasteVehicleState[] {
    return [];
  }
}

export class DemoWasteSimulationProvider implements WastePositionProvider {
  readonly providerName = 'Davangere Municipal SWM Demo Simulation (DEMO DATA)';
  readonly isAuthorisedLive = false;
  readonly statusLabel = 'DEMO_SIMULATED' as const;

  private readonly seeds: WasteVehicleSeed[];
  private readonly streetsByVehicle: Map<string, WasteWardStreet[]>;

  constructor(seeds: WasteVehicleSeed[], streets: WasteWardStreet[]) {
    this.seeds = seeds;
    this.streetsByVehicle = new Map();
    for (const st of streets) {
      const list = this.streetsByVehicle.get(st.assignedVehicleId) ?? [];
      list.push(st);
      this.streetsByVehicle.set(st.assignedVehicleId, list);
    }
  }

  getVehicles(
    simulationSeconds: number,
    nowEpochMs: number,
    overrides?: WasteOpsOverrideState,
    simulateStaleGps = false
  ): WasteVehicleState[] {
    return this.seeds.map((seed): WasteVehicleState => {
      const cumDist = cumulativeDistances(seed.routeCoordinates);
      const totalMeters = Math.max(1, cumDist[cumDist.length - 1] ?? 1);
      const overrideStatus = overrides?.vehicleBreakdowns?.[seed.vehicleId];
      const opStatus: WasteOperationalStatus = overrideStatus ?? seed.operationalStatus;

      const effSpeedKmh =
        opStatus === 'breakdown'
          ? 0
          : opStatus === 'delayed'
          ? Math.max(9, seed.cruiseSpeedKmh * 0.65)
          : seed.cruiseSpeedKmh;

      const mps = (effSpeedKmh * 1000) / 3600;
      const cycleSec = Math.max(60, totalMeters / Math.max(1.5, mps));

      // Smooth ping-pong along assigned ward sweep
      const rawRatio =
        opStatus === 'breakdown'
          ? seed.initialProgressRatio
          : (seed.initialProgressRatio + Math.max(0, simulationSeconds) / cycleSec) % 1.0;

      const progressRatio = Math.max(0.02, Math.min(0.98, rawRatio));
      const { coordinate, headingDeg } = interpolateAlongLine(
        seed.routeCoordinates,
        cumDist,
        progressRatio * totalMeters
      );

      // Fresh GPS (~4-14s ago) unless simulating a STALE GPS failure (> 180s old)
      const gpsLagSec = simulateStaleGps ? 215 : 5 + (seed.vehicleId.charCodeAt(seed.vehicleId.length - 1) % 10);
      const lastGpsIso = new Date(nowEpochMs - gpsLagSec * 1000).toISOString();
      const freshness = isGpsTimestampStale(lastGpsIso, nowEpochMs);

      const assignedStreets = this.streetsByVehicle.get(seed.vehicleId) ?? [];
      const stopEvents = assignedStreets.map((st) => {
        const hhConf = overrides?.householdConfirmations?.[st.id];
        const wkConf = overrides?.workerConfirmations?.[st.id];
        let status: CollectionVerificationState = 'unverified';
        let updatedIso: string | null = null;

        if (hhConf) {
          status = 'household_confirmed';
          updatedIso = hhConf.confirmedIso;
        } else if (wkConf) {
          status = 'worker_confirmed';
          updatedIso = wkConf.confirmedIso;
        } else if (Math.abs(progressRatio - st.routeProgressMark) <= 0.035) {
          status = 'stopped_at_street';
          updatedIso = lastGpsIso;
        } else if (progressRatio > st.routeProgressMark + 0.035) {
          // STRICT RULE: Passing nearby NEVER marks collected — only 'passed_locality'!
          status = 'passed_locality';
          updatedIso = lastGpsIso;
        }
        return {
          streetId: st.id,
          streetName: st.streetName,
          status,
          updatedIso,
        };
      });

      const primaryVerification: CollectionVerificationState =
        stopEvents.find((e) => e.status === 'household_confirmed')?.status ??
        stopEvents.find((e) => e.status === 'worker_confirmed')?.status ??
        stopEvents.find((e) => e.status === 'stopped_at_street')?.status ??
        stopEvents.find((e) => e.status === 'passed_locality')?.status ??
        'unverified';

      return {
        vehicleId: seed.vehicleId,
        regNumber: seed.regNumber,
        role: seed.role,
        serviceLabel: seed.serviceLabel,
        wardNumbers: seed.wardNumbers,
        localityCoverage: seed.localityCoverage,
        routeId: seed.routeId,
        routeName: seed.routeName,
        destinationFacility: seed.destinationFacility,
        coordinate,
        headingDeg,
        speedKmh: Math.round(effSpeedKmh),
        direction: 'outbound',
        progressRatio,
        routeCoordinates: seed.routeCoordinates,
        operationalStatus: opStatus,
        verificationState: primaryVerification,
        lastGpsIso,
        gpsAgeSeconds: freshness.ageSeconds,
        isStaleGps: freshness.isStale,
        routeDeviationMeters: opStatus === 'delayed' ? 110 : 0,
        observedStopDurationMin: primaryVerification === 'stopped_at_street' ? 4 : 2,
        historicalReliabilityPct: seed.historicalReliabilityPct,
        stopEvents,
        statusLabel: freshness.isStale ? 'STALE' : 'DEMO_SIMULATED',
        isDemo: true,
      };
    });
  }
}
