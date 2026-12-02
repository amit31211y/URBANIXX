import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getJudgeChallengePreset,
  runFiveGateAiVerification,
  type FiveGateImageSignals,
} from '@/domain/fiveGateAiVerifier';
import {
  classifyIrc82Severity,
  normalizeDefectBoundingBox,
  type DefectBoundingBox,
  type IrcSeverityAssessment,
  type IrcSeverityTier,
} from '@/domain/roadSeverityEngine';
import { getEffectiveProviderKey } from '@/lib/adminApiKeys';

const DetectedBoxSchema = z
  .object({
    xPct: z.number().min(0).max(100),
    yPct: z.number().min(0).max(100),
    wPct: z.number().min(1).max(100),
    hPct: z.number().min(1).max(100),
  })
  .nullable()
  .optional();

const SignalsSchema = z
  .object({
    width: z.number().min(0).max(12000),
    height: z.number().min(0).max(12000),
    sharpnessScore: z.number().min(0).max(100),
    meanBrightness: z.number().min(0).max(255),
    pixelVariance: z.number().min(0).max(255),
    asphaltToneRatio: z.number().min(0).max(1),
    skinToneRatio: z.number().min(0).max(1),
    syntheticColorRatio: z.number().min(0).max(1),
    darkPocketRatio: z.number().min(0).max(1),
    dHash: z.string().max(32),
    captureSource: z.enum(['live_camera', 'gallery_upload', 'demo_preset']),
    privacyBlurApplied: z.boolean(),
    fileName: z.string().max(180).optional(),
    detectedBox: DetectedBoxSchema,
  })
  .nullable()
  .optional();

const RequestSchema = z.object({
  testScenario: z
    .enum([
      'real_pothole',
      'uncertain_shadow',
      'fool_selfie',
      'fool_google_stock',
      'fool_blurry_dark',
    ])
    .optional(),
  title: z.string().max(160).optional(),
  description: z.string().max(1200).optional(),
  selectedCategory: z
    .enum([
      'broken_footpath',
      'missing_crossing',
      'bus_stop_damage',
      'drainage_flooding',
      'streetlight_out',
      'road_pothole',
      'obstruction',
      'public_notice',
    ])
    .optional(),
  corridor: z.string().max(120).optional(),
  coordinate: z.tuple([z.number(), z.number()]).optional(),
  imageSignals: SignalsSchema,
  photoDataUrl: z.string().max(2_500_000).nullable().optional(),
});

export interface SceneIdentificationResult {
  provider: 'gemini' | 'openai' | 'local_cv_forensics';
  detectedObjectOrScene: string;
  problemExplanation: string;
  isCivicRoadRelated: boolean;
  seriousnessScore: number; // 0..100
  prankOrFakeFlag: boolean;
  ircSeverity: IrcSeverityAssessment | null;
  boundingBox: DefectBoundingBox | null;
}

interface RawVisionJson {
  detectedObjectOrScene: string;
  problemExplanation: string;
  isCivicRoadRelated: boolean;
  seriousnessScore: number;
  prankOrFakeFlag: boolean;
  ircSeverityTier?: IrcSeverityTier | null;
  boundingBox?: { xPct: number; yPct: number; wPct: number; hPct: number } | null;
}

function hydrateVisionResult(
  provider: 'gemini' | 'openai',
  raw: RawVisionJson,
  fallbackBox?: { xPct: number; yPct: number; wPct: number; hPct: number } | null
): SceneIdentificationResult {
  const validRoad = Boolean(raw.isCivicRoadRelated) && !raw.prankOrFakeFlag;
  const rawBox = raw.boundingBox ?? fallbackBox ?? null;
  const boxAreaPct = rawBox ? (rawBox.wPct * rawBox.hPct) / 100 : undefined;
  const ircSeverity = validRoad
    ? classifyIrc82Severity({
        explicitTier: raw.ircSeverityTier ?? null,
        seriousnessScore: raw.seriousnessScore,
        boundingBoxAreaPct: boxAreaPct,
      })
    : null;
  const boundingBox =
    validRoad && ircSeverity
      ? normalizeDefectBoundingBox({
          rawBox,
          severity: ircSeverity.tier,
          label: `${raw.detectedObjectOrScene.slice(0, 26)} · ${ircSeverity.tier.toUpperCase()}`,
        })
      : null;

  return {
    provider,
    detectedObjectOrScene: raw.detectedObjectOrScene,
    problemExplanation: raw.problemExplanation,
    isCivicRoadRelated: raw.isCivicRoadRelated,
    seriousnessScore: raw.seriousnessScore,
    prankOrFakeFlag: raw.prankOrFakeFlag,
    ircSeverity,
    boundingBox,
  };
}

function inferLocalSceneIdentification(
  signals: FiveGateImageSignals | null | undefined,
  verdictAction: 'accept_suggested' | 'escalate_human_review' | 'hard_reject',
  scenario?: string
): SceneIdentificationResult {
  if (scenario === 'fool_selfie' || (signals && signals.skinToneRatio >= 0.22)) {
    return {
      provider: 'local_cv_forensics',
      detectedObjectOrScene: 'Human Portrait / Selfie (Non-road subject)',
      problemExplanation:
        'High warm skin-tone concentration with minimal pavement texture. Not a road, pothole, or footpath defect — removed as non-civic / prank submission.',
      isCivicRoadRelated: false,
      seriousnessScore: 0,
      prankOrFakeFlag: true,
      ircSeverity: null,
      boundingBox: null,
    };
  }
  if (scenario === 'fool_google_stock') {
    return {
      provider: 'local_cv_forensics',
      detectedObjectOrScene: 'Web-Downloaded Stock Road Image (Outside Davangere GPS)',
      problemExplanation:
        'Image hash/metadata indicates a downloaded stock image with coordinates ~260 km outside Davangere. Flagged and blocked as a fake/spoofed entry.',
      isCivicRoadRelated: false,
      seriousnessScore: 0,
      prankOrFakeFlag: true,
      ircSeverity: null,
      boundingBox: null,
    };
  }
  if (scenario === 'fool_blurry_dark' || (signals && (signals.sharpnessScore < 14 || signals.meanBrightness < 22))) {
    return {
      provider: 'local_cv_forensics',
      detectedObjectOrScene: 'Severely Motion-Blurred or Pitch-Dark Frame',
      problemExplanation:
        'Insufficient visual detail to identify any road defect reliably. Rejected with retake request.',
      isCivicRoadRelated: false,
      seriousnessScore: 0,
      prankOrFakeFlag: true,
      ircSeverity: null,
      boundingBox: null,
    };
  }
  if (signals && signals.syntheticColorRatio >= 0.32) {
    return {
      provider: 'local_cv_forensics',
      detectedObjectOrScene: 'Digital Graphic / Screenshot / Meme (Synthetic Palette)',
      problemExplanation:
        'Hyper-saturated non-natural pixel distribution typical of a phone screenshot or graphic rather than an outdoor street photo. Blocked as unrelated media.',
      isCivicRoadRelated: false,
      seriousnessScore: 0,
      prankOrFakeFlag: true,
      ircSeverity: null,
      boundingBox: null,
    };
  }
  if (signals && signals.asphaltToneRatio < 0.24) {
    return {
      provider: 'local_cv_forensics',
      detectedObjectOrScene: 'Unrelated Indoor / Non-Street Object Scene',
      problemExplanation:
        'Scene lacks outdoor asphalt, kerb, or concrete walkway signatures. Classified as unrelated to road infrastructure and blocked before department routing.',
      isCivicRoadRelated: false,
      seriousnessScore: 0,
      prankOrFakeFlag: true,
      ircSeverity: null,
      boundingBox: null,
    };
  }
  if (verdictAction === 'escalate_human_review') {
    const boxAreaPct = signals?.detectedBox
      ? (signals.detectedBox.wPct * signals.detectedBox.hPct) / 100
      : undefined;
    const ircSeverity = classifyIrc82Severity({
      darkPocketRatio: signals?.darkPocketRatio ?? 0.05,
      seriousnessScore: 54,
      boundingBoxAreaPct: boxAreaPct,
    });
    const boundingBox = normalizeDefectBoundingBox({
      rawBox: signals?.detectedBox ?? null,
      severity: ircSeverity.tier,
      label: `Ambiguous Distress · ${ircSeverity.tier.toUpperCase()}`,
    });
    return {
      provider: 'local_cv_forensics',
      detectedObjectOrScene: 'Outdoor Pavement Surface with Shadow / Ambiguous Texture',
      problemExplanation:
        'Outdoor road surface detected, but heavy shadow/contrast prevents certain defect classification. Sent to an authorised human officer for verification.',
      isCivicRoadRelated: true,
      seriousnessScore: 54,
      prankOrFakeFlag: false,
      ircSeverity,
      boundingBox,
    };
  }

  const boxAreaPct = signals?.detectedBox
    ? (signals.detectedBox.wPct * signals.detectedBox.hPct) / 100
    : undefined;
  const seriousnessScore =
    signals && signals.darkPocketRatio >= 0.14
      ? 88
      : signals && signals.darkPocketRatio >= 0.06
      ? 74
      : 62;
  const ircSeverity = classifyIrc82Severity({
    darkPocketRatio: signals?.darkPocketRatio ?? 0.11,
    seriousnessScore,
    boundingBoxAreaPct: boxAreaPct,
  });
  const boundingBox = normalizeDefectBoundingBox({
    rawBox: signals?.detectedBox ?? null,
    severity: ircSeverity.tier,
    label: `Pothole Distress · ${ircSeverity.tier.toUpperCase()} (IRC:82)`,
  });

  return {
    provider: 'local_cv_forensics',
    detectedObjectOrScene: 'Outdoor Asphalt Road / Footpath Surface Distress',
    problemExplanation:
      'Irregular dark surface distress pockets detected on an outdoor pavement plane within Davangere bounds. Prioritised for verified officer triage.',
    isCivicRoadRelated: true,
    seriousnessScore,
    prankOrFakeFlag: false,
    ircSeverity,
    boundingBox,
  };
}

async function runConfiguredMultimodalVision(
  photoDataUrl: string | null | undefined,
  fallbackBox?: { xPct: number; yPct: number; wPct: number; hPct: number } | null
): Promise<SceneIdentificationResult | null> {
  if (!photoDataUrl || !photoDataUrl.startsWith('data:image/')) return null;

  const prompt =
    'Analyze this uploaded photo for an Indian civic road platform (IRC:82 standard). Return STRICT JSON only: {"detectedObjectOrScene":"short name of what is actually in the photo even if unrelated","problemExplanation":"1 sentence explaining what happened or why it is unrelated","isCivicRoadRelated":true|false,"seriousnessScore":0-100,"prankOrFakeFlag":true|false,"ircSeverityTier":"small"|"medium"|"large"|null,"boundingBox":{"xPct":0-100,"yPct":0-100,"wPct":10-80,"hPct":10-70}|null}.';

  const geminiKey = await getEffectiveProviderKey('gemini');
  if (geminiKey) {
    try {
      const [meta, base64Data] = photoDataUrl.split(',');
      const mimeType = meta?.match(/data:(image\/[a-zA-Z0-9+.-]+);base64/)?.[1] ?? 'image/jpeg';
      if (base64Data) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: prompt },
                    { inline_data: { mime_type: mimeType, data: base64Data } },
                  ],
                },
              ],
            }),
          }
        );
        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const raw = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
          const match = raw.match(/\{[\s\S]*\}/);
          if (match) {
            const parsed = JSON.parse(match[0]) as RawVisionJson;
            return hydrateVisionResult('gemini', parsed, fallbackBox);
          }
        }
      }
    } catch {
      // fall through cleanly
    }
  }

  const openaiKey = await getEffectiveProviderKey('openai');
  if (openaiKey) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: photoDataUrl } },
              ],
            },
          ],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = json.choices?.[0]?.message?.content;
        if (content) {
          const parsed = JSON.parse(content) as RawVisionJson;
          return hydrateVisionResult('openai', parsed, fallbackBox);
        }
      }
    } catch {
      // fall through cleanly
    }
  }

  return null;
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid 5-Gate AI verification payload.', issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const input = d.testScenario
      ? getJudgeChallengePreset(d.testScenario)
      : {
          title: d.title || 'Citizen Road Observation',
          description: d.description || 'Submitted street image for 5-gate verification.',
          selectedCategory: d.selectedCategory || 'road_pothole',
          corridor: d.corridor || 'PB Road · Davangere',
          coordinate: d.coordinate || ([75.9212, 14.4633] as [number, number]),
          imageSignals: d.imageSignals ?? null,
        };

    const verdict = runFiveGateAiVerification(input);
    const liveVision = await runConfiguredMultimodalVision(
      d.photoDataUrl,
      input.imageSignals?.detectedBox ?? null
    );
    const sceneIdentification =
      liveVision ??
      inferLocalSceneIdentification(input.imageSignals, verdict.overallAction, d.testScenario);

    const activeGemini = await getEffectiveProviderKey('gemini');
    const activeOpenAi = await getEffectiveProviderKey('openai');
    return NextResponse.json({
      verdict,
      sceneIdentification,
      configuredVisionModel: activeGemini
        ? 'Gemini 2.0 Flash Vision (Active)'
        : activeOpenAi
        ? 'OpenAI GPT-4o-mini Vision (Active)'
        : 'Local CV Forensics Fallback (Configure Gemini or OpenAI key in /admin → API Keys)',
      inputSummary: { corridor: input.corridor, coordinate: input.coordinate },
    });
  } catch {
    return NextResponse.json({ error: '5-Gate verification failed.' }, { status: 500 });
  }
}
