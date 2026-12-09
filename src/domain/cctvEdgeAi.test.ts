import crypto from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { POST as detectCctvApi } from '@/app/api/cctv/detect/route';
import { GET as liveMediaProxyApi } from '@/app/api/cctv/live-media/route';
import {
  buildCctvFovPolygon,
  DAVANGERE_CCTV_NODES,
} from '@/data/davangereCctvNodes';
import {
  evaluateCctvTemporalConsensus,
  extractCctvFrameSignalsFromRgba,
  type CctvFrameTelemetry,
} from '@/domain/cctvEdgeAi';
import { computeBboxIou, MultiObjectIouTracker } from '@/domain/liveObjectTracker';
import { deleteReportById, listReports } from '@/lib/communityStore';

function makeTelemetry(overrides: Partial<CctvFrameTelemetry> = {}): CctvFrameTelemetry {
  return {
    frameIndex: 0,
    capturedAtMs: Date.now(),
    width: 320,
    height: 180,
    meanBrightness: 130,
    pixelVariance: 36,
    nightDarkRatio: 0.08,
    brightLightCoreRatio: 0.14,
    asphaltToneRatio: 0.45,
    darkPocketRatio: 0.02,
    edgeRoughnessScore: 10,
    waterSpecularRatio: 0.03,
    motionScore: 0.02,
    syntheticColorRatio: 0.02,
    dHash: '0123456789abcdef',
    boundingBoxes: [],
    ...overrides,
  };
}

describe('URBANIX Anti-Manipulation Smart CCTV Edge AI & Server Verification', () => {
  beforeAll(() => {
    process.env.ADMIN_SESSION_SECRET = 'vitest-ephemeral-hmac-secret-at-least-32-chars';
  });

  it('defines 6 Davangere CCTV Smart Poles with valid geodesic FOV polygons', () => {
    expect(DAVANGERE_CCTV_NODES.length).toBe(6);
    for (const node of DAVANGERE_CCTV_NODES) {
      const poly = buildCctvFovPolygon(
        node.coordinate,
        node.azimuthDeg,
        node.fovDeg,
        node.rangeMeters
      );
      expect(poly.length).toBeGreaterThanOrEqual(8);
      expect(poly[0]).toEqual(poly[poly.length - 1]);
    }
  });

  it('extracts authentic RGBA pixel signals for lens blackout & dark-corridor motion', () => {
    const w = 64;
    const h = 48;
    // 1. Covered / spray-painted black lens
    const blackRgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i += 1) {
      blackRgba[i * 4] = 4;
      blackRgba[i * 4 + 1] = 4;
      blackRgba[i * 4 + 2] = 5;
      blackRgba[i * 4 + 3] = 255;
    }
    const black = extractCctvFrameSignalsFromRgba({
      rgba: blackRgba,
      width: w,
      height: h,
      frameIndex: 0,
    });
    expect(black.telemetry.meanBrightness).toBeLessThan(10);
    expect(black.telemetry.pixelVariance).toBeLessThan(2);

    // 2. Dark unlit street with bright rapid moving figure across frames
    const dark1 = new Uint8ClampedArray(w * h * 4);
    const dark2 = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const off = (y * w + x) * 4;
        dark1[off] = 18;
        dark1[off + 1] = 20;
        dark1[off + 2] = 26;
        dark1[off + 3] = 255;
        dark2[off] = 18;
        dark2[off + 1] = 20;
        dark2[off + 2] = 26;
        dark2[off + 3] = 255;
        if (x >= 4 && x < 24 && y >= 16 && y < 44) {
          dark1[off] = 225;
          dark1[off + 1] = 225;
          dark1[off + 2] = 230;
        }
        if (x >= 32 && x < 52 && y >= 16 && y < 44) {
          dark2[off] = 225;
          dark2[off + 1] = 225;
          dark2[off + 2] = 230;
        }
      }
    }
    const f1 = extractCctvFrameSignalsFromRgba({ rgba: dark1, width: w, height: h, frameIndex: 0 });
    const f2 = extractCctvFrameSignalsFromRgba({
      rgba: dark2,
      width: w,
      height: h,
      frameIndex: 1,
      previousLuma: f1.luma,
    });
    expect(f2.telemetry.nightDarkRatio).toBeGreaterThan(0.5);
    expect(f2.telemetry.motionScore).toBeGreaterThan(0.15);
  });

  it('requires 3-frame temporal consensus and accurately classifies Women Safety, Potholes, and Dead Streetlights', () => {
    // Women Safety dark-zone distress across 3/3 frames
    const womenRes = evaluateCctvTemporalConsensus({
      poleCode: 'CAM-DVG-02',
      cameraName: 'AVK Women Hostel Link',
      feedMode: 'junction_feed_demo',
      womenSafetyZone: true,
      frames: [0, 1, 2].map((i) =>
        makeTelemetry({
          frameIndex: i,
          meanBrightness: 42,
          pixelVariance: 24,
          nightDarkRatio: 0.68,
          brightLightCoreRatio: 0.005,
          motionScore: 0.24,
          dHash: `112233445566770${i}`,
        })
      ),
    });
    expect(womenRes.verdict).toBe('women_safety_distress');
    expect(womenRes.approvedForDispatch).toBe(true);
    expect(womenRes.emergency112Recommended).toBe(true);
    expect(womenRes.priorityScore).toBeGreaterThanOrEqual(95);

    // Broken Road / Pothole across 3/3 frames
    const potholeRes = evaluateCctvTemporalConsensus({
      poleCode: 'CAM-DVG-06',
      cameraName: 'Hadadi Road',
      feedMode: 'junction_feed_demo',
      womenSafetyZone: true,
      frames: [0, 1, 2].map((i) =>
        makeTelemetry({
          frameIndex: i,
          asphaltToneRatio: 0.56,
          darkPocketRatio: 0.14,
          edgeRoughnessScore: 28,
          dHash: `aabbccddeeff001${i}`,
        })
      ),
    });
    expect(potholeRes.verdict).toBe('pothole_road_damage');
    expect(potholeRes.mappedCategory).toBe('road_pothole');
    expect(potholeRes.approvedForDispatch).toBe(true);

    // Dead Streetlight across 3/3 frames
    const lightRes = evaluateCctvTemporalConsensus({
      poleCode: 'CAM-DVG-05',
      cameraName: 'Shamanur BIET Gate',
      feedMode: 'junction_feed_demo',
      womenSafetyZone: true,
      frames: [0, 1, 2].map((i) =>
        makeTelemetry({
          frameIndex: i,
          meanBrightness: 34,
          pixelVariance: 16,
          nightDarkRatio: 0.78,
          brightLightCoreRatio: 0.002,
          motionScore: 0.02,
          dHash: `998877665544332${i}`,
        })
      ),
    });
    expect(lightRes.verdict).toBe('streetlight_outage');
    expect(lightRes.mappedCategory).toBe('streetlight_out');

    // Single-frame glitch (1 pothole + 2 normal) MUST NOT trigger a false alert
    const glitchRes = evaluateCctvTemporalConsensus({
      poleCode: 'CAM-DVG-01',
      cameraName: 'Jayadeva Circle',
      feedMode: 'live_webcam',
      womenSafetyZone: true,
      frames: [
        makeTelemetry({ frameIndex: 0, darkPocketRatio: 0.15, edgeRoughnessScore: 30, dHash: '1000000000000001' }),
        makeTelemetry({ frameIndex: 1, dHash: '2000000000000002' }),
        makeTelemetry({ frameIndex: 2, dHash: '3000000000000003' }),
      ],
    });
    expect(glitchRes.verdict).toBe('normal_clear');
    expect(glitchRes.approvedForDispatch).toBe(false);
  });

  it('blocks lens cover tamper, static screen-replay spoof, and forged client claims', () => {
    // 1. Lens tamper blackout
    const tamperRes = evaluateCctvTemporalConsensus({
      poleCode: 'CAM-DVG-03',
      cameraName: 'MCC A Block',
      feedMode: 'live_webcam',
      womenSafetyZone: true,
      frames: [0, 1, 2].map((i) =>
        makeTelemetry({
          frameIndex: i,
          meanBrightness: 5,
          pixelVariance: 1.5,
          dHash: `000000000000000${i}`,
        })
      ),
    });
    expect(tamperRes.verdict).toBe('camera_tamper_attempt');
    expect(tamperRes.tamperBlocked).toBe(true);

    // 2. Live webcam frozen screen-replay spoof (0-bit dHash drift + synthetic screen chroma)
    const spoofRes = evaluateCctvTemporalConsensus({
      poleCode: 'CAM-DVG-02',
      cameraName: 'AVK Link',
      feedMode: 'live_webcam',
      womenSafetyZone: true,
      frames: [0, 1, 2].map((i) =>
        makeTelemetry({
          frameIndex: i,
          dHash: 'fedcba9876543210',
          motionScore: 0.0,
          syntheticColorRatio: 0.42,
        })
      ),
    });
    expect(spoofRes.manipulationDetected).toBe(true);
    expect(spoofRes.approvedForDispatch).toBe(false);

    // 3. DevTools forged class/confidence injection
    const forgedRes = evaluateCctvTemporalConsensus({
      poleCode: 'CAM-DVG-01',
      cameraName: 'Jayadeva Circle',
      feedMode: 'junction_feed_demo',
      womenSafetyZone: true,
      frames: [0, 1, 2].map((i) => makeTelemetry({ frameIndex: i, dHash: `123456789abcdef${i}` })),
      claimedClass: 'women_safety_distress',
      claimedScore: 99,
    });
    expect(forgedRes.manipulationDetected).toBe(true);
    expect(forgedRes.approvedForDispatch).toBe(false);
  });

  it('server /api/cctv/detect rejects forged payloads with 422 and dispatches valid verified detections to Admin Queue', async () => {
    const VALID_1X1_PNG =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const validSha = crypto.createHash('sha256').update(VALID_1X1_PNG, 'utf8').digest('hex');

    // A. Forged SHA-256 hash -> MUST return HTTP 422
    const badHashRes = await detectCctvApi(
      new Request('http://127.0.0.1:3000/api/cctv/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cameraId: 'cam-dvg-02',
          feedMode: 'junction_feed_demo',
          frames: [0, 1, 2].map((i) => makeTelemetry({ frameIndex: i })),
          frameDataUrl: VALID_1X1_PNG,
          frameSha256: 'deadbeef'.repeat(8),
          autoDispatchToAdmin: true,
        }),
      })
    );
    expect(badHashRes.status).toBe(422);

    // B. Forged client claim on normal scene -> MUST return HTTP 422
    const forgedApiRes = await detectCctvApi(
      new Request('http://127.0.0.1:3000/api/cctv/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cameraId: 'cam-dvg-02',
          feedMode: 'junction_feed_demo',
          frames: [0, 1, 2].map((i) => makeTelemetry({ frameIndex: i })),
          frameDataUrl: VALID_1X1_PNG,
          frameSha256: validSha,
          claimedClass: 'women_safety_distress',
          claimedScore: 98,
          autoDispatchToAdmin: true,
        }),
      })
    );
    expect(forgedApiRes.status).toBe(422);

    // C. Legitimate server-verified 3-frame Women Safety alert -> HTTP 201 + HMAC + persisted in Admin queue!
    const validRes = await detectCctvApi(
      new Request('http://127.0.0.1:3000/api/cctv/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cameraId: 'cam-dvg-02',
          feedMode: 'junction_feed_demo',
          frames: [0, 1, 2].map((i) =>
            makeTelemetry({
              frameIndex: i,
              meanBrightness: 40,
              pixelVariance: 24,
              nightDarkRatio: 0.72,
              brightLightCoreRatio: 0.004,
              motionScore: 0.25,
              dHash: `445566778899aab${i}`,
            })
          ),
          frameDataUrl: VALID_1X1_PNG,
          frameSha256: validSha,
          autoDispatchToAdmin: true,
        }),
      })
    );
    expect(validRes.status).toBe(201);
    const body = (await validRes.json()) as {
      ok: boolean;
      hmacSignature: string;
      dispatchedReport: { id: string; title: string } | null;
    };
    expect(body.ok).toBe(true);
    expect(body.hmacSignature.length).toBe(64);
    expect(body.dispatchedReport?.id).toBeTruthy();

    try {
      const all = await listReports();
      expect(all.some((r) => r.id === body.dispatchedReport?.id)).toBe(true);
    } finally {
      if (body.dispatchedReport?.id) {
        await deleteReportById(body.dispatchedReport.id);
      }
    }
  });

  it('tracks persistent multi-object IDs, velocity trails, and dark-corridor women safety risk across frames', () => {
    expect(computeBboxIou([0, 0, 100, 100], [50, 0, 100, 100])).toBeCloseTo(1 / 3, 2);

    const tracker = new MultiObjectIouTracker();
    const s1 = tracker.update(
      [
        { className: 'person', score: 0.91, bbox: [100, 100, 40, 90] },
        { className: 'car', score: 0.88, bbox: [220, 160, 80, 50] },
      ],
      1000,
      { nightDarkRatio: 0.65, womenSafetyZone: true }
    );
    expect(s1.counts.persons).toBe(1);
    expect(s1.counts.cars).toBe(1);
    expect(s1.activeTracks[0]?.trackId).toBe('TRK-01');
    expect(s1.womenSafetyRisk).toBe('watch');

    // Frame 2 (200ms later): same person moves rapidly by 40px (~200 px/s!) inside dark corridor
    const s2 = tracker.update(
      [
        { className: 'person', score: 0.93, bbox: [145, 104, 40, 90] },
        { className: 'car', score: 0.87, bbox: [232, 162, 80, 50] },
      ],
      1200,
      { nightDarkRatio: 0.65, womenSafetyZone: true }
    );
    expect(s2.totalUniqueTracksSeen).toBe(2); // Persisted exact same IDs (no duplicate ID spam!)
    const personTrack = s2.activeTracks.find((t) => t.className === 'person')!;
    expect(personTrack.trackId).toBe('TRK-01');
    expect(personTrack.trail.length).toBe(2);
    expect(personTrack.speedPxPerSec).toBeGreaterThan(80);
    expect(s2.womenSafetyRisk).toBe('alert');
  });

  it('blocks SSRF / arbitrary hostnames on /api/cctv/live-media proxy', async () => {
    const badTfl = await liveMediaProxyApi(
      new Request('http://127.0.0.1:3000/api/cctv/live-media?tflId=../../etc/passwd')
    );
    expect(badTfl.status).toBe(400);

    const badHls = await liveMediaProxyApi(
      new Request('http://127.0.0.1:3000/api/cctv/live-media?hlsUrl=https://evil.example.com/a.m3u8')
    );
    expect(badHls.status).toBe(400);

    const localSsrf = await liveMediaProxyApi(
      new Request('http://127.0.0.1:3000/api/cctv/live-media?hlsUrl=http://169.254.169.254/latest.m3u8')
    );
    expect(localSsrf.status).toBe(400);
  });
});
