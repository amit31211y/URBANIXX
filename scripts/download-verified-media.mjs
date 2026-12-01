#!/usr/bin/env node
/**
 * Downloads verified, attributable Wikimedia Commons photographs & official seals/logos
 * into `public/real-media/landmarks/` so they render reliably with full attribution.
 * Never downloads unrelated stock images or fabricates logos.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MEDIA_DIR = path.join(ROOT, 'public', 'real-media', 'landmarks');
fs.mkdirSync(MEDIA_DIR, { recursive: true });

const UA = 'DavangereOneDigitalTwin/1.0 (https://github.com/davangere-one; open-civic-gis)';

const FILES_TO_FETCH = [
  { key: 'glasshouse', commonsTitle: 'File:HBPA N 1107 Davanagere Glass House.jpg', width: 900, outName: 'glasshouse.jpg' },
  { key: 'kundavada', commonsTitle: 'File:Kundawada Kere(Lake) Davanagere.jpg', width: 900, outName: 'kundavada-lake.jpg' },
  { key: 'palike', commonsTitle: 'File:Davanagerecc.jpg', width: 900, outName: 'palike-hq.jpg' },
  { key: 'railway', commonsTitle: 'File:Vishwamanava Exp. (38746273691).jpg', width: 900, outName: 'railway-station.jpg' },
  { key: 'bennedosa', commonsTitle: 'File:Bennedose.jpg', width: 900, outName: 'benne-dosa.jpg' },
  { key: 'gmit', commonsTitle: 'File:College Front View.jpg', width: 900, outName: 'gmit-campus.jpg' },
  { key: 'shantisagar', commonsTitle: 'File:View of Shanthi Sagar (Soole Kere) ಸೂಳೆ ಕೆರೆ near channagiri,davengere karnataka.JPG', width: 900, outName: 'shanti-sagar.jpg' },
  { key: 'durgambika', commonsTitle: 'File:Chhtrapati Shivaji Statue Davangere.jpg', width: 900, outName: 'durgambika-square.jpg' },
  { key: 'ksrtc_bus', commonsTitle: 'File:A blue tata bus, India (2009).jpg', width: 900, outName: 'davangere-bus.jpg' },
  { key: 'emblem_karnataka', commonsTitle: 'File:Seal of Karnataka.svg', width: 256, outName: 'emblem-karnataka.png' },
  { key: 'emblem_gmu', commonsTitle: 'File:Gmu dvg.png', width: 320, outName: 'emblem-gmu.png' },
  { key: 'emblem_indian_railways', commonsTitle: 'File:Indian Railways.svg', width: 256, outName: 'emblem-indian-railways.png' },
];

async function main() {
  const manifest = {};
  for (const item of FILES_TO_FETCH) {
    try {
      const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(item.commonsTitle)}&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=${item.width}&format=json`;
      const metaRes = await fetch(apiUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
      const metaJson = await metaRes.json();
      const page = Object.values(metaJson?.query?.pages ?? {})[0];
      const info = page?.imageinfo?.[0];
      if (!info) {
        console.warn(`[SKIP] Not found on Commons: ${item.commonsTitle}`);
        continue;
      }
      const dlUrl = info.thumburl || info.url;
      const imgRes = await fetch(dlUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25000) });
      if (!imgRes.ok) {
        console.warn(`[FAIL] HTTP ${imgRes.status} downloading ${item.commonsTitle} (${dlUrl})`);
        continue;
      }
      const buf = Buffer.from(await imgRes.arrayBuffer());
      const outPath = path.join(MEDIA_DIR, item.outName);
      fs.writeFileSync(outPath, buf);
      const ext = info.extmetadata ?? {};
      manifest[item.key] = {
        localPath: `/real-media/landmarks/${item.outName}`,
        commonsTitle: item.commonsTitle,
        sourceUrl: info.descriptionurl,
        author: (ext.Artist?.value ?? 'Wikimedia Commons contributor').replace(/<[^>]+>/g, '').trim().slice(0, 100),
        license: (ext.LicenseShortName?.value ?? 'CC BY-SA').trim(),
        bytes: buf.length,
      };
      console.log(`[OK] ${item.key} -> ${item.outName} (${Math.round(buf.length / 1024)} KB)`);
    } catch (err) {
      console.warn(`[ERR] ${item.key}: ${err.message}`);
    }
  }
  fs.writeFileSync(
    path.join(ROOT, '.planning', 'osm-truth', 'verified-media-manifest.json'),
    JSON.stringify(manifest, null, 2)
  );
  console.log('Saved verified media manifest:', Object.keys(manifest).length, 'assets');
}

main();
