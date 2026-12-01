#!/usr/bin/env node
/**
 * Analyzes fetched OSM Overpass ground truth for Davangere:
 * 1. Matches all key landmarks (stadium, hospitals, colleges, station, KSRTC, civic, temples, lakes)
 *    to their exact OSM ID, centroid, polygon footprint, dimensions (m), and true principal-axis angle.
 * 2. Computes bounding boxes, water polygons, sports pitches/parks, and building polygon statistics.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TRUTH_DIR = path.resolve(__dirname, '..', '.planning', 'osm-truth');

const landmarksRaw = JSON.parse(fs.readFileSync(path.join(TRUTH_DIR, 'osm-landmarks-raw.json'), 'utf8'));
const buildingsRaw = JSON.parse(fs.readFileSync(path.join(TRUTH_DIR, 'osm-buildings-raw.json'), 'utf8'));
const roadsRaw = JSON.parse(fs.readFileSync(path.join(TRUTH_DIR, 'osm-roads-raw.json'), 'utf8'));

const R = 6378137;
const ORIGIN_LAT = 14.4535;
const COS_LAT = Math.cos((ORIGIN_LAT * Math.PI) / 180);

function getElementGeometry(el) {
  if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
    return { center: [el.lon, el.lat], poly: null };
  }
  if (el.type === 'way' && Array.isArray(el.geometry) && el.geometry.length > 0) {
    const pts = el.geometry.map((g) => [g.lon, g.lat]);
    const isClosed =
      pts.length >= 4 &&
      Math.abs(pts[0][0] - pts[pts.length - 1][0]) < 1e-6 &&
      Math.abs(pts[0][1] - pts[pts.length - 1][1]) < 1e-6;
    const ring = isClosed ? pts.slice(0, -1) : pts;
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    return { center: [cx, cy], poly: isClosed ? pts : null, line: !isClosed ? pts : null };
  }
  if (el.type === 'relation' && Array.isArray(el.members)) {
    const outer = el.members.find((m) => m.role === 'outer' && Array.isArray(m.geometry) && m.geometry.length >= 3);
    if (outer) {
      const pts = outer.geometry.map((g) => [g.lon, g.lat]);
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      return { center: [cx, cy], poly: pts };
    }
    const allPts = [];
    for (const m of el.members) {
      if (Array.isArray(m.geometry)) {
        for (const g of m.geometry) allPts.push([g.lon, g.lat]);
      }
    }
    if (allPts.length > 0) {
      const cx = allPts.reduce((s, p) => s + p[0], 0) / allPts.length;
      const cy = allPts.reduce((s, p) => s + p[1], 0) / allPts.length;
      return { center: [cx, cy], poly: null };
    }
  }
  return null;
}

function polygonStats(poly) {
  if (!poly || poly.length < 4) return null;
  const ring = poly.slice(0, -1);
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const ptsM = ring.map((p) => [
    (p[0] - cx) * (Math.PI / 180) * R * COS_LAT,
    (p[1] - cy) * (Math.PI / 180) * R,
  ]);
  // Longest edge angle (CCW from East toward North)
  let bestLen = 0;
  let bestAng = 0;
  for (let i = 0; i < ptsM.length; i++) {
    const a = ptsM[i];
    const b = ptsM[(i + 1) % ptsM.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len > bestLen) {
      bestLen = len;
      bestAng = Math.atan2(dy, dx);
    }
  }
  // Project onto principal axis (bestAng) and perpendicular axis
  const ca = Math.cos(bestAng);
  const sa = Math.sin(bestAng);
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
    lenM: Number((maxU - minU).toFixed(1)),
    widM: Number((maxV - minV).toFixed(1)),
    angRad: Number(bestAng.toFixed(3)),
    angDeg: Number(((bestAng * 180) / Math.PI).toFixed(1)),
    verts: ring.length,
  };
}

const searchSpecs = [
  ['stadium', /stadium|high school|ground|sports|maiden|maidan/i],
  ['biet', /biet|bapuji institute/i],
  ['gmit', /gmit|gm institute|g\.?m\.?\s*institute/i],
  ['jit', /jain institute|\bjit\b/i],
  ['bennedosa', /kottureshwara|benne\s*dosa|dosa/i],
  ['bsc', /channabasappa|\bbsc\b/i],
  ['glasshouse', /glass\s*house/i],
  ['kundavada', /kundavada|kunduvada/i],
  ['clocktower', /clock\s*tower|gandhi\s*circle/i],
  ['jayadeva', /jayadeva/i],
  ['jjmmc', /jjm|j\.?j\.?m|dental/i],
  ['bapujiaudi', /auditorium|samudaya|sabhangana|bapuji/i],
  ['railway', /railway|davanagere|davangere/i],
  ['dcoffice', /dc\s*office|zilladalitha|deputy\s*commissioner|district\s*admin/i],
  ['zpoffice', /zilla\s*panchayat|\bzp\b/i],
  ['palike', /mahanagara|palike|municipal|corporation/i],
  ['durgambika', /durgambika/i],
  ['eshwar', /eshwar|ishwar|linga|shiva/i],
  ['anjaneya', /anjaneya|hanuman/i],
  ['jaintemple', /jain\s*temple|basadi/i],
  ['ssmall', /s\.?s\.?\s*mall|mall/i],
  ['ksrtc', /ksrtc|bus\s*stand|bus\s*station/i],
  ['cghospital', /chigateri|\bcg\s*hospital/i],
  ['bapujihospital', /bapuji\s*hospital/i],
  ['ssims', /ssims|s\.?s\.?\s*institute|hi-?tech|shamnur|ss\s*hospital/i],
  ['ubdt', /ubdt|bdt/i],
  ['avk', /avk|akkamahadevi/i],
  ['tvstation', /tv\s*station|kere|bathikere|lake/i],
  ['saibaba', /sai\s*baba/i],
];

const allElements = [...landmarksRaw.elements, ...buildingsRaw.elements];
const byKey = {};
for (const [key, rx] of searchSpecs) {
  const hits = [];
  const seen = new Set();
  for (const el of allElements) {
    const idKey = `${el.type}/${el.id}`;
    if (seen.has(idKey)) continue;
    const name = el.tags?.name || el.tags?.['name:en'] || el.tags?.alt_name || '';
    const isSpecial =
      (key === 'stadium' && (el.tags?.leisure === 'stadium' || el.tags?.leisure === 'pitch' || el.tags?.building === 'stadium')) ||
      (key === 'railway' && el.tags?.railway === 'station') ||
      (key === 'ksrtc' && el.tags?.amenity === 'bus_station');
    if (rx.test(name) || isSpecial) {
      const geom = getElementGeometry(el);
      if (!geom) continue;
      seen.add(idKey);
      const stats = polygonStats(geom.poly);
      hits.push({
        osmId: idKey,
        name,
        tags: {
          amenity: el.tags?.amenity,
          building: el.tags?.building,
          leisure: el.tags?.leisure,
          railway: el.tags?.railway,
          natural: el.tags?.natural,
          shop: el.tags?.shop,
          office: el.tags?.office,
          levels: el.tags?.['building:levels'],
          height: el.tags?.height,
        },
        center: [Number(geom.center[0].toFixed(5)), Number(geom.center[1].toFixed(5))],
        stats,
      });
    }
  }
  byKey[key] = hits.slice(0, 12);
}

// Waters
const waters = [];
for (const el of landmarksRaw.elements) {
  if (el.tags?.natural === 'water') {
    const geom = getElementGeometry(el);
    if (geom?.poly) {
      waters.push({
        osmId: `${el.type}/${el.id}`,
        name: el.tags?.name || '(unnamed water)',
        center: [Number(geom.center[0].toFixed(5)), Number(geom.center[1].toFixed(5))],
        stats: polygonStats(geom.poly),
      });
    }
  }
}

// Parks & Stadiums/Pitches
const pitches = [];
for (const el of landmarksRaw.elements) {
  if (el.tags?.leisure && ['stadium', 'pitch', 'park', 'sports_centre'].includes(el.tags.leisure)) {
    const geom = getElementGeometry(el);
    if (geom?.poly) {
      pitches.push({
        osmId: `${el.type}/${el.id}`,
        name: el.tags?.name || `(unnamed ${el.tags.leisure})`,
        leisure: el.tags.leisure,
        center: [Number(geom.center[0].toFixed(5)), Number(geom.center[1].toFixed(5))],
        stats: polygonStats(geom.poly),
      });
    }
  }
}

// Building stats
let validPolys = 0, withLevels = 0, withHeight = 0, totalVerts = 0;
let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
for (const el of buildingsRaw.elements) {
  if (el.type === 'way' && Array.isArray(el.geometry) && el.geometry.length >= 4) {
    validPolys++;
    totalVerts += el.geometry.length - 1;
    if (el.tags?.['building:levels']) withLevels++;
    if (el.tags?.height) withHeight++;
    for (const g of el.geometry) {
      if (g.lon < minLng) minLng = g.lon;
      if (g.lon > maxLng) maxLng = g.lon;
      if (g.lat < minLat) minLat = g.lat;
      if (g.lat > maxLat) maxLat = g.lat;
    }
  }
}

const summary = {
  counts: {
    landmarkElements: landmarksRaw.elements.length,
    buildingPolys: validPolys,
    buildingAvgVerts: Number((totalVerts / Math.max(1, validPolys)).toFixed(2)),
    buildingsWithLevels: withLevels,
    buildingsWithHeight: withHeight,
    buildingBbox: [minLng, minLat, maxLng, maxLat].map((n) => Number(n.toFixed(5))),
    roadWays: roadsRaw.elements.length,
    waterPolys: waters.length,
    pitchParkPolys: pitches.length,
  },
  waters,
  pitches: pitches.slice(0, 25),
  landmarkMatches: byKey,
};

fs.writeFileSync(path.join(TRUTH_DIR, 'osm-analysis.json'), JSON.stringify(summary, null, 2));
console.log('SUMMARY COUNTS:', JSON.stringify(summary.counts, null, 2));
console.log('\nWATERS:', JSON.stringify(waters, null, 2));
console.log('\nSTADIUM / PITCHES:', JSON.stringify(pitches.filter((p) => p.leisure === 'stadium' || (p.stats && p.stats.lenM > 70)), null, 2));
