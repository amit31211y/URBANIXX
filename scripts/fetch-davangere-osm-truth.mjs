#!/usr/bin/env node
/**
 * Authoritative OpenStreetMap Overpass + Wikimedia Commons + Street-Level Coverage Fetcher
 * for Davangere, Karnataka, India (Urban BBox: 14.415..14.486 N, 75.870..75.966 E).
 *
 * Outputs verified diagnostic JSON into `.planning/osm-truth/` so all downstream
 * coordinates, polygons, orientations, heights, and attributions trace back to real OSM IDs.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', '.planning', 'osm-truth');
fs.mkdirSync(OUT_DIR, { recursive: true });

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

async function queryOverpass(ql, label) {
  let lastErr = null;
  for (const url of OVERPASS_ENDPOINTS) {
    try {
      console.log(`[Overpass:${label}] POST ${url} ...`);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'DavangereOneGISVerifier/1.0 (https://davangere-one.local)',
        },
        body: `data=${encodeURIComponent(ql)}`,
        signal: AbortSignal.timeout(75000),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
      }
      const data = await res.json();
      console.log(`[Overpass:${label}] OK — ${data.elements?.length ?? 0} elements`);
      return data;
    } catch (err) {
      lastErr = err;
      console.warn(`[Overpass:${label}] Failed on ${url}: ${err.message}`);
    }
  }
  throw lastErr ?? new Error(`All Overpass mirrors failed for ${label}`);
}

const BBOX = '14.412,75.870,14.486,75.966';

// 1. Named landmarks, campuses, stadiums, pitches, hospitals, colleges, stations, temples, parks, waters
const LANDMARKS_QL = `
[out:json][timeout:60];
(
  nwr["name"](${BBOX});
  way["leisure"~"stadium|pitch|sports_centre|park|garden"](${BBOX});
  relation["leisure"~"stadium|pitch|park"](${BBOX});
  way["natural"="water"](${BBOX});
  relation["natural"="water"](${BBOX});
  way["railway"="rail"](14.410,75.860,14.492,75.972);
);
out body geom;
`;

// 2. All mapped OSM building polygons across full urban Davangere
const BUILDINGS_QL = `
[out:json][timeout:60];
(
  way["building"](14.418,75.874,14.484,75.965);
);
out body geom;
`;

// 3. Major road centerlines (primary, secondary, tertiary, trunk, motorway, unclassified)
const ROADS_QL = `
[out:json][timeout:60];
(
  way["highway"~"motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link"](14.415,75.870,14.486,75.966);
);
out body geom;
`;

async function probeWikimediaCommons() {
  const queries = [
    'Davangere Railway Station',
    'Davangere Glass House',
    'Kundavada Lake Davangere',
    'Davangere Clock Tower',
    'BIET Davangere',
    'UBDT Davangere',
    'Durgambika Temple Davangere',
    'Shanti Sagar Sulekere',
    'Davangere Benne Dosa',
    'Davangere University',
    'Bapuji Hospital Davangere',
    'Chigateri Hospital Davangere',
    'GMIT Davangere',
    'Kondajji Davangere',
    'Davangere Stadium',
    'Davangere',
  ];
  const results = {};
  for (const q of queries) {
    try {
      const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=6&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=800&format=json`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'DavangereOneGISVerifier/1.0 (contact@davangere-one.local)' },
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.json();
      const pages = Object.values(data?.query?.pages ?? {});
      results[q] = pages
        .filter((p) => {
          const mime = p.imageinfo?.[0]?.mime ?? '';
          return mime.startsWith('image/') && !mime.includes('svg');
        })
        .map((p) => {
          const info = p.imageinfo[0];
          const meta = info.extmetadata ?? {};
          return {
            title: p.title,
            thumbUrl: info.thumburl ?? info.url,
            fullUrl: info.url,
            descriptionUrl: info.descriptionurl,
            width: info.width,
            height: info.height,
            artist: (meta.Artist?.value ?? '').replace(/<[^>]+>/g, '').trim().slice(0, 120),
            license: (meta.LicenseShortName?.value ?? '').trim(),
            description: (meta.ImageDescription?.value ?? '').replace(/<[^>]+>/g, '').trim().slice(0, 180),
          };
        });
    } catch (err) {
      results[q] = { error: err.message };
    }
  }
  return results;
}

async function probeStreetLevelProviders() {
  const testPts = [
    { name: 'District Stadium', lat: 14.45519, lng: 75.91909 },
    { name: 'Jayadeva Circle', lat: 14.4633, lng: 75.9212 },
    { name: 'Railway Station', lat: 14.46798, lng: 75.91957 },
    { name: 'BIET College', lat: 14.44412, lng: 75.90371 },
    { name: 'Glass House', lat: 14.4495, lng: 75.89403 },
  ];
  const out = [];
  for (const pt of testPts) {
    const entry = { ...pt, kartaview: null, wikimediaGeo: null };
    try {
      const kvRes = await fetch(
        `https://api.openstreetcam.org/2.0/photo/?lat=${pt.lat}&lng=${pt.lng}&radius=500&itemsPerPage=5`,
        {
          headers: { 'User-Agent': 'DavangereOneGISVerifier/1.0' },
          signal: AbortSignal.timeout(12000),
        }
      );
      if (kvRes.ok) {
        const kvJson = await kvRes.json();
        const items = kvJson?.result?.data ?? [];
        entry.kartaview = {
          count: items.length,
          nearest: items[0]
            ? {
                id: items[0].id,
                lat: Number(items[0].lat),
                lng: Number(items[0].lng),
                heading: items[0].heading,
                shotDate: items[0].shotDate,
                thumb: items[0].fileurlLTh ?? items[0].fileurlTh ?? null,
              }
            : null,
        };
      } else {
        entry.kartaview = { status: kvRes.status };
      }
    } catch (e) {
      entry.kartaview = { error: e.message };
    }

    try {
      const wmRes = await fetch(
        `https://commons.wikimedia.org/w/api.php?action=query&list=geosearch&gscoord=${pt.lat}|${pt.lng}&gsradius=1000&gsnamespace=6&gslimit=5&format=json`,
        {
          headers: { 'User-Agent': 'DavangereOneGISVerifier/1.0' },
          signal: AbortSignal.timeout(12000),
        }
      );
      if (wmRes.ok) {
        const wmJson = await wmRes.json();
        entry.wikimediaGeo = wmJson?.query?.geosearch ?? [];
      }
    } catch (e) {
      entry.wikimediaGeo = { error: e.message };
    }
    out.push(entry);
  }
  return out;
}

async function main() {
  const landmarks = await queryOverpass(LANDMARKS_QL, 'landmarks-waters-rails');
  fs.writeFileSync(path.join(OUT_DIR, 'osm-landmarks-raw.json'), JSON.stringify(landmarks));

  const buildings = await queryOverpass(BUILDINGS_QL, 'buildings');
  fs.writeFileSync(path.join(OUT_DIR, 'osm-buildings-raw.json'), JSON.stringify(buildings));

  const roads = await queryOverpass(ROADS_QL, 'roads');
  fs.writeFileSync(path.join(OUT_DIR, 'osm-roads-raw.json'), JSON.stringify(roads));

  console.log('[Wikimedia] Querying verified CC landmark photos...');
  const wm = await probeWikimediaCommons();
  fs.writeFileSync(path.join(OUT_DIR, 'wikimedia-search.json'), JSON.stringify(wm, null, 2));

  console.log('[StreetLevel] Probing KartaView & Wikimedia Geosearch in Davangere...');
  const sv = await probeStreetLevelProviders();
  fs.writeFileSync(path.join(OUT_DIR, 'streetlevel-probe.json'), JSON.stringify(sv, null, 2));

  console.log('ALL FETCHES COMPLETE! Output saved to:', OUT_DIR);
}

main().catch((err) => {
  console.error('FETCH FAILED:', err);
  process.exit(1);
});
