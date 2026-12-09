import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DAVANGERE_CCTV_NODES,
  type CctvDetectionClass,
} from '@/data/davangereCctvNodes';
import {
  evaluateCctvTemporalConsensus,
  type CctvFrameTelemetry,
} from '@/domain/cctvEdgeAi';
import { getEffectiveProviderKey } from '@/lib/adminApiKeys';
import { appendAuditLog, getAdminSigningSecret } from '@/lib/adminAuth';
import { createCctvAiReport } from '@/lib/communityStore';

const BoundingBoxSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0).max(1),
  h: z.number().min(0).max(1),
  label: z.string().min(1).max(80),
  severity: z.enum(['info', 'warning', 'critical']),
});

const FrameTelemetrySchema = z.object({
  frameIndex: z.number().int().min(0).max(100),
  capturedAtMs: z.number().finite(),
  width: z.number().min(1).max(8000),
  height: z.number().min(1).max(8000),
  meanBrightness: z.number().finite(),
  pixelVariance: z.number().finite(),
  nightDarkRatio: z.number().min(0).max(1),
  brightLightCoreRatio: z.number().min(0).max(1),
  asphaltToneRatio: z.number().min(0).max(1),
  darkPocketRatio: z.number().min(0).max(1),
  edgeRoughnessScore: z.number().min(0).max(100),
  waterSpecularRatio: z.number().min(0).max(1),
  motionScore: z.number().min(0).max(1),
  syntheticColorRatio: z.number().min(0).max(1),
  dHash: z.string().min(1).max(32),
  boundingBoxes: z.array(BoundingBoxSchema).max(8).default([]),
});

const CctvDetectRequestSchema = z.object({
  cameraId: z.string().min(3).max(40),
  feedMode: z.enum([
    'live_webcam',
    'live_public_stream',
    'custom_hls_stream',
    'junction_feed_demo',
  ]),
  frames: z.array(FrameTelemetrySchema).min(1).max(6),
  neuralSummary: z
    .object({
      model: z.string().max(80),
      persons: z.number().int().min(0).max(500),
      vehicles: z.number().int().min(0).max(500),
      twoWheelers: z.number().int().min(0).max(500),
      uniqueTracks: z.number().int().min(0).max(10000),
      sourceLabel: z.string().max(160).optional(),
    })
    .optional(),
  frameDataUrl: z
    .string()
    .max(2_200_000)
    .refine(
      (v) =>
        v.startsWith('data:image/jpeg;base64,') ||
        v.startsWith('data:image/png;base64,') ||
        v.startsWith('data:image/webp;base64,') ||
        v.startsWith('/real-media/'),
      'Only valid captured JPEG/PNG/WebP frames or verified local feed frames are accepted'
    )
    .nullable()
    .optional(),
  frameSha256: z.string().max(128).nullable().optional(),
  claimedClass: z
    .enum([
      'women_safety_distress',
      'pothole_road_damage',
      'streetlight_outage',
      'broken_footpath_obstruction',
      'waterlogging_waste',
      'camera_tamper_attempt',
      'normal_clear',
    ])
    .optional(),
  claimedScore: z.number().min(0).max(100).optional(),
  autoDispatchToAdmin: z.boolean().default(true),
});

async function runOptionalCloudVisionCrossCheck(
  frameDataUrl: string | null | undefined,
  verdict: CctvDetectionClass,
  cameraName: string
): Promise<{ used: boolean; provider: string; note: string }> {
  if (!frameDataUrl || !frameDataUrl.startsWith('data:image/')) {
    return {
      used: false,
      provider: 'Inbuilt 3-Frame Anti-Tamper Edge Vision Engine',
      note: 'Deterministic local pixel-telemetry consensus verified.',
    };
  }
  const geminiKey = await getEffectiveProviderKey('gemini');
  if (!geminiKey) {
    return {
      used: false,
      provider: 'Inbuilt 3-Frame Anti-Tamper Edge Vision Engine',
      note: 'Deterministic local pixel-telemetry consensus active (add Gemini key in Admin Vault for dual cloud cross-check).',
    };
  }

  try {
    const commaIdx = frameDataUrl.indexOf(',');
    const mimeMatch = /^data:(image\/[a-zA-Z0-9.+-]+);base64,/.exec(frameDataUrl);
    if (commaIdx < 0 || !mimeMatch) {
      return {
        used: false,
        provider: 'Inbuilt 3-Frame Anti-Tamper Edge Vision Engine',
        note: 'Non-inline frame evaluated deterministically.',
      };
    }
    const base64Data = frameDataUrl.slice(commaIdx + 1);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `You are an impartial municipal CCTV verifier for ${cameraName} in Davangere. Local edge CV flagged "${verdict}". Briefly describe in 1 sentence what is visible (road damage, dark/unlit street, footpath obstruction, waterlogging, occluded lens, or normal scene). Never exaggerate.`,
                },
                {
                  inline_data: {
                    mime_type: mimeMatch[1],
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          generationConfig: { maxOutputTokens: 90, temperature: 0.1 },
        }),
      }
    );
    clearTimeout(timer);
    if (!res.ok) {
      return {
        used: false,
        provider: 'Inbuilt 3-Frame Anti-Tamper Edge Vision Engine',
        note: `Gemini cross-check returned HTTP ${res.status}; deterministic server consensus used.`,
      };
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (text) {
      return {
        used: true,
        provider: 'Inbuilt Edge AI + Gemini 2.0 Flash Dual-Check',
        note: text.slice(0, 220),
      };
    }
  } catch {
    // Graceful timeout fallback to deterministic engine
  }

  return {
    used: false,
    provider: 'Inbuilt 3-Frame Anti-Tamper Edge Vision Engine',
    note: 'Deterministic server-side consensus verified.',
  };
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.json();
    const parsed = CctvDetectRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Invalid CCTV telemetry payload.',
          details: parsed.error.issues[0]?.message ?? 'Schema validation failed',
        },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const node = DAVANGERE_CCTV_NODES.find((n) => n.id === body.cameraId);
    if (!node) {
      return NextResponse.json(
        { error: `Unknown Davangere CCTV Smart Pole ID: ${body.cameraId}` },
        { status: 404 }
      );
    }

    // Verify cryptographic SHA-256 frame integrity if client supplied frameSha256
    const frameMaterial = body.frameDataUrl ?? node.referenceIssueImage;
    const computedFrameSha = crypto
      .createHash('sha256')
      .update(frameMaterial, 'utf8')
      .digest('hex');

    if (
      body.frameSha256 &&
      body.frameSha256.trim().toLowerCase() !== computedFrameSha.toLowerCase()
    ) {
      await appendAuditLog({
        actor: `CCTV-NODE:${node.poleCode}`,
        role: 'cctv_edge_guard',
        action: 'cctv_frame_hash_tamper_blocked',
        targetId: node.id,
        outcome: 'blocked_403',
        details: `Blocked manipulated CCTV frame payload on ${node.poleCode}: supplied SHA-256 did not match frame image bytes.`,
      });
      return NextResponse.json(
        {
          error: 'Frame integrity hash mismatch — payload manipulation blocked.',
          manipulationDetected: true,
        },
        { status: 422 }
      );
    }

    // Strict server-side deterministic re-computation (ignores forged client confidence)
    const consensus = evaluateCctvTemporalConsensus({
      poleCode: node.poleCode,
      cameraName: node.name,
      feedMode: body.feedMode,
      womenSafetyZone: node.womenSafetyZone,
      frames: body.frames as CctvFrameTelemetry[],
      claimedClass: body.claimedClass,
      claimedScore: body.claimedScore,
    });

    if (consensus.manipulationDetected) {
      await appendAuditLog({
        actor: `CCTV-NODE:${node.poleCode}`,
        role: 'cctv_edge_guard',
        action: 'cctv_manipulation_blocked',
        targetId: node.id,
        outcome: 'blocked_403',
        details: `${node.poleCode}: ${consensus.manipulationReason ?? 'Manipulated telemetry rejected.'}`,
      });
      return NextResponse.json(
        {
          error: consensus.manipulationReason ?? 'Manipulated CCTV telemetry rejected.',
          consensus,
          manipulationDetected: true,
        },
        { status: 422 }
      );
    }

    const cloudCheck = await runOptionalCloudVisionCrossCheck(
      body.frameDataUrl,
      consensus.verdict,
      node.name
    );

    const issuedAt = new Date().toISOString();
    const hmacSignature = crypto
      .createHmac('sha256', getAdminSigningSecret())
      .update(`${node.id}|${consensus.verdict}|${computedFrameSha}|${issuedAt}`, 'utf8')
      .digest('hex');

    let dispatchedReport = null;
    if (body.autoDispatchToAdmin && consensus.approvedForDispatch) {
      const feedDisclosure =
        body.feedMode === 'live_webcam'
          ? 'Live Hardware Camera + TensorFlow.js COCO-SSD'
          : body.feedMode === 'live_public_stream'
          ? `Live Public Street Video (${body.neuralSummary?.sourceLabel ?? node.livePublicFeedLabel}) + COCO-SSD`
          : body.feedMode === 'custom_hls_stream'
          ? 'Live Custom HLS Camera + COCO-SSD'
          : 'Davangere Junction Feed Analysis (Demo Feed)';
      const neuralNote = body.neuralSummary
        ? ` Neural Tracker (${body.neuralSummary.model}): ${body.neuralSummary.persons} person(s), ${body.neuralSummary.vehicles} vehicle(s), ${body.neuralSummary.twoWheelers} 2-wheeler(s) (${body.neuralSummary.uniqueTracks} unique tracks).`
        : '';
      const photoToStore = body.frameDataUrl ?? node.referenceIssueImage;
      const authorityRefId = `CCTV-${node.poleCode}-${Date.now().toString().slice(-5)}`;

      dispatchedReport = await createCctvAiReport({
        poleCode: node.poleCode,
        cameraName: node.name,
        corridor: node.corridor,
        wardNumber: node.wardNumber,
        coordinate: node.coordinate,
        title: consensus.headline,
        description: `${consensus.technicalSummary}${neuralNote} Cloud Check: ${cloudCheck.note}`,
        category: consensus.mappedCategory,
        priorityScore: consensus.priorityScore,
        deterministicScore: consensus.deterministicScore,
        severityBand: consensus.severityBand,
        assignedDepartment: consensus.suggestedDepartment,
        slaHours: consensus.suggestedSlaHours,
        photoDataUrl: photoToStore,
        authorityRefId,
        feedDisclosure,
        hmacSignature,
        isDemoFeed: body.feedMode === 'junction_feed_demo',
      });

      await appendAuditLog({
        actor: `CCTV-AI:${node.poleCode}`,
        role: 'cctv_edge_ai',
        action: consensus.tamperBlocked ? 'cctv_tamper_alert_dispatched' : 'cctv_ai_incident_dispatched',
        targetId: dispatchedReport.id,
        outcome: 'allowed',
        details: `${node.poleCode} (${feedDisclosure}) verified ${consensus.verdict} (${consensus.consensusCount}/${consensus.totalFrames} frames, score ${consensus.deterministicScore}/100) -> routed to ${consensus.suggestedDepartment}. HMAC ${hmacSignature.slice(0, 12)}…`,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        camera: {
          id: node.id,
          poleCode: node.poleCode,
          name: node.name,
          coordinate: node.coordinate,
        },
        consensus,
        cloudVerification: cloudCheck,
        frameSha256: computedFrameSha,
        hmacSignature,
        dispatchedReport,
      },
      { status: dispatchedReport ? 201 : 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'CCTV Edge AI server verification failed.',
      },
      { status: 500 }
    );
  }
}
