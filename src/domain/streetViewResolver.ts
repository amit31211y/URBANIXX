import { geodesicDistanceMeters, lngLatToTileXY } from './geoProjection';
import type { LngLat } from './types';

export type StreetViewProvider =
  | 'google_street_view'
  | 'mapillary'
  | 'wikimedia_geotagged'
  | 'unavailable';

export interface StreetViewAttribution {
  author: string;
  license: string;
  sourceUrl: string;
}

export interface StreetViewResolutionResult {
  requestedCoordinate: LngLat;
  label: string;
  available: boolean;
  provider: StreetViewProvider;
  providerLabel: string;
  searchRadiusMeters: number;
  panoId?: string;
  panoCoordinate?: LngLat;
  distanceMeters?: number;
  headingDeg: number;
  captureDate?: string;
  photoUrl?: string;
  photoTitle?: string;
  attribution?: StreetViewAttribution;
  embedUrl?: string;
  officialGoogleMapsUrl: string;
  officialSatelliteUrl: string;
  unavailableReason?: string;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Strictly validates a WGS84 [lng, lat] coordinate pair.
 * Never swaps axes or falls back to a random/default location.
 */
export function validateWgs84Coordinate(lng: number, lat: number): LngLat | null {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  // Guard against accidental (0, 0) null-island payload
  if (Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6) return null;
  return [lng, lat];
}

/**
 * Computes the true initial compass bearing (0°–360°, 0° = North, 90° = East)
 * from `from` (panorama capture point) toward `to` (selected landmark/target)
 * so the Street View camera automatically faces the selected structure.
 */
export function computeCompassBearingDeg(from: LngLat, to: LngLat): number {
  const dist = geodesicDistanceMeters(from, to);
  if (dist < 0.5) return 0;

  const lat1 = from[1] * DEG_TO_RAD;
  const lat2 = to[1] * DEG_TO_RAD;
  const dLng = (to[0] - from[0]) * DEG_TO_RAD;

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const rawDeg = Math.atan2(y, x) * RAD_TO_DEG;
  return Math.round(((rawDeg % 360) + 360) % 360);
}

/**
 * Official Google Maps URLs API v1 Street View link (zero-key, exact coordinates,
 * never falls back to a random city when opened in Google Maps).
 */
export function buildOfficialGoogleStreetViewUrl(
  coord: LngLat,
  headingDeg = 0,
  panoId?: string
): string {
  const lat = coord[1].toFixed(6);
  const lng = coord[0].toFixed(6);
  const heading = Math.round(((headingDeg % 360) + 360) % 360);
  const params = new URLSearchParams({
    api: '1',
    map_action: 'pano',
    viewpoint: `${lat},${lng}`,
    heading: String(heading),
    pitch: '5',
    fov: '85',
  });
  if (panoId) {
    params.set('pano', panoId);
  }
  return `https://www.google.com/maps/@?${params.toString()}`;
}

/**
 * Official Google Maps Embed API v1 Street View iframe URL.
 * Requires a valid Google Maps API key and verified panoId or exact coordinate.
 * NOTE: Legacy keyless `output=svembed` is intentionally BANNED because Google retired
 * keyless svembed and it silently ignores `cbll=` / displays random coordinates.
 */
export function buildGoogleStreetViewEmbedUrl(
  apiKey: string,
  coord: LngLat,
  headingDeg: number,
  panoId?: string
): string {
  const key = apiKey.trim();
  const heading = Math.round(((headingDeg % 360) + 360) % 360);
  const params = new URLSearchParams({
    key,
    heading: String(heading),
    pitch: '5',
    fov: '85',
  });
  if (panoId) {
    params.set('pano', panoId);
  } else {
    params.set('location', `${coord[1].toFixed(6)},${coord[0].toFixed(6)}`);
  }
  return `https://www.google.com/maps/embed/v1/streetview?${params.toString()}`;
}

/**
 * Exact-coordinate Google Satellite Embed URL (strictly pinned at lat,lng).
 */
export function buildExactSatelliteEmbedUrl(coord: LngLat, apiKey?: string): string {
  const lat = coord[1].toFixed(6);
  const lng = coord[0].toFixed(6);
  const key = apiKey?.trim();
  if (key) {
    return `https://www.google.com/maps/embed/v1/view?key=${encodeURIComponent(key)}&center=${lat},${lng}&zoom=19&maptype=satellite`;
  }
  return `https://maps.google.com/maps?q=${lat},${lng}&t=k&z=19&ie=UTF8&iwloc=&output=embed`;
}

/**
 * Exact-coordinate Google Roads & Lanes Map Embed URL (strictly pinned at lat,lng).
 */
export function buildExactRoadMapEmbedUrl(coord: LngLat, apiKey?: string): string {
  const lat = coord[1].toFixed(6);
  const lng = coord[0].toFixed(6);
  const key = apiKey?.trim();
  if (key) {
    return `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${lat},${lng}&zoom=18`;
  }
  return `https://maps.google.com/maps?q=${lat},${lng}&t=m&z=18&ie=UTF8&iwloc=&output=embed`;
}

/**
 * Official Google Maps Satellite external deep-link at exact coordinates.
 */
export function buildOfficialGoogleSatelliteUrl(coord: LngLat, zoom = 19): string {
  return `https://www.google.com/maps/@${coord[1].toFixed(6)},${coord[0].toFixed(6)},${zoom}z/data=!3m1!1e3`;
}

/**
 * Computes the exact Esri World Imagery satellite XYZ tile covering a WGS84 coordinate
 * PLUS the exact fractional pixel position `(offsetXPercent, offsetYPercent)` inside that tile
 * so any rendered crosshair pin marks the true WGS84 point (0 m tile-center drift!).
 */
export function buildEsriSatelliteTileUrl(
  coord: LngLat,
  zoom = 18
): {
  tileUrl: string;
  tx: number;
  ty: number;
  zoom: number;
  offsetXPercent: number;
  offsetYPercent: number;
} {
  const { tx, ty, n } = lngLatToTileXY(coord, zoom);
  const latRad = coord[1] * DEG_TO_RAD;
  const exactX = ((coord[0] + 180) / 360) * n;
  const exactY = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const offsetXPercent = Math.max(4, Math.min(96, (exactX - tx) * 100));
  const offsetYPercent = Math.max(4, Math.min(96, (exactY - ty) * 100));
  return {
    tileUrl: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`,
    tx,
    ty,
    zoom,
    offsetXPercent,
    offsetYPercent,
  };
}

/** Formats compass bearing cleanly (e.g., `124° SE`). */
export function formatCompassBearing(deg: number): string {
  const norm = Math.round(((deg % 360) + 360) % 360);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(norm / 45) % 8;
  return `${String(norm).padStart(3, '0')}° ${dirs[idx]}`;
}
