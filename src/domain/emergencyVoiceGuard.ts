/**
 * 108 Emergency Voice SOS Anti-Prank & False-Input Guard.
 *
 * Prevents prank/false voice triggers from dispatching ambulances or activating Green-Wave:
 *  1. Rate-limit & abuse cooldown (max 2 voice attempts / 60s per session)
 *  2. Davangere service-area GPS geofence check
 *  3. Multilingual (EN / ಕನ್ನಡ / हिंदी) medical-intent vs. prank/nonsense classifier
 *  4. Mandatory human confirmation gate before Green-Wave / crew alert + 108 dispatcher callback notice
 */

import { isWithinDavangereUrbanBounds } from './geoProjection';
import type { LngLat } from './types';

export type VoiceGuardVerdict =
  | 'valid_pending_confirm'
  | 'blocked_prank'
  | 'needs_clarification'
  | 'rate_limited';

export type DetectedEmergencyClass =
  | 'cardiac'
  | 'trauma'
  | 'breathing'
  | 'maternity'
  | 'neuro'
  | 'poison_burn'
  | 'general_urgent'
  | null;

export interface VoiceGuardResult {
  verdict: VoiceGuardVerdict;
  detectedClass: DetectedEmergencyClass;
  allowAutoGreenWave: boolean;
  requiresTapConfirmation: boolean;
  withinDavangereBounds: boolean;
  headline: string;
  explanation: string;
  legalWarning: string;
}

const PRANK_OR_NON_MEDICAL_PATTERN =
  /\b(prank|joke|fake|haha|lol|lmao|testing|test 1 2 3|hello mic|pizza|biryani|dosa|burger|movie|song|cricket|timepass|just checking|nothing happened|false alarm)\b|ತಮಾಷೆ|ಮಜಾ|ಸುಳ್ಳು|मज़ाक|झूठ|प्रैंक/i;

const MEDICAL_CLASS_RULES: Array<{ cls: Exclude<DetectedEmergencyClass, null>; pattern: RegExp }> = [
  {
    cls: 'cardiac',
    pattern:
      /\b(chest pain|heart attack|cardiac|heart|palpitation|bp high|bp low|angina)\b|ಎದೆ ನೋವು|ಹೃದಯ|सीने में दर्द|हृदय|दिल का दौरा/i,
  },
  {
    cls: 'trauma',
    pattern:
      /\b(accident|bleeding|blood|crash|fracture|broken leg|hit by|fell down|head injury|wound|trauma)\b|ಅಪಘಾತ|ರಕ್ತಸ್ರಾವ|ರಕ್ತ|दुर्घटना|खून|चोट/i,
  },
  {
    cls: 'breathing',
    pattern:
      /\b(breathing|can't breathe|breathless|asthma|oxygen|choking|suffocat|ventilator)\b|ಉಸಿರಾಟ|ಆಕ್ಸಿಜನ್|सांस|ऑक्सीजन/i,
  },
  {
    cls: 'maternity',
    pattern:
      /\b(pregnant|pregnancy|delivery|labor pain|labour|water broke|maternity)\b|ಗರ್ಭಿಣಿ|ಹೆರಿಗೆ|गर्भावस्था|प्रसव/i,
  },
  {
    cls: 'neuro',
    pattern:
      /\b(unconscious|fainted|collapsed|stroke|seizure|fits|not waking|coma)\b|ಪ್ರಜ್ಞಾಹೀನ|ಪಾರ್ಶ್ವವಾಯು|ಬಿದ್ದುಹೋಗಿದ್ದಾರೆ|बेहोश|स्ट्रोक|दौरा/i,
  },
  {
    cls: 'poison_burn',
    pattern:
      /\b(burn|fire|snake bite|snake|poison|electric shock|drown|dog bite)\b|ಸುಟ್ಟಗಾಯ|ಹಾವು ಕಡಿತ|ವಿಷ|जलना|सांप|ज़हर|विष/i,
  },
  {
    cls: 'general_urgent',
    pattern:
      /\b(emergency|ambulance|108|hospital|help me|urgent|critical|dying|serious patient|collapsed)\b|ತುರ್ತು|ಆಂಬ್ಯುಲೆನ್ಸ್|ಆಸ್ಪತ್ರೆ|आपातकाल|एम्बुलेंस|अस्पताल/i,
  },
];

export const LEGAL_PRANK_NOTICE =
  'Anti-Prank Safeguard: Voice SOS logs GPS + session telemetry, never dispatches blindly without confirmation, and real ambulances require verified 108 EMRS callback. False emergency calls are punishable under Indian law.';

export function evaluateEmergencyVoiceInput(params: {
  transcript: string;
  confidence?: number;
  coordinate: LngLat;
  recentAttemptTimestampsMs: number[];
  nowMs?: number;
}): VoiceGuardResult {
  const nowMs = params.nowMs ?? Date.now();
  const recent60s = params.recentAttemptTimestampsMs.filter((ts) => nowMs - ts < 60_000);
  const withinDavangereBounds = isWithinDavangereUrbanBounds(params.coordinate);

  // Layer 1: Rate-Limit Lockout (prevents spam / prank loops)
  if (recent60s.length >= 2) {
    return {
      verdict: 'rate_limited',
      detectedClass: null,
      allowAutoGreenWave: false,
      requiresTapConfirmation: true,
      withinDavangereBounds,
      headline: 'Voice SOS Cooldown Active (Anti-Abuse Guard)',
      explanation:
        'Multiple voice triggers detected within 60 seconds. Auto-matching is paused — for a genuine emergency, call 108 directly or tap a medical condition tile.',
      legalWarning: LEGAL_PRANK_NOTICE,
    };
  }

  const clean = params.transcript.trim();

  // Layer 2: Explicit Prank / Non-Medical Speech Filter
  if (PRANK_OR_NON_MEDICAL_PATTERN.test(clean)) {
    return {
      verdict: 'blocked_prank',
      detectedClass: null,
      allowAutoGreenWave: false,
      requiresTapConfirmation: true,
      withinDavangereBounds,
      headline: 'Non-Medical / Potential Prank Audio Blocked',
      explanation: `Heard (${clean.slice(0, 70)}). Non-medical or test phrases cannot trigger ambulance dispatch or Green-Wave.`,
      legalWarning: LEGAL_PRANK_NOTICE,
    };
  }

  // Layer 3: Confidence & Medical Intent Verification
  const lowConfidence = typeof params.confidence === 'number' && params.confidence > 0 && params.confidence < 0.45;
  let detectedClass: DetectedEmergencyClass = null;
  for (const rule of MEDICAL_CLASS_RULES) {
    if (rule.pattern.test(clean)) {
      detectedClass = rule.cls;
      break;
    }
  }

  if (clean.length < 4 || !detectedClass || lowConfidence) {
    return {
      verdict: 'needs_clarification',
      detectedClass: null,
      allowAutoGreenWave: false,
      requiresTapConfirmation: true,
      withinDavangereBounds,
      headline: 'Unclear / Unverified Medical Speech — Held Before Dispatch',
      explanation: clean
        ? `Heard (${clean.slice(0, 70)}), which did not clearly match a medical emergency. Tap one of the 6 visual medical tiles above or call 108 directly.`
        : 'No clear medical speech detected. Use the 1-tap visual situation buttons above.',
      legalWarning: LEGAL_PRANK_NOTICE,
    };
  }

  // Layer 4: Valid Medical Intent -> Still Requires 1-Tap Confirmation (ZERO blind auto-dispatch!)
  return {
    verdict: 'valid_pending_confirm',
    detectedClass,
    allowAutoGreenWave: false,
    requiresTapConfirmation: true,
    withinDavangereBounds,
    headline: withinDavangereBounds
      ? 'Medical Emergency Recognized — Confirm to Match Ambulance'
      : 'Medical Speech Recognized (GPS Outside Davangere Bounds — Verify Location)',
    explanation: `Heard (${clean.slice(0, 80)}). Tap Confirm Real Emergency below to lock the nearest equipped ambulance and reveal direct crew contact.`,
    legalWarning: LEGAL_PRANK_NOTICE,
  };
}
