import { NextResponse } from 'next/server';
import { DAVANGERE_CCTV_NODES } from '@/data/davangereCctvNodes';

export interface LivePublicCameraFeed {
  tflId: string;
  name: string;
  provider: string;
  lat: number;
  lon: number;
  proxyVideoUrl: string;
  available: boolean;
}

const FALLBACK_LIVE_FEEDS: LivePublicCameraFeed[] = DAVANGERE_CCTV_NODES.map((n, i) => ({
  tflId: n.livePublicTflId,
  name: n.livePublicFeedLabel,
  provider: n.livePublicProvider,
  lat: 51.5096 + i * 0.01,
  lon: -0.1348 + i * 0.01,
  proxyVideoUrl: `/api/cctv/live-media?tflId=${encodeURIComponent(n.livePublicTflId)}`,
  available: true,
}));

let cachedCatalog: { fetchedAt: number; feeds: LivePublicCameraFeed[] } | null = null;
const CACHE_TTL_MS = 90_000;

export async function GET() {
  const now = Date.now();
  if (cachedCatalog && now - cachedCatalog.fetchedAt < CACHE_TTL_MS) {
    return NextResponse.json({
      source: 'tfl_jamcams_live_cached',
      fetchedAtIso: new Date(cachedCatalog.fetchedAt).toISOString(),
      feeds: cachedCatalog.feeds,
    });
  }

  try {
    const res = await fetch('https://api.tfl.gov.uk/Place/Type/JamCam', {
      headers: { 'User-Agent': 'urbanix-live-cctv-catalog/1.0' },
      signal: AbortSignal.timeout(7000),
      cache: 'no-store',
    });

    if (res.ok) {
      const rows = (await res.json()) as Array<{
        id?: string;
        commonName?: string;
        lat?: number;
        lon?: number;
        additionalProperties?: Array<{ key?: string; value?: string }>;
      }>;

      const feeds: LivePublicCameraFeed[] = [];
      for (const row of rows) {
        const props = row.additionalProperties ?? [];
        const available = props.find((p) => p.key === 'available')?.value === 'true';
        const videoUrl = props.find((p) => p.key === 'videoUrl')?.value ?? '';
        const match = /\/(\d{5}\.\d{5})\.mp4$/i.exec(videoUrl);
        if (available && match && match[1]) {
          feeds.push({
            tflId: match[1],
            name: row.commonName || `Public Street Cam ${match[1]}`,
            provider: 'Transport for London JamCams (Live Open Street Video)',
            lat: Number(row.lat ?? 51.5074),
            lon: Number(row.lon ?? -0.1278),
            proxyVideoUrl: `/api/cctv/live-media?tflId=${encodeURIComponent(match[1])}`,
            available: true,
          });
        }
        if (feeds.length >= 24) break;
      }

      if (feeds.length > 0) {
        cachedCatalog = { fetchedAt: now, feeds };
        return NextResponse.json({
          source: 'tfl_jamcams_live_api',
          fetchedAtIso: new Date(now).toISOString(),
          feeds,
        });
      }
    }
  } catch {
    // Graceful fallback to verified live TfL JamCam MP4 IDs
  }

  return NextResponse.json({
    source: 'tfl_jamcams_verified_fallback',
    fetchedAtIso: new Date(now).toISOString(),
    feeds: FALLBACK_LIVE_FEEDS,
  });
}
