import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(SCRIPT_DIR, '../public/real-media/landmarks');
fs.mkdirSync(OUT_DIR, { recursive: true });

const DOWNLOADS = [
  { url: 'https://www.jjmmc.org/images/main-logo.jpg', out: 'emblem-jjmmc-bapuji.jpg' },
  { url: 'https://www.ssimsrc.com/assets/images/logo.png', out: 'emblem-ssims.png' },
];

for (const item of DOWNLOADS) {
  try {
    const res = await fetch(item.url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      console.log('FAIL', item.url, res.status);
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const dest = path.join(OUT_DIR, item.out);
    fs.writeFileSync(dest, buf);
    console.log('SAVED', dest, `${buf.length} bytes`, res.headers.get('content-type'));
  } catch (err) {
    console.log('ERR', item.url, err.message);
  }
}
