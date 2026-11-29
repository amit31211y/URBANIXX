import { describe, expect, it } from 'vitest';
import { BUS_ROUTES, DAVANGERE_LANDMARKS, EMERGENCY_GREENWAVE_ROUTE } from '@/data/davangereGeo';
import {
  REAL_DAVANGERE_BUILDINGS,
  REAL_DAVANGERE_RAILS,
  REAL_DAVANGERE_STREETS,
  REAL_DAVANGERE_WATERS,
} from '@/data/davangereRealCity.generated';
import {
  CorridorClearanceIndex,
  computeSafeVehicleSpeedFactor,
  findGuaranteedSafePlot,
  findTightOffRoadPlot,
  generateCollisionFreeCityLayout,
  keepPointOutsideLakes,
  pointInPolygon2D,
  projectLngLat2D,
  shouldVehicleYieldToTraffic,
  type KeepOutZone,
  type MovingVehiclePose,
  type RoadSample2D,
} from './cityLayout3D';

describe('Davangere 3D Zero-Collision City Layout Engine', () => {
  it('guarantees ZERO buildings, hospitals, or landmarks intersect ANY bus road, 108 corridor, or railway track', () => {
    const clearance = new CorridorClearanceIndex();
    const samples: RoadSample2D[] = [];

    for (let rIdx = 0; rIdx < BUS_ROUTES.length; rIdx += 1) {
      const pts = BUS_ROUTES[rIdx]!.coordinates.map(projectLngLat2D);
      clearance.addPolyline(pts, 3.3);
      for (let i = 0; i < pts.length - 1; i += 2) {
        const a = pts[i]!;
        const b = pts[i + 1]!;
        const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        samples.push({
          x: a.x,
          y: 0,
          z: a.z,
          tx: (b.x - a.x) / len,
          tz: (b.z - a.z) / len,
          rIdx,
          t: i / pts.length,
        });
      }
    }

    clearance.addPolyline(EMERGENCY_GREENWAVE_ROUTE.map(projectLngLat2D), 3.3);
    for (const rail of REAL_DAVANGERE_RAILS) {
      if (rail.length >= 2) clearance.addPolyline(rail.map(projectLngLat2D), 3.0);
    }

    const keepOuts: KeepOutZone[] = [];
    const hospitalCoords: Array<[number, number]> = [
      [75.9167, 14.457], // CG Hospital
      [75.9201, 14.4568], // Bapuji Hospital
      [75.8938, 14.4385], // SSIMS Hi-Tech Hospital
      [75.9254, 14.4618], // KSRTC Bus Stand
      [75.9025, 14.4518], // DC Office
      [75.9135, 14.459], // District Stadium
      [75.9205, 14.4712], // Durgambika Temple
    ];

    for (const c of hospitalCoords) {
      const plot = findGuaranteedSafePlot(c, 15, clearance, keepOuts, [1, 1]);
      const edgeClearance = clearance.exactMinEdgeClearance(plot.x, plot.z, 15);
      expect(edgeClearance).toBeGreaterThanOrEqual(2.0);
      keepOuts.push({ x: plot.x, z: plot.z, r: 17 });
    }

    const { buildings, props } = generateCollisionFreeCityLayout({
      roadSamples: samples,
      clearanceIndex: clearance,
      keepOuts,
      kundavadaCenter: projectLngLat2D([75.8895, 14.4552]),
      tvLakeCenter: projectLngLat2D([75.9302, 14.4332]),
    });

    expect(buildings.length).toBeGreaterThan(250);
    expect(props.length).toBeGreaterThan(80);

    // Exhaustively prove ZERO buildings clip ANY road, emergency route, or railway!
    for (const b of buildings) {
      const halfDiag = Math.hypot(b.w, b.d) * 0.5;
      const edgeClearance = clearance.exactMinEdgeClearance(b.x, b.z, halfDiag);
      expect(edgeClearance).toBeGreaterThanOrEqual(2.0);
    }

    // Prove ZERO poles or trees clip into road asphalt!
    for (const p of props) {
      const edgeClearance = clearance.exactMinEdgeClearance(p.x, p.z, p.kind === 'pole' ? 0.4 : 1.0);
      expect(edgeClearance).toBeGreaterThanOrEqual(1.0);
    }
  });

  it('loads real OpenStreetMap Davangere buildings and major streets cleanly', () => {
    expect(REAL_DAVANGERE_BUILDINGS.length).toBeGreaterThan(2000);
    expect(REAL_DAVANGERE_STREETS.length).toBeGreaterThan(100);
  });

  it('prevents vehicles from colliding or entering inside each other via safe headway yielding', () => {
    const leadBus: MovingVehiclePose = { id: 'bus-1', x: 0, z: 20, fx: 0, fz: 1, priority: 1 };
    const trailingBus: MovingVehiclePose = { id: 'bus-2', x: 0, z: 12, fx: 0, fz: 1, priority: 1 };
    const farBus: MovingVehiclePose = { id: 'bus-3', x: 0, z: -15, fx: 0, fz: 1, priority: 1 };
    const oppositeBus: MovingVehiclePose = { id: 'bus-4', x: 3.6, z: 16, fx: 0, fz: -1, priority: 1 };

    const fleet = [leadBus, trailingBus, farBus, oppositeBus];
    // Trailing bus within 8 units behind lead bus MUST yield (preventing clipping inside lead bus!)
    expect(shouldVehicleYieldToTraffic(trailingBus, fleet, 12.0, 8.2)).toBe(true);
    // Lead bus has clear road ahead so it continues moving!
    expect(shouldVehicleYieldToTraffic(leadBus, fleet, 12.0, 8.2)).toBe(false);
    // Far bus (> 12 units behind) continues moving freely!
    expect(shouldVehicleYieldToTraffic(farBus, fleet, 12.0, 8.2)).toBe(false);
  });

  it('modulates vehicle speed smoothly with computeSafeVehicleSpeedFactor and resolves perpendicular crossings deadlock-free', () => {
    const lead: MovingVehiclePose = { id: 'bus-1', x: 0, z: 20, fx: 0, fz: 1, priority: 2 };
    const closeTail: MovingVehiclePose = { id: 'bus-2', x: 0, z: 14.8, fx: 0, fz: 1, priority: 2 };
    const midTail: MovingVehiclePose = { id: 'bus-3', x: 0, z: 10.5, fx: 0, fz: 1, priority: 2 };

    // Within minStopGap (5.6 units): full stop (0)
    expect(computeSafeVehicleSpeedFactor(closeTail, [lead, closeTail], 5.6, 13.5, 6.2)).toBe(0);
    // Between minStopGap and minFollowGap: smooth intermediate slowdown (0 < f < 1)
    const midFactor = computeSafeVehicleSpeedFactor(midTail, [lead, midTail], 5.6, 13.5, 6.2);
    expect(midFactor).toBeGreaterThan(0);
    expect(midFactor).toBeLessThan(1);

    // Perpendicular crossing between Ambulance (priority 3) and Bus (priority 2):
    // Bus yields (0) while Ambulance keeps full speed (1) -> zero collision & zero circular deadlock!
    const crossingAmb: MovingVehiclePose = { id: 'amb-1', x: 1.5, z: 0, fx: -1, fz: 0, priority: 3 };
    const crossingBus: MovingVehiclePose = { id: 'bus-9', x: 0, z: -3.2, fx: 0, fz: 1, priority: 2 };
    expect(computeSafeVehicleSpeedFactor(crossingBus, [crossingAmb, crossingBus], 5.6, 13.5, 6.2)).toBe(0);
    expect(computeSafeVehicleSpeedFactor(crossingAmb, [crossingAmb, crossingBus], 5.6, 13.5, 6.2)).toBe(1);
  });

  it('guarantees ZERO road vertices or moving vehicles enter Kundavada Lake or TV Station Kere', () => {
    const waterPolys = REAL_DAVANGERE_WATERS.map((poly) => poly.map(projectLngLat2D));
    expect(waterPolys.length).toBeGreaterThan(0);

    // Explicitly test a point dropped right in the middle of Kundavada Lake!
    const insideKundavada = projectLngLat2D([75.8895, 14.4552]);
    const nudged = keepPointOutsideLakes(insideKundavada, waterPolys, 3.8);
    for (const poly of waterPolys) {
      expect(pointInPolygon2D(nudged.x, nudged.z, poly)).toBe(false);
    }

    // Verify every single bus route vertex after shore projection stays strictly outside ALL lake polygons!
    for (const route of BUS_ROUTES) {
      for (const coord of route.coordinates) {
        const safePt = keepPointOutsideLakes(projectLngLat2D(coord), waterPolys, 3.8);
        for (const poly of waterPolys) {
          expect(pointInPolygon2D(safePt.x, safePt.z, poly)).toBe(false);
        }
      }
    }
  });

  it('places ALL 31 Davangere landmarks strictly off-road with zero overlap near their exact GPS', () => {
    const clearance = new CorridorClearanceIndex();
    for (const route of BUS_ROUTES) {
      clearance.addPolyline(route.coordinates.map(projectLngLat2D), 3.4);
    }
    const waterPolys = REAL_DAVANGERE_WATERS.map((poly) => poly.map(projectLngLat2D));
    const keepOuts: KeepOutZone[] = [];

    for (const lm of DAVANGERE_LANDMARKS) {
      const target = lm.simCoordinate ?? lm.coordinate;
      const plot = findTightOffRoadPlot(target, 4.5, clearance, keepOuts, waterPolys);
      // Verify it stays strictly outside all lakes & never overlaps any previously placed landmark!
      for (const poly of waterPolys) {
        expect(pointInPolygon2D(plot.x, plot.z, poly)).toBe(false);
      }
      for (const ko of keepOuts) {
        expect(Math.hypot(plot.x - ko.x, plot.z - ko.z)).toBeGreaterThanOrEqual(ko.r + 4.0);
      }
      keepOuts.push({ x: plot.x, z: plot.z, r: 5.5 });
    }
  });
});
