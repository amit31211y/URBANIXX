import { haversineMeters } from '@/domain/busProvider';
import { DAVANGERE_CENTER } from '@/data/davangereGeo';

export type TacticalOpticalMode = 'std' | 'ops' | 'nvg' | 'flir';

export interface LiveWeatherIntel {
  live: boolean;
  temperatureC: number;
  apparentC: number;
  humidityPct: number;
  rainMmHr: number;
  windKmh: number;
  windDirectionDeg: number;
  cloudCoverPct: number;
  weatherCode: number;
  weatherLabel: string;
  monsoonRoadRisk: 'low' | 'watch' | 'high';
  observedAt: string;
}

export interface LiveAirQualityIntel {
  live: boolean;
  usAqi: number;
  pm25: number;
  pm10: number;
  no2: number;
  ozone: number;
  category: 'Good' | 'Moderate' | 'Sensitive' | 'Unhealthy';
  observedAt: string;
}

export interface LiveOverheadAircraft {
  hex: string;
  callsign: string;
  aircraftType: string;
  lat: number;
  lon: number;
  altitudeFt: number;
  speedKt: number;
  headingDeg: number;
  distanceKm: number;
}

export interface LiveSeismicEvent {
  id: string;
  magnitude: number;
  place: string;
  timeMs: number;
  lat: number;
  lon: number;
  depthKm: number;
  distanceFromDavangereKm: number;
}

export interface LiveIssTelemetry {
  live: boolean;
  lat: number;
  lon: number;
  altitudeKm: number;
  velocityKmh: number;
  distanceFromDavangereKm: number;
  epochIso: string;
}

export interface GodsEyeLiveIntelPayload {
  fetchedAtIso: string;
  cached: boolean;
  davangereCenter: { lat: number; lon: number };
  weather: LiveWeatherIntel;
  airQuality: LiveAirQualityIntel;
  airspace: {
    live: boolean;
    radiusNm: number;
    totalCount: number;
    aircraft: LiveOverheadAircraft[];
  };
  seismic: {
    live: boolean;
    globalWeekCount: number;
    southAsiaCount: number;
    nearestEvents: LiveSeismicEvent[];
  };
  orbital: LiveIssTelemetry;
  sources: Array<{ name: string; license: string; status: 'live' | 'fallback' }>;
}

export function describeWmoWeatherCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog / Haze';
  if (code >= 51 && code <= 57) return 'Light Drizzle';
  if (code >= 61 && code <= 65) return 'Monsoon Rain';
  if (code >= 80 && code <= 82) return 'Heavy Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Variable Conditions';
}

export function classifyUsAqi(aqi: number): LiveAirQualityIntel['category'] {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 150) return 'Sensitive';
  return 'Unhealthy';
}

export function computeMonsoonRoadRisk(rainMmHr: number, weatherCode: number): 'low' | 'watch' | 'high' {
  if (rainMmHr >= 4 || weatherCode >= 80) return 'high';
  if (rainMmHr > 0 || (weatherCode >= 51 && weatherCode <= 67)) return 'watch';
  return 'low';
}

/**
 * Pure Keplerian circular-orbit sub-satellite propagator from CelesTrak GP JSON elements.
 * Computes honest real-time approximate ISS ground-track lat/lon, altitude & velocity
 * without heavy external WASM dependencies.
 */
export function propagateIssFromCelesTrakGp(
  gp: {
    EPOCH?: string;
    MEAN_MOTION?: number;
    INCLINATION?: number;
    RA_OF_ASC_NODE?: number;
    ARG_OF_PERICENTER?: number;
    MEAN_ANOMALY?: number;
  },
  nowMs = Date.now()
): LiveIssTelemetry {
  const epochMs = gp.EPOCH ? Date.parse(gp.EPOCH.endsWith('Z') ? gp.EPOCH : `${gp.EPOCH}Z`) : nowMs;
  const dtDays = Number.isFinite(epochMs) ? (nowMs - epochMs) / 86_400_000 : 0;
  const meanMotion = Number(gp.MEAN_MOTION ?? 15.498); // rev/day
  const incRad = ((Number(gp.INCLINATION ?? 51.63) % 180) * Math.PI) / 180;
  const raanDeg0 = Number(gp.RA_OF_ASC_NODE ?? 0);
  const argPerDeg = Number(gp.ARG_OF_PERICENTER ?? 0);
  const meanAnom0 = Number(gp.MEAN_ANOMALY ?? 0);

  // Nodal precession (~ -5 deg/day for ISS LEO)
  const raanRad = (((raanDeg0 - 5.0 * dtDays) % 360) * Math.PI) / 180;
  const uDeg = (argPerDeg + meanAnom0 + meanMotion * 360 * dtDays) % 360;
  const uRad = (uDeg * Math.PI) / 180;

  // ECI unit vector
  const xEci = Math.cos(raanRad) * Math.cos(uRad) - Math.sin(raanRad) * Math.sin(uRad) * Math.cos(incRad);
  const yEci = Math.sin(raanRad) * Math.cos(uRad) + Math.cos(raanRad) * Math.sin(uRad) * Math.cos(incRad);
  const zEci = Math.sin(uRad) * Math.sin(incRad);

  // Greenwich Mean Sidereal Time (GMST) in radians relative to J2000.0
  const jd = nowMs / 86_400_000 + 2440587.5;
  const gmstDeg = (280.46061837 + 360.98564736629 * (jd - 2451545.0)) % 360;
  const gmstRad = (gmstDeg * Math.PI) / 180;

  const latRad = Math.asin(Math.max(-1, Math.min(1, zEci)));
  let lonRad = Math.atan2(yEci, xEci) - gmstRad;
  lonRad = ((((lonRad + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

  const lat = Number(((latRad * 180) / Math.PI).toFixed(3));
  const lon = Number(((lonRad * 180) / Math.PI).toFixed(3));

  // Semi-major axis from Kepler's 3rd law (mu = 398600.4418 km^3/s^2)
  const nRadSec = (meanMotion * 2 * Math.PI) / 86400;
  const aKm = Math.cbrt(398600.4418 / Math.max(1e-9, nRadSec * nRadSec));
  const altitudeKm = Math.max(380, Math.min(460, Number((aKm - 6371).toFixed(1))));
  const velocityKmh = Math.round(Math.sqrt(398600.4418 / aKm) * 3600);
  const distanceFromDavangereKm = Math.round(
    haversineMeters(DAVANGERE_CENTER, [lon, lat]) / 1000
  );

  return {
    live: true,
    lat,
    lon,
    altitudeKm,
    velocityKmh,
    distanceFromDavangereKm,
    epochIso: gp.EPOCH ?? new Date(nowMs).toISOString(),
  };
}
