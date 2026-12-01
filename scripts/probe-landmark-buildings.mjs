#!/usr/bin/env node
/**
 * Finds exact OSM building footprints near each Davangere landmark so we verify
 * exact building polygon centroids, dimensions, and orientations for all urban landmarks.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TRUTH_DIR = path.resolve(__dirname, '..', '.planning', 'osm-truth');
const buildings = JSON.parse(fs.readFileSync(path.join(TRUTH_DIR, 'osm-buildings-raw.json'), 'utf8')).elements;
const landmarks = JSON.parse(fs.readFileSync(path.join(TRUTH_DIR, 'osm-landmarks-raw.json'), 'utf8')).elements;

const R = 6378137;
const COS_LAT = Math.cos((14.4535 * Math.PI) / 180);

function distM(a, b) {
  const dx = (b[0] - a[0]) * (Math.PI / 180) * R * COS_LAT;
  const dy = (b[1] - a[1]) * (Math.PI / 180) * R;
  return Math.hypot(dx, dy);
}

function wayCenterAndSize(el) {
  if (!Array.isArray(el.geometry) || el.geometry.length < 4) return null;
  const ring = el.geometry.slice(0, -1).map((g) => [g.lon, g.lat]);
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const ptsM = ring.map((p) => [
    (p[0] - cx) * (Math.PI / 180) * R * COS_LAT,
    (p[1] - cy) * (Math.PI / 180) * R,
  ]);
  let bestLen = 0, bestAng = 0;
  for (let i = 0; i < ptsM.length; i++) {
    const a = ptsM[i], b = ptsM[(i + 1) % ptsM.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > bestLen) { bestLen = len; bestAng = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  }
  const ca = Math.cos(bestAng), sa = Math.sin(bestAng);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [x, y] of ptsM) {
    const u = x * ca + y * sa, v = -x * sa + y * ca;
    minU = Math.min(minU, u); maxU = Math.max(maxU, u);
    minV = Math.min(minV, v); maxV = Math.max(maxV, v);
  }
  return {
    osmId: `way/${el.id}`,
    name: el.tags?.name || '',
    tags: el.tags,
    center: [Number(cx.toFixed(5)), Number(cy.toFixed(5))],
    lenM: Number((maxU - minU).toFixed(1)),
    widM: Number((maxV - minV).toFixed(1)),
    angRad: Number(bestAng.toFixed(3)),
    areaM2: Number(((maxU - minU) * (maxV - minV)).toFixed(0)),
    verts: ring.length,
  };
}

const bStats = buildings.map(wayCenterAndSize).filter(Boolean);

const probes = [
  ['fly-ksrtc (PB Rd)', [75.9254, 14.4618], 400],
  ['fly-ksrtc (KSRTC New Stand ~PB Rd)', [75.9278, 14.4622], 350],
  ['fly-jayadeva', [75.9212, 14.4633], 120],
  ['fly-clocktower', [75.91993, 14.46961], 100],
  ['fly-railway', [75.91957, 14.46798], 180],
  ['fly-glasshouse', [75.89403, 14.44950], 180],
  ['fly-ssmall', [75.90565, 14.45504], 120],
  ['fly-ssims', [75.94159, 14.43200], 250],
  ['fly-ubdt', [75.91795, 14.45252], 180],
  ['fly-bennedosa', [75.91527, 14.45369], 80],
  ['fly-bapujiauditorium', [75.90214, 14.44866], 180],
  ['fly-saibaba', [75.91006, 14.45824], 120],
  ['fly-anjaneyatemple', [75.89845, 14.44065], 120],
  ['fly-eshwar', [75.92050, 14.45180], 100],
];

for (const [label, pt, rad] of probes) {
  const near = bStats
    .map((b) => ({ ...b, distM: Math.round(distM(pt, b.center)) }))
    .filter((b) => b.distM <= rad && b.areaM2 >= 180)
    .sort((a, b) => a.distM - b.distM)
    .slice(0, 5);
  console.log(`\n=== ${label} (${pt[0]}, ${pt[1]}) ===`);
  for (const n of near) {
    console.log(
      `  ${n.osmId} d=${n.distM}m [${n.center[0]}, ${n.center[1]}] ${n.lenM}x${n.widM}m ang=${n.angRad} v=${n.verts} name="${n.name}" bldg=${n.tags?.building} lvls=${n.tags?.['building:levels'] ?? '-'}`
    );
  }
}

// Check any named bus stand / stadium / roundabout nodes around KSRTC & Jayadeva
console.log('\n=== NAMED NODES AROUND JAYADEVA & KSRTC ===');
for (const el of landmarks) {
  if (!el.tags?.name) continue;
  const c = el.type === 'node' ? [el.lon, el.lat] : el.geometry?.[0] ? [el.geometry[0].lon, el.geometry[0].lat] : null;
  if (!c) continue;
  if (distM([75.9265, 14.4622], c) < 500 && /bus|ksrtc|stand|terminal|private|depot/i.test(el.tags.name)) {
    console.log(`  ${el.type}/${el.id} "${el.tags.name}" [${c[0].toFixed(5)}, ${c[1].toFixed(5)}]`, el.tags);
  }
  if (distM([75.9212, 14.4633], c) < 250 && /jayadeva|circle/i.test(el.tags.name)) {
    console.log(`  ${el.type}/${el.id} "${el.tags.name}" [${c[0].toFixed(5)}, ${c[1].toFixed(5)}]`, el.tags);
  }
}
