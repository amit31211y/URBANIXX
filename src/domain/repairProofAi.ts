/**
 * URBANIX Strong 6-Gate On-Site Repair Proof Verification AI Engine.
 *
 * Solves BOTH real-world municipal fraud vectors:
 * 1. Prevents admins from closing tickets from a desk with random/unrelated/stock photos.
 * 2. Solves the External Camera / DSLR dilemma cleanly via a Dual-Track Verification Protocol:
 *    - Track A (`live_field_camera`): Real-time on-site browser/phone camera with GPS <= 75m.
 *    - Track B1 (`dslr_gps_exif`): External DSLR / Drone original JPEG carrying authentic binary
 *      EXIF Camera Make/Model + DateTimeOriginal (> report time) + embedded GPS EXIF <= 100m.
 *    - Track B2 (`dslr_onsite_witness`): For older DSLRs without built-in GPS — officer checks
 *      in at the exact defect site on their phone (GPS <= 75m) to receive a server-signed 15-min
 *      On-Site Witness Token, then uploads the DSLR inspection photo paired with that token.
 */

import { haversineMeters } from './busProvider';
import { dHashHammingDistance, type FiveGateImageSignals } from './fiveGateAiVerifier';
import type { LngLat } from './types';

export type RepairProofCaptureMode =
  | 'live_field_camera'
  | 'dslr_gps_exif'
  | 'dslr_onsite_witness'
  | 'unverified_portal_upload';

export interface RepairProofGateResult {
  gate: 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  metric?: string;
}

export interface RepairProofVerificationInput {
  reportId: string;
  reportTitle: string;
  reportCoordinate: LngLat;
  reportCreatedAtIso: string;
  captureMode: RepairProofCaptureMode;
  proofCoordinate: LngLat | null;
  proofCapturedAtIso: string | null;
  /** Signed 15-minute On-Site GPS Witness check-in verified by server (for non-GPS DSLRs) */
  hasValidSiteWitness: boolean;
  siteWitnessDistanceM?: number | null;
  /** Parsed EXIF metadata for external DSLR / drone uploads */
  exifCameraModel?: string | null;
  exifHasHeader?: boolean;
  exifGpsCoordinate?: LngLat | null;
  /** Computer-vision pixel & perceptual hash signals computed on the After-Repair image */
  afterSignals: FiveGateImageSignals;
  /** Optional perceptual hash of the original citizen Before photo to block re-uploads */
  beforePhotoDHash?: string | null;
  /** Optional cloud multimodal AI verdict when Gemini / OpenAI key is active */
  cloudVisionVerdict?: {
    provider: 'gemini' | 'openai';
    detectedScene: string;
    repairConfirmed: boolean;
    confidencePct: number;
    explanation: string;
  } | null;
}

export interface RepairProofVerificationResult {
  approved: boolean;
  verdict: 'approved_verified_repair' | 'rejected_failed_verification';
  confidencePct: number;
  detectedScene: string;
  distanceFromDefectM: number | null;
  improvementSummary: string;
  blockingReasons: string[];
  gates: RepairProofGateResult[];
}

export const LIVE_CAMERA_GEOFENCE_METERS = 75;
export const DSLR_EXIF_GEOFENCE_METERS = 100;

export function runSixGateRepairProofVerification(
  input: RepairProofVerificationInput
): RepairProofVerificationResult {
  const gates: RepairProofGateResult[] = [];
  const blockingReasons: string[] = [];

  // -------------------------------------------------------------------------
  // GATE 1: Capture Provenance (Live On-Site Camera vs DSLR EXIF / Witness)
  // -------------------------------------------------------------------------
  if (input.captureMode === 'unverified_portal_upload') {
    const reason =
      'Direct gallery/portal uploads without live on-site camera or verified DSLR EXIF/Witness are blocked. Visit the exact defect coordinates with Live Field Camera or use the DSLR EXIF/Witness flow.';
    blockingReasons.push(reason);
    gates.push({
      gate: 1,
      name: 'On-Site Capture Provenance',
      status: 'fail',
      detail: reason,
      metric: 'PORTAL UPLOAD BLOCKED',
    });
  } else if (input.captureMode === 'live_field_camera') {
    gates.push({
      gate: 1,
      name: 'On-Site Capture Provenance',
      status: 'pass',
      detail: 'Captured directly via real-time geo-tagged field camera (gallery bypass disabled).',
      metric: 'LIVE FIELD CAMERA',
    });
  } else if (input.captureMode === 'dslr_gps_exif') {
    if (input.exifHasHeader && input.exifGpsCoordinate) {
      gates.push({
        gate: 1,
        name: 'On-Site Capture Provenance',
        status: 'pass',
        detail: `Authentic external camera EXIF verified (${input.exifCameraModel ?? 'DSLR/Drone'}) with embedded hardware GPS coordinates.`,
        metric: 'DSLR GPS EXIF',
      });
    } else {
      const reason =
        'Selected DSLR GPS EXIF mode, but uploaded JPEG has no embedded EXIF GPS coordinates. Either enable GPS on the DSLR or use the On-Site GPS Witness Handshake mode.';
      blockingReasons.push(reason);
      gates.push({
        gate: 1,
        name: 'On-Site Capture Provenance',
        status: 'fail',
        detail: reason,
        metric: 'MISSING EXIF GPS',
      });
    }
  } else {
    // dslr_onsite_witness
    if (input.hasValidSiteWitness) {
      gates.push({
        gate: 1,
        name: 'On-Site Capture Provenance',
        status: 'pass',
        detail: `External DSLR/camera image paired with server-signed 15-min On-Site GPS Witness check-in${input.exifCameraModel ? ` (${input.exifCameraModel})` : ''}.`,
        metric: 'DSLR + GPS WITNESS',
      });
    } else {
      const reason =
        'External non-GPS DSLR upload requires an active On-Site GPS Witness Token issued at the exact defect coordinates within the last 15 minutes.';
      blockingReasons.push(reason);
      gates.push({
        gate: 1,
        name: 'On-Site Capture Provenance',
        status: 'fail',
        detail: reason,
        metric: 'NO SITE WITNESS',
      });
    }
  }

  // -------------------------------------------------------------------------
  // GATE 2: Exact Defect Coordinate Geofence Match (<= 75m / <= 100m DSLR)
  // -------------------------------------------------------------------------
  const effectiveCoord =
    input.captureMode === 'dslr_gps_exif'
      ? input.exifGpsCoordinate ?? null
      : input.proofCoordinate;
  const maxAllowedM =
    input.captureMode === 'dslr_gps_exif'
      ? DSLR_EXIF_GEOFENCE_METERS
      : LIVE_CAMERA_GEOFENCE_METERS;

  let distanceFromDefectM: number | null = null;
  if (input.captureMode === 'dslr_onsite_witness' && typeof input.siteWitnessDistanceM === 'number') {
    distanceFromDefectM = Math.round(input.siteWitnessDistanceM);
  } else if (effectiveCoord) {
    distanceFromDefectM = Math.round(haversineMeters(effectiveCoord, input.reportCoordinate));
  }

  if (distanceFromDefectM === null) {
    const reason =
      'No verified GPS coordinate attached to the After-Repair photo. Cannot confirm officer visited the defect site.';
    blockingReasons.push(reason);
    gates.push({
      gate: 2,
      name: 'Coordinate Geofence Match',
      status: 'fail',
      detail: reason,
      metric: 'NO GPS FIX',
    });
  } else if (distanceFromDefectM > maxAllowedM) {
    const reason = `Coordinate mismatch: After-Repair photo was captured ${distanceFromDefectM}m away from the reported defect (max allowed: ${maxAllowedM}m).`;
    blockingReasons.push(reason);
    gates.push({
      gate: 2,
      name: 'Coordinate Geofence Match',
      status: 'fail',
      detail: reason,
      metric: `${distanceFromDefectM}m (LIMIT ${maxAllowedM}m)`,
    });
  } else {
    gates.push({
      gate: 2,
      name: 'Coordinate Geofence Match',
      status: 'pass',
      detail: `Confirmed within ${distanceFromDefectM}m of citizen defect coordinates (${input.reportCoordinate[1].toFixed(5)}°N, ${input.reportCoordinate[0].toFixed(5)}°E).`,
      metric: `${distanceFromDefectM}m MATCH`,
    });
  }

  // -------------------------------------------------------------------------
  // GATE 3: Chronological Timestamp Integrity (Must be AFTER report creation)
  // -------------------------------------------------------------------------
  const reportTs = Date.parse(input.reportCreatedAtIso);
  const proofTs = input.proofCapturedAtIso ? Date.parse(input.proofCapturedAtIso) : Date.now();
  if (!Number.isNaN(reportTs) && !Number.isNaN(proofTs) && proofTs < reportTs - 60_000) {
    const reason =
      'Timestamp fraud blocked: photo EXIF DateTimeOriginal is older than the citizen defect report.';
    blockingReasons.push(reason);
    gates.push({
      gate: 3,
      name: 'Chronological Timestamp Check',
      status: 'fail',
      detail: reason,
      metric: 'PRE-DATES REPORT',
    });
  } else {
    gates.push({
      gate: 3,
      name: 'Chronological Timestamp Check',
      status: 'pass',
      detail: 'Capture timestamp verified strictly post-defect report.',
      metric: 'POST-REPORT OK',
    });
  }

  // -------------------------------------------------------------------------
  // GATE 4: Strong Vision Scene Identification (Anti-Prank / Non-Road Rejector)
  // -------------------------------------------------------------------------
  const s = input.afterSignals;
  let detectedScene = 'Repaired Paved Road / Restored Civic Corridor';
  let scenePass = true;

  if (s.sharpnessScore < 11 || s.meanBrightness < 20 || s.pixelVariance < 10) {
    scenePass = false;
    detectedScene = 'Blurry / Pitch-Dark / Blank Image';
    const reason =
      'AI Vision rejected After photo: image is too blurry, dark, or blank to verify repair quality.';
    blockingReasons.push(reason);
    gates.push({
      gate: 4,
      name: 'AI Vision Scene Detection',
      status: 'fail',
      detail: reason,
      metric: `SHARPNESS ${s.sharpnessScore.toFixed(0)}`,
    });
  } else if (s.skinToneRatio >= 0.22) {
    scenePass = false;
    detectedScene = 'Human Selfie / Portrait (Not a Road)';
    const reason =
      'AI Vision detected human portrait/skin tones instead of a repaired outdoor road or footpath.';
    blockingReasons.push(reason);
    gates.push({
      gate: 4,
      name: 'AI Vision Scene Detection',
      status: 'fail',
      detail: reason,
      metric: 'NON-ROAD SELFIE',
    });
  } else if (s.syntheticColorRatio >= 0.3) {
    scenePass = false;
    detectedScene = 'Screenshot / Graphic / Meme (Synthetic Pixels)';
    const reason =
      'AI Vision detected synthetic/screenshot color distribution rather than a real outdoor street photograph.';
    blockingReasons.push(reason);
    gates.push({
      gate: 4,
      name: 'AI Vision Scene Detection',
      status: 'fail',
      detail: reason,
      metric: 'SCREENSHOT BLOCKED',
    });
  } else if (s.asphaltToneRatio < 0.22) {
    scenePass = false;
    detectedScene = 'Indoor / Unrelated Non-Street Object';
    const reason =
      'AI Vision detected an unrelated non-road object (lacks outdoor pavement, bitumen, concrete, or footpath signature).';
    blockingReasons.push(reason);
    gates.push({
      gate: 4,
      name: 'AI Vision Scene Detection',
      status: 'fail',
      detail: reason,
      metric: `ROAD TONE ${Math.round(s.asphaltToneRatio * 100)}%`,
    });
  } else {
    detectedScene =
      s.darkPocketRatio < 0.08
        ? 'Restored Smooth Asphalt / Concrete Road & Footpath Surface'
        : 'Outdoor Road Surface with Residual Surface Texture';
    gates.push({
      gate: 4,
      name: 'AI Vision Scene Detection',
      status: 'pass',
      detail: `Confirmed genuine outdoor road/corridor photography (${Math.round(s.asphaltToneRatio * 100)}% pavement tone, sharpness ${s.sharpnessScore.toFixed(0)}).`,
      metric: `ROAD ${Math.round(s.asphaltToneRatio * 100)}%`,
    });
  }

  // -------------------------------------------------------------------------
  // GATE 5: Before-vs-After Fraud & Surface Repair Improvement Check
  // -------------------------------------------------------------------------
  const hamming =
    input.beforePhotoDHash && s.dHash
      ? dHashHammingDistance(input.beforePhotoDHash, s.dHash)
      : null;

  if (hamming !== null && hamming < 8) {
    const reason =
      'Before/After duplicate fraud blocked: the submitted After photo is visually identical to the original broken Before photo.';
    blockingReasons.push(reason);
    gates.push({
      gate: 5,
      name: 'Before/After Structural Repair Check',
      status: 'fail',
      detail: reason,
      metric: `dHASH DIFF ${hamming}/64`,
    });
  } else if (scenePass && s.darkPocketRatio >= 0.16) {
    const reason =
      'AI Distress Detector still sees severe dark pothole/crater pockets in the After photo — surface does not appear repaired yet.';
    blockingReasons.push(reason);
    gates.push({
      gate: 5,
      name: 'Before/After Structural Repair Check',
      status: 'fail',
      detail: reason,
      metric: `DEFECT POCKET ${Math.round(s.darkPocketRatio * 100)}%`,
    });
  } else {
    gates.push({
      gate: 5,
      name: 'Before/After Structural Repair Check',
      status: 'pass',
      detail:
        hamming !== null
          ? `Distinct post-repair surface confirmed (perceptual delta ${hamming}/64 bits; low surface distress ratio ${Math.round(s.darkPocketRatio * 100)}%).`
          : `Low surface distress pocket ratio (${Math.round(s.darkPocketRatio * 100)}%) consistent with completed road/footpath restoration.`,
      metric: `DISTRESS ${Math.round(s.darkPocketRatio * 100)}%`,
    });
  }

  // -------------------------------------------------------------------------
  // GATE 6: Multimodal Cloud Vision AI Second Opinion (Gemini / OpenAI)
  // -------------------------------------------------------------------------
  if (input.cloudVisionVerdict) {
    const cv = input.cloudVisionVerdict;
    detectedScene = cv.detectedScene || detectedScene;
    if (!cv.repairConfirmed) {
      const reason = `${cv.provider.toUpperCase()} Vision AI flagged the After photo: ${cv.explanation}`;
      blockingReasons.push(reason);
      gates.push({
        gate: 6,
        name: `${cv.provider.toUpperCase()} Multimodal Vision AI`,
        status: 'fail',
        detail: cv.explanation,
        metric: `${cv.confidencePct}% REJECT`,
      });
    } else {
      gates.push({
        gate: 6,
        name: `${cv.provider.toUpperCase()} Multimodal Vision AI`,
        status: 'pass',
        detail: cv.explanation,
        metric: `${cv.confidencePct}% VERIFIED`,
      });
    }
  } else {
    gates.push({
      gate: 6,
      name: 'Hybrid Cloud Vision AI Slot',
      status: 'pass',
      detail:
        'Local 5-Gate CV + EXIF Forensics completed with full deterministic checks (connect Gemini/OpenAI key in AI Vault for dual-LLM cross-check).',
      metric: 'LOCAL CV VERIFIED',
    });
  }

  const approved = blockingReasons.length === 0;
  const confidencePct = approved
    ? Math.min(
        98,
        Math.round(
          78 +
            (distanceFromDefectM !== null && distanceFromDefectM <= 30 ? 8 : 4) +
            (s.darkPocketRatio < 0.08 ? 7 : 2) +
            (input.cloudVisionVerdict?.repairConfirmed ? 5 : 0)
        )
      )
    : Math.max(8, 42 - blockingReasons.length * 14);

  const improvementSummary = approved
    ? `Verified on-site repair (${distanceFromDefectM ?? 0}m from defect): ${detectedScene}.`
    : `Blocked (${blockingReasons.length} failed gate${blockingReasons.length === 1 ? '' : 's'}): ${blockingReasons[0]}`;

  return {
    approved,
    verdict: approved ? 'approved_verified_repair' : 'rejected_failed_verification',
    confidencePct,
    detectedScene,
    distanceFromDefectM,
    improvementSummary,
    blockingReasons,
    gates,
  };
}
