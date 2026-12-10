import { describe, expect, it } from 'vitest';
import {
  classifyUsAqi,
  computeMonsoonRoadRisk,
  describeWmoWeatherCode,
  propagateIssFromCelesTrakGp,
} from '@/domain/godsEyeIntel';
import { extrapolateTrackBboxForFrame } from '@/domain/liveObjectTracker';
import {
  isAllowedHlsUrl,
  rewriteHlsManifestForProxy,
} from '@/lib/cctvHlsProxy';

describe('Gods-Eye-View Spatial Intel Domain', () => {
  it('classifies WMO weather codes, US AQI bands, and monsoon road risk accurately', () => {
    expect(describeWmoWeatherCode(0)).toBe('Clear Sky');
    expect(describeWmoWeatherCode(63)).toBe('Monsoon Rain');
    expect(describeWmoWeatherCode(95)).toBe('Thunderstorm');

    expect(classifyUsAqi(35)).toBe('Good');
    expect(classifyUsAqi(82)).toBe('Moderate');
    expect(classifyUsAqi(135)).toBe('Sensitive');
    expect(classifyUsAqi(185)).toBe('Unhealthy');

    expect(computeMonsoonRoadRisk(0, 1)).toBe('low');
    expect(computeMonsoonRoadRisk(1.4, 61)).toBe('watch');
    expect(computeMonsoonRoadRisk(6.2, 82)).toBe('high');
  });

  it('propagates CelesTrak ISS GP orbital elements to valid Earth coordinates and LEO altitude', () => {
    const iss = propagateIssFromCelesTrakGp(
      {
        EPOCH: '2026-12-09T20:11:15.278784',
        MEAN_MOTION: 15.49809537,
        INCLINATION: 51.6298,
        RA_OF_ASC_NODE: 140.2,
        ARG_OF_PERICENTER: 88.5,
        MEAN_ANOMALY: 210.1,
      },
      Date.parse('2026-12-10T11:15:00Z')
    );

    expect(iss.live).toBe(true);
    expect(iss.lat).toBeGreaterThanOrEqual(-52);
    expect(iss.lat).toBeLessThanOrEqual(52);
    expect(iss.lon).toBeGreaterThanOrEqual(-180);
    expect(iss.lon).toBeLessThanOrEqual(180);
    expect(iss.altitudeKm).toBeGreaterThanOrEqual(380);
    expect(iss.altitudeKm).toBeLessThanOrEqual(460);
    expect(iss.velocityKmh).toBeGreaterThan(26_000);
    expect(iss.velocityKmh).toBeLessThan(29_000);
    expect(iss.distanceFromDavangereKm).toBeGreaterThanOrEqual(0);
  });
});

describe('60 FPS Neural Tracker Bounding-Box Extrapolation', () => {
  it('smoothly advances a moving object box and clamps inside frame bounds', () => {
    const baseMs = 10_000;
    const predicted = extrapolateTrackBboxForFrame(
      {
        bbox: [100, 120, 80, 60],
        vxPxPerSec: 100,
        vyPxPerSec: -50,
        lastSeenMs: baseMs,
      },
      baseMs + 100,
      800,
      600
    );

    expect(predicted[0]).toBeGreaterThan(100);
    expect(predicted[0]).toBeLessThan(110);
    expect(predicted[1]).toBeLessThan(120);
    expect(predicted[2]).toBe(80);
    expect(predicted[3]).toBe(60);

    // Must never escape canvas right/bottom edge
    const clamped = extrapolateTrackBboxForFrame(
      {
        bbox: [740, 550, 80, 60],
        vxPxPerSec: 500,
        vyPxPerSec: 500,
        lastSeenMs: baseMs,
      },
      baseMs + 200,
      800,
      600
    );
    expect(clamped[0]).toBeLessThanOrEqual(720);
    expect(clamped[1]).toBeLessThanOrEqual(540);
  });
});

describe('HD Live HLS Media Proxy SSRF Guard & Playlist Rewriting', () => {
  it('allows only pinned public DOT HTTPS origins with media extensions', () => {
    expect(
      isAllowedHlsUrl('https://kamera.vegvesen.no/public/0329007_1/manifest.m3u8')
    ).not.toBeNull();
    expect(
      isAllowedHlsUrl('https://kamera.vegvesen.no/public/0329007_1/seg001.ts')
    ).not.toBeNull();
    expect(isAllowedHlsUrl('http://kamera.vegvesen.no/public/0329007_1/manifest.m3u8')).toBeNull();
    expect(isAllowedHlsUrl('https://169.254.169.254/latest/meta-data/manifest.m3u8')).toBeNull();
    expect(isAllowedHlsUrl('https://evil.example/test.m3u8')).toBeNull();
    expect(isAllowedHlsUrl('https://kamera.vegvesen.no:8443/public/0329007_1/manifest.m3u8')).toBeNull();
    expect(isAllowedHlsUrl('https://user:pass@kamera.vegvesen.no/public/a.m3u8')).toBeNull();
  });

  it('rewrites same-origin relative variant and segment lines through /api/cctv/live-media and drops off-origin URLs', () => {
    const base = new URL('https://kamera.vegvesen.no/public/0329007_1/manifest.m3u8');
    const manifest = [
      '#EXTM3U',
      '#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=800x600',
      'chunklist.m3u8',
      'https://evil.example/steal.ts',
    ].join('\n');

    const rewritten = rewriteHlsManifestForProxy(manifest, base);
    expect(rewritten).toContain(
      '/api/cctv/live-media?hlsUrl=' +
        encodeURIComponent('https://kamera.vegvesen.no/public/0329007_1/chunklist.m3u8')
    );
    expect(rewritten).not.toContain('evil.example/steal.ts&');
    expect(rewritten).not.toContain('/api/cctv/live-media?hlsUrl=https%3A%2F%2Fevil.example');
  });
});
