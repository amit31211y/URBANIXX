/**
 * True 3D Volumetric Vehicle Geometry & Google Maps-Style Live Traffic Coloring.
 *
 * Pure TypeScript — zero UI dependencies.
 * Builds oriented WGS84 GeoJSON prism footprints so MapLibre's native GPU fill-extrusion
 * renders ACTUAL 3D buses (body + panoramic glass cabin + roof AC pod + headlights),
 * 3D 108 ambulance, and 3D ambient city traffic cars at 60 FPS with full 3D depth-testing!
 */

import { haversineMeters } from './busProvider';
import type { BusRoute, BusVehicleState, CityAiMode, LngLat } from './types';
import type { AmbientVehicleState, SignalRuntimeState } from './trafficSimulator';
import type { IncidentScenario } from '@/data/davangereGeo';

const METERS_PER_DEG_LAT = 111_320;

/**
 * Generates an oriented rectangle polygon centered at `center` rotated by `headingDeg`
 * (0° = North, 90° = East).
 */
export function buildOrientedBox(
  center: LngLat,
  headingDeg: number,
  lengthMeters: number,
  widthMeters: number,
  forwardShiftMeters = 0
): LngLat[] {
  const [lng, lat] = center;
  const rad = (headingDeg * Math.PI) / 180;
  const sinH = Math.sin(rad); // East component of forward vector
  const cosH = Math.cos(rad); // North component of forward vector
  // Right perpendicular vector: (cosH, -sinH)
  const metersPerDegLng = METERS_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);

  const halfL = lengthMeters / 2;
  const halfW = widthMeters / 2;

  const corners: Array<[number, number]> = [
    [forwardShiftMeters + halfL, -halfW], // front-left
    [forwardShiftMeters + halfL, halfW], // front-right
    [forwardShiftMeters - halfL, halfW], // rear-right
    [forwardShiftMeters - halfL, -halfW], // rear-left
    [forwardShiftMeters + halfL, -halfW], // close ring
  ];

  return corners.map(([fwd, right]) => {
    const eastM = fwd * sinH + right * cosH;
    const northM = fwd * cosH - right * sinH;
    return [lng + eastM / metersPerDegLng, lat + northM / METERS_PER_DEG_LAT];
  });
}

export interface ExtrudedPartFeature {
  type: 'Feature';
  properties: {
    id: string;
    color: string;
    base: number;
    height: number;
  };
  geometry: {
    type: 'Polygon';
    coordinates: [LngLat[]];
  };
}

/**
 * Builds true 3D multi-tier extruded geometry for all buses (lower body + dark glass cabin + roof AC pod).
 * Dimensions are slightly scaled (~1.7x real bus) so 3D coaches look dramatic and readable at city zoom!
 */
export function build3DBusesGeoJson(
  buses: BusVehicleState[],
  selectedBusId: string | null,
  aiMode: CityAiMode
): { type: 'FeatureCollection'; features: ExtrudedPartFeature[] } {
  const features: ExtrudedPartFeature[] = [];

  for (const bus of buses) {
    const isSelected = bus.vehicleId === selectedBusId;
    const isDwelling = bus.motionState === 'dwelling_at_stop';

    const bodyColor = isSelected
      ? '#FACC15' // Golden-yellow hero bus highlight
      : isDwelling
      ? '#F59E0B' // Amber boarding
      : aiMode === 'smart_ai'
      ? '#10B981' // Smart City Emerald Coach
      : '#06B6D4'; // Cyan City Bus

    // 1. Main lower 3D bus chassis (0.4m -> 4.2m)
    features.push({
      type: 'Feature',
      properties: { id: bus.vehicleId, color: bodyColor, base: 0.4, height: 4.2 },
      geometry: {
        type: 'Polygon',
        coordinates: [buildOrientedBox(bus.coordinate, bus.headingDeg, 18, 4.8)],
      },
    });

    // 2. Upper panoramic tinted glass cabin (4.2m -> 6.4m)
    features.push({
      type: 'Feature',
      properties: { id: bus.vehicleId, color: '#0F172A', base: 4.2, height: 6.4 },
      geometry: {
        type: 'Polygon',
        coordinates: [buildOrientedBox(bus.coordinate, bus.headingDeg, 16.5, 4.3)],
      },
    });

    // 3. White roof deck + AC pod (6.4m -> 7.6m)
    features.push({
      type: 'Feature',
      properties: {
        id: bus.vehicleId,
        color: isSelected ? '#FEF9C3' : '#F8FAFC',
        base: 6.4,
        height: 7.6,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [buildOrientedBox(bus.coordinate, bus.headingDeg, 13.5, 3.4, -0.5)],
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

/**
 * Builds 3D forward headlight cones for Night 3D GTA-style atmosphere.
 */
export function buildBusHeadlightsGeoJson(buses: BusVehicleState[]) {
  return {
    type: 'FeatureCollection' as const,
    features: buses.map((bus) => ({
      type: 'Feature' as const,
      properties: { id: `hl-${bus.vehicleId}` },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [buildOrientedBox(bus.coordinate, bus.headingDeg, 16, 6.2, 16)],
      },
    })),
  };
}

/**
 * Builds true 3D extruded ambient city cars/autos (glowing crimson when stuck in traffic!).
 */
export function build3DAmbientCarsGeoJson(vehicles: AmbientVehicleState[]): {
  type: 'FeatureCollection';
  features: ExtrudedPartFeature[];
} {
  const features: ExtrudedPartFeature[] = [];
  for (const v of vehicles) {
    const color = v.queued ? '#EF4444' : v.kind === 'auto' ? '#FBBF24' : '#38BDF8';
    features.push({
      type: 'Feature',
      properties: { id: v.id, color, base: 0.3, height: 2.6 },
      geometry: {
        type: 'Polygon',
        coordinates: [buildOrientedBox(v.coordinate, v.headingDeg, 7.2, 3.2)],
      },
    });
    features.push({
      type: 'Feature',
      properties: { id: v.id, color: '#0F172A', base: 2.6, height: 3.6 },
      geometry: {
        type: 'Polygon',
        coordinates: [buildOrientedBox(v.coordinate, v.headingDeg, 4.2, 2.7, -0.3)],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

/**
 * Builds true 3D 108 Ambulance with white rescue body, red cross stripe, and siren bar.
 */
export function build3DAmbulanceGeoJson(coord: LngLat, headingDeg: number): {
  type: 'FeatureCollection';
  features: ExtrudedPartFeature[];
} {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { id: 'amb-body', color: '#FFFFFF', base: 0.4, height: 4.4 },
        geometry: {
          type: 'Polygon',
          coordinates: [buildOrientedBox(coord, headingDeg, 12.5, 4.2)],
        },
      },
      {
        type: 'Feature',
        properties: { id: 'amb-stripe', color: '#EF4444', base: 4.4, height: 5.5 },
        geometry: {
          type: 'Polygon',
          coordinates: [buildOrientedBox(coord, headingDeg, 8.5, 3.6, -1.0)],
        },
      },
      {
        type: 'Feature',
        properties: { id: 'amb-siren', color: '#38BDF8', base: 5.5, height: 6.4 },
        geometry: {
          type: 'Polygon',
          coordinates: [buildOrientedBox(coord, headingDeg, 2.2, 3.4, 3.2)],
        },
      },
    ],
  };
}

/**
 * Builds Google Maps-Style Live Traffic Road Segments across all 10 Davangere corridors!
 * High-traffic / jammed segments render BOLD RED (#EF4444), moderate AMBER (#F59E0B),
 * and free-flow EMERALD GREEN (#10B981).
 */
export function buildGoogleMapsTrafficGeoJson(params: {
  routes: BusRoute[];
  aiMode: CityAiMode;
  incident: IncidentScenario;
  signals: SignalRuntimeState[];
}) {
  const { routes, aiMode, incident, signals } = params;
  const features: Array<{
    type: 'Feature';
    properties: { level: 'heavy' | 'moderate' | 'clear'; color: string };
    geometry: { type: 'LineString'; coordinates: LngLat[] };
  }> = [];

  // Core congestion hotspots in Davangere (PB Road / Railway Overbridge / Jayadeva / Clock Tower / Vidyanagara)
  const chronicHotspots: LngLat[] = [
    [75.9235, 14.4663], // Railway Overbridge
    [75.9212, 14.4633], // Jayadeva Circle
    [75.9254, 14.4618], // KSRTC Exit
    [75.9039, 14.4602], // Clock Tower
    [75.9158, 14.4365], // Vidyanagara Main
  ];

  const CHUNK_SIZE = 12;

  for (const route of routes) {
    const coords = route.coordinates;
    for (let i = 0; i < coords.length - 1; i += CHUNK_SIZE) {
      const slice = coords.slice(i, Math.min(coords.length, i + CHUNK_SIZE + 1));
      if (slice.length < 2) continue;
      const mid = slice[Math.floor(slice.length / 2)]!;

      const inIncident =
        incident.id !== 'none' &&
        haversineMeters(mid, incident.coordinate) < incident.radiusMeters;

      const nearRedSignal = signals.some(
        (s) => (s.aspect === 'red' || s.aspect === 'amber') && haversineMeters(mid, s.coordinate) < 380
      );

      const nearHotspot = chronicHotspots.some((h) => haversineMeters(mid, h) < 420);

      let level: 'heavy' | 'moderate' | 'clear' = 'clear';

      if (aiMode === 'normal') {
        if (inIncident || nearRedSignal || nearHotspot) {
          level = 'heavy';
        } else if (i % (CHUNK_SIZE * 2) === 0) {
          level = 'moderate';
        }
      } else {
        // Smart City AI dramatically clears congestion! Only severe active floods show brief amber.
        if (inIncident) {
          level = 'moderate';
        } else {
          level = 'clear';
        }
      }

      const color =
        level === 'heavy' ? '#EF4444' : level === 'moderate' ? '#F59E0B' : '#10B981';

      features.push({
        type: 'Feature',
        properties: { level, color },
        geometry: { type: 'LineString', coordinates: slice },
      });
    }
  }

  return { type: 'FeatureCollection' as const, features };
}
