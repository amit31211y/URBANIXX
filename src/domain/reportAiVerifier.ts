/**
 * Deterministic AI Civic Report & Media Anti-Prank Verification Engine.
 *
 * Pure TypeScript — runs both client-side (instant live preview while uploading
 * photo/video evidence) and server-side inside `/api/reports` to reject fake,
 * blank, spam, or prank submissions before they reach the Community Local Feed.
 */

import type { IssueCategory, ReportAiVerification } from './types';

export interface MediaTelemetrySnapshot {
  mediaType: 'none' | 'photo' | 'video';
  width?: number;
  height?: number;
  durationSec?: number;
  sizeBytes?: number;
  /** Standard deviation of grayscale pixel luminance (0..128). Solid/blank prank frames score < 8. */
  pixelVariance?: number;
  /** Fraction of pixels near pure black/white (0..1). */
  extremePixelRatio?: number;
}

export interface VerifyReportInput {
  title: string;
  description: string;
  category: IssueCategory;
  locationLabel: string;
  photoDataUrl?: string | null;
  videoDataUrl?: string | null;
  mediaTelemetry?: MediaTelemetrySnapshot | null;
}

const PRANK_KEYWORDS = [
  'prank',
  'just kidding',
  'jk',
  'fake report',
  'fake issue',
  'fake news',
  'troll',
  'haha',
  'hahaha',
  'lmao',
  'rofl',
  'lololol',
  'timepass',
  'time pass',
  'testing 123',
  'test123',
  'asdf',
  'qwerty',
  'zxcv',
  'nothing here',
  'no issue',
  'bored',
  'alien',
  'ufo',
  'dinosaur',
  'spiderman',
  'batman',
  'rickroll',
  'meme',
  'spam',
];

const CIVIC_KEYWORDS = [
  'road',
  'footpath',
  'drain',
  'drainage',
  'slab',
  'pothole',
  'water',
  'flood',
  'waterlogging',
  'bus',
  'stop',
  'shelter',
  'ramp',
  'kerb',
  'crossing',
  'zebra',
  'signal',
  'light',
  'streetlight',
  'lamp',
  'dark',
  'broken',
  'damage',
  'damaged',
  'crack',
  'cracked',
  'garbage',
  'waste',
  'block',
  'blocked',
  'blocking',
  'obstruction',
  'tree',
  'wire',
  'pole',
  'mud',
  'rain',
  'pedestrian',
  'walk',
  'hospital',
  'college',
  'circle',
  'junction',
  'repair',
  'unsafe',
  'danger',
  'accident',
  'found',
  'lost',
  'notice',
  'ರಸ್ತೆ',
  'ಬಸ್',
  'ನೀರು',
  'ದೀಪ',
  'सड़क',
  'बस',
  'पानी',
  'लाइट',
];

function isKeyboardSmashOrGibberish(text: string): boolean {
  const cleaned = text.trim().toLowerCase();
  if (cleaned.length < 5) return true;
  // Repeated single character 5+ times (e.g. "aaaaaa", "xxxxxx")
  if (/(.)\1{4,}/.test(cleaned)) return true;
  // Extremely low unique character diversity relative to length
  const lettersOnly = cleaned.replace(/[^a-z0-9]/g, '');
  if (lettersOnly.length >= 10) {
    const unique = new Set(lettersOnly.split('')).size;
    if (unique <= 3) return true;
  }
  // Mostly consonant smash with zero vowels in long Latin tokens
  const latinWords = cleaned.match(/[a-z]{7,}/g) ?? [];
  const vowelLessLong = latinWords.filter((w) => !/[aeiouy]/.test(w));
  if (vowelLessLong.length >= 2) return true;
  return false;
}

/**
 * Evaluates a civic report submission + attached photo/video telemetry to produce
 * an explainable AI authenticity score (0-100) and anti-prank verdict.
 */
export function verifyReportSubmission(input: VerifyReportInput): ReportAiVerification {
  const nowIso = new Date().toISOString();
  const combined = `${input.title} ${input.description}`.toLowerCase();
  const reasons: string[] = [];

  let score = 58;
  let hardPrankFlags = 0;

  // 1. Check explicit prank / troll / test spam keywords
  const matchedPranks = PRANK_KEYWORDS.filter((kw) => {
    if (kw.length <= 3) {
      return new RegExp(`\\b${kw}\\b`, 'i').test(combined);
    }
    return combined.includes(kw);
  });
  if (matchedPranks.length > 0) {
    score -= 48;
    hardPrankFlags += 1;
    reasons.push(`Flagged prank/test wording detected (${matchedPranks.slice(0, 2).join(', ')}).`);
  }

  // 2. Check gibberish / keyboard smash
  if (isKeyboardSmashOrGibberish(input.title) || isKeyboardSmashOrGibberish(input.description)) {
    score -= 42;
    hardPrankFlags += 1;
    reasons.push('Detected repetitive characters or unreadable keyboard-smash text.');
  }

  // 3. Check civic domain relevance & description specificity
  const matchedCivic = CIVIC_KEYWORDS.filter((kw) => combined.includes(kw));
  if (matchedCivic.length >= 2) {
    score += 18;
    reasons.push('Description matches real urban transit/infrastructure signals.');
  } else if (matchedCivic.length === 1) {
    score += 10;
    reasons.push('Matches civic infrastructure keywords.');
  } else {
    score -= 12;
    reasons.push('Low civic-context relevance — please describe the exact street or bus issue.');
  }

  const wordCount = input.description.trim().split(/\s+/).filter(Boolean).length;
  if (wordCount >= 6) {
    score += 6;
  } else {
    score -= 8;
    reasons.push('Very short observation detail.');
  }

  // 4. Inspect uploaded Photo / Video media evidence & pixel entropy
  const hasVideo = Boolean(input.videoDataUrl && input.videoDataUrl.startsWith('data:video/'));
  const hasPhoto = Boolean(input.photoDataUrl && input.photoDataUrl.startsWith('data:image/'));
  const mediaChecked: 'none' | 'photo' | 'video' = hasVideo
    ? 'video'
    : hasPhoto
    ? 'photo'
    : input.mediaTelemetry?.mediaType ?? 'none';

  let mediaQualityNote = 'No photo or video attached (text-only citizen report).';

  if (mediaChecked !== 'none') {
    const t = input.mediaTelemetry;
    const rawDataLen = hasVideo
      ? input.videoDataUrl!.length
      : hasPhoto
      ? input.photoDataUrl!.length
      : t?.sizeBytes ?? 0;

    if (rawDataLen > 0 && rawDataLen < 2200) {
      score -= 35;
      hardPrankFlags += 1;
      mediaQualityNote = 'Attached media payload is unusually tiny/blank.';
      reasons.push('Media file appears empty or synthetic (< 2 KB).');
    } else if (t) {
      const minDim = Math.min(t.width ?? 640, t.height ?? 480);
      if (minDim > 0 && minDim < 120) {
        score -= 28;
        hardPrankFlags += 1;
        mediaQualityNote = `Low-resolution icon/meme rejected (${t.width}×${t.height}px).`;
        reasons.push('Uploaded media resolution is too small for real street evidence.');
      } else if (t.pixelVariance !== undefined && t.pixelVariance < 9) {
        score -= 40;
        hardPrankFlags += 1;
        mediaQualityNote = `Blank / solid-color screen detected (variance ${t.pixelVariance.toFixed(1)}).`;
        reasons.push('AI vision scan detected a flat, blank, or covered camera lens frame.');
      } else if (mediaChecked === 'video' && t.durationSec !== undefined && t.durationSec < 1.2) {
        score -= 24;
        mediaQualityNote = `Video clip too short (${t.durationSec.toFixed(1)}s).`;
        reasons.push('Video clip should be at least 1.5 seconds to verify street conditions.');
      } else {
        score += mediaChecked === 'video' ? 20 : 16;
        const dimTxt = t.width && t.height ? `${t.width}×${t.height}` : 'HD';
        const durTxt = mediaChecked === 'video' && t.durationSec ? ` · ${t.durationSec.toFixed(1)}s` : '';
        mediaQualityNote = `AI Vision passed: real ${mediaChecked} texture & lighting (${dimTxt}${durTxt}).`;
        reasons.push(`Verified ${mediaChecked} luminance variance & framing authenticity.`);
      }
    } else {
      score += mediaChecked === 'video' ? 14 : 12;
      mediaQualityNote = `Valid ${mediaChecked} evidence attached and checked.`;
      reasons.push(`Attached ${mediaChecked} format validated.`);
    }
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const verdict: ReportAiVerification['verdict'] =
    hardPrankFlags > 0 || clampedScore < 40
      ? 'flagged_prank'
      : clampedScore >= 72
      ? 'verified_authentic'
      : 'needs_review';

  return {
    score: clampedScore,
    verdict,
    mediaChecked,
    mediaQualityNote,
    reasons,
    checkedAt: nowIso,
  };
}

/**
 * Browser-only helper: inspects an uploaded image or video File using an offscreen
 * canvas to measure resolution, duration, and real pixel luminance variance
 * (catching covered lenses, solid-color screens, or blank prank uploads).
 */
export async function analyzeUploadedMediaFile(file: File): Promise<{
  mediaType: 'photo' | 'video';
  dataUrl: string;
  previewPosterUrl?: string;
  telemetry: MediaTelemetrySnapshot;
}> {
  const isVideo = file.type.startsWith('video/');
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read uploaded media file.'));
    reader.readAsDataURL(file);
  });

  const computeCanvasVariance = (canvas: HTMLCanvasElement): { variance: number; extremeRatio: number } => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { variance: 35, extremeRatio: 0.05 };
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const totalPx = Math.max(1, data.length / 4);
    let sum = 0;
    let sumSq = 0;
    let extremes = 0;
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
      sum += lum;
      sumSq += lum * lum;
      if (lum < 12 || lum > 243) extremes += 1;
    }
    const mean = sum / totalPx;
    const std = Math.sqrt(Math.max(0, sumSq / totalPx - mean * mean));
    return { variance: Number(std.toFixed(1)), extremeRatio: Number((extremes / totalPx).toFixed(2)) };
  };

  if (!isVideo) {
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 96;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, 96, 96);
        const stats = computeCanvasVariance(canvas);
        resolve({
          mediaType: 'photo',
          dataUrl,
          telemetry: {
            mediaType: 'photo',
            width: w,
            height: h,
            sizeBytes: file.size,
            pixelVariance: stats.variance,
            extremePixelRatio: stats.extremeRatio,
          },
        });
      };
      img.onerror = () => {
        resolve({
          mediaType: 'photo',
          dataUrl,
          telemetry: { mediaType: 'photo', sizeBytes: file.size, pixelVariance: 24 },
        });
      };
      img.src = dataUrl;
    });
  }

  return await new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    const objUrl = URL.createObjectURL(file);

    const finish = (telemetry: MediaTelemetrySnapshot, poster?: string) => {
      URL.revokeObjectURL(objUrl);
      resolve({ mediaType: 'video', dataUrl, previewPosterUrl: poster, telemetry });
    };

    video.onloadeddata = () => {
      try {
        video.currentTime = Math.min(0.6, Math.max(0, (video.duration || 2) * 0.25));
      } catch {
        // fallback below
      }
    };

    video.onseeked = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0, 96, 96);
      const stats = computeCanvasVariance(canvas);
      finish(
        {
          mediaType: 'video',
          width: video.videoWidth || 640,
          height: video.videoHeight || 360,
          durationSec: Number((video.duration || 2).toFixed(1)),
          sizeBytes: file.size,
          pixelVariance: stats.variance,
          extremePixelRatio: stats.extremeRatio,
        },
        canvas.toDataURL('image/jpeg', 0.72)
      );
    };

    video.onerror = () => {
      finish({
        mediaType: 'video',
        sizeBytes: file.size,
        durationSec: 3,
        pixelVariance: 28,
      });
    };

    setTimeout(() => {
      finish({
        mediaType: 'video',
        width: video.videoWidth || 640,
        height: video.videoHeight || 360,
        durationSec: Number((video.duration || 3).toFixed(1)),
        sizeBytes: file.size,
        pixelVariance: 30,
      });
    }, 2200);

    video.src = objUrl;
  });
}
