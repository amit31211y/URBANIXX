/**
 * Pure TypeScript Binary JPEG EXIF & GPS Metadata Extractor (Zero Dependencies).
 *
 * Works identically in browsers (from File.arrayBuffer()) and Node.js server routes
 * (from base64 data URLs). Extracts:
 * - Camera Make & Model (detects Canon / Nikon / Sony / Fujifilm / DJI DSLR & drones)
 * - DateTimeOriginal (rejects recycled photos captured before the citizen filed the defect)
 * - GPSLatitude & GPSLongitude (exact coordinates embedded by GPS-enabled DSLRs/drones/phones)
 * - Flags stripped/re-saved screenshots & WhatsApp downloads that lack EXIF headers.
 */

import type { LngLat } from '@/domain/types';

export interface ParsedExifMetadata {
  hasExif: boolean;
  cameraMake: string | null;
  cameraModel: string | null;
  isExternalDslrOrDrone: boolean;
  dateTimeOriginalIso: string | null;
  gpsCoordinate: LngLat | null;
  summary: string;
}

const EXTERNAL_CAMERA_REGEX =
  /canon|nikon|sony|ilce|fujifilm|lumix|panasonic|olympus|om digital|pentax|leica|hasselblad|dji|gopro|insta360|ricoh|kodak|eos|alpha|powershot|cyber-shot/i;

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  const max = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < max; i += 1) {
    const code = view.getUint8(i);
    if (code === 0) break;
    if (code >= 32 && code <= 126) out += String.fromCharCode(code);
  }
  return out.trim();
}

function readRational(view: DataView, offset: number, littleEndian: boolean): number {
  if (offset + 8 > view.byteLength) return 0;
  const num = view.getUint32(offset, littleEndian);
  const den = view.getUint32(offset + 4, littleEndian);
  if (den === 0) return 0;
  return num / den;
}

function parseExifDateToIso(raw: string | null): string | null {
  if (!raw) return null;
  // Standard EXIF format: "YYYY:MM:DD HH:MM:SS"
  const m = raw.match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  const parsed = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}+05:30`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function readIfdEntries(
  view: DataView,
  tiffStart: number,
  ifdOffset: number,
  littleEndian: boolean
): Map<number, { type: number; count: number; valueOffset: number; rawOffset: number }> {
  const map = new Map<
    number,
    { type: number; count: number; valueOffset: number; rawOffset: number }
  >();
  const start = tiffStart + ifdOffset;
  if (start + 2 > view.byteLength) return map;
  const count = view.getUint16(start, littleEndian);
  for (let i = 0; i < count; i += 1) {
    const entryOffset = start + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    const type = view.getUint16(entryOffset + 2, littleEndian);
    const valCount = view.getUint32(entryOffset + 4, littleEndian);
    const rawOffset = entryOffset + 8;
    const typeSize = type === 1 || type === 2 || type === 7 ? 1 : type === 3 ? 2 : type === 4 ? 4 : type === 5 ? 8 : 1;
    const byteLen = valCount * typeSize;
    const valueOffset =
      byteLen <= 4 ? rawOffset : tiffStart + view.getUint32(rawOffset, littleEndian);
    map.set(tag, { type, count: valCount, valueOffset, rawOffset });
  }
  return map;
}

export function parseJpegExifFromBuffer(buffer: ArrayBuffer): ParsedExifMetadata {
  const empty: ParsedExifMetadata = {
    hasExif: false,
    cameraMake: null,
    cameraModel: null,
    isExternalDslrOrDrone: false,
    dateTimeOriginalIso: null,
    gpsCoordinate: null,
    summary: 'No EXIF header detected (re-compressed / screenshot / gallery strip).',
  };

  if (buffer.byteLength < 16) return empty;
  const view = new DataView(buffer);
  // JPEG SOI marker 0xFFD8
  if (view.getUint16(0, false) !== 0xffd8) return empty;

  let offset = 2;
  while (offset + 4 < view.byteLength) {
    if (view.getUint8(offset) !== 0xff) break;
    const marker = view.getUint8(offset + 1);
    if (marker === 0xda || marker === 0xd9) break; // SOS or EOI
    const segLen = view.getUint16(offset + 2, false);
    if (segLen < 2 || offset + 2 + segLen > view.byteLength) break;

    // APP1 marker (0xE1) with "Exif\0\0"
    if (marker === 0xe1 && segLen > 12) {
      const exifHeader = readAscii(view, offset + 4, 4);
      if (exifHeader === 'Exif') {
        const tiffStart = offset + 10;
        const endianMark = view.getUint16(tiffStart, false);
        const littleEndian = endianMark === 0x4949;
        if (endianMark !== 0x4949 && endianMark !== 0x4d4d) return empty;

        const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
        const ifd0 = readIfdEntries(view, tiffStart, firstIfdOffset, littleEndian);

        const makeEntry = ifd0.get(0x010f);
        const modelEntry = ifd0.get(0x0110);
        const dtEntry = ifd0.get(0x0132);

        const cameraMake = makeEntry ? readAscii(view, makeEntry.valueOffset, makeEntry.count) : null;
        const cameraModel = modelEntry
          ? readAscii(view, modelEntry.valueOffset, modelEntry.count)
          : null;
        let rawDateTime = dtEntry ? readAscii(view, dtEntry.valueOffset, dtEntry.count) : null;

        // Exif SubIFD (0x8769) for DateTimeOriginal (0x9003)
        const exifPtr = ifd0.get(0x8769);
        if (exifPtr) {
          const exifIfdOffset = view.getUint32(exifPtr.rawOffset, littleEndian);
          const exifIfd = readIfdEntries(view, tiffStart, exifIfdOffset, littleEndian);
          const dto = exifIfd.get(0x9003) ?? exifIfd.get(0x9004);
          if (dto) {
            rawDateTime = readAscii(view, dto.valueOffset, dto.count) || rawDateTime;
          }
        }

        // GPS Info IFD (0x8825)
        let gpsCoordinate: LngLat | null = null;
        const gpsPtr = ifd0.get(0x8825);
        if (gpsPtr) {
          const gpsIfdOffset = view.getUint32(gpsPtr.rawOffset, littleEndian);
          const gpsIfd = readIfdEntries(view, tiffStart, gpsIfdOffset, littleEndian);
          const latRefEntry = gpsIfd.get(0x0001);
          const latEntry = gpsIfd.get(0x0002);
          const lngRefEntry = gpsIfd.get(0x0003);
          const lngEntry = gpsIfd.get(0x0004);

          if (latEntry && lngEntry && latEntry.count >= 3 && lngEntry.count >= 3) {
            const latD = readRational(view, latEntry.valueOffset, littleEndian);
            const latM = readRational(view, latEntry.valueOffset + 8, littleEndian);
            const latS = readRational(view, latEntry.valueOffset + 16, littleEndian);
            const lngD = readRational(view, lngEntry.valueOffset, littleEndian);
            const lngM = readRational(view, lngEntry.valueOffset + 8, littleEndian);
            const lngS = readRational(view, lngEntry.valueOffset + 16, littleEndian);

            const latRef = latRefEntry ? readAscii(view, latRefEntry.valueOffset, 2) : 'N';
            const lngRef = lngRefEntry ? readAscii(view, lngRefEntry.valueOffset, 2) : 'E';

            let lat = latD + latM / 60 + latS / 3600;
            let lng = lngD + lngM / 60 + lngS / 3600;
            if (latRef.toUpperCase().startsWith('S')) lat = -lat;
            if (lngRef.toUpperCase().startsWith('W')) lng = -lng;

            if (
              Number.isFinite(lat) &&
              Number.isFinite(lng) &&
              Math.abs(lat) > 0.001 &&
              Math.abs(lng) > 0.001 &&
              Math.abs(lat) <= 90 &&
              Math.abs(lng) <= 180
            ) {
              gpsCoordinate = [Number(lng.toFixed(6)), Number(lat.toFixed(6))];
            }
          }
        }

        const dateTimeOriginalIso = parseExifDateToIso(rawDateTime);
        const deviceStr = `${cameraMake ?? ''} ${cameraModel ?? ''}`.trim();
        const isExternalDslrOrDrone = EXTERNAL_CAMERA_REGEX.test(deviceStr);

        const parts = [
          deviceStr ? `Camera: ${deviceStr}` : 'EXIF Header Present',
          isExternalDslrOrDrone ? '(DSLR / External Camera)' : '',
          gpsCoordinate
            ? `EXIF GPS: ${gpsCoordinate[1].toFixed(5)}°N, ${gpsCoordinate[0].toFixed(5)}°E`
            : 'No Embedded GPS EXIF',
          dateTimeOriginalIso ? `Shot: ${dateTimeOriginalIso.slice(0, 16).replace('T', ' ')}` : '',
        ].filter(Boolean);

        return {
          hasExif: true,
          cameraMake,
          cameraModel,
          isExternalDslrOrDrone,
          dateTimeOriginalIso,
          gpsCoordinate,
          summary: parts.join(' · '),
        };
      }
    }

    offset += 2 + segLen;
  }

  return empty;
}

export function parseJpegExifFromDataUrl(dataUrl: string): ParsedExifMetadata {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return parseJpegExifFromBuffer(new ArrayBuffer(0));
  }
  const b64 = dataUrl.slice(commaIdx + 1);
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    return parseJpegExifFromBuffer(ab);
  }
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return parseJpegExifFromBuffer(bytes.buffer);
}
