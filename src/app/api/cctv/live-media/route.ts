import { NextResponse } from 'next/server';
import { isAllowedHlsUrl, rewriteHlsManifestForProxy } from '@/lib/cctvHlsProxy';

/**
 * Server-Side Zero-CORS Live Open-Source HD CCTV Media Proxy
 * (Modeled directly on bilawalsidhu/gods-eye-view CCTV_INTEGRATION.md & stream.js security policy).
 *
 * Security Invariants:
 * - Zero arbitrary SSRF: strictly pins upstream fetches to allowlisted public DOT / TfL origins.
 * - Enforces request timeouts (10s), redirect refusal (`redirect: 'error'`), and 8 MiB response caps.
 * - Rewrites master & variant HLS playlists (.m3u8) and proxies MPEG-TS / fMP4 (.ts, .m4s, .mp4)
 *   segments as same-origin bytes so browser HTML5 <video>, hls.js, and TensorFlow.js COCO-SSD
 *   read crisp live HD pixels with ZERO CORS tainting.
 */

const TFL_ID_RE = /^\d{5}\.\d{5}$/;
const TFL_VIDEO_ORIGIN = 'https://s3-eu-west-1.amazonaws.com/jamcams.tfl.gov.uk/';

const MAX_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

function contentTypeForHlsPath(pathname: string): string {
  const lower = pathname.toLowerCase();
  if (lower.endsWith('.m3u8')) return 'application/vnd.apple.mpegurl; charset=utf-8';
  if (lower.endsWith('.m4s')) return 'video/iso.segment';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  return 'video/mp2t';
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const tflId = searchParams.get('tflId')?.trim();
  const hlsUrlRaw = searchParams.get('hlsUrl')?.trim();

  if (tflId) {
    if (!TFL_ID_RE.test(tflId)) {
      return NextResponse.json({ error: 'Invalid TfL JamCam identifier.' }, { status: 400 });
    }
    const upstreamUrl = `${TFL_VIDEO_ORIGIN}${tflId}.mp4`;
    const rangeHeader = request.headers.get('range');
    try {
      const upstreamHeaders: Record<string, string> = {
        'User-Agent': 'urbanix-live-cctv-proxy/2.0',
      };
      if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader)) {
        upstreamHeaders.Range = rangeHeader;
      }

      const res = await fetch(upstreamUrl, {
        headers: upstreamHeaders,
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });

      if (!res.ok && res.status !== 206) {
        return NextResponse.json(
          { error: `Upstream live camera returned HTTP ${res.status}` },
          { status: 502 }
        );
      }

      const contentLen = Number(res.headers.get('content-length') || '0');
      if (contentLen > MAX_BYTES) {
        return NextResponse.json({ error: 'Upstream video exceeds safe size limit.' }, { status: 502 });
      }

      const arrayBuf = await res.arrayBuffer();
      if (arrayBuf.byteLength > MAX_BYTES) {
        return NextResponse.json({ error: 'Upstream video exceeds safe size limit.' }, { status: 502 });
      }

      const headers = new Headers();
      headers.set('Content-Type', res.headers.get('content-type') || 'video/mp4');
      headers.set('Content-Length', String(arrayBuf.byteLength));
      headers.set('Accept-Ranges', 'bytes');
      const contentRange = res.headers.get('content-range');
      if (contentRange) headers.set('Content-Range', contentRange);
      headers.set('Cache-Control', 'no-store, max-age=0');
      headers.set('X-CCTV-Origin', 'tfl-jamcams-live');

      return new Response(arrayBuf, {
        status: res.status === 206 ? 206 : 200,
        headers,
      });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? `Live public camera fetch failed: ${err.message}`
              : 'Live public camera unavailable.',
        },
        { status: 504 }
      );
    }
  }

  if (hlsUrlRaw) {
    const validated = isAllowedHlsUrl(hlsUrlRaw);
    if (!validated) {
      return NextResponse.json(
        {
          error:
            'HLS URL not on allowlisted public DOT camera origins (kamera.vegvesen.no, cwwp2.dot.ca.gov, wzmedia.dot.ca.gov).',
        },
        { status: 400 }
      );
    }

    try {
      const res = await fetch(validated.href, {
        headers: {
          'User-Agent': 'urbanix-live-cctv-proxy/2.0',
          Accept: 'application/vnd.apple.mpegurl, video/mp2t, */*',
        },
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        return NextResponse.json({ error: `HLS upstream HTTP ${res.status}` }, { status: 502 });
      }

      if (validated.pathname.toLowerCase().endsWith('.m3u8')) {
        const text = await res.text();
        if (!text.trimStart().startsWith('#EXTM3U')) {
          return NextResponse.json({ error: 'Invalid HLS manifest.' }, { status: 502 });
        }
        const rewritten = rewriteHlsManifestForProxy(text, validated);
        return new Response(rewritten, {
          status: 200,
          headers: {
            'Content-Type': contentTypeForHlsPath(validated.pathname),
            'Cache-Control': 'no-store, max-age=0',
            'X-CCTV-Origin': validated.hostname,
          },
        });
      }

      const contentLen = Number(res.headers.get('content-length') || '0');
      if (contentLen > MAX_BYTES) {
        return NextResponse.json({ error: 'HLS segment too large.' }, { status: 502 });
      }
      const buf = await res.arrayBuffer();
      if (buf.byteLength > MAX_BYTES) {
        return NextResponse.json({ error: 'HLS segment too large.' }, { status: 502 });
      }

      return new Response(buf, {
        status: 200,
        headers: {
          'Content-Type': contentTypeForHlsPath(validated.pathname),
          'Content-Length': String(buf.byteLength),
          'Cache-Control': 'public, max-age=15',
          'X-CCTV-Origin': validated.hostname,
        },
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'HLS stream fetch failed.' },
        { status: 504 }
      );
    }
  }

  return NextResponse.json(
    { error: 'Supply ?hlsUrl=<https://kamera.vegvesen.no/.../manifest.m3u8> or ?tflId=<00001.07450>' },
    { status: 400 }
  );
}
