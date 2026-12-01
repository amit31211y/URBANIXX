#!/usr/bin/env node
/**
 * Compiles authoritative OpenStreetMap Overpass JSON (`.planning/osm-truth/`)
 * into TypeScript geospatial datasets used uniformly by 2D & 3D renderers:
 *  - `src/data/davangereRealCity.generated.ts` (real building polygons + true OBBs + 7 water polygons + 35 parks/pitches + arterial roads + rails)
 *  - `src/data/davangereLandmarkPolygons.generated.ts` (exact OSM polygon footprints for bespoke 3D landmarks)
 *  - Updates `route-101` in `src/data/davangereRoads.generated.ts` using fresh OSRM route to verified SSIMS coordinates.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TRUTH_DIR = path.join(ROOT, '.planning', 'osm-truth');

const landmarksRaw = JSON.parse(fs.readFileSync(path.join(TRUTH_DIR, 'osm-landmarks-raw.json'), 'utf8'));
const buildingsRaw = JSON.parse(fs.readFileSync(path.join(TRUTH_DIR, 'osm-buildings-raw.json'), 'utf8'));
const roadsRaw = JSON.parse(fs.readFileSync(path.join(TRUTH_DIR, 'osm-roads-raw.json'), 'utf8'));

const R = 6378137;
const COS_LAT = Math.cos((14.4535 * Math.PI) / 180);

function round5(n) {
  return Math.round(n * 1e5) / 1e5;
}

function getClosedRing(el) {
  if (!Array.isArray(el.geometry) || el.geometry.length < 4) return null;
  const pts = el.geometry.map((g) => [round5(g.lon), round5(g.lat)]);
  const first = pts[0];
  const last = pts[pts.length - 1];
  const isClosed = Math.abs(first[0] - last[0]) < 1e-5 && Math.abs(first[1] - last[1]) < 1e-5;
  const ring = isClosed ? pts.slice(0, -1) : pts;
  // Deduplicate adjacent identical vertices
  const clean = [];
  for (const p of ring) {
    if (clean.length === 0 || Math.hypot(p[0] - clean[clean.length - 1][0], p[1] - clean[clean.length - 1][1]) > 4e-6) {
      clean.push(p);
    }
  }
  return clean.length >= 3 ? clean : null;
}

function pointInPoly(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function computePolygonMetrics(ring) {
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const ptsM = ring.map((p) => [
    (p[0] - cx) * (Math.PI / 180) * R * COS_LAT,
    (p[1] - cy) * (Math.PI / 180) * R,
  ]);
  // Signed area in m² (shoelace)
  let area2 = 0;
  for (let i = 0; i < ptsM.length; i++) {
    const a = ptsM[i], b = ptsM[(i + 1) % ptsM.length];
    area2 += a[0] * b[1] - b[0] * a[1];
  }
  const areaM2 = Math.abs(area2) * 0.5;
  // Longest edge orientation (CCW from East toward North)
  let bestLen = 0, bestAng = 0;
  for (let i = 0; i < ptsM.length; i++) {
    const a = ptsM[i], b = ptsM[(i + 1) % ptsM.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > bestLen) {
      bestLen = len;
      bestAng = Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
  }
  const ca = Math.cos(bestAng), sa = Math.sin(bestAng);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [x, y] of ptsM) {
    const u = x * ca + y * sa;
    const v = -x * sa + y * ca;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  return {
    center: [round5(cx), round5(cy)],
    areaM2,
    lenM: Math.round((maxU - minU) * 10) / 10,
    widM: Math.round((maxV - minV) * 10) / 10,
    angRad: Math.round(bestAng * 1000) / 1000,
  };
}

// Index all OSM ways by ID for landmark footprint extraction
const wayById = new Map();
for (const el of [...landmarksRaw.elements, ...buildingsRaw.elements]) {
  if (el.type === 'way' && Array.isArray(el.geometry)) {
    wayById.set(el.id, el);
  }
}

// 1. REAL OSM WATER POLYGONS (prioritize TV Station Kere [0], Kundavada [1], then all other unique lakes!)
const waterOrder = [127993863, 132997457, 134007767, 169409410, 238357912, 464126340, 1344512217];
const realWaters = [];
for (const wid of waterOrder) {
  const el = wayById.get(wid);
  if (!el) continue;
  const ring = getClosedRing(el);
  if (!ring || ring.length < 4) continue;
  realWaters.push([...ring, ring[0]]);
}
console.log('Water polygons exported:', realWaters.length);

// 2. REAL OSM PARKS, STADIUMS & SPORTS PITCHES (used both to render green grounds & strictly block buildings!)
const realParks = [];
const parkExclusionRings = [];
const seenParkIds = new Set();
for (const el of landmarksRaw.elements) {
  if (el.type !== 'way' || seenParkIds.has(el.id)) continue;
  const leisure = el.tags?.leisure;
  if (!leisure || !['stadium', 'pitch', 'park', 'recreation_ground', 'sports_centre', 'garden'].includes(leisure)) continue;
  const ring = getClosedRing(el);
  if (!ring) continue;
  const m = computePolygonMetrics(ring);
  if (m.areaM2 < 250) continue;
  seenParkIds.add(el.id);
  const kind =
    leisure === 'stadium' || leisure === 'pitch' || leisure === 'recreation_ground' || leisure === 'sports_centre'
      ? 'sports'
      : 'park';
  realParks.push({
    osmId: `way/${el.id}`,
    name: el.tags?.name || '',
    kind,
    center: m.center,
    polygon: ring,
  });
  parkExclusionRings.push(ring);
}
console.log('Parks & sports pitches exported:', realParks.length);

// 3. EXACT BESPOKE LANDMARK OSM POLYGONS
const BESPOKE_LANDMARK_WAYS = {
  'fly-stadium': { primary: 611985719, extras: [611985716] }, // Davanagere City Corporation Stadium outer + inner pitch
  'fly-railway': { primary: 176172016, extras: [] },
  'fly-glasshouse': { primary: 1016039868, extras: [] },
  'fly-hospitals': { primary: 238359463, extras: [] }, // Chigateri Govt District Hospital
  'fly-bapujihospital': { primary: 133125087, extras: [] }, // Bapuji Hospital
  'fly-jjmmc': { primary: 133125153, extras: [133125250] }, // JJM Medical + Bapuji Dental
  'fly-biet': { primary: 360525260, extras: [360525366, 360525943, 360526578] }, // BIET Admin + Textile + Mech + Workshop
  'fly-gmit': { primary: 133759733, extras: [] },
  'fly-jit': { primary: 498504898, extras: [] },
  'fly-ssims': { primary: 735132688, extras: [] }, // 92-vertex SSIMS hospital building
  'fly-dcoffice': { primary: 173575900, extras: [] },
  'fly-zpoffice': { primary: 389131527, extras: [] },
  'fly-palike': { primary: 238030545, extras: [] },
  'fly-bsc': { primary: 407688017, extras: [] },
  'fly-bapujiauditorium': { primary: 133165486, extras: [] },
  'fly-ubdt': { primary: 385113472, extras: [385113471, 417806490] },
  'fly-avk': { primary: 133167479, extras: [] },
  'fly-temple': { primary: 133480865, extras: [] },
  'fly-ksrtc': { primary: 417142913, extras: [417142904, 417142930] }, // PB Rd KSRTC Central Terminal bays
};

// Exclude bespoke building OSM IDs from generic building extrusion so zero z-fighting!
const excludedBuildingWayIds = new Set();
const landmarkPolygonsOut = {};

for (const [lmId, spec] of Object.entries(BESPOKE_LANDMARK_WAYS)) {
  const primaryEl = wayById.get(spec.primary);
  if (!primaryEl) {
    console.warn(`Missing OSM way/${spec.primary} for ${lmId}`);
    continue;
  }
  const ring = getClosedRing(primaryEl);
  if (!ring) continue;
  const metrics = computePolygonMetrics(ring);
  // Only exclude building ways (not campus landuse outlines like GMIT campus 133759733 unless building)
  if (primaryEl.tags?.building || lmId === 'fly-stadium') {
    excludedBuildingWayIds.add(spec.primary);
  }
  const extraPolys = [];
  for (const exId of spec.extras) {
    const exEl = wayById.get(exId);
    if (!exEl) continue;
    const exRing = getClosedRing(exEl);
    if (!exRing) continue;
    if (exEl.tags?.building) excludedBuildingWayIds.add(exId);
    const exM = computePolygonMetrics(exRing);
    extraPolys.push({
      osmId: `way/${exId}`,
      name: exEl.tags?.name || '',
      center: exM.center,
      lenM: exM.lenM,
      widM: exM.widM,
      angRad: exM.angRad,
      polygon: exRing,
    });
  }
  landmarkPolygonsOut[lmId] = {
    osmId: `way/${spec.primary}`,
    name: primaryEl.tags?.name || '',
    center: metrics.center,
    lenM: metrics.lenM,
    widM: metrics.widM,
    angRad: metrics.angRad,
    areaM2: Math.round(metrics.areaM2),
    levels: primaryEl.tags?.['building:levels'] ? Number(primaryEl.tags['building:levels']) : null,
    polygon: ring,
    extras: extraPolys,
  };
}
console.log('Bespoke landmark OSM polygons compiled:', Object.keys(landmarkPolygonsOut).length);

// 4. REAL OSM BUILDING POLYGONS (all valid buildings outside water, sports grounds, and bespoke buildings!)
function inferBuildingHeightAndBucket(tags, areaM2, idx) {
  const bType = (tags?.building || 'yes').toLowerCase();
  const levelsRaw = Number(tags?.['building:levels']);
  const hasLevels = Number.isFinite(levelsRaw) && levelsRaw >= 1 && levelsRaw <= 15;
  let heightM;
  if (hasLevels) {
    heightM = Math.round((levelsRaw * 3.2 + 1.0) * 10) / 10;
  } else if (bType === 'apartments') {
    heightM = 13.5;
  } else if (bType === 'hospital' || bType === 'college' || bType === 'university' || bType === 'public' || bType === 'civic') {
    heightM = 11.5;
  } else if (bType === 'commercial' || bType === 'retail' || bType === 'office') {
    heightM = areaM2 > 400 ? 12.5 : 9.8;
  } else if (bType === 'industrial' || bType === 'warehouse' || bType === 'shed') {
    heightM = 7.2;
  } else if (bType === 'school') {
    heightM = 9.0;
  } else if (bType === 'temple' || bType === 'church' || bType === 'mosque') {
    heightM = 9.5;
  } else {
    // Realistic Indian Tier-2 Davangere residential/mixed height distribution from footprint area
    if (areaM2 > 900) heightM = 12.5;
    else if (areaM2 > 380) heightM = 10.5;
    else if (areaM2 > 180) heightM = 8.4;
    else if (areaM2 > 85) heightM = 6.8;
    else heightM = 5.2;
  }

  // Style buckets (0..7) matching 8 crisp Karnataka architectural materials
  let bucket;
  if (bType === 'hospital' || bType === 'public' || bType === 'civic' || bType === 'government' || bType === 'office') {
    bucket = 7; // White institutional colonnade
  } else if (bType === 'college' || bType === 'university' || (bType === 'commercial' && areaM2 > 500)) {
    bucket = 6; // Modern glass/academic facade
  } else if (bType === 'commercial' || bType === 'retail') {
    bucket = idx % 2 === 0 ? 0 : 5; // Cream / Mustard-trim shopfront
  } else if (bType === 'apartments' || areaM2 > 420) {
    bucket = 3; // Concrete apartment
  } else if (bType === 'industrial' || bType === 'warehouse') {
    bucket = 2; // Neutral slate/mint industrial
  } else {
    // Deterministic Karnataka urban palette (cream, warm ochre, pastel mint, concrete, terracotta)
    bucket = idx % 5;
  }
  return { heightM, bucket };
}

const waterRings = realWaters.map((w) => w.slice(0, -1));
const stadiumRing = landmarkPolygonsOut['fly-stadium']?.polygon ?? null;
const bespokeBuildingRings = Object.entries(landmarkPolygonsOut)
  .filter(([id]) => id !== 'fly-gmit' && id !== 'fly-jit' && id !== 'fly-stadium')
  .map(([, v]) => v.polygon);

const packedBuildingPolys = [];
const obbBuildingTuples = [];
let skippedWater = 0, skippedSports = 0, skippedBespoke = 0, skippedHuge = 0;

for (let i = 0; i < buildingsRaw.elements.length; i++) {
  const el = buildingsRaw.elements[i];
  if (el.type !== 'way') continue;
  if (excludedBuildingWayIds.has(el.id)) {
    skippedBespoke++;
    continue;
  }
  const ring = getClosedRing(el);
  if (!ring || ring.length < 3) continue;
  const m = computePolygonMetrics(ring);
  // Skip degenerate tiny (<12m²) or erroneously tagged mega-campus polygons (>35,000m²)
  if (m.areaM2 < 12 || m.areaM2 > 35000) {
    skippedHuge++;
    continue;
  }
  const [cx, cy] = m.center;
  if (waterRings.some((wr) => pointInPoly(cx, cy, wr))) {
    skippedWater++;
    continue;
  }
  // Never place generic buildings inside District Stadium or mapped sports pitches
  if (stadiumRing && pointInPoly(cx, cy, stadiumRing)) {
    skippedSports++;
    continue;
  }
  if (
    realParks.some((p) => p.kind === 'sports' && pointInPoly(cx, cy, p.polygon))
  ) {
    skippedSports++;
    continue;
  }
  // Don't overlap bespoke landmark buildings
  if (bespokeBuildingRings.some((br) => pointInPoly(cx, cy, br))) {
    skippedBespoke++;
    continue;
  }

  const { heightM, bucket } = inferBuildingHeightAndBucket(el.tags, m.areaM2, i);
  // Pack polygon as [heightM, bucket, lng0, lat0, lng1, lat1, ...]
  const flat = [heightM, bucket];
  for (const pt of ring) {
    flat.push(pt[0], pt[1]);
  }
  packedBuildingPolys.push(flat);
  // True Oriented Bounding Box (lenM along +angRad, widM perpendicular — NOT AABB!)
  obbBuildingTuples.push([cx, cy, m.lenM, m.widM, heightM, m.angRad]);
}

console.log(
  `Buildings compiled: ${packedBuildingPolys.length} polygonal buildings ` +
    `(skipped: water=${skippedWater}, sports=${skippedSports}, bespoke=${skippedBespoke}, degenerate/mega=${skippedHuge})`
);

// 5. REAL OSM ROADS & RAILS
const realStreets = [];
for (const el of roadsRaw.elements) {
  if (el.type !== 'way' || !Array.isArray(el.geometry) || el.geometry.length < 2) continue;
  const pts = el.geometry.map((g) => [round5(g.lon), round5(g.lat)]);
  realStreets.push(pts);
}

const realRails = [];
for (const el of landmarksRaw.elements) {
  if (el.type !== 'way' || el.tags?.railway !== 'rail' || !Array.isArray(el.geometry) || el.geometry.length < 2) continue;
  realRails.push(el.geometry.map((g) => [round5(g.lon), round5(g.lat)]));
}
console.log(`Streets exported: ${realStreets.length}, Rails exported: ${realRails.length}`);

// Write `src/data/davangereRealCity.generated.ts`
const cityTs = `// Auto-generated from authoritative OpenStreetMap Overpass data for Davangere, Karnataka.
// Regenerate via: node scripts/fetch-davangere-osm-truth.mjs && node scripts/build-davangere-city-data.mjs
//
// PackedOsmBuildingPoly: [heightMeters, styleBucket (0..7), lng0, lat0, lng1, lat1, ...] (actual OSM closed polygon vertices!)
// REAL_DAVANGERE_BUILDINGS: [lng, lat, lengthMetersAlongRot, widthMetersPerp, heightMeters, rotRadCCWFromEast] (TRUE OBB, NOT AABB!)
import type { LngLat } from '@/domain/types';

export type PackedOsmBuildingPoly = [number, number, ...number[]];

export interface RealOsmParkPolygon {
  osmId: string;
  name: string;
  kind: 'sports' | 'park';
  center: LngLat;
  polygon: LngLat[];
}

export const REAL_DAVANGERE_BUILDING_POLYS: PackedOsmBuildingPoly[] = ${JSON.stringify(packedBuildingPolys)};

export const REAL_DAVANGERE_BUILDINGS: Array<[number, number, number, number, number, number]> = ${JSON.stringify(obbBuildingTuples)};

export const REAL_DAVANGERE_STREETS: LngLat[][] = ${JSON.stringify(realStreets)};

export const REAL_DAVANGERE_WATERS: LngLat[][] = ${JSON.stringify(realWaters)};

export const REAL_DAVANGERE_RAILS: LngLat[][] = ${JSON.stringify(realRails)};

export const REAL_DAVANGERE_PARKS: RealOsmParkPolygon[] = ${JSON.stringify(realParks)};
`;

fs.writeFileSync(path.join(ROOT, 'src', 'data', 'davangereRealCity.generated.ts'), cityTs);

// Write `src/data/davangereLandmarkPolygons.generated.ts`
const lmPolyTs = `// Auto-generated exact OpenStreetMap building & stadium polygon footprints for Davangere landmarks.
// Every polygon traces directly to its authoritative OpenStreetMap Way ID.
import type { LngLat } from '@/domain/types';

export interface LandmarkExtraFootprint {
  osmId: string;
  name: string;
  center: LngLat;
  lenM: number;
  widM: number;
  angRad: number;
  polygon: LngLat[];
}

export interface LandmarkOsmFootprint {
  osmId: string;
  name: string;
  center: LngLat;
  lenM: number;
  widM: number;
  angRad: number;
  areaM2: number;
  levels: number | null;
  polygon: LngLat[];
  extras: LandmarkExtraFootprint[];
}

export const DAVANGERE_LANDMARK_FOOTPRINTS: Record<string, LandmarkOsmFootprint> = ${JSON.stringify(landmarkPolygonsOut, null, 2)};
`;

fs.writeFileSync(path.join(ROOT, 'src', 'data', 'davangereLandmarkPolygons.generated.ts'), lmPolyTs);

// Update `route-101` in `src/data/davangereRoads.generated.ts` if OSRM snapped route exists!
const route101Path = path.join(TRUTH_DIR, 'route-101-osrm.json');
if (fs.existsSync(route101Path)) {
  const newRoute101 = JSON.parse(fs.readFileSync(route101Path, 'utf8'));
  const roadsGenPath = path.join(ROOT, 'src', 'data', 'davangereRoads.generated.ts');
  const existing = fs.readFileSync(roadsGenPath, 'utf8');
  const startToken = '"route-101": {';
  const nextToken = '"route-102": {';
  const sIdx = existing.indexOf(startToken);
  const nIdx = existing.indexOf(nextToken);
  if (sIdx !== -1 && nIdx !== -1 && nIdx > sIdx) {
    let dist = 0;
    const toRad = (d) => (d * Math.PI) / 180;
    for (let k = 1; k < newRoute101.length; k += 1) {
      const a = newRoute101[k - 1];
      const b = newRoute101[k];
      const dLat = toRad(b[1] - a[1]);
      const dLng = toRad(b[0] - a[0]);
      const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
      dist += 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
    }
    const formatted = JSON.stringify(
      { distanceMeters: Math.round(dist), coordinates: newRoute101 },
      null,
      2
    )
      .split('\n')
      .map((line, i) => (i === 0 ? line : '  ' + line))
      .join('\n');
    const updated =
      existing.slice(0, sIdx) +
      `"route-101": ${formatted},\n  ` +
      existing.slice(nIdx);
    fs.writeFileSync(roadsGenPath, updated);
    console.log(
      `Updated route-101 in davangereRoads.generated.ts with ${newRoute101.length} verified OSRM vertices (${Math.round(dist)}m) reaching true SSIMS!`
    );
  } else {
    console.warn('Could not locate route-101 slice in davangereRoads.generated.ts');
  }
}

console.log('ALL GENERATED DATASETS BUILT SUCCESSFULLY!');
