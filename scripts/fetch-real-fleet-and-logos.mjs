import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const LANDMARK_DIR = path.resolve(SCRIPT_DIR, '../public/real-media/landmarks');
const FLEET_DIR = path.resolve(SCRIPT_DIR, '../public/real-media/fleet');
fs.mkdirSync(LANDMARK_DIR, { recursive: true });
fs.mkdirSync(FLEET_DIR, { recursive: true });

const UA = 'DavangereOneSmartCityTwin/1.0 (https://github.com/davangere-one; educational)';

async function searchWikimedia(query, limit = 14) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrsearch', query);
  url.searchParams.set('gsrnamespace', '6');
  url.searchParams.set('gsrlimit', String(limit));
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|mime|size|extmetadata');
  url.searchParams.set('iiurlwidth', '960');
  url.searchParams.set('format', 'json');
  const res = await fetch(url.toString(), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) return [];
  const data = await res.json();
  const pages = Object.values(data?.query?.pages ?? {});
  return pages
    .map((p) => {
      const info = p.imageinfo?.[0];
      if (!info) return null;
      return {
        title: p.title,
        mime: info.mime,
        width: info.width,
        height: info.height,
        url: info.thumburl || info.url,
        fullUrl: info.url,
        sourceUrl: info.descriptionurl,
        author: (info.extmetadata?.Artist?.value || 'Wikimedia Commons contributor').replace(/<[^>]*>/g, '').trim(),
        license: (info.extmetadata?.LicenseShortName?.value || 'CC').replace(/<[^>]*>/g, '').trim(),
      };
    })
    .filter(Boolean);
}

console.log('--- Searching Wikimedia for real Karnataka / KSRTC / Davangere City Buses ---');
const busQueries = [
  'KSRTC Karnataka Sarige bus',
  'KSRTC city bus Karnataka',
  'Davanagere bus KSRTC',
  'BMTC city bus Karnataka',
];
const seenTitles = new Set();
const busResults = [];
for (const q of busQueries) {
  const items = await searchWikimedia(q, 10);
  for (const it of items) {
    if (seenTitles.has(it.title)) continue;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(it.mime)) continue;
    if ((it.width || 0) < 500 || (it.height || 0) < 300) continue;
    if (/volvo|airavat|ambari|club class|sleeper|logo|map|ticket|stop|stand|depot|interior/i.test(it.title)) continue;
    seenTitles.add(it.title);
    busResults.push(it);
  }
}
console.log(`Found ${busResults.length} real Karnataka city/KSRTC bus photos:`);
for (const b of busResults.slice(0, 12)) {
  console.log('  BUS:', b.title, '|', b.license, '|', b.url);
}

console.log('\n--- Searching Wikimedia for real Indian 108 / Karnataka Ambulances ---');
const ambQueries = [
  '108 ambulance India',
  'Arogya Kavacha ambulance Karnataka',
  'Force Traveller ambulance India',
  'ambulance Karnataka India',
];
const ambResults = [];
for (const q of ambQueries) {
  const items = await searchWikimedia(q, 10);
  for (const it of items) {
    if (seenTitles.has(it.title)) continue;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(it.mime)) continue;
    if ((it.width || 0) < 400 || (it.height || 0) < 280) continue;
    if (/logo|icon|sign|map|chart|poster/i.test(it.title)) continue;
    seenTitles.add(it.title);
    ambResults.push(it);
  }
}
console.log(`Found ${ambResults.length} real Indian ambulance photos:`);
for (const a of ambResults.slice(0, 10)) {
  console.log('  AMB:', a.title, '|', a.license, '|', a.url);
}

console.log('\n--- Searching Wikimedia for Official KSRTC / VTU / Institutional Logos ---');
for (const lq of ['KSRTC Karnataka logo', 'Visvesvaraya Technological University logo', 'Davangere University logo', 'Karnataka State Road Transport']) {
  const items = await searchWikimedia(lq, 5);
  for (const it of items) {
    console.log('  LOGO:', lq, '=>', it.title, '|', it.mime, '|', it.url);
  }
}

console.log('\n--- Probing Official Davangere Institution Websites for Authentic Logos ---');
const sites = [
  { key: 'biet', url: 'https://www.bietdvg.edu/' },
  { key: 'ubdt', url: 'https://www.ubdtce.org/' },
  { key: 'jit', url: 'https://www.jitd.in/' },
  { key: 'dvguniv', url: 'https://davangereuniversity.ac.in/' },
  { key: 'avk', url: 'https://avkcollegedvg.com/' },
  { key: 'bsc', url: 'https://bschannabasappa.com/' },
];
for (const s of sites) {
  try {
    const res = await fetch(s.url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(8000),
    });
    const html = await res.text();
    const imgs = [...html.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi)]
      .map((m) => m[1])
      .filter((u) => /logo|emblem|crest|header|brand|biet|ubdt|jit|univ|avk|bsc/i.test(u))
      .slice(0, 6);
    console.log('  SITE', s.key, 'HTTP', res.status, 'FINAL', res.url, 'IMGS:', imgs);
  } catch (err) {
    console.log('  SITE', s.key, 'ERR:', err.message);
  }
}

fs.writeFileSync(
  path.resolve(SCRIPT_DIR, '../.planning/osm-truth/real-fleet-probe.json'),
  JSON.stringify({ busResults, ambResults }, null, 2),
  'utf8'
);
