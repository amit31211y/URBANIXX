import { NextResponse } from 'next/server';
import { DAVANGERE_CCTV_NODES } from '@/data/davangereCctvNodes';

export interface LivePublicCameraFeed {
  id: string;
  streamType: 'hls' | 'mp4';
  hlsUrl?: string;
  tflId?: string;
  name: string;
  provider: string;
  qualityBadge: string;
  lat: number;
  lon: number;
  proxyVideoUrl: string;
  available: boolean;
}

/**
 * Verified high-resolution continuous live HLS streams (Statens Vegvesen Norway DOT,
 * modeled on gods-eye-view's vegvesen provider — HTTP 200 verified live .m3u8 + .ts!).
 */
const VERIFIED_HD_HLS_FEEDS: LivePublicCameraFeed[] = [
  {
    id: 'veg-0329007_1',
    streamType: 'hls',
    hlsUrl: 'https://kamera.vegvesen.no/public/0329007_1/manifest.m3u8',
    name: 'E18 Fiskevollbukta Highway (Oslo Live HD HLS)',
    provider: 'Statens Vegvesen Norway Open Traffic HLS',
    qualityBadge: 'HD HLS · 800×600 LIVE',
    lat: 59.8406,
    lon: 10.7798,
    proxyVideoUrl: `/api/cctv/live-media?hlsUrl=${encodeURIComponent('https://kamera.vegvesen.no/public/0329007_1/manifest.m3u8')}`,
    available: true,
  },
  {
    id: 'veg-0329004_1',
    streamType: 'hls',
    hlsUrl: 'https://kamera.vegvesen.no/public/0329004_1/manifest.m3u8',
    name: 'E6 Furuset Expressway (Oslo Live HD HLS)',
    provider: 'Statens Vegvesen Norway Open Traffic HLS',
    qualityBadge: 'HD HLS · 800×600 LIVE',
    lat: 59.9412,
    lon: 10.8923,
    proxyVideoUrl: `/api/cctv/live-media?hlsUrl=${encodeURIComponent('https://kamera.vegvesen.no/public/0329004_1/manifest.m3u8')}`,
    available: true,
  },
  {
    id: 'veg-3000061_1',
    streamType: 'hls',
    hlsUrl: 'https://kamera.vegvesen.no/public/3000061_1/manifest.m3u8',
    name: 'E39 Fjøsangerveien Corridor (Bergen Live HD HLS)',
    provider: 'Statens Vegvesen Norway Open Traffic HLS',
    qualityBadge: 'HD HLS · 800×600 LIVE',
    lat: 60.3547,
    lon: 5.3358,
    proxyVideoUrl: `/api/cctv/live-media?hlsUrl=${encodeURIComponent('https://kamera.vegvesen.no/public/3000061_1/manifest.m3u8')}`,
    available: true,
  },
  {
    id: 'veg-1229029_2',
    streamType: 'hls',
    hlsUrl: 'https://kamera.vegvesen.no/public/1229029_2/manifest.m3u8',
    name: 'E39 Fjøsangerveien Toll Gate (Bergen Live HD HLS)',
    provider: 'Statens Vegvesen Norway Open Traffic HLS',
    qualityBadge: 'HD HLS · 800×600 LIVE',
    lat: 60.3612,
    lon: 5.3372,
    proxyVideoUrl: `/api/cctv/live-media?hlsUrl=${encodeURIComponent('https://kamera.vegvesen.no/public/1229029_2/manifest.m3u8')}`,
    available: true,
  },
  {
    id: 'veg-3000858_1',
    streamType: 'hls',
    hlsUrl: 'https://kamera.vegvesen.no/public/3000858_1/manifest.m3u8',
    name: 'E18 Varoddbrua Bridge (Kristiansand Live HD HLS)',
    provider: 'Statens Vegvesen Norway Open Traffic HLS',
    qualityBadge: 'HD HLS · 800×600 LIVE',
    lat: 58.1589,
    lon: 8.0596,
    proxyVideoUrl: `/api/cctv/live-media?hlsUrl=${encodeURIComponent('https://kamera.vegvesen.no/public/3000858_1/manifest.m3u8')}`,
    available: true,
  },
  {
    id: 'veg-0529004_1',
    streamType: 'hls',
    hlsUrl: 'https://kamera.vegvesen.no/public/0529004_1/manifest.m3u8',
    name: 'E6 Vingnes Junction (Lillehammer Live HD HLS)',
    provider: 'Statens Vegvesen Norway Open Traffic HLS',
    qualityBadge: 'HD HLS · 800×600 LIVE',
    lat: 61.1029,
    lon: 10.4439,
    proxyVideoUrl: `/api/cctv/live-media?hlsUrl=${encodeURIComponent('https://kamera.vegvesen.no/public/0529004_1/manifest.m3u8')}`,
    available: true,
  },
  {
    id: 'veg-0129010_1',
    streamType: 'hls',
    hlsUrl: 'https://kamera.vegvesen.no/public/0129010_1/manifest.m3u8',
    name: 'E18 Ørje West Highway (Norway Live HD HLS)',
    provider: 'Statens Vegvesen Norway Open Traffic HLS',
    qualityBadge: 'HD HLS · 800×600 LIVE',
    lat: 59.4801,
    lon: 11.6561,
    proxyVideoUrl: `/api/cctv/live-media?hlsUrl=${encodeURIComponent('https://kamera.vegvesen.no/public/0129010_1/manifest.m3u8')}`,
    available: true,
  },
  {
    id: 'veg-3000849_1',
    streamType: 'hls',
    hlsUrl: 'https://kamera.vegvesen.no/public/3000849_1/manifest.m3u8',
    name: 'E18 Kjellstad Freight Hub (Drammen Live HD HLS)',
    provider: 'Statens Vegvesen Norway Open Traffic HLS',
    qualityBadge: 'HD HLS · 800×600 LIVE',
    lat: 59.7541,
    lon: 10.2512,
    proxyVideoUrl: `/api/cctv/live-media?hlsUrl=${encodeURIComponent('https://kamera.vegvesen.no/public/3000849_1/manifest.m3u8')}`,
    available: true,
  },
  {
    id: 'veg-0429001_1',
    streamType: 'hls',
    hlsUrl: 'https://kamera.vegvesen.no/public/0429001_1/manifest.m3u8',
    name: 'E6 Vien Interchange (Hamar Live HD HLS)',
    provider: 'Statens Vegvesen Norway Open Traffic HLS',
    qualityBadge: 'HD HLS · 800×600 LIVE',
    lat: 60.8195,
    lon: 11.0972,
    proxyVideoUrl: `/api/cctv/live-media?hlsUrl=${encodeURIComponent('https://kamera.vegvesen.no/public/0429001_1/manifest.m3u8')}`,
    available: true,
  },
  {
    id: 'veg-3000885_1',
    streamType: 'hls',
    hlsUrl: 'https://kamera.vegvesen.no/public/3000885_1/manifest.m3u8',
    name: 'E6 Seines Arterial (Norway Live HD HLS)',
    provider: 'Statens Vegvesen Norway Open Traffic HLS',
    qualityBadge: 'HD HLS · 800×600 LIVE',
    lat: 67.1945,
    lon: 14.3751,
    proxyVideoUrl: `/api/cctv/live-media?hlsUrl=${encodeURIComponent('https://kamera.vegvesen.no/public/3000885_1/manifest.m3u8')}`,
    available: true,
  },
];

const FALLBACK_TFL_FEEDS: LivePublicCameraFeed[] = DAVANGERE_CCTV_NODES.map((n, i) => ({
  id: `tfl-${n.livePublicTflId}`,
  streamType: 'mp4',
  tflId: n.livePublicTflId,
  name: n.livePublicFeedLabel,
  provider: n.livePublicProvider,
  qualityBadge: 'SD MP4 · 352×288',
  lat: 51.5096 + i * 0.01,
  lon: -0.1348 + i * 0.01,
  proxyVideoUrl: `/api/cctv/live-media?tflId=${encodeURIComponent(n.livePublicTflId)}`,
  available: true,
}));

let cachedCatalog: { fetchedAt: number; feeds: LivePublicCameraFeed[]; source: string } | null = null;
const CACHE_TTL_MS = 120_000;

export async function GET() {
  const now = Date.now();
  if (cachedCatalog && now - cachedCatalog.fetchedAt < CACHE_TTL_MS) {
    return NextResponse.json({
      source: cachedCatalog.source,
      fetchedAtIso: new Date(cachedCatalog.fetchedAt).toISOString(),
      feeds: cachedCatalog.feeds,
    });
  }

  const [vegResult, tflResult] = await Promise.allSettled([
    fetch(
      'https://ogckart-sn1.atlas.vegvesen.no/ogc/features/v1/collections/datex_3_1:CctvSimple/items?f=application/geo%2Bjson&limit=250',
      {
        headers: { 'User-Agent': 'urbanix-live-cctv-catalog/2.0' },
        signal: AbortSignal.timeout(6500),
        cache: 'no-store',
      }
    ).then((r) => (r.ok ? r.json() : null)),
    fetch('https://api.tfl.gov.uk/Place/Type/JamCam', {
      headers: { 'User-Agent': 'urbanix-live-cctv-catalog/2.0' },
      signal: AbortSignal.timeout(6500),
      cache: 'no-store',
    }).then((r) => (r.ok ? r.json() : null)),
  ]);

  const seenIds = new Set<string>(VERIFIED_HD_HLS_FEEDS.map((f) => f.id));
  const hlsFeeds: LivePublicCameraFeed[] = [...VERIFIED_HD_HLS_FEEDS];

  // Append fresh live Vegvesen video-enabled cameras discovered from DATEX 3.1 OGC API
  if (vegResult.status === 'fulfilled' && Array.isArray(vegResult.value?.features)) {
    for (const feat of vegResult.value.features as Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: {
        cameraId?: string;
        roadNumber?: string;
        description?: string;
        videoEncodingStandard?: string;
      };
    }>) {
      const p = feat.properties;
      if (!p?.cameraId || !p.videoEncodingStandard) continue;
      if (!/^[0-9A-Za-z_-]{3,32}$/.test(p.cameraId)) continue;
      const feedId = `veg-${p.cameraId}`;
      if (seenIds.has(feedId)) continue;
      seenIds.add(feedId);
      const hlsUrl = `https://kamera.vegvesen.no/public/${p.cameraId}/manifest.m3u8`;
      const coords = feat.geometry?.coordinates ?? [10.75, 59.91];
      const title = [p.roadNumber, p.description].filter(Boolean).join(' · ') || `Vegvesen Cam ${p.cameraId}`;
      hlsFeeds.push({
        id: feedId,
        streamType: 'hls',
        hlsUrl,
        name: `${title.slice(0, 62)} (Live HD HLS)`,
        provider: 'Statens Vegvesen Norway Open Traffic HLS',
        qualityBadge: 'HD HLS · 800×600 LIVE',
        lat: Number(coords[1] ?? 59.91),
        lon: Number(coords[0] ?? 10.75),
        proxyVideoUrl: `/api/cctv/live-media?hlsUrl=${encodeURIComponent(hlsUrl)}`,
        available: true,
      });
      if (hlsFeeds.length >= 20) break;
    }
  }

  // Append live TfL JamCams secondary street intersections
  const tflFeeds: LivePublicCameraFeed[] = [];
  if (tflResult.status === 'fulfilled' && Array.isArray(tflResult.value)) {
    for (const row of tflResult.value as Array<{
      commonName?: string;
      lat?: number;
      lon?: number;
      additionalProperties?: Array<{ key?: string; value?: string }>;
    }>) {
      const props = row.additionalProperties ?? [];
      const available = props.find((p) => p.key === 'available')?.value === 'true';
      const videoUrl = props.find((p) => p.key === 'videoUrl')?.value ?? '';
      const match = /\/(\d{5}\.\d{5})\.mp4$/i.exec(videoUrl);
      if (available && match && match[1]) {
        tflFeeds.push({
          id: `tfl-${match[1]}`,
          streamType: 'mp4',
          tflId: match[1],
          name: `${row.commonName || `London Cam ${match[1]}`} (TfL Live MP4)`,
          provider: 'Transport for London JamCams (Keyless Open Data)',
          qualityBadge: 'SD MP4 · 352×288',
          lat: Number(row.lat ?? 51.5074),
          lon: Number(row.lon ?? -0.1278),
          proxyVideoUrl: `/api/cctv/live-media?tflId=${encodeURIComponent(match[1])}`,
          available: true,
        });
      }
      if (tflFeeds.length >= 12) break;
    }
  }

  const combined = [...hlsFeeds, ...(tflFeeds.length > 0 ? tflFeeds : FALLBACK_TFL_FEEDS)];
  const source =
    tflFeeds.length > 0 || hlsFeeds.length > VERIFIED_HD_HLS_FEEDS.length
      ? 'vegvesen_hd_hls_plus_tfl_live'
      : 'vegvesen_hd_hls_verified_catalog';

  cachedCatalog = { fetchedAt: now, feeds: combined, source };
  return NextResponse.json({
    source,
    fetchedAtIso: new Date(now).toISOString(),
    feeds: combined,
  });
}
