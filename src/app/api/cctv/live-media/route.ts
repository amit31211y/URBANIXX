import { NextResponse } from 'next/server';

/**
 * Server-Side Zero-CORS Live Open-Source CCTV Media Proxy
 * (Modeled directly after bilawalsidhu/gods-eye-view CCTV_INTEGRATION.md security policy).
 *
 * Security Invariants:
 * - Zero arbitrary SSRF: strictly pins upstream fetches to allowlisted public DOT / TfL origins.
 * - Enforces request timeouts (9s) and hard response byte ceilings (8 MiB).
 * - Serves live street video as same-origin bytes so browser HTML5 <video> and TensorFlow.js
 *   COCO-SSD <canvas> inference read real live pixels with ZERO CORS tainting.
 */

const TFL_ID_RE = /^\d{5}\.\d{5}$/;
const TFL_VIDEO_ORIGIN = 'https://s3-eu-west-1.amazonaws.com/jamcams.tfl.gov.uk/';

const ALLOWED_HLS_HOSTS = new Set([
  'cwwp2.dot.ca.gov',
  'wzmedia.dot.ca.gov',
  'kamera.vegvesen.no',
]);

const MAX_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 9000;

function isAllowedHlsUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password || parsed.port) return null;
    if (!ALLOWED_HLS_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    const p = parsed.pathname.toLowerCase();
    if (!p.endsWith('.m3u8') && !p.endsWith('.ts')) return null;
    return parsed;
  } catch {
    return null;
  }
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
        'User-Agent': 'urbanix-live-cctv-proxy/1.0',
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
            'HLS URL not on allowlisted public DOT camera origins (cwwp2.dot.ca.gov, wzmedia.dot.ca.gov, kamera.vegvesen.no).',
        },
        { status: 400 }
      );
    }

    try {
      const res = await fetch(validated.href, {
        headers: { 'User-Agent': 'urbanix-live-cctv-proxy/1.0' },
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        return NextResponse.json({ error: `HLS upstream HTTP ${res.status}` }, { status: 502 });
      }

      if (validated.pathname.toLowerCase().endsWith('.m3u8')) {
        const text = await res.text();
        if (!text.startsWith('#EXTM3U')) {
          return NextResponse.json({ error: 'Invalid HLS manifest.' }, { status: 502 });
        }
        // Rewrite relative segment / child playlist lines back through this same-origin proxy
        const rewritten = text
          .split('\n')
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) return line;
            try {
              const resolved = new URL(trimmed, validated.href);
              if (resolved.origin !== validated.origin) return line;
              return `/api/cctv/live-media?hlsUrl=${encodeURIComponent(resolved.href)}`;
            } catch {
              return line;
            }
          })
          .join('\n');

        return new Response(rewritten, {
          status: 200,
          headers: {
            'Content-Type': 'application/vnd.apple.mpegurl',
            'Cache-Control': 'no-store',
            'X-CCTV-Origin': validated.hostname,
          },
        });
      }

      const buf = await res.arrayBuffer();
      if (buf.byteLength > MAX_BYTES) {
        return NextResponse.json({ error: 'HLS segment too large.' }, { status: 502 });
      }
      return new Response(buf, {
        status: 200,
        headers: {
          'Content-Type': 'video/mp2t',
          'Cache-Control': 'no-store',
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
    { error: 'Supply ?tflId=<00001.07450> or allowlisted ?hlsUrl=<https://...m3u8>' },
    { status: 400 }
  );
}
