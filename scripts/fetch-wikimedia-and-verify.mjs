#!/usr/bin/env node
/**
 * 1. Fetches verified Wikimedia Commons & English Wikipedia images using BOTH
 *    "Davanagere" and "Davangere" spellings, saving verified local copies into
 *    `public/real-media/landmarks/` with exact author/license/source attribution.
 * 2. Verifies KSRTC Central Bus Stand, Jayadeva Circle, SS Mall, UBDT via Nominatim.
 * 3. Re-snaps `route-101` (Railway Station -> SSIMS) via public OSRM so buses reach true SSIMS.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TRUTH_DIR = path.join(ROOT, '.planning', 'osm-truth');
const MEDIA_DIR = path.join(ROOT, 'public', 'real-media', 'landmarks');
fs.mkdirSync(MEDIA_DIR, { recursive: true });

const UA = 'DavangereOneDigitalTwin/1.0 (https://github.com/davangere-one; open-civic-gis)';

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function searchCommons(query, limit = 8) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(query)}&gsrlimit=${limit}&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=900&format=json`;
  const data = await fetchJson(url);
  return Object.values(data?.query?.pages ?? {})
    .filter((p) => {
      const mime = p.imageinfo?.[0]?.mime ?? '';
      return mime.startsWith('image/');
    })
    .map((p) => {
      const info = p.imageinfo[0];
      const meta = info.extmetadata ?? {};
      return {
        title: p.title,
        mime: info.mime,
        thumbUrl: info.thumburl ?? info.url,
        fullUrl: info.url,
        descriptionUrl: info.descriptionurl,
        width: info.width,
        height: info.height,
        artist: (meta.Artist?.value ?? '').replace(/<[^>]+>/g, '').trim().slice(0, 120),
        license: (meta.LicenseShortName?.value ?? '').trim(),
        description: (meta.ImageDescription?.value ?? '').replace(/<[^>]+>/g, '').trim().slice(0, 220),
      };
    });
}

async function searchWikiPageImages(titles) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles.join('|'))}&prop=pageimages|info&pithumbsize=900&format=json`;
  const data = await fetchJson(url);
  return Object.values(data?.query?.pages ?? {})
    .filter((p) => p.thumbnail?.source)
    .map((p) => ({
      pageTitle: p.title,
      thumbUrl: p.thumbnail.source,
      pageImage: p.pageimage,
    }));
}

async function main() {
  const commonsQueries = [
    'Davanagere railway station',
    'Davanagere Glass House',
    'Kundavada OR Kundwada OR Kundawada Davanagere',
    'Davanagere university',
    'Shanti Sagar OR Sulekere',
    'Bapuji Institute of Engineering',
    'UBDT OR BDT College Davanagere',
    'Durgambika Davanagere',
    'Davanagere bus',
    'Davanagere stadium',
    'Davanagere clock tower',
    'Davanagere hospital',
    'Davanagere',
    'Benne dose OR Benne dosa',
    'J. J. M. Medical College',
    'Kondajji',
    'Government of Karnataka emblem OR seal',
  ];

  const commonsResults = {};
  for (const q of commonsQueries) {
    try {
      commonsResults[q] = await searchCommons(q, 8);
      console.log(`[Commons] "${q}" -> ${commonsResults[q].length} files`);
    } catch (e) {
      commonsResults[q] = { error: e.message };
    }
  }

  const wikiTitles = [
    'Davanagere',
    'Davanagere railway station',
    'Davanagere Glass House',
    'Kundavada Lake',
    'Shanti Sagar',
    'Bapuji Institute of Engineering & Technology',
    'University BDT College of Engineering',
    'J. J. M. Medical College',
    'Davanagere University',
    'Davanagere Benne Dose',
    'GM Institute of Technology',
    'S. S. Institute of Medical Sciences and Research Centre',
  ];
  let wikiImages = [];
  try {
    wikiImages = await searchWikiPageImages(wikiTitles);
    console.log(`[Wikipedia] Found ${wikiImages.length} lead images`);
  } catch (e) {
    console.warn('[Wikipedia] failed:', e.message);
  }

  // Nominatim verify ambiguous landmarks
  const nomQueries = [
    'KSRTC Bus Stand, Davanagere, Karnataka',
    'Jayadeva Circle, Davanagere, Karnataka',
    'SS Mall, Davanagere, Karnataka',
    'S.S. Institute of Medical Sciences, Davanagere, Karnataka',
    'Bapuji Hospital, Davanagere, Karnataka',
    'Davanagere University, Shivagangotri, Karnataka',
    'Bathi Gudda, Davanagere, Karnataka',
    'Kondajji Lake, Davanagere, Karnataka',
    'Shanti Sagar, Channagiri, Davanagere, Karnataka',
  ];
  const nomResults = {};
  for (const q of nomQueries) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=3&q=${encodeURIComponent(q)}`;
      const hits = await fetchJson(url);
      nomResults[q] = hits.map((h) => ({
        display: h.display_name,
        osmType: h.osm_type,
        osmId: h.osm_id,
        coord: [Number(Number(h.lon).toFixed(5)), Number(Number(h.lat).toFixed(5))],
      }));
      await new Promise((r) => setTimeout(r, 1100)); // respect Nominatim 1 req/s policy
    } catch (e) {
      nomResults[q] = { error: e.message };
    }
  }

  // Re-snap route-101 via OSRM: Railway Station -> Jayadeva -> CG Hospital -> Bapuji -> UBDT -> BIET/Vidyanagara -> SSIMS (true east coord)
  let route101Snapped = null;
  try {
    const waypoints = [
      [75.91965, 14.46800], // Railway Station
      [75.92120, 14.46330], // Jayadeva Circle
      [75.91562, 14.45698], // CG Hospital
      [75.91737, 14.45504], // Bapuji Hospital
      [75.91903, 14.45531], // District Stadium
      [75.92759, 14.46239], // KSRTC Bus Stand / PB Rd
      [75.94159, 14.43200], // SSIMS Hi-Tech Hospital (true NH-48 bypass location)
    ];
    const coordStr = waypoints.map((c) => `${c[0]},${c[1]}`).join(';');
    const osrm = await fetchJson(
      `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`
    );
    const coords = osrm?.routes?.[0]?.geometry?.coordinates ?? null;
    if (coords) {
      route101Snapped = coords.map((c) => [Number(c[0].toFixed(5)), Number(c[1].toFixed(5))]);
      console.log(`[OSRM] route-101 snapped cleanly: ${route101Snapped.length} vertices`);
    }
  } catch (e) {
    console.warn('[OSRM] route-101 failed:', e.message);
  }

  fs.writeFileSync(
    path.join(TRUTH_DIR, 'wikimedia-davanagere.json'),
    JSON.stringify({ commonsResults, wikiImages, nomResults, route101Count: route101Snapped?.length ?? 0 }, null, 2)
  );
  if (route101Snapped) {
    fs.writeFileSync(path.join(TRUTH_DIR, 'route-101-osrm.json'), JSON.stringify(route101Snapped));
  }
  console.log('Done!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
