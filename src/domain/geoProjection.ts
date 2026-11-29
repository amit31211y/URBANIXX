/**
 * Unified WGS84 <-> Local Ground-Metric Web Mercator Projection Pipeline (EPSG:3857).
 *
 * Why Local Tangent Web Mercator?
 * - Esri World Imagery and OpenStreetMap XYZ tiles are natively Web Mercator (EPSG:3857).
 * - Scaling EPSG:3857 meters by cos(originLat) produces a conformal local Cartesian frame
 *   where:
 *     1) 1.0 Three.js world unit = exactly 10.000 real ground meters (both E-W and N-S).
 *     2) Every Web Mercator XYZ satellite tile maps linearly with ZERO vertical stretch or
 *        meridian skew onto Three.js PlaneGeometry quads.
 *     3) All 3D roads, OSM buildings, landmarks, vehicles, and satellite imagery share one
 *        single mathematical coordinate reference frame.
 */

import type { LngLat } from './types';

export const EARTH_RADIUS_METERS = 6_378_137;
export const WORLD_METERS_PER_UNIT = 10;

/** Canonical Davangere City origin (Central PJ Extension / PB Road centroid, WGS84) */
export const WORLD_ORIGIN: LngLat = [75.9125, 14.4535];

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const ORIGIN_LAT_RAD = WORLD_ORIGIN[1] * DEG_TO_RAD;
const MERCATOR_SCALE_TO_GROUND = Math.cos(ORIGIN_LAT_RAD);

/** Raw EPSG:3857 Web Mercator X/Y in pseudo-meters */
export function lngLatToMercatorMeters(coord: LngLat): { mx: number; my: number } {
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, coord[1]));
  const mx = EARTH_RADIUS_METERS * (coord[0] * DEG_TO_RAD);
  const my = EARTH_RADIUS_METERS * Math.log(Math.tan(Math.PI / 4 + (clampedLat * DEG_TO_RAD) / 2));
  return { mx, my };
}

export function mercatorMetersToLngLat(mx: number, my: number): LngLat {
  const lng = (mx / EARTH_RADIUS_METERS) * RAD_TO_DEG;
  const lat = (2 * Math.atan(Math.exp(my / EARTH_RADIUS_METERS)) - Math.PI / 2) * RAD_TO_DEG;
  return [lng, lat];
}

const ORIGIN_MERC = lngLatToMercatorMeters(WORLD_ORIGIN);

export interface ProjectedWorld2D {
  x: number;
  z: number;
}

/**
 * Projects WGS84 [lng, lat] into Davangere's conformal ground-metric 3D world frame
 * (+X = East, -Z = North, 1 unit = 10.0m).
 */
export function projectLngLatToWorld2D(coord: LngLat): ProjectedWorld2D {
  const { mx, my } = lngLatToMercatorMeters(coord);
  const eastMeters = (mx - ORIGIN_MERC.mx) * MERCATOR_SCALE_TO_GROUND;
  const northMeters = (my - ORIGIN_MERC.my) * MERCATOR_SCALE_TO_GROUND;
  return {
    x: eastMeters / WORLD_METERS_PER_UNIT,
    z: -northMeters / WORLD_METERS_PER_UNIT,
  };
}

/**
 * Exact inverse transform from 3D world coordinates (x, z) back to WGS84 [lng, lat].
 */
export function unprojectWorld2DToLngLat(x: number, z: number): LngLat {
  const eastMeters = x * WORLD_METERS_PER_UNIT;
  const northMeters = -z * WORLD_METERS_PER_UNIT;
  const mx = ORIGIN_MERC.mx + eastMeters / MERCATOR_SCALE_TO_GROUND;
  const my = ORIGIN_MERC.my + northMeters / MERCATOR_SCALE_TO_GROUND;
  return mercatorMetersToLngLat(mx, my);
}

/**
 * Exact Web Mercator tile index (tx, ty) for a WGS84 coordinate at slippy-map zoom `z`.
 */
export function lngLatToTileXY(coord: LngLat, zoom: number): { tx: number; ty: number; n: number } {
  const n = Math.pow(2, zoom);
  const latRad = coord[1] * DEG_TO_RAD;
  const tx = Math.floor(((coord[0] + 180) / 360) * n);
  const ty = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return { tx, ty, n };
}

/**
 * Computes exact, zero-skew 3D plane dimensions & center for a contiguous grid of
 * Web Mercator XYZ tiles [txMin..txMaxInclusive] x [tyMin..tyMaxInclusive] at `zoom`.
 */
export function getWebMercatorTileGridWorldBounds(
  zoom: number,
  txMin: number,
  txMaxInclusive: number,
  tyMin: number,
  tyMaxInclusive: number
): {
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  westLng: number;
  eastLng: number;
  northLat: number;
  southLat: number;
} {
  const n = Math.pow(2, zoom);
  const worldSpanMerc = 2 * Math.PI * EARTH_RADIUS_METERS;
  const tileSpanMerc = worldSpanMerc / n;

  const mxWest = -Math.PI * EARTH_RADIUS_METERS + txMin * tileSpanMerc;
  const mxEast = -Math.PI * EARTH_RADIUS_METERS + (txMaxInclusive + 1) * tileSpanMerc;
  const myNorth = Math.PI * EARTH_RADIUS_METERS - tyMin * tileSpanMerc;
  const mySouth = Math.PI * EARTH_RADIUS_METERS - (tyMaxInclusive + 1) * tileSpanMerc;

  const xWest = ((mxWest - ORIGIN_MERC.mx) * MERCATOR_SCALE_TO_GROUND) / WORLD_METERS_PER_UNIT;
  const xEast = ((mxEast - ORIGIN_MERC.mx) * MERCATOR_SCALE_TO_GROUND) / WORLD_METERS_PER_UNIT;
  const zNorth = -((myNorth - ORIGIN_MERC.my) * MERCATOR_SCALE_TO_GROUND) / WORLD_METERS_PER_UNIT;
  const zSouth = -((mySouth - ORIGIN_MERC.my) * MERCATOR_SCALE_TO_GROUND) / WORLD_METERS_PER_UNIT;

  const [westLng, northLat] = mercatorMetersToLngLat(mxWest, myNorth);
  const [eastLng, southLat] = mercatorMetersToLngLat(mxEast, mySouth);

  return {
    centerX: (xWest + xEast) * 0.5,
    centerZ: (zNorth + zSouth) * 0.5,
    width: Math.abs(xEast - xWest),
    depth: Math.abs(zSouth - zNorth),
    westLng,
    eastLng,
    northLat,
    southLat,
  };
}

/** Verified Davangere Urban Demonstration Bounding Box (WGS84) */
export const DAVANGERE_URBAN_BOUNDS = {
  west: 75.865,
  east: 75.97,
  south: 14.405,
  north: 14.49,
} as const;

export function isWithinDavangereUrbanBounds(coord: LngLat): boolean {
  return (
    coord[0] >= DAVANGERE_URBAN_BOUNDS.west &&
    coord[0] <= DAVANGERE_URBAN_BOUNDS.east &&
    coord[1] >= DAVANGERE_URBAN_BOUNDS.south &&
    coord[1] <= DAVANGERE_URBAN_BOUNDS.north
  );
}

/** Exact WGS84 Haversine distance in meters. */
export function geodesicDistanceMeters(a: LngLat, b: LngLat): number {
  const dLat = (b[1] - a[1]) * DEG_TO_RAD;
  const dLng = (b[0] - a[0]) * DEG_TO_RAD;
  const lat1 = a[1] * DEG_TO_RAD;
  const lat2 = b[1] * DEG_TO_RAD;
  const sinDLat = Math.sin(dLat * 0.5);
  const sinDLng = Math.sin(dLng * 0.5);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * 6_371_008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Formats coordinates cleanly for GIS HUD display (e.g., 14.46798° N, 75.91957° E) */
export function formatWgs84Readout(coord: LngLat, decimals = 5): string {
  const latDir = coord[1] >= 0 ? 'N' : 'S';
  const lngDir = coord[0] >= 0 ? 'E' : 'W';
  return `${Math.abs(coord[1]).toFixed(decimals)}° ${latDir}, ${Math.abs(coord[0]).toFixed(decimals)}° ${lngDir}`;
}
