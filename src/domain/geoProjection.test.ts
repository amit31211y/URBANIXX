import { describe, expect, it } from 'vitest';
import {
  BUS_STOP_PASSPORTS,
  CORRIDOR_NODES,
  DAVANGERE_LANDMARKS,
  EMERGENCY_CONTACTS,
  ILLUSTRATIVE_LANDMARKS,
  getLandmarkGeoAccuracy,
} from '@/data/davangereGeo';
import {
  DAVANGERE_URBAN_BOUNDS,
  WORLD_METERS_PER_UNIT,
  WORLD_ORIGIN,
  geodesicDistanceMeters,
  getWebMercatorTileGridWorldBounds,
  isWithinDavangereUrbanBounds,
  lngLatToTileXY,
  projectLngLatToWorld2D,
  unprojectWorld2DToLngLat,
} from './geoProjection';

describe('Stage 2 Geospatial Projection & Coordinate Integrity', () => {
  it('round-trips WGS84 <-> Local EPSG:3857 Ground-Metric Frame with sub-centimeter accuracy', () => {
    const samples: Array<[number, number]> = [
      WORLD_ORIGIN,
      [75.91957, 14.46798], // Davangere Railway Station
      [75.91993, 14.46961], // Davangere Clock Tower
      [75.89403, 14.44950], // Glass House
      [75.94159, 14.43200], // SSIMS Hospital
      [75.88883, 14.47596], // DC Office Karur
    ];

    for (const coord of samples) {
      const world = projectLngLatToWorld2D(coord);
      const back = unprojectWorld2DToLngLat(world.x, world.z);
      const errMeters = geodesicDistanceMeters(coord, back);
      expect(errMeters).toBeLessThan(0.01); // < 1 cm
    }
  });

  it('maintains conformal metric isotropy (1 unit = 10.0m in both E-W and N-S directions)', () => {
    const eastCoord = unprojectWorld2DToLngLat(100, 0); // +100 units = 1000m East
    const northCoord = unprojectWorld2DToLngLat(0, -100); // -100 Z = 1000m North

    const eastDist = geodesicDistanceMeters(WORLD_ORIGIN, eastCoord);
    const northDist = geodesicDistanceMeters(WORLD_ORIGIN, northCoord);

    expect(Math.abs(eastDist - 100 * WORLD_METERS_PER_UNIT)).toBeLessThan(5);
    expect(Math.abs(northDist - 100 * WORLD_METERS_PER_UNIT)).toBeLessThan(5);
    // East-West vs North-South ratio must be conformal (~1.000)
    expect(Math.abs(eastDist / northDist - 1)).toBeLessThan(0.005);
  });

  it('aligns adjacent Web Mercator satellite tile grids seamlessly with zero seam gaps', () => {
    const { tx, ty } = lngLatToTileXY(WORLD_ORIGIN, 17);
    const tileA = getWebMercatorTileGridWorldBounds(17, tx, tx, ty, ty);
    const tileEast = getWebMercatorTileGridWorldBounds(17, tx + 1, tx + 1, ty, ty);
    const tileSouth = getWebMercatorTileGridWorldBounds(17, tx, tx, ty + 1, ty + 1);

    // Adjacent east edge must meet west edge within floating-point epsilon
    expect(Math.abs(tileA.centerX + tileA.width / 2 - (tileEast.centerX - tileEast.width / 2))).toBeLessThan(1e-6);
    expect(Math.abs(tileA.centerZ + tileA.depth / 2 - (tileSouth.centerZ - tileSouth.depth / 2))).toBeLessThan(1e-6);
    // Web Mercator tiles are square in ground-metric tangent space
    expect(Math.abs(tileA.width - tileA.depth)).toBeLessThan(1e-6);
  });

  it('eliminates cross-dataset coordinate contradictions for core Davangere landmarks, stops, and hospitals', () => {
    const pairs: Array<{ label: string; a: [number, number]; b: [number, number]; maxMeters: number }> = [
      {
        label: 'Railway Station: Landmark vs Bus Stop',
        a: DAVANGERE_LANDMARKS.find((l) => l.id === 'fly-railway')!.coordinate,
        b: BUS_STOP_PASSPORTS.find((s) => s.id === 'stop-railway')!.coordinate,
        maxMeters: 50,
      },
      {
        label: 'Railway Station: Landmark vs Illustrative Footprint',
        a: DAVANGERE_LANDMARKS.find((l) => l.id === 'fly-railway')!.coordinate,
        b: ILLUSTRATIVE_LANDMARKS.find((l) => l.id === 'lm-railway')!.center,
        maxMeters: 50,
      },
      {
        label: 'Clock Tower: Landmark vs Bus Stop',
        a: DAVANGERE_LANDMARKS.find((l) => l.id === 'fly-clocktower')!.coordinate,
        b: BUS_STOP_PASSPORTS.find((s) => s.id === 'stop-clocktower')!.coordinate,
        maxMeters: 50,
      },
      {
        label: 'Clock Tower: Landmark vs Illustrative Footprint',
        a: DAVANGERE_LANDMARKS.find((l) => l.id === 'fly-clocktower')!.coordinate,
        b: ILLUSTRATIVE_LANDMARKS.find((l) => l.id === 'lm-clocktower')!.center,
        maxMeters: 50,
      },
      {
        label: 'SSIMS Hospital: Landmark vs Emergency Contact',
        a: DAVANGERE_LANDMARKS.find((l) => l.id === 'fly-ssims')!.coordinate,
        b: EMERGENCY_CONTACTS.find((e) => e.id === 'em-ssims')!.coordinate,
        maxMeters: 50,
      },
      {
        label: 'SSIMS Hospital: Landmark vs Bus Stop',
        a: DAVANGERE_LANDMARKS.find((l) => l.id === 'fly-ssims')!.coordinate,
        b: BUS_STOP_PASSPORTS.find((s) => s.id === 'stop-ssims')!.coordinate,
        maxMeters: 50,
      },
      {
        label: 'Chigateri Hospital: Landmark vs Corridor Node',
        a: DAVANGERE_LANDMARKS.find((l) => l.id === 'fly-hospitals')!.coordinate,
        b: CORRIDOR_NODES.find((n) => n.id === 'node-chigateri')!.coordinate,
        maxMeters: 50,
      },
      {
        label: 'DC Office: Landmark vs Disaster Control Room',
        a: DAVANGERE_LANDMARKS.find((l) => l.id === 'fly-dcoffice')!.coordinate,
        b: EMERGENCY_CONTACTS.find((e) => e.id === 'em-disaster')!.coordinate,
        maxMeters: 50,
      },
    ];

    for (const p of pairs) {
      const dist = geodesicDistanceMeters(p.a, p.b);
      expect(dist, `${p.label} drifted by ${dist.toFixed(1)}m`).toBeLessThanOrEqual(p.maxMeters);
    }
  });

  it('explicitly classifies outer-district relocated showcases so no out-of-bounds landmark poses as in-city', () => {
    for (const lm of DAVANGERE_LANDMARKS) {
      const accuracy = getLandmarkGeoAccuracy(lm);
      if (!isWithinDavangereUrbanBounds(lm.coordinate)) {
        expect(accuracy).toBe('district_showcase_relocated');
      } else {
        expect(lm.coordinate[0]).toBeGreaterThanOrEqual(DAVANGERE_URBAN_BOUNDS.west);
        expect(lm.coordinate[0]).toBeLessThanOrEqual(DAVANGERE_URBAN_BOUNDS.east);
      }
    }
  });
});
