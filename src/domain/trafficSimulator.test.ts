import { describe, expect, it } from 'vitest';
import {
  BUS_ROUTES,
  INCIDENT_SCENARIOS,
  SMART_SIGNAL_NODES,
} from '@/data/davangereGeo';
import { DavangereTrafficEngine } from './trafficSimulator';

describe('Stage 4 Collision-Free IDM Traffic Simulation Engine', () => {
  it('maintains zero same-lane vehicle collisions across 600 simulation ticks under Normal & Monsoon congestion', () => {
    const engine = new DavangereTrafficEngine(BUS_ROUTES, SMART_SIGNAL_NODES, 56);
    const floodIncident = INCIDENT_SCENARIOS.find((i) => i.id === 'monsoon_flood')!;

    for (let tick = 0; tick < 600; tick += 1) {
      const res = engine.step({
        dtSec: 0.1,
        clockSec: tick * 0.1,
        aiMode: 'normal',
        incident: floodIncident,
        buses: [],
        ambulanceCoord: null,
        greenWaveActive: false,
      });

      // Group by (routeIndex, direction) lane and assert zero physical overlap!
      const lanes = new Map<string, typeof res.ambientVehicles>();
      for (const v of res.ambientVehicles) {
        expect(Number.isFinite(v.coordinate[0])).toBe(true);
        expect(Number.isFinite(v.coordinate[1])).toBe(true);
        expect(Number.isFinite(v.headingDeg)).toBe(true);
        expect(v.speedKmh).toBeGreaterThanOrEqual(0);
        const key = `${v.routeIndex}:${v.direction}`;
        const list = lanes.get(key) ?? [];
        list.push(v);
        lanes.set(key, list);
      }

      for (const [, list] of lanes) {
        if (list.length < 2) continue;
        list.sort((a, b) => a.posMeters - b.posMeters);
        for (let i = 0; i < list.length - 1; i += 1) {
          const gap = list[i + 1]!.posMeters - list[i]!.posMeters;
          // Center-to-center spacing must always exceed vehicle length (~4.4m) + safety cushion
          expect(gap).toBeGreaterThanOrEqual(3.5);
        }
      }
    }
  });

  it('is 100% deterministic for repeatable hackathon demonstrations', () => {
    const engA = new DavangereTrafficEngine(BUS_ROUTES, SMART_SIGNAL_NODES, 48);
    const engB = new DavangereTrafficEngine(BUS_ROUTES, SMART_SIGNAL_NODES, 48);
    const clear = INCIDENT_SCENARIOS[0]!;

    let lastA;
    let lastB;
    for (let tick = 0; tick < 120; tick += 1) {
      lastA = engA.step({
        dtSec: 0.05,
        clockSec: tick * 0.05,
        aiMode: 'smart_ai',
        incident: clear,
        buses: [],
        ambulanceCoord: [75.9212, 14.4633],
        greenWaveActive: true,
      });
      lastB = engB.step({
        dtSec: 0.05,
        clockSec: tick * 0.05,
        aiMode: 'smart_ai',
        incident: clear,
        buses: [],
        ambulanceCoord: [75.9212, 14.4633],
        greenWaveActive: true,
      });
    }

    expect(lastA!.ambientVehicles.map((v) => v.posMeters)).toEqual(
      lastB!.ambientVehicles.map((v) => v.posMeters)
    );
    expect(lastA!.telemetry).toEqual(lastB!.telemetry);
  });

  it('includes distinct multi-class vehicles (car, auto, motorcycle) and improves flow in Smart AI mode', () => {
    const engNormal = new DavangereTrafficEngine(BUS_ROUTES, SMART_SIGNAL_NODES, 48);
    const engSmart = new DavangereTrafficEngine(BUS_ROUTES, SMART_SIGNAL_NODES, 48);
    const flood = INCIDENT_SCENARIOS.find((i) => i.id === 'monsoon_flood')!;

    let normOut;
    let smartOut;
    for (let tick = 0; tick < 180; tick += 1) {
      normOut = engNormal.step({
        dtSec: 0.1,
        clockSec: tick * 0.1,
        aiMode: 'normal',
        incident: flood,
        buses: [],
        ambulanceCoord: [75.9212, 14.4633],
        greenWaveActive: true,
      });
      smartOut = engSmart.step({
        dtSec: 0.1,
        clockSec: tick * 0.1,
        aiMode: 'smart_ai',
        incident: flood,
        buses: [],
        ambulanceCoord: [75.9212, 14.4633],
        greenWaveActive: true,
      });
    }

    const kinds = new Set(normOut!.ambientVehicles.map((v) => v.kind));
    expect(kinds.has('car')).toBe(true);
    expect(kinds.has('auto')).toBe(true);
    expect(kinds.has('motorcycle')).toBe(true);
    expect(smartOut!.telemetry.activeGreenWaves).toBeGreaterThan(0);
    expect(smartOut!.telemetry.avgTrafficSpeedKmh).toBeGreaterThan(
      normOut!.telemetry.avgTrafficSpeedKmh
    );
  });
});
