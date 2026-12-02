import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { haversineMeters } from '@/domain/busProvider';
import {
  LIVE_CAMERA_GEOFENCE_METERS,
  runSixGateRepairProofVerification,
} from '@/domain/repairProofAi';
import { getEffectiveProviderKey } from '@/lib/adminApiKeys';
import {
  appendAuditLog,
  canPerformOfficerReview,
  getServerAdminSession,
} from '@/lib/adminAuth';
import { listReports } from '@/lib/communityStore';
import { parseJpegExifFromDataUrl } from '@/lib/exifParser';

const PROOF_HMAC_SECRET =
  process.env.ADMIN_SESSION_SECRET ||
  'davangere-one-server-hmac-secret-2026-code-of-duty-do-not-expose-to-client';

const SignalsSchema = z.object({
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
});

const ActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('issue_site_witness'),
    reportId: z.string().min(3).max(80),
    officerCoordinate: z.tuple([z.number(), z.number()]),
    isDemoStageLocation: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('verify_after_proof'),
    reportId: z.string().min(3).max(80),
    captureMode: z.enum([
      'live_field_camera',
      'dslr_gps_exif',
      'dslr_onsite_witness',
      'unverified_portal_upload',
    ]),
    afterPhotoDataUrl: z.string().min(40).max(2_500_000),
    proofCoordinate: z.tuple([z.number(), z.number()]).nullable().optional(),
    proofCapturedAtIso: z.string().max(64).nullable().optional(),
    witnessToken: z.string().max(1200).nullable().optional(),
    beforePhotoDHash: z.string().max(32).nullable().optional(),
    afterSignals: SignalsSchema,
  }),
]);

export interface SignedProofApprovalPayload {
  kind: 'repair_proof_approval';
  reportId: string;
  photoSha256: string;
  officerEmail: string;
  captureMode: string;
  distanceFromDefectM: number | null;
  detectedScene: string;
  confidencePct: number;
  expiresAt: number;
}

interface SignedSiteWitnessPayload {
  kind: 'site_witness';
  reportId: string;
  officerEmail: string;
  challengeCode: string;
  distanceMeters: number;
  coordinate: [number, number];
  expiresAt: number;
}

function signPayload(obj: object): string {
  const b64 = Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', PROOF_HMAC_SECRET).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

function verifySignedPayload<T extends { expiresAt: number }>(token: string | null | undefined): T | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [b64, sig] = parts;
  if (!b64 || !sig) return null;
  const expected = crypto.createHmac('sha256', PROOF_HMAC_SECRET).update(b64).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as T;
    if (typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function verifyRepairProofApprovalToken(
  token: string | null | undefined,
  reportId: string,
  afterPhotoDataUrl: string
): SignedProofApprovalPayload | null {
  const parsed = verifySignedPayload<SignedProofApprovalPayload>(token);
  if (!parsed || parsed.kind !== 'repair_proof_approval') return null;
  if (parsed.reportId !== reportId) return null;
  const photoHash = crypto.createHash('sha256').update(afterPhotoDataUrl).digest('hex');
  if (parsed.photoSha256 !== photoHash) return null;
  return parsed;
}

async function runCloudDualImageComparison(
  beforePhotoUrl: string | null,
  afterPhotoDataUrl: string,
  reportTitle: string
): Promise<{
  provider: 'gemini' | 'openai';
  detectedScene: string;
  repairConfirmed: boolean;
  confidencePct: number;
  explanation: string;
} | null> {
  const prompt = `You are a strict Indian municipal civil engineering auditor verifying an AFTER-REPAIR road/civic proof photo for "${reportTitle}". Return STRICT JSON only: {"detectedScene":"exact description of what is inside the photo","repairConfirmed":true|false,"confidencePct":0-100,"explanation":"1 clear sentence explaining whether a genuine completed road/footpath/civic repair is shown or if the photo is unrelated/unrepaired/fake"}.`;

  const geminiKey = await getEffectiveProviderKey('gemini');
  if (geminiKey && afterPhotoDataUrl.startsWith('data:image/')) {
    try {
      const [meta, b64] = afterPhotoDataUrl.split(',');
      const mime = meta?.match(/data:(image\/[a-zA-Z0-9+.-]+);base64/)?.[1] ?? 'image/jpeg';
      if (b64) {
        const parts: Array<Record<string, unknown>> = [
          { text: prompt },
          { inline_data: { mime_type: mime, data: b64 } },
        ];
        if (beforePhotoUrl && beforePhotoUrl.startsWith('data:image/')) {
          const [bMeta, bB64] = beforePhotoUrl.split(',');
          const bMime = bMeta?.match(/data:(image\/[a-zA-Z0-9+.-]+);base64/)?.[1] ?? 'image/jpeg';
          if (bB64) {
            parts.push({ text: 'Original BEFORE defect photo for comparison:' });
            parts.push({ inline_data: { mime_type: bMime, data: bB64 } });
          }
        }
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(8000),
            body: JSON.stringify({ contents: [{ parts }] }),
          }
        );
        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
          const m = text.match(/\{[\s\S]*\}/);
          if (m) {
            const parsed = JSON.parse(m[0]) as {
              detectedScene?: string;
              repairConfirmed?: boolean;
              confidencePct?: number;
              explanation?: string;
            };
            return {
              provider: 'gemini',
              detectedScene: parsed.detectedScene || 'Gemini Vision Inspected Surface',
              repairConfirmed: Boolean(parsed.repairConfirmed),
              confidencePct: Math.max(0, Math.min(100, Number(parsed.confidencePct) || 80)),
              explanation: parsed.explanation || 'Evaluated by Gemini 2.0 Flash Vision.',
            };
          }
        }
      }
    } catch {
      // fall through cleanly
    }
  }

  const openaiKey = await getEffectiveProviderKey('openai');
  if (openaiKey && afterPhotoDataUrl.startsWith('data:image/')) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: afterPhotoDataUrl } },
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
          const parsed = JSON.parse(content) as {
            detectedScene?: string;
            repairConfirmed?: boolean;
            confidencePct?: number;
            explanation?: string;
          };
          return {
            provider: 'openai',
            detectedScene: parsed.detectedScene || 'OpenAI Vision Inspected Surface',
            repairConfirmed: Boolean(parsed.repairConfirmed),
            confidencePct: Math.max(0, Math.min(100, Number(parsed.confidencePct) || 80)),
            explanation: parsed.explanation || 'Evaluated by OpenAI GPT-4o-mini Vision.',
          };
        }
      }
    } catch {
      // fall through cleanly
    }
  }

  return null;
}

export async function POST(request: Request) {
  const session = await getServerAdminSession();
  if (!canPerformOfficerReview(session)) {
    return NextResponse.json(
      { error: '403 Forbidden: Verified municipal admin session required.' },
      { status: 403 }
    );
  }

  try {
    const body: unknown = await request.json();
    const parsed = ActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid repair proof verification payload.', issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const reports = await listReports();
    const report = reports.find((r) => r.id === d.reportId);
    if (!report) {
      return NextResponse.json({ error: 'Citizen report not found.' }, { status: 404 });
    }

    // ACTION 1: Issue 15-Minute Server-Signed On-Site GPS Witness Token for Non-GPS DSLRs
    if (d.action === 'issue_site_witness') {
      const distM = Math.round(haversineMeters(d.officerCoordinate, report.coordinate));
      if (distM > LIVE_CAMERA_GEOFENCE_METERS) {
        await appendAuditLog({
          actor: session!.email,
          role: session!.role,
          action: 'site_witness_rejected_geofence',
          targetId: report.id,
          outcome: 'blocked_403',
          details: `Blocked On-Site DSLR Witness request: officer GPS was ${distM}m away from defect site (limit ${LIVE_CAMERA_GEOFENCE_METERS}m).`,
        });
        return NextResponse.json(
          {
            error: `You are ${distM}m away from the defect coordinates. Move within ${LIVE_CAMERA_GEOFENCE_METERS}m of ${report.locationLabel} to unlock the On-Site DSLR Witness Token.`,
            distanceMeters: distM,
          },
          { status: 422 }
        );
      }

      const challengeCode = `DVG-${Math.floor(1000 + Math.random() * 9000)}`;
      const expiresAt = Date.now() + 15 * 60_000;
      const witnessPayload: SignedSiteWitnessPayload = {
        kind: 'site_witness',
        reportId: report.id,
        officerEmail: session!.email,
        challengeCode,
        distanceMeters: distM,
        coordinate: d.officerCoordinate,
        expiresAt,
      };
      const witnessToken = signPayload(witnessPayload);

      await appendAuditLog({
        actor: session!.email,
        role: session!.role,
        action: 'issue_dslr_site_witness',
        targetId: report.id,
        outcome: 'allowed',
        details: `Issued 15-min On-Site DSLR Witness Token (${challengeCode}) verified ${distM}m from defect coordinates${d.isDemoStageLocation ? ' [Demo Stage Mode]' : ''}.`,
      });

      return NextResponse.json({
        witnessToken,
        challengeCode,
        distanceMeters: distM,
        expiresAtIso: new Date(expiresAt).toISOString(),
      });
    }

    // ACTION 2: Run 6-Gate Strong Field-Proof AI Verification (Live Camera + DSLR EXIF + Witness)
    const exif = parseJpegExifFromDataUrl(d.afterPhotoDataUrl);
    const verifiedWitness = verifySignedPayload<SignedSiteWitnessPayload>(d.witnessToken);
    const hasValidSiteWitness = Boolean(
      verifiedWitness &&
        verifiedWitness.kind === 'site_witness' &&
        verifiedWitness.reportId === report.id &&
        verifiedWitness.officerEmail === session!.email
    );

    const cloudVisionVerdict = await runCloudDualImageComparison(
      report.photoDataUrl,
      d.afterPhotoDataUrl,
      report.title
    );

    const verification = runSixGateRepairProofVerification({
      reportId: report.id,
      reportTitle: report.title,
      reportCoordinate: report.coordinate,
      reportCreatedAtIso: report.createdAt,
      captureMode: d.captureMode,
      proofCoordinate: d.proofCoordinate ?? exif.gpsCoordinate ?? null,
      proofCapturedAtIso: exif.dateTimeOriginalIso ?? d.proofCapturedAtIso ?? new Date().toISOString(),
      hasValidSiteWitness,
      siteWitnessDistanceM: verifiedWitness?.distanceMeters ?? null,
      exifCameraModel: [exif.cameraMake, exif.cameraModel].filter(Boolean).join(' ') || null,
      exifHasHeader: exif.hasExif,
      exifGpsCoordinate: exif.gpsCoordinate,
      afterSignals: d.afterSignals,
      beforePhotoDHash: d.beforePhotoDHash ?? null,
      cloudVisionVerdict,
    });

    if (!verification.approved) {
      await appendAuditLog({
        actor: session!.email,
        role: session!.role,
        action: 'repair_proof_ai_rejected',
        targetId: report.id,
        outcome: 'blocked_403',
        details: `AI blocked After-Repair resolution (${d.captureMode}): ${verification.blockingReasons[0] ?? 'Failed verification gates.'}`,
      });
      return NextResponse.json(
        {
          approved: false,
          verification,
          exif,
          proofApprovalToken: null,
        },
        { status: 200 }
      );
    }

    const photoSha256 = crypto.createHash('sha256').update(d.afterPhotoDataUrl).digest('hex');
    const approvalPayload: SignedProofApprovalPayload = {
      kind: 'repair_proof_approval',
      reportId: report.id,
      photoSha256,
      officerEmail: session!.email,
      captureMode: d.captureMode,
      distanceFromDefectM: verification.distanceFromDefectM,
      detectedScene: verification.detectedScene,
      confidencePct: verification.confidencePct,
      expiresAt: Date.now() + 20 * 60_000,
    };
    const proofApprovalToken = signPayload(approvalPayload);

    await appendAuditLog({
      actor: session!.email,
      role: session!.role,
      action: 'repair_proof_ai_verified',
      targetId: report.id,
      outcome: 'allowed',
      details: `6-Gate AI approved on-site After-Repair photo (${d.captureMode}, ${verification.distanceFromDefectM ?? 0}m from defect, ${verification.confidencePct}% confidence): ${verification.detectedScene}.`,
    });

    return NextResponse.json({
      approved: true,
      verification,
      exif,
      proofApprovalToken,
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to run 6-Gate Repair Proof verification.' },
      { status: 500 }
    );
  }
}
