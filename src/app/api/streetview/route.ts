import { NextRequest, NextResponse } from 'next/server';
import { geodesicDistanceMeters } from '@/domain/geoProjection';
import {
  buildGoogleStreetViewEmbedUrl,
  buildOfficialGoogleSatelliteUrl,
  buildOfficialGoogleStreetViewUrl,
  computeCompassBearingDeg,
  validateWgs84Coordinate,
  type StreetViewResolutionResult,
} from '@/domain/streetViewResolver';
import type { LngLat } from '@/domain/types';

export const dynamic = 'force-dynamic';

function stripHtml(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

interface GoogleSvMetadataResponse {
  status: string;
  pano_id?: string;
  date?: string;
  copyright?: string;
  location?: { lat: number; lng: number };
}

interface WikimediaGeoPage {
  pageid: number;
  title: string;
  coordinates?: Array<{ lat: number; lon: number }>;
  imageinfo?: Array<{
    url?: string;
    thumburl?: string;
    descriptionurl?: string;
    mime?: string;
    extmetadata?: {
      Artist?: { value?: string };
      LicenseShortName?: { value?: string };
      DateTimeOriginal?: { value?: string };
      ObjectName?: { value?: string };
    };
  }>;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const latStr = searchParams.get('lat');
  const lngStr = searchParams.get('lng');
  if (!latStr || latStr.trim() === '' || !lngStr || lngStr.trim() === '') {
    return NextResponse.json(
      {
        error:
          'Missing WGS84 coordinates. Both numeric lat (-90..90) and lng (-180..180) query parameters are required.',
      },
      { status: 400 }
    );
  }
  const latRaw = Number(latStr);
  const lngRaw = Number(lngStr);
  const label = (searchParams.get('label') ?? 'Selected Davangere Location').slice(0, 140);
  const radiusParam = Number(searchParams.get('radius') ?? '350');
  const radius = Number.isFinite(radiusParam)
    ? Math.max(50, Math.min(1000, Math.round(radiusParam)))
    : 350;

  const requestedCoordinate = validateWgs84Coordinate(lngRaw, latRaw);
  if (!requestedCoordinate) {
    return NextResponse.json(
      {
        error:
          'Invalid WGS84 coordinates. Provide valid numeric lat (-90..90) and lng (-180..180) query parameters.',
      },
      { status: 400 }
    );
  }

  const officialSatelliteUrl = buildOfficialGoogleSatelliteUrl(requestedCoordinate);
  const defaultGoogleSvUrl = buildOfficialGoogleStreetViewUrl(requestedCoordinate, 0);

  // Tier 1: Google Street View Static Metadata API
  // Security boundary: server-only GOOGLE_MAPS_API_KEY is NEVER returned in client embedUrl;
  // only Referer-restricted public/user keys (headerKey or NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) may populate embedUrl.
  const headerKey = request.headers.get('x-google-maps-key')?.trim() ?? '';
  const publicEmbedKey = headerKey || (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? '');
  const metadataKey = process.env.GOOGLE_MAPS_API_KEY?.trim() || publicEmbedKey;

  let googleStatusNote = '';
  if (metadataKey) {
    try {
      const metaUrl = new URL('https://maps.googleapis.com/maps/api/streetview/metadata');
      metaUrl.searchParams.set(
        'location',
        `${requestedCoordinate[1].toFixed(6)},${requestedCoordinate[0].toFixed(6)}`
      );
      metaUrl.searchParams.set('radius', String(radius));
      metaUrl.searchParams.set('source', 'outdoor');
      metaUrl.searchParams.set('key', metadataKey);

      const res = await fetch(metaUrl.toString(), {
        signal: AbortSignal.timeout(6500),
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as GoogleSvMetadataResponse;
        if (
          data.status === 'OK' &&
          data.pano_id &&
          data.location &&
          Number.isFinite(data.location.lat) &&
          Number.isFinite(data.location.lng)
        ) {
          const panoCoordinate: LngLat = [data.location.lng, data.location.lat];
          const distanceMeters = Math.round(
            geodesicDistanceMeters(requestedCoordinate, panoCoordinate)
          );
          const headingDeg = computeCompassBearingDeg(panoCoordinate, requestedCoordinate);
          const payload: StreetViewResolutionResult = {
            requestedCoordinate,
            label,
            available: true,
            provider: 'google_street_view',
            providerLabel: publicEmbedKey
              ? 'Google Street View 360° (Verified Pano ID)'
              : 'Google Street View Metadata Verified (External 360° Ready)',
            searchRadiusMeters: radius,
            panoId: data.pano_id,
            panoCoordinate,
            distanceMeters,
            headingDeg,
            captureDate: data.date,
            embedUrl: publicEmbedKey
              ? buildGoogleStreetViewEmbedUrl(
                  publicEmbedKey,
                  requestedCoordinate,
                  headingDeg,
                  data.pano_id
                )
              : undefined,
            officialGoogleMapsUrl: buildOfficialGoogleStreetViewUrl(
              panoCoordinate,
              headingDeg,
              data.pano_id
            ),
            officialSatelliteUrl,
            unavailableReason: publicEmbedKey
              ? undefined
              : 'Verified panorama found via server metadata key. Configure NEXT_PUBLIC_GOOGLE_MAPS_API_KEY (or paste a browser-restricted key) for in-frame embedding, or launch exact 360° panorama directly in Google Maps.',
          };
          return NextResponse.json(payload);
        }
        googleStatusNote = `Google Street View metadata returned "${data.status}" within ${radius} m.`;
      }
    } catch {
      googleStatusNote = 'Google Street View metadata lookup timed out.';
    }
  }

  // Tier 2: Mapillary Graph API v4 (if MAPILLARY_ACCESS_TOKEN is configured in env)
  const mapillaryToken = process.env.MAPILLARY_ACCESS_TOKEN?.trim();
  if (mapillaryToken) {
    try {
      const latDelta = radius / 111_000;
      const lngDelta = latDelta / Math.max(0.2, Math.cos((requestedCoordinate[1] * Math.PI) / 180));
      const bbox = [
        (requestedCoordinate[0] - lngDelta).toFixed(6),
        (requestedCoordinate[1] - latDelta).toFixed(6),
        (requestedCoordinate[0] + lngDelta).toFixed(6),
        (requestedCoordinate[1] + latDelta).toFixed(6),
      ].join(',');
      const mpUrl = `https://graph.mapillary.com/images?access_token=${encodeURIComponent(
        mapillaryToken
      )}&fields=id,captured_at,compass_angle,computed_geometry,thumb_1024_url&bbox=${bbox}&limit=15`;
      const res = await fetch(mpUrl, { signal: AbortSignal.timeout(5500), cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as {
          data?: Array<{
            id: string;
            captured_at?: number;
            thumb_1024_url?: string;
            computed_geometry?: { coordinates?: [number, number] };
          }>;
        };
        let best:
          | {
              id: string;
              coord: LngLat;
              dist: number;
              thumb?: string;
              capturedAt?: string;
            }
          | null = null;
        for (const item of json.data ?? []) {
          const coords = item.computed_geometry?.coordinates;
          if (!coords || coords.length < 2) continue;
          const valid = validateWgs84Coordinate(coords[0], coords[1]);
          if (!valid) continue;
          const dist = geodesicDistanceMeters(requestedCoordinate, valid);
          if (dist <= radius && (!best || dist < best.dist)) {
            best = {
              id: item.id,
              coord: valid,
              dist,
              thumb: item.thumb_1024_url,
              capturedAt: item.captured_at
                ? new Date(item.captured_at).toISOString().slice(0, 10)
                : undefined,
            };
          }
        }
        if (best) {
          const headingDeg = computeCompassBearingDeg(best.coord, requestedCoordinate);
          const payload: StreetViewResolutionResult = {
            requestedCoordinate,
            label,
            available: true,
            provider: 'mapillary',
            providerLabel: 'Mapillary Open Street-Level Imagery',
            searchRadiusMeters: radius,
            panoId: best.id,
            panoCoordinate: best.coord,
            distanceMeters: Math.round(best.dist),
            headingDeg,
            captureDate: best.capturedAt,
            photoUrl: best.thumb,
            embedUrl: `https://www.mapillary.com/embed?image_key=${encodeURIComponent(best.id)}&style=photo`,
            officialGoogleMapsUrl: buildOfficialGoogleStreetViewUrl(
              requestedCoordinate,
              headingDeg
            ),
            officialSatelliteUrl,
          };
          return NextResponse.json(payload);
        }
      }
    } catch {
      // Fall through cleanly to Tier 3
    }
  }

  // Tier 3: Wikimedia Commons Geosearch (documented zero-key open geotagged street-level photos)
  const wmRadius = Math.min(500, Math.max(250, radius));
  try {
    const wmUrl = new URL('https://commons.wikimedia.org/w/api.php');
    wmUrl.searchParams.set('action', 'query');
    wmUrl.searchParams.set('generator', 'geosearch');
    wmUrl.searchParams.set(
      'ggscoord',
      `${requestedCoordinate[1].toFixed(6)}|${requestedCoordinate[0].toFixed(6)}`
    );
    wmUrl.searchParams.set('ggsradius', String(wmRadius));
    wmUrl.searchParams.set('ggslimit', '12');
    wmUrl.searchParams.set('ggsnamespace', '6');
    wmUrl.searchParams.set('prop', 'coordinates|imageinfo');
    wmUrl.searchParams.set('iiprop', 'url|mime|extmetadata');
    wmUrl.searchParams.set('iiurlwidth', '1280');
    wmUrl.searchParams.set('format', 'json');

    const res = await fetch(wmUrl.toString(), {
      headers: {
        'User-Agent': 'DavangereOneSmartCityTwin/1.0 (https://github.com/davangere-one)',
      },
      signal: AbortSignal.timeout(5500),
      cache: 'no-store',
    });

    if (res.ok) {
      const json = (await res.json()) as {
        query?: { pages?: Record<string, WikimediaGeoPage> };
      };
      const pages = Object.values(json.query?.pages ?? {});
      let bestPhoto: {
        coord: LngLat;
        dist: number;
        url: string;
        title: string;
        author: string;
        license: string;
        sourceUrl: string;
        date?: string;
      } | null = null;

      for (const page of pages) {
        const c = page.coordinates?.[0];
        const info = page.imageinfo?.[0];
        if (!c || !info) continue;
        const mime = (info.mime ?? '').toLowerCase();
        if (!mime.startsWith('image/jpeg') && !mime.startsWith('image/png') && !mime.startsWith('image/webp')) {
          continue;
        }
        const valid = validateWgs84Coordinate(c.lon, c.lat);
        if (!valid) continue;
        const dist = geodesicDistanceMeters(requestedCoordinate, valid);
        if (dist > wmRadius) continue;
        const url = info.thumburl ?? info.url;
        if (!url) continue;

        if (!bestPhoto || dist < bestPhoto.dist) {
          const meta = info.extmetadata;
          const cleanTitle =
            stripHtml(meta?.ObjectName?.value) ||
            page.title.replace(/^File:/i, '').replace(/\.[^.]+$/, '');
          const rawDate = stripHtml(meta?.DateTimeOriginal?.value);
          bestPhoto = {
            coord: valid,
            dist,
            url,
            title: cleanTitle,
            author: stripHtml(meta?.Artist?.value) || 'Wikimedia Commons contributor',
            license: stripHtml(meta?.LicenseShortName?.value) || 'Creative Commons',
            sourceUrl:
              info.descriptionurl ||
              `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
            date: rawDate ? rawDate.slice(0, 10) : undefined,
          };
        }
      }

      if (bestPhoto) {
        const headingDeg = computeCompassBearingDeg(bestPhoto.coord, requestedCoordinate);
        const payload: StreetViewResolutionResult = {
          requestedCoordinate,
          label,
          available: true,
          provider: 'wikimedia_geotagged',
          providerLabel: 'Wikimedia Commons Verified Geotagged Street Photo',
          searchRadiusMeters: wmRadius,
          panoCoordinate: bestPhoto.coord,
          distanceMeters: Math.round(bestPhoto.dist),
          headingDeg,
          captureDate: bestPhoto.date,
          photoUrl: bestPhoto.url,
          photoTitle: bestPhoto.title,
          attribution: {
            author: bestPhoto.author,
            license: bestPhoto.license,
            sourceUrl: bestPhoto.sourceUrl,
          },
          officialGoogleMapsUrl: buildOfficialGoogleStreetViewUrl(
            requestedCoordinate,
            headingDeg
          ),
          officialSatelliteUrl,
          unavailableReason: metadataKey
            ? googleStatusNote ||
              'No Google Street View panorama within search radius; showing nearest verified geotagged photo instead.'
            : 'In-frame interactive 360° Google Street View requires a browser-restricted Google Maps API key. Showing nearest verified Wikimedia geotagged photo + exact Google Street View launcher.',
        };
        return NextResponse.json(payload);
      }
    }
  } catch {
    // Fall through cleanly to honest unavailable state
  }

  // Tier 4: Honest Unavailable State — NEVER fabricate a pano ID or substitute a random coordinate!
  const unavailablePayload: StreetViewResolutionResult = {
    requestedCoordinate,
    label,
    available: false,
    provider: 'unavailable',
    providerLabel: 'No Embedded Panorama Available',
    searchRadiusMeters: wmRadius,
    headingDeg: 0,
    officialGoogleMapsUrl: defaultGoogleSvUrl,
    officialSatelliteUrl,
    unavailableReason: metadataKey
      ? googleStatusNote ||
        `No Street View panorama or geotagged street photo was found within ${wmRadius} m of ${requestedCoordinate[1].toFixed(
          5
        )}° N, ${requestedCoordinate[0].toFixed(5)}° E. No random fallback coordinate was substituted.`
      : `In-frame 360° Street View requires a browser-restricted Google Maps API key (legacy keyless embed was removed because it loaded random locations), and no Wikimedia geotagged street photo exists within ${wmRadius} m of ${requestedCoordinate[1].toFixed(
          5
        )}° N, ${requestedCoordinate[0].toFixed(
          5
        )}° E. Launch exact 360° Street View directly in Google Maps or inspect HD Satellite at this exact GPS.`,
  };

  return NextResponse.json(unavailablePayload);
}
