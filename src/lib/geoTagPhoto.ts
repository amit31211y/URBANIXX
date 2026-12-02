import { DEMO_ROAD_SECTIONS } from '@/domain/roadtraceEngine';
import type { LngLat } from '@/domain/types';

export interface GeoTagMetadata {
  coordinate: LngLat;
  accuracyM: number | null;
  source: 'live_gps' | 'pinned_davangere';
  wardLabel: string;
  capturedAtIso: string;
}

export interface GeoTagOverlayLines {
  header: string;
  locationLine: string;
  coordsLine: string;
  timestampLine: string;
}

function haversineMetersSimple(a: LngLat, b: LngLat): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(Math.max(0, 1 - s)));
}

/**
 * Resolves the nearest documented Davangere ward / road corridor for any GPS point.
 */
export function resolveNearestDavangereWard(coord: LngLat): string {
  let bestLabel = 'Davangere Urban Corridor, Karnataka';
  let bestDist = Infinity;

  for (const sec of DEMO_ROAD_SECTIONS) {
    const dist = haversineMetersSimple(coord, sec.coordinate);
    if (dist < bestDist) {
      bestDist = dist;
      bestLabel = `Ward ${sec.wardNumber} · ${sec.wardName} (${sec.locality})`;
    }
  }

  if (bestDist > 12_000) {
    return `GPS Field Location (${coord[1].toFixed(4)}°N, ${coord[0].toFixed(4)}°E)`;
  }
  return `${bestLabel}, Davangere`;
}

export function formatIstTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  try {
    const formatted = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date);
    return `${formatted} IST`;
  } catch {
    return `${date.toISOString().replace('T', ' ').slice(0, 19)} UTC`;
  }
}

export function formatGeoTagOverlayLines(meta: GeoTagMetadata): GeoTagOverlayLines {
  const latDir = meta.coordinate[1] >= 0 ? 'N' : 'S';
  const lngDir = meta.coordinate[0] >= 0 ? 'E' : 'W';
  const latStr = `${Math.abs(meta.coordinate[1]).toFixed(6)}°${latDir}`;
  const lngStr = `${Math.abs(meta.coordinate[0]).toFixed(6)}°${lngDir}`;
  const accPart =
    meta.source === 'live_gps' && meta.accuracyM !== null
      ? `LIVE GPS ±${Math.round(meta.accuracyM)}m`
      : meta.source === 'live_gps'
      ? 'LIVE DEVICE GPS'
      : 'PINNED DAVANGERE GPS';

  return {
    header: 'URBANIX LIVE GEO-TAGGED EVIDENCE',
    locationLine: meta.wardLabel,
    coordsLine: `LAT ${latStr}   LNG ${lngStr}   |   ${accPart}`,
    timestampLine: `${formatIstTimestamp(meta.capturedAtIso)}   ·   AUTO GEO-STAMPED`,
  };
}

/**
 * Burns a crisp GPS Map Camera style geo-tag footer stamp onto the bottom 13%
 * of a captured photo canvas so coordinates, ward, and IST time are permanently
 * embedded in the evidence image without obscuring the road defect area.
 */
export function stampGeoTagOnCanvas(
  canvas: HTMLCanvasElement,
  meta: GeoTagMetadata
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const lines = formatGeoTagOverlayLines(meta);

  const barH = Math.max(76, Math.min(138, Math.round(h * 0.145)));
  const barY = h - barH;
  const padX = Math.max(14, Math.round(w * 0.022));

  // Translucent dark evidence footer bar
  ctx.save();
  ctx.fillStyle = 'rgba(7, 15, 20, 0.86)';
  ctx.fillRect(0, barY, w, barH);

  // Crisp teal top accent stripe
  ctx.fillStyle = '#14B8A6';
  ctx.fillRect(0, barY, w, Math.max(2, Math.round(h * 0.004)));

  // Left circular GPS radar badge
  const badgeSize = Math.max(42, Math.min(62, barH - 22));
  const badgeX = padX;
  const badgeY = barY + Math.round((barH - badgeSize) / 2);
  ctx.fillStyle = 'rgba(20, 184, 166, 0.18)';
  ctx.strokeStyle = '#14B8A6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeSize, badgeSize, 10);
  ctx.fill();
  ctx.stroke();

  // Crosshair icon inside badge
  const cx = badgeX + badgeSize / 2;
  const cy = badgeY + badgeSize / 2;
  const r = badgeSize * 0.26;
  ctx.strokeStyle = '#5EEAD4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.45, cy);
  ctx.lineTo(cx + r * 1.45, cy);
  ctx.moveTo(cx, cy - r * 1.45);
  ctx.lineTo(cx, cy + r * 1.45);
  ctx.stroke();
  ctx.fillStyle = '#14B8A6';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();

  const textX = badgeX + badgeSize + Math.max(12, Math.round(w * 0.016));
  const maxTextW = Math.max(120, w - textX - padX);

  const fSmall = Math.max(10, Math.min(13, Math.round(barH * 0.145)));
  const fTitle = Math.max(13, Math.min(19, Math.round(barH * 0.21)));
  const fMono = Math.max(11, Math.min(15, Math.round(barH * 0.175)));

  // Line 0: Header eyebrow
  ctx.fillStyle = '#5EEAD4';
  ctx.font = `700 ${fSmall}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(lines.header, textX, barY + Math.round(barH * 0.24), maxTextW);

  // Line 1: Ward / Corridor location
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${fTitle}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  ctx.fillText(lines.locationLine, textX, barY + Math.round(barH * 0.51), maxTextW);

  // Line 2: Exact coordinates + GPS accuracy
  ctx.fillStyle = '#38BDF8';
  ctx.font = `700 ${fMono}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(lines.coordsLine, textX, barY + Math.round(barH * 0.74), maxTextW);

  // Line 3: IST timestamp
  ctx.fillStyle = '#CBD5E1';
  ctx.font = `600 ${fSmall}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(lines.timestampLine, textX, barY + Math.round(barH * 0.92), maxTextW);

  ctx.restore();
}

/**
 * Stamps a captured photo File (e.g. from native mobile camera fallback) with the
 * exact same GPS Map Camera watermark and returns a new JPEG File + preview Data URL.
 */
export async function stampGeoTagOnFile(
  file: File,
  meta: GeoTagMetadata
): Promise<{ file: File; dataUrl: string; meta: GeoTagMetadata }> {
  const bitmap = await createImageBitmap(file);
  const maxW = 1280;
  const scale = bitmap.width > maxW ? maxW / bitmap.width : 1;
  const w = Math.max(320, Math.round(bitmap.width * scale));
  const h = Math.max(240, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  stampGeoTagOnCanvas(canvas, meta);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88)
  );
  const stampedName = `urbanix-geotag-${Date.now()}.jpg`;
  const stampedFile = blob
    ? new File([blob], stampedName, { type: 'image/jpeg', lastModified: Date.now() })
    : file;

  return { file: stampedFile, dataUrl, meta };
}
