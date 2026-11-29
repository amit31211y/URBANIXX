/**
 * Data-Confidence & Freshness Calculator.
 *
 * Computes honest route confidence labels directly from real segment records:
 *   "Verified {date}. {n} of {m} segments surveyed. {k} unknown."
 *
 * Unknown segments are always listed explicitly and never treated as fine.
 */

import type { DataStatusLabel, RoadSegment } from './types';

export const FRESHNESS_THRESHOLDS = {
  /** Data verified within this many days is considered fresh. */
  FRESH_DAYS: 30,
  /** Data older than this many days is flagged STALE. */
  STALE_DAYS: 90,
} as const;

export interface RouteConfidenceSummary {
  totalSegments: number;
  surveyedSegments: number;
  unknownSegments: number;
  unknownSegmentIds: string[];
  unknownSegmentNames: string[];
  latestVerifiedDate: string | null;
  freshnessStatus: DataStatusLabel;
  ageDays: number | null;
  confidencePercent: number;
  formattedLabel: string;
}

const MS_PER_DAY = 86_400_000;

export function computeRouteConfidence(
  segments: RoadSegment[],
  nowIso: string = new Date().toISOString()
): RouteConfidenceSummary {
  const totalSegments = segments.length;
  const surveyed = segments.filter((seg) => seg.surveyed && seg.verificationStatus === 'verified');
  const unknown = segments.filter((seg) => !seg.surveyed || seg.verificationStatus !== 'verified');

  const verifiedTimestamps = surveyed
    .map((seg) => seg.verifiedAt)
    .filter((ts): ts is string => Boolean(ts))
    .map((ts) => Date.parse(ts))
    .filter((ms) => Number.isFinite(ms));

  const latestMs = verifiedTimestamps.length > 0 ? Math.max(...verifiedTimestamps) : null;
  const latestVerifiedDate =
    latestMs !== null ? new Date(latestMs).toISOString().slice(0, 10) : null;

  const nowMs = Date.parse(nowIso);
  const ageDays =
    latestMs !== null && Number.isFinite(nowMs)
      ? Math.max(0, Math.floor((nowMs - latestMs) / MS_PER_DAY))
      : null;

  let freshnessStatus: DataStatusLabel = 'UNAVAILABLE';
  if (surveyed.length > 0) {
    if (ageDays !== null && ageDays > FRESHNESS_THRESHOLDS.STALE_DAYS) {
      freshnessStatus = 'STALE';
    } else if (segments.some((s) => s.isDemo)) {
      freshnessStatus = 'DEMO_SIMULATED';
    } else {
      freshnessStatus = 'VERIFIED';
    }
  }

  const confidencePercent =
    totalSegments === 0 ? 0 : Math.round((surveyed.length / totalSegments) * 100);

  const datePart = latestVerifiedDate ? `Verified ${latestVerifiedDate}.` : 'Unverified.';
  const formattedLabel = `${datePart} ${surveyed.length} of ${totalSegments} segments surveyed. ${unknown.length} unknown.`;

  return {
    totalSegments,
    surveyedSegments: surveyed.length,
    unknownSegments: unknown.length,
    unknownSegmentIds: unknown.map((s) => s.id),
    unknownSegmentNames: unknown.map((s) => s.name),
    latestVerifiedDate,
    freshnessStatus,
    ageDays,
    confidencePercent,
    formattedLabel,
  };
}
