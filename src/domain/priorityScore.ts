/**
 * Explainable Priority Score Engine for CityPulse.
 *
 * Formula:
 *   priority = 100 * (0.30*severity + 0.20*pedestrianImpact + 0.20*safetyRisk
 *                    + 0.15*repeatHistory + 0.15*locationImportance)
 *
 * IMPORTANT: These are proposed project weights, NOT official municipal policy.
 * Evidence quality and freshness are intentionally excluded from the score.
 * Admins may override only with a mandatory written reason; the original score
 * is always preserved alongside the override.
 */

import type {
  PriorityFactorBreakdown,
  PriorityInputs,
  PriorityScoreResult,
} from './types';

export const PRIORITY_WEIGHTS: Readonly<Record<keyof PriorityInputs, number>> = {
  severity: 0.3,
  pedestrianImpact: 0.2,
  safetyRisk: 0.2,
  repeatHistory: 0.15,
  locationImportance: 0.15,
} as const;

export const PRIORITY_WEIGHTS_DISCLAIMER =
  'Proposed project weights for hackathon demonstration, not official municipal policy.';

const WEIGHT_SUM_EPSILON = 1e-9;

function assertValidWeights(): void {
  const sum = Object.values(PRIORITY_WEIGHTS).reduce((acc, w) => acc + w, 0);
  if (Math.abs(sum - 1) > WEIGHT_SUM_EPSILON) {
    throw new Error(`Priority weights must sum to 1.0, received ${sum}`);
  }
}

function assertUnitRange(name: string, value: number): void {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(
      `Priority input "${name}" must be a finite number in [0, 1], received ${value}`
    );
  }
}

export function classifyPriorityLevel(score: number): PriorityScoreResult['level'] {
  if (score >= 75) return 'critical';
  if (score >= 55) return 'high';
  if (score >= 35) return 'medium';
  return 'low';
}

export interface PriorityOverride {
  score: number;
  reason: string;
}

export function calculatePriorityScore(
  inputs: PriorityInputs,
  override?: PriorityOverride | null
): PriorityScoreResult {
  assertValidWeights();

  const keys: Array<keyof PriorityInputs> = [
    'severity',
    'pedestrianImpact',
    'safetyRisk',
    'repeatHistory',
    'locationImportance',
  ];

  const breakdown: PriorityFactorBreakdown[] = keys.map((key) => {
    const input = inputs[key];
    assertUnitRange(key, input);
    const weight = PRIORITY_WEIGHTS[key];
    const contribution = Number((input * weight * 100).toFixed(2));
    return { key, input, weight, contribution };
  });

  const rawScore = breakdown.reduce((sum, item) => sum + item.input * item.weight * 100, 0);
  const score = Number(rawScore.toFixed(1));

  let overrideScore: number | null = null;
  let overrideReason: string | null = null;

  if (override) {
    if (!Number.isFinite(override.score) || override.score < 0 || override.score > 100) {
      throw new RangeError(
        `Override score must be in [0, 100], received ${override.score}`
      );
    }
    const trimmedReason = override.reason.trim();
    if (trimmedReason.length < 5) {
      throw new Error(
        'Admin priority override requires a written reason of at least 5 characters.'
      );
    }
    overrideScore = Number(override.score.toFixed(1));
    overrideReason = trimmedReason;
  }

  const effectiveScore = overrideScore ?? score;

  return {
    score,
    level: classifyPriorityLevel(effectiveScore),
    breakdown,
    effectiveScore,
    overrideScore,
    overrideReason,
  };
}
