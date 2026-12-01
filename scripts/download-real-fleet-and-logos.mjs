import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const LANDMARK_DIR = path.resolve(SCRIPT_DIR, '../public/real-media/landmarks');
const FLEET_DIR = path.resolve(SCRIPT_DIR, '../public/real-media/fleet');
fs.mkdirSync(LANDMARK_DIR, { recursive: true });
fs.mkdirSync(FLEET_DIR, { recursive: true });

const UA = 'DavangereOneSmartCityTwin/1.0 (https://github.com/davangere-one; educational)';

async function fetchWikimediaFileUrl(fileTitle, width = 960) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('titles', fileTitle);
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|extmetadata');
  url.searchParams.set('iiurlwidth', String(width));
  url.searchParams.set('format', 'json');
  const res = await fetch(url.toString(), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) return null;
  const data = await res.json();
  const page = Object.values(data?.query?.pages ?? {})[0];
  const info = page?.imageinfo?.[0];
  if (!info) return null;
  return {
    downloadUrl: info.thumburl || info.url,
    sourceUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(fileTitle)}`,
    author: (info.extmetadata?.Artist?.value || 'Wikimedia Commons contributor').replace(/<[^>]*>/g, '').trim(),
    license: (info.extmetadata?.LicenseShortName?.value || 'CC').replace(/<[^>]*>/g, '').trim(),
  };
}

async function saveUrl(downloadUrl, destPath, extraHeaders = {}) {
  const res = await fetch(downloadUrl, {
    headers: { 'User-Agent': UA, ...extraHeaders },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000) throw new Error(`Too small (${buf.length} bytes)`);
  fs.writeFileSync(destPath, buf);
  return { bytes: buf.length, contentType: res.headers.get('content-type') };
}

// 1. Additional Wikimedia search for 3 more real ordinary KSRTC/Karnataka city buses
async function searchExtraBuses() {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrsearch', 'KSRTC bus Karnataka -Volvo -Airavat -Ambari -sleeper');
  url.searchParams.set('gsrnamespace', '6');
  url.searchParams.set('gsrlimit', '12');
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|mime|width|height|extmetadata');
  url.searchParams.set('iiurlwidth', '960');
  url.searchParams.set('format', 'json');
  const res = await fetch(url.toString(), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) return [];
  const data = await res.json();
  return Object.values(data?.query?.pages ?? {})
    .map((p) => {
      const info = p.imageinfo?.[0];
      if (!info) return null;
      if (!['image/jpeg', 'image/png'].includes(info.mime)) return null;
      if ((info.width || 0) < 500 || (info.height || 0) < 300) return null;
      if (/logo|map|stand|station|depot|interior|route|ticket|scania|mercedes/i.test(p.title)) return null;
      return {
        title: p.title,
        downloadUrl: info.thumburl || info.url,
        sourceUrl: info.descriptionurl,
        author: (info.extmetadata?.Artist?.value || 'Wikimedia Commons contributor').replace(/<[^>]*>/g, '').trim(),
        license: (info.extmetadata?.LicenseShortName?.value || 'CC').replace(/<[^>]*>/g, '').trim(),
      };
    })
    .filter(Boolean);
}

const manifest = { buses: [], ambulances: [], emblems: [] };

// Official Institution Emblems
const directEmblems = [
  { id: 'emblem-biet', url: 'https://www.bietdvg.edu/biet-logo.png', out: 'emblem-biet.png', sourceUrl: 'https://www.bietdvg.edu/', label: 'Official Logo · BIET Davangere' },
  { id: 'emblem-dvguniv', url: 'https://davangereuniversity.ac.in/wp-content/uploads/2024/10/DU-Logo-U1-2-800x124.png', out: 'emblem-dvguniv.png', sourceUrl: 'https://davangereuniversity.ac.in/', label: 'Official Emblem · Davangere University' },
];
for (const e of directEmblems) {
  try {
    const r = await saveUrl(e.url, path.join(LANDMARK_DIR, e.out), { 'User-Agent': 'Mozilla/5.0' });
    manifest.emblems.push({ ...e, localUrl: `/real-media/landmarks/${e.out}`, ...r });
    console.log('EMBLEM OK:', e.out, r.bytes);
  } catch (err) {
    console.log('EMBLEM FAIL:', e.out, err.message);
  }
}

try {
  const ksrtc = await fetchWikimediaFileUrl('File:Karnataka State Road Transport Corporation (KSRTC) logo.png', 512);
  if (ksrtc) {
    const r = await saveUrl(ksrtc.downloadUrl, path.join(LANDMARK_DIR, 'emblem-ksrtc.png'));
    manifest.emblems.push({
      id: 'emblem-ksrtc',
      localUrl: '/real-media/landmarks/emblem-ksrtc.png',
      label: 'Official Emblem · KSRTC Karnataka',
      sourceUrl: ksrtc.sourceUrl,
      ...r,
    });
    console.log('EMBLEM OK: emblem-ksrtc.png', r.bytes);
  }
} catch (err) {
  console.log('KSRTC EMBLEM FAIL:', err.message);
}

// Real Karnataka / KSRTC City Buses (non-AI!)
const wmBusTitles = [
  'File:KSRTC Karnataka SARIGE Buses(Eicher and Ashok Leyland).png',
  'File:Karnataka Sarige BSVI ashok leyland bus.png',
  'File:KSRTC Gramantara Sarige.png',
  'File:KSRTC Jnnurm green city bus at M G Road in Mangalore.jpg',
];
const extraBuses = await searchExtraBuses();
for (const eb of extraBuses) {
  if (!wmBusTitles.includes(eb.title) && wmBusTitles.length < 7) {
    wmBusTitles.push(eb.title);
  }
}
let bIdx = 1;
for (const title of wmBusTitles) {
  try {
    const meta = await fetchWikimediaFileUrl(title, 960);
    if (!meta) continue;
    const ext = title.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
    const fileName = `ksrtc-city-bus-${bIdx}.${ext}`;
    const r = await saveUrl(meta.downloadUrl, path.join(FLEET_DIR, fileName));
    manifest.buses.push({
      id: `bus-photo-${bIdx}`,
      localUrl: `/real-media/fleet/${fileName}`,
      title: title.replace(/^File:/, '').replace(/\.[^.]+$/, ''),
      author: meta.author,
      license: meta.license,
      sourceUrl: meta.sourceUrl,
      bytes: r.bytes,
    });
    console.log('BUS PHOTO OK:', fileName, title, r.bytes);
    bIdx += 1;
  } catch (err) {
    console.log('BUS PHOTO FAIL:', title, err.message);
  }
}

// Real Indian 108 / Karnataka Ambulances (non-AI!)
const wmAmbTitles = [
  'File:The 108 Ambulance.jpg',
  'File:Health for All Ambulance AP.jpg',
  'File:Force Traveller Kuoni ambulance, 2008.JPG',
  'File:Ambulance - Force Motors - Traveller - Kolkata 2015-02-06 5789.JPG',
  'File:Ambulance - Force Motors - Traveller - Kolkata 2015-02-06 5788.JPG',
  'File:Ambulance parked in RGMH.jpg',
  'File:Ambulance used by Narayana Health Group, India.jpg',
  'File:AIIMS Bhopal Ambulance.jpg',
];
let aIdx = 1;
for (const title of wmAmbTitles) {
  try {
    const meta = await fetchWikimediaFileUrl(title, 960);
    if (!meta) continue;
    const fileName = `indian-108-ambulance-${aIdx}.jpg`;
    const r = await saveUrl(meta.downloadUrl, path.join(FLEET_DIR, fileName));
    manifest.ambulances.push({
      id: `amb-photo-${aIdx}`,
      localUrl: `/real-media/fleet/${fileName}`,
      title: title.replace(/^File:/, '').replace(/\.[^.]+$/, ''),
      author: meta.author,
      license: meta.license,
      sourceUrl: meta.sourceUrl,
      bytes: r.bytes,
    });
    console.log('AMB PHOTO OK:', fileName, title, r.bytes);
    aIdx += 1;
  } catch (err) {
    console.log('AMB PHOTO FAIL:', title, err.message);
  }
}

fs.writeFileSync(
  path.resolve(SCRIPT_DIR, '../.planning/osm-truth/real-fleet-manifest.json'),
  JSON.stringify(manifest, null, 2),
  'utf8'
);
console.log(`DONE: ${manifest.emblems.length} emblems, ${manifest.buses.length} real bus photos, ${manifest.ambulances.length} real ambulance photos`);
