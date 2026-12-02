'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  Crosshair,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { haversineMeters } from '@/domain/busProvider';
import type { FiveGateImageSignals } from '@/domain/fiveGateAiVerifier';
import {
  DSLR_EXIF_GEOFENCE_METERS,
  LIVE_CAMERA_GEOFENCE_METERS,
  type RepairProofCaptureMode,
  type RepairProofVerificationResult,
} from '@/domain/repairProofAi';
import type { CivicReport, LngLat } from '@/domain/types';
import { parseJpegExifFromBuffer, type ParsedExifMetadata } from '@/lib/exifParser';
import { LiveGeoCameraModal } from './LiveGeoCameraModal';

interface AdminRepairProofModalProps {
  report: CivicReport;
  officerName: string;
  officerDepartment: string;
  isDark: boolean;
  onClose: () => void;
  onResolved: (updatedReport: CivicReport) => void;
}

/**
 * Extracts real pixel-level CV & perceptual dHash signals from an image data URL
 * (ignoring bottom 14% watermark strip on geo-tagged images).
 */
async function extractCanvasSignals(
  dataUrl: string,
  captureSource: 'live_camera' | 'gallery_upload',
  fileName?: string
): Promise<FiveGateImageSignals> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = 160;
      const h = 120;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          width: img.naturalWidth || 640,
          height: img.naturalHeight || 480,
          sharpnessScore: 45,
          meanBrightness: 128,
          pixelVariance: 36,
          asphaltToneRatio: 0.55,
          skinToneRatio: 0.03,
          syntheticColorRatio: 0.05,
          darkPocketRatio: 0.04,
          dHash: '0123456789abcdef',
          captureSource,
          privacyBlurApplied: true,
          fileName,
        });
        return;
      }

      ctx.drawImage(img, 0, 0, w, h);
      // Exclude bottom 15% geo-tag watermark strip from visual surface analysis
      const scanH = Math.floor(h * 0.85);
      const data = ctx.getImageData(0, 0, w, scanH).data;
      const pixelCount = w * scanH;

      let lumSum = 0;
      let lumSqSum = 0;
      let asphaltCount = 0;
      let skinCount = 0;
      let synthCount = 0;
      let darkPocketCount = 0;
      let edgeSum = 0;

      const gray = new Float32Array(pixelCount);
      for (let i = 0; i < pixelCount; i += 1) {
        const r = data[i * 4]!;
        const g = data[i * 4 + 1]!;
        const b = data[i * 4 + 2]!;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        gray[i] = lum;
        lumSum += lum;
        lumSqSum += lum * lum;

        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;

        // Neutral pavement / concrete / bitumen / gravel tones
        if (sat < 0.34 && lum > 35 && lum < 232) asphaltCount += 1;
        // Skin tone detection (OOD selfie guard)
        if (r > 95 && g > 40 && b > 20 && r > g && r > b && r - g > 15 && maxC - minC > 15) {
          skinCount += 1;
        }
        // Hyper-saturated synthetic UI/meme tones
        if (sat > 0.72 && maxC > 130) synthCount += 1;
      }

      const meanLum = lumSum / Math.max(1, pixelCount);
      const variance = Math.sqrt(Math.max(0, lumSqSum / Math.max(1, pixelCount) - meanLum * meanLum));

      // Edge sharpness + dark irregular pocket scan on lower 65% road plane
      let lowerPixels = 0;
      for (let y = 1; y < scanH - 1; y += 1) {
        for (let x = 1; x < w - 1; x += 1) {
          const idx = y * w + x;
          const gx = Math.abs(gray[idx + 1]! - gray[idx - 1]!);
          const gy = Math.abs(gray[idx + w]! - gray[idx - w]!);
          edgeSum += gx + gy;
          if (y >= Math.floor(scanH * 0.35)) {
            lowerPixels += 1;
            if (gray[idx]! < meanLum - Math.max(32, variance * 1.15) && gx + gy > 18) {
              darkPocketCount += 1;
            }
          }
        }
      }
      const sharpnessScore = Math.min(100, Math.round((edgeSum / Math.max(1, pixelCount)) * 1.8));

      // 64-bit perceptual difference hash (9x8 grayscale grid)
      const hCanvas = document.createElement('canvas');
      hCanvas.width = 9;
      hCanvas.height = 8;
      const hCtx = hCanvas.getContext('2d')!;
      hCtx.drawImage(img, 0, 0, img.naturalWidth, Math.floor(img.naturalHeight * 0.85), 0, 0, 9, 8);
      const hData = hCtx.getImageData(0, 0, 9, 8).data;
      let bits = '';
      for (let y = 0; y < 8; y += 1) {
        for (let x = 0; x < 8; x += 1) {
          const lIdx = (y * 9 + x) * 4;
          const rIdx = (y * 9 + x + 1) * 4;
          const lLum = hData[lIdx]! * 0.3 + hData[lIdx + 1]! * 0.59 + hData[lIdx + 2]! * 0.11;
          const rLum = hData[rIdx]! * 0.3 + hData[rIdx + 1]! * 0.59 + hData[rIdx + 2]! * 0.11;
          bits += lLum > rLum ? '1' : '0';
        }
      }
      let dHash = '';
      for (let i = 0; i < 64; i += 4) {
        dHash += parseInt(bits.slice(i, i + 4), 2).toString(16);
      }

      resolve({
        width: img.naturalWidth || 800,
        height: img.naturalHeight || 600,
        sharpnessScore,
        meanBrightness: Math.round(meanLum),
        pixelVariance: Math.round(variance),
        asphaltToneRatio: Number((asphaltCount / Math.max(1, pixelCount)).toFixed(3)),
        skinToneRatio: Number((skinCount / Math.max(1, pixelCount)).toFixed(3)),
        syntheticColorRatio: Number((synthCount / Math.max(1, pixelCount)).toFixed(3)),
        darkPocketRatio: Number((darkPocketCount / Math.max(1, lowerPixels)).toFixed(3)),
        dHash,
        captureSource,
        privacyBlurApplied: true,
        fileName,
      });
    };
    img.onerror = () => {
      resolve({
        width: 0,
        height: 0,
        sharpnessScore: 0,
        meanBrightness: 0,
        pixelVariance: 0,
        asphaltToneRatio: 0,
        skinToneRatio: 0,
        syntheticColorRatio: 0,
        darkPocketRatio: 0,
        dHash: '0000000000000000',
        captureSource,
        privacyBlurApplied: false,
        fileName,
      });
    };
    img.src = dataUrl;
  });
}

async function compressFileForProof(file: File): Promise<string> {
  // Keep original JPEG bytes when <= 1.6MB so binary EXIF GPS/Camera headers stay 100% intact for server verification!
  if (file.type === 'image/jpeg' && file.size <= 1_600_000) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Read error'));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Read error'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1100;
        const sc = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * sc));
        canvas.height = Math.max(1, Math.round(img.height * sc));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(String(reader.result));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => resolve(String(reader.result));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function AdminRepairProofModal({
  report,
  officerName,
  officerDepartment,
  isDark,
  onClose,
  onResolved,
}: AdminRepairProofModalProps) {
  const [captureTab, setCaptureTab] = useState<'live_camera' | 'dslr_external'>('live_camera');
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  const [afterPhotoUrl, setAfterPhotoUrl] = useState<string | null>(null);
  const [afterCoord, setAfterCoord] = useState<LngLat | null>(null);
  const [afterCapturedAt, setAfterCapturedAt] = useState<string | null>(null);
  const [afterFileName, setAfterFileName] = useState<string | undefined>(undefined);
  const [parsedExif, setParsedExif] = useState<ParsedExifMetadata | null>(null);
  const [beforeHash, setBeforeHash] = useState<string | null>(null);

  // Non-GPS DSLR On-Site Witness State
  const [witnessToken, setWitnessToken] = useState<string | null>(null);
  const [witnessCode, setWitnessCode] = useState<string | null>(null);
  const [witnessDistM, setWitnessDistM] = useState<number | null>(null);
  const [witnessBusy, setWitnessBusy] = useState(false);
  const [witnessError, setWitnessError] = useState<string | null>(null);

  // 6-Gate AI Verification Result
  const [verifying, setVerifying] = useState(false);
  const [aiResult, setAiResult] = useState<RepairProofVerificationResult | null>(null);
  const [proofApprovalToken, setProofApprovalToken] = useState<string | null>(null);
  const [afterSummary, setAfterSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Precompute perceptual hash of original Before photo to block re-upload fraud
  useEffect(() => {
    if (!report.photoDataUrl) return;
    extractCanvasSignals(report.photoDataUrl, 'gallery_upload')
      .then((sig) => setBeforeHash(sig.dHash))
      .catch(() => setBeforeHash(null));
  }, [report.photoDataUrl]);

  const handleRequestSiteWitness = useCallback(
    async (useStageDemoCoord = false) => {
      setWitnessBusy(true);
      setWitnessError(null);

      const submitCoord = async (coord: LngLat, isDemoStageLocation: boolean) => {
        try {
          const res = await fetch('/api/admin/ai-verify-resolution', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'issue_site_witness',
              reportId: report.id,
              officerCoordinate: coord,
              isDemoStageLocation,
            }),
          });
          const data = (await res.json()) as {
            witnessToken?: string;
            challengeCode?: string;
            distanceMeters?: number;
            error?: string;
          };
          if (!res.ok || !data.witnessToken) {
            setWitnessError(data.error || 'Could not issue On-Site Witness Token.');
          } else {
            setWitnessToken(data.witnessToken);
            setWitnessCode(data.challengeCode ?? 'DVG-SITE');
            setWitnessDistM(data.distanceMeters ?? 0);
            setAfterCoord(coord);
          }
        } catch {
          setWitnessError('Unable to reach server for GPS witness check-in.');
        } finally {
          setWitnessBusy(false);
        }
      };

      if (useStageDemoCoord) {
        // Stage demo helper: simulates officer standing 11m from defect site (logged in Audit Log)
        const demoOnSite: LngLat = [report.coordinate[0] + 0.00008, report.coordinate[1] + 0.00006];
        await submitCoord(demoOnSite, true);
        return;
      }

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setWitnessError(
          'Browser GPS unavailable on this desktop. Use a GPS mobile device on-site or the Stage Demo button below for indoor presentation.'
        );
        setWitnessBusy(false);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          submitCoord([pos.coords.longitude, pos.coords.latitude], false);
        },
        () => {
          setWitnessError(
            'Live GPS permission denied or unavailable. Enable location services at the defect site.'
          );
          setWitnessBusy(false);
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    },
    [report.coordinate, report.id]
  );

  const handleDslrFileSelected = async (file: File) => {
    setAiResult(null);
    setProofApprovalToken(null);
    setSubmitError(null);
    setAfterFileName(file.name);

    try {
      const ab = await file.arrayBuffer();
      const exif = parseJpegExifFromBuffer(ab);
      setParsedExif(exif);
      if (exif.gpsCoordinate) setAfterCoord(exif.gpsCoordinate);
      setAfterCapturedAt(exif.dateTimeOriginalIso ?? new Date(file.lastModified).toISOString());

      const dataUrl = await compressFileForProof(file);
      setAfterPhotoUrl(dataUrl);
    } catch {
      setSubmitError('Failed to read external camera image file.');
    }
  };

  const handleRunSixGateAiCheck = async () => {
    if (!afterPhotoUrl) return;
    setVerifying(true);
    setSubmitError(null);
    setAiResult(null);
    setProofApprovalToken(null);

    try {
      const captureMode: RepairProofCaptureMode =
        captureTab === 'live_camera'
          ? 'live_field_camera'
          : parsedExif?.gpsCoordinate
          ? 'dslr_gps_exif'
          : witnessToken
          ? 'dslr_onsite_witness'
          : 'unverified_portal_upload';

      const afterSignals = await extractCanvasSignals(
        afterPhotoUrl,
        captureTab === 'live_camera' ? 'live_camera' : 'gallery_upload',
        afterFileName
      );

      const res = await fetch('/api/admin/ai-verify-resolution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify_after_proof',
          reportId: report.id,
          captureMode,
          afterPhotoDataUrl: afterPhotoUrl,
          proofCoordinate: afterCoord,
          proofCapturedAtIso: afterCapturedAt ?? new Date().toISOString(),
          witnessToken,
          beforePhotoDHash: beforeHash,
          afterSignals,
        }),
      });
      const data = (await res.json()) as {
        approved?: boolean;
        verification?: RepairProofVerificationResult;
        exif?: ParsedExifMetadata;
        proofApprovalToken?: string | null;
        error?: string;
      };
      if (!res.ok) {
        setSubmitError(data.error || 'AI Verification service error.');
      } else {
        if (data.verification) setAiResult(data.verification);
        if (data.exif && captureTab === 'dslr_external') setParsedExif(data.exif);
        setProofApprovalToken(data.proofApprovalToken ?? null);
      }
    } catch {
      setSubmitError('Network error while running 6-Gate AI Verification.');
    } finally {
      setVerifying(false);
    }
  };

  const handleFinalResolve = async () => {
    if (!afterPhotoUrl || !proofApprovalToken) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch(`/api/reports/${report.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'resolve_with_evidence',
          afterSummary:
            afterSummary.trim() ||
            aiResult?.improvementSummary ||
            `On-site field repair verified by ${officerName} (${officerDepartment}).`,
          verifiedBy: `${officerName} (${officerDepartment})`,
          afterPhotoDataUrl: afterPhotoUrl,
          proofApprovalToken,
        }),
      });
      const data = (await res.json()) as { report?: CivicReport; error?: string };
      if (!res.ok || !data.report) {
        setSubmitError(data.error || 'Server rejected resolution.');
      } else {
        onResolved(data.report);
      }
    } catch {
      setSubmitError('Failed to save resolved report.');
    } finally {
      setSubmitting(false);
    }
  };

  const modalBg = isDark
    ? 'border-white/15 bg-[#0e171f] text-[#eef3f5]'
    : 'border-[#1f3038]/15 bg-white text-[#1f3038]';
  const subBg = isDark
    ? 'border-white/10 bg-[#091117] text-slate-200'
    : 'border-[#1f3038]/10 bg-[#f4f7f8] text-[#1f3038]';
  const mutedCls = isDark ? 'text-slate-400' : 'text-[#54656e]';

  const currentDistanceM = afterCoord
    ? Math.round(haversineMeters(afterCoord, report.coordinate))
    : witnessDistM;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs"
    >
      <div
        className={`flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${modalBg}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-current/10 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-extrabold">
                Mandatory On-Site After-Repair Proof &amp; 6-Gate AI Verification
              </h2>
            </div>
            <p className={`mt-0.5 text-[11px] ${mutedCls}`}>
              {report.id} · {report.title} · Target GPS:{' '}
              <span className="hud-mono font-bold text-[#0d7480] dark:text-[#14b8a6]">
                {report.coordinate[1].toFixed(5)}°N, {report.coordinate[0].toFixed(5)}°E
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close proof modal"
            className="rounded-lg p-1.5 opacity-70 hover:bg-current/10 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="fast-scroll flex-1 space-y-4 overflow-y-auto p-5">
          {/* Honest Security Limitation Disclosure */}
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] leading-snug text-amber-800 dark:text-amber-200">
            <strong>Honest Limitation:</strong> GPS coordinates and JPEG EXIF metadata can be
            spoofed by determined actors. This 6-gate check raises the bar against casual desk
            closures and is paired with post-repair <strong>Citizen Confirmation &amp; automatic reopen</strong>.
          </div>

          {/* Capture Track Selector: Live Field Camera vs External DSLR / Drone Protocol */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setCaptureTab('live_camera');
                setAiResult(null);
                setProofApprovalToken(null);
              }}
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                captureTab === 'live_camera'
                  ? 'border-[#0d7480] bg-[#0d7480]/12 ring-1 ring-[#0d7480]'
                  : subBg
              }`}
            >
              <Camera className="mt-0.5 h-4 w-4 shrink-0 text-[#0d7480] dark:text-[#14b8a6]" />
              <div>
                <div className="text-xs font-extrabold">Track A: Live On-Site Field Camera</div>
                <div className={`mt-0.5 text-[10.5px] ${mutedCls}`}>
                  Real-time camera at exact defect GPS (≤ {LIVE_CAMERA_GEOFENCE_METERS}m geofence).
                  Gallery upload blocked.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setCaptureTab('dslr_external');
                setAiResult(null);
                setProofApprovalToken(null);
              }}
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                captureTab === 'dslr_external'
                  ? 'border-amber-500 bg-amber-500/12 ring-1 ring-amber-500'
                  : subBg
              }`}
            >
              <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div>
                <div className="text-xs font-extrabold">
                  Track B: External DSLR / Drone Camera Protocol
                </div>
                <div className={`mt-0.5 text-[10.5px] ${mutedCls}`}>
                  Verifies original EXIF GPS (≤ {DSLR_EXIF_GEOFENCE_METERS}m) OR 15-min On-Site GPS
                  Witness Token for non-GPS DSLRs.
                </div>
              </div>
            </button>
          </div>

          {/* TRACK A: LIVE FIELD CAMERA */}
          {captureTab === 'live_camera' && (
            <div className={`space-y-3 rounded-xl border p-4 ${subBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold">
                    Real-Time Geo-Tagged Field Capture (Zero Portal Spoofing)
                  </div>
                  <p className={`text-[11px] ${mutedCls}`}>
                    Officer must capture the completed repair live at {report.locationLabel}. GPS
                    coordinates &amp; IST timestamp are permanently burned onto the evidence frame.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCameraModalOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0d7480] px-4 text-xs font-bold text-white hover:opacity-90"
                >
                  <Camera className="h-4 w-4" />
                  <span>{afterPhotoUrl ? 'Retake Live Field Photo' : 'Open Live Geo-Camera'}</span>
                </button>
              </div>
            </div>
          )}

          {/* TRACK B: DSLR / EXTERNAL CAMERA SOLUTION */}
          {captureTab === 'dslr_external' && (
            <div className={`space-y-3 rounded-xl border p-4 ${subBg}`}>
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px]">
                <strong className="text-amber-500">
                  How URBANIX Solves External DSLR / Non-Phone Cameras Securely:
                </strong>{' '}
                (1) If your DSLR/Drone embeds hardware GPS EXIF, our binary EXIF parser verifies
                Make/Model + Timestamp + GPS ≤ {DSLR_EXIF_GEOFENCE_METERS}m automatically. (2) If
                your DSLR has <strong>no built-in GPS</strong>, click{' '}
                <strong>Check-In On-Site</strong> at the defect location to generate a server-signed
                15-minute GPS Witness Code, then upload the DSLR JPEG paired with that witness token.
              </div>

              {/* Step 1: Optional On-Site Witness Check-In for Non-GPS DSLRs */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-current/10 p-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold">
                    Step 1 (Non-GPS DSLR): On-Site GPS Witness Handshake
                  </div>
                  {witnessToken ? (
                    <div className="text-[11px] font-bold text-emerald-500">
                      ✓ Witness Active: Code <span className="hud-mono">{witnessCode}</span> ·{' '}
                      Verified {witnessDistM}m from defect (valid 15 min)
                    </div>
                  ) : (
                    <div className={`text-[11px] ${mutedCls}`}>
                      Skip if your DSLR/Drone JPEG already has embedded GPS EXIF tags.
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={witnessBusy}
                    onClick={() => handleRequestSiteWitness(false)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0d7480] px-3 text-[11px] font-bold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    <span>{witnessBusy ? 'Locking GPS...' : 'Check-In Live GPS'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={witnessBusy}
                    onClick={() => handleRequestSiteWitness(true)}
                    title="For indoor stage demonstration away from Davangere — logged as Demo Stage Mode in Audit Log"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-500/40 px-2.5 text-[10.5px] font-bold text-amber-500 hover:bg-amber-500/10 disabled:opacity-50"
                  >
                    <MapPin className="h-3 w-3" />
                    <span>Stage Demo On-Site Check-In</span>
                  </button>
                </div>
              </div>
              {witnessError && (
                <p className="text-[11px] font-semibold text-rose-500">{witnessError}</p>
              )}

              {/* Step 2: Upload Original DSLR / Drone JPEG */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-current/25 p-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold">
                    Step 2: Attach Original DSLR / External Camera JPEG
                  </div>
                  <div className={`mt-0.5 text-[11px] ${mutedCls}`}>
                    {parsedExif
                      ? parsedExif.summary
                      : 'Upload original unstripped JPEG directly from SD card / camera transfer.'}
                  </div>
                </div>
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-bold text-white hover:bg-amber-500">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Select DSLR JPEG</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleDslrFileSelected(f);
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {/* SIDE-BY-SIDE BEFORE vs CAPTURED AFTER PREVIEW */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className={`overflow-hidden rounded-xl border ${subBg}`}>
              <div className="border-b border-current/10 px-3 py-1.5 text-[10.5px] font-extrabold uppercase text-rose-500">
                Original Citizen Before Photo
              </div>
              {report.photoDataUrl ? (
                <img
                  src={report.photoDataUrl}
                  alt="Citizen before defect"
                  className="h-44 w-full object-cover"
                />
              ) : (
                <div className={`flex h-44 items-center justify-center text-xs ${mutedCls}`}>
                  No citizen photo attached
                </div>
              )}
            </div>

            <div className={`overflow-hidden rounded-xl border ${subBg}`}>
              <div className="flex items-center justify-between border-b border-current/10 px-3 py-1.5 text-[10.5px] font-extrabold uppercase text-emerald-500">
                <span>Captured On-Site After Photo</span>
                {currentDistanceM !== null && (
                  <span
                    className={`hud-mono rounded px-1.5 py-0.5 text-[10px] ${
                      currentDistanceM <= DSLR_EXIF_GEOFENCE_METERS
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-rose-500/15 text-rose-500'
                    }`}
                  >
                    {currentDistanceM}m from defect
                  </span>
                )}
              </div>
              {afterPhotoUrl ? (
                <img
                  src={afterPhotoUrl}
                  alt="Captured after repair"
                  className="h-44 w-full object-cover"
                />
              ) : (
                <div
                  className={`flex h-44 flex-col items-center justify-center gap-1.5 p-4 text-center text-xs ${mutedCls}`}
                >
                  <Camera className="h-6 w-6 opacity-45" />
                  <span>Capture live field photo or attach verified DSLR photo first</span>
                </div>
              )}
            </div>
          </div>

          {/* RUN 6-GATE STRONG AI VERIFICATION BUTTON */}
          <button
            type="button"
            disabled={!afterPhotoUrl || verifying}
            onClick={handleRunSixGateAiCheck}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-xs font-extrabold text-white transition hover:bg-indigo-500 disabled:opacity-45"
          >
            <Sparkles className={`h-4 w-4 ${verifying ? 'animate-spin' : ''}`} />
            <span>
              {verifying
                ? 'Running 6-Gate AI Vision, EXIF & Coordinate Verification...'
                : 'Run 6-Gate Strong AI Verification (Detect Scene + Match Coordinates)'}
            </span>
          </button>

          {/* 6-GATE VERIFICATION REPORT */}
          {aiResult && (
            <div
              className={`space-y-3 rounded-xl border p-4 ${
                aiResult.approved
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : 'border-rose-500/40 bg-rose-500/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {aiResult.approved ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  ) : (
                    <ShieldAlert className="h-5 w-5 text-rose-500" />
                  )}
                  <div>
                    <div className="text-xs font-extrabold">
                      {aiResult.approved
                        ? `APPROVED BY 6-GATE AI (${aiResult.confidencePct}% Confidence)`
                        : `BLOCKED BY 6-GATE AI (${aiResult.blockingReasons.length} Issue${
                            aiResult.blockingReasons.length === 1 ? '' : 's'
                          })`}
                    </div>
                    <div className="text-[11px] font-semibold">
                      AI Detected: <strong>{aiResult.detectedScene}</strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {aiResult.gates.map((g) => (
                  <div
                    key={g.gate}
                    className={`rounded-lg border p-2.5 text-[11px] ${subBg}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold">
                        Gate {g.gate}: {g.name}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase ${
                          g.status === 'pass'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-rose-500/15 text-rose-500'
                        }`}
                      >
                        {g.metric ?? g.status}
                      </span>
                    </div>
                    <p className={`mt-1 leading-snug ${mutedCls}`}>{g.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* FINAL OFFICER COMPLETION NOTE */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold">
              Official Repair Completion Summary (Saved to Public Record)
            </label>
            <input
              type="text"
              value={afterSummary}
              onChange={(e) => setAfterSummary(e.target.value)}
              placeholder="e.g. Excavated damaged cavity, laid hot-mix BC + roller compacted flush with carriageway."
              className={`h-9 w-full rounded-lg border px-3 text-xs ${
                isDark
                  ? 'border-white/15 bg-[#080e13] text-white'
                  : 'border-slate-300 bg-white text-slate-900'
              }`}
            />
          </div>

          {submitError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/12 px-3 py-2 text-xs font-bold text-rose-500">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-current/10 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className={`h-9 rounded-xl border px-4 text-xs font-bold ${subBg}`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!proofApprovalToken || submitting}
            onClick={handleFinalResolve}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-xs font-extrabold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>
              {submitting
                ? 'Resolving...'
                : proofApprovalToken
                ? 'Confirm & Resolve Issue with Verified Proof'
                : 'Pass 6-Gate AI Check to Unlock Resolve'}
            </span>
          </button>
        </div>
      </div>

      {/* Real-time Geo-Tagged Camera Sub-Modal */}
      <LiveGeoCameraModal
        open={cameraModalOpen}
        fallbackCoordinate={report.coordinate}
        onClose={() => setCameraModalOpen(false)}
        onCaptured={(result) => {
          setAfterPhotoUrl(result.dataUrl);
          setAfterCoord(result.meta.coordinate);
          setAfterCapturedAt(result.meta.capturedAtIso);
          setAfterFileName(result.file.name);
          setAiResult(null);
          setProofApprovalToken(null);
          setCameraModalOpen(false);
        }}
      />
    </div>
  );
}
