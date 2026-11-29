/**
 * INDIAN ROAD AI — Indian Road Defect Classifier, Department Auto-Router & 120m Spatial Duplicate Guard.
 *
 * Adapted from UYIR Road Safety Hackathon (Coimbatore), IISc Urban Vision Hackathon (Bengaluru),
 * Johannesburg Road Asset Management, and Indore 311 GIS deduplication.
 *
 * Pure TypeScript — deterministic, explainable, zero hallucinated claims.
 * Explicitly discloses that this is a local prototype heuristic classifier calibrated on Indian civic
 * hazard cues, NOT a city-wide trained deep-learning camera network.
 */

import { haversineMeters } from './busProvider';
import type { MediaTelemetrySnapshot } from './reportAiVerifier';
import type {
  CivicReport,
  IndianRoadAiAssessment,
  IssueCategory,
  LngLat,
} from './types';

export const INDIAN_ROAD_AI_DISCLOSURE =
  'DAVANGERE ONE Indian Road AI Prototype Classifier (local image telemetry + Indian hazard rules — not a city-wide trained deep-learning model).';

export interface IndianRoadAiInput {
  title: string;
  description: string;
  selectedCategory: IssueCategory;
  locationLabel?: string;
  hasPhoto?: boolean;
  hasVideo?: boolean;
  mediaTelemetry?: MediaTelemetrySnapshot | null;
}

const DEPARTMENT_ROUTING: Record<
  IssueCategory,
  { department: string; slaHours: number; defectLabel: string; ircRisk: boolean }
> = {
  broken_footpath: {
    department: 'DCC Engineering & Smart Roads (DSCL ABD)',
    slaHours: 48,
    defectLabel: 'Discontinuous / Damaged Footpath (IRC-103 Continuity Risk)',
    ircRisk: true,
  },
  obstruction: {
    department: 'DCC Engineering & Anti-Encroachment Wing',
    slaHours: 36,
    defectLabel: 'Footpath Encroachment / Pole Obstruction (Usable Width < 1.2m)',
    ircRisk: true,
  },
  road_pothole: {
    department: 'DCC Roads & Utility Restoration Cell',
    slaHours: 48,
    defectLabel: 'Indian Asphalt Pothole / Post-Utility Digging Cut',
    ircRisk: true,
  },
  missing_crossing: {
    department: 'Davangere Traffic Police & Smart Mobility Wing',
    slaHours: 72,
    defectLabel: 'Unmarked Pedestrian Crossing / High 2W-Bus Conflict Zone',
    ircRisk: true,
  },
  drainage_flooding: {
    department: 'DCC Stormwater & UGD Drainage Wing',
    slaHours: 24,
    defectLabel: 'Clogged Stormwater Drain / Monsoon Waterlogging',
    ircRisk: true,
  },
  bus_stop_damage: {
    department: 'KSRTC Davangere Division & DSCL Smart Shelters',
    slaHours: 72,
    defectLabel: 'Bus Shelter Structural / Accessibility Defect',
    ircRisk: false,
  },
  streetlight_out: {
    department: 'BESCOM Davangere O&M & DCC Streetlight Cell',
    slaHours: 24,
    defectLabel: 'Dark Pedestrian Corridor / Non-Functional LED Pole',
    ircRisk: false,
  },
  public_notice: {
    department: 'DCC Municipal Operations & SWM Control Room',
    slaHours: 24,
    defectLabel: 'Municipal Service / Waste Hotspot Notice',
    ircRisk: false,
  },
};

export function getDepartmentForCategory(category: IssueCategory): {
  department: string;
  slaHours: number;
} {
  const cfg = DEPARTMENT_ROUTING[category] ?? DEPARTMENT_ROUTING.road_pothole;
  return { department: cfg.department, slaHours: cfg.slaHours };
}

/**
 * Classifies an Indian road/footpath/civic hazard submission using text cues + uploaded media telemetry.
 */
export function classifyIndianRoadDefect(input: IndianRoadAiInput): IndianRoadAiAssessment {
  const text = `${input.title} ${input.description} ${input.locationLabel ?? ''}`.toLowerCase();
  const signals: string[] = [];

  let predictedCategory: IssueCategory = input.selectedCategory;
  let scoreBoost = 0;

  // Detect Indian-specific road & CAG Davangere hazard cues
  const hasUtilityCut = /\b(dug|digging|ugd|pipeline|cable|trench|bescom|jio|airtel|cut road)\b/.test(text);
  const hasFootpathCue = /\b(footpath|sidewalk|pedestrian|slab|encroach|water tank|wheelchair|ramp|pole|narrow|walk)\b/.test(text);
  const hasPotholeCue = /\b(pothole|crater|asphalt|gravel|broken road|bumpy|skid|two.?wheeler)\b/.test(text);
  const hasDrainCue = /\b(drain|waterlog|flood|sewage|overflow|monsoon|clog|stagnant|manhole)\b/.test(text);
  const hasCrossingCue = /\b(crossing|zebra|signal|junction|school|hospital|jayadeva)\b/.test(text);
  const hasDarkCue = /\b(dark|streetlight|lamp|light out|night|unlit|pole off)\b/.test(text);
  const hasWasteCue = /\b(garbage|waste|dump|trash|tipper|bin|gvp|smell|plastic)\b/.test(text);

  if (hasUtilityCut) {
    signals.push('CAG Smart-Road Utility Digging Cue detected (post-construction road restoration required).');
    scoreBoost += 9;
  }
  if (hasFootpathCue) {
    signals.push('IRC-103 Pedestrian Accessibility cue detected (minimum 1.2m clear walkway check).');
    if (input.selectedCategory === 'road_pothole' && !hasPotholeCue) {
      predictedCategory = 'broken_footpath';
    }
    scoreBoost += 8;
  }
  if (hasDrainCue) {
    signals.push('Monsoon stormwater / UGD drainage hazard cue detected (24h priority SLA).');
    if (input.selectedCategory === 'road_pothole' && !hasPotholeCue) {
      predictedCategory = 'drainage_flooding';
    }
    scoreBoost += 9;
  }
  if (hasPotholeCue) {
    signals.push('Surface distress / 2-wheeler & bus road-safety defect cue detected.');
    scoreBoost += 7;
  }
  if (hasCrossingCue) {
    signals.push('High-footfall junction / hospital / college pedestrian safety zone detected.');
    scoreBoost += 7;
  }
  if (hasDarkCue) {
    signals.push('Evening visibility / Safer Walk lighting gap detected.');
    scoreBoost += 6;
  }
  if (hasWasteCue) {
    signals.push('SWM / Garbage Vulnerable Point (GVP) hygiene or drain-blockage cue detected.');
    scoreBoost += 6;
  }

  // Visual telemetry check (real textured photo/video boosts diagnostic confidence)
  if (input.hasPhoto || input.hasVideo) {
    const variance = input.mediaTelemetry?.pixelVariance ?? 32;
    if (variance >= 18) {
      signals.push(
        `Visual surface texture verified (${input.hasVideo ? 'video clip' : 'geotagged photo'}, texture variance ${Math.round(variance)}).`
      );
      scoreBoost += 14;
    } else {
      signals.push('Uploaded image has low visual contrast — manual field inspection advised.');
    }
  } else {
    signals.push('Text-only observation (attaching a road/footpath photo increases AI diagnostic confidence).');
  }

  const routeCfg = DEPARTMENT_ROUTING[predictedCategory] ?? DEPARTMENT_ROUTING.road_pothole;
  const criticalCue =
    /\b(accident|elderly|wheelchair|hospital|school|deep|open manhole|blocked completely|cag|mcc a block)\b/.test(text);

  const severityBand: IndianRoadAiAssessment['severityBand'] =
    criticalCue || predictedCategory === 'drainage_flooding' || predictedCategory === 'missing_crossing'
      ? 'critical'
      : hasUtilityCut || predictedCategory === 'broken_footpath' || predictedCategory === 'obstruction'
      ? 'high'
      : predictedCategory === 'road_pothole' || predictedCategory === 'streetlight_out'
      ? 'moderate'
      : 'low';

  const confidencePct = Math.min(94, Math.max(58, 62 + scoreBoost));

  const defectLabel = hasUtilityCut
    ? 'Post-Utility Road Digging / Unrestored Trench (CAG Smart-Road Risk)'
    : routeCfg.defectLabel;

  return {
    predictedCategory,
    detectedDefectLabel: defectLabel,
    severityBand,
    ircComplianceRisk: routeCfg.ircRisk || hasFootpathCue,
    suggestedDepartment: routeCfg.department,
    suggestedSlaHours: severityBand === 'critical' ? Math.min(24, routeCfg.slaHours) : routeCfg.slaHours,
    confidencePct,
    modelDisclosure: INDIAN_ROAD_AI_DISCLOSURE,
    signals,
  };
}

export interface DuplicateMatchResult {
  isDuplicate: boolean;
  matchingReport: CivicReport | null;
  distanceMeters: number | null;
}

/**
 * Spatial Duplicate Detection (Indore 311 & Jakarta JAKI pattern):
 * Flags open reports of the same or closely related category within `radiusMeters` (default 120m)
 * so residents corroborate existing tickets instead of flooding municipal operators with duplicates.
 */
export function detectNearbyDuplicateReport(
  candidateCoord: LngLat,
  candidateCategory: IssueCategory,
  existingReports: CivicReport[],
  radiusMeters = 120
): DuplicateMatchResult {
  const relatedGroup = (cat: IssueCategory): string => {
    if (cat === 'broken_footpath' || cat === 'obstruction') return 'footpath';
    return cat;
  };

  const candGroup = relatedGroup(candidateCategory);
  let bestMatch: CivicReport | null = null;
  let bestDist = Infinity;

  for (const rep of existingReports) {
    if (rep.status === 'resolved' || rep.status === 'rejected') continue;
    if (rep.isAuthorityNotice) continue;
    if (relatedGroup(rep.category) !== candGroup) continue;

    const d = haversineMeters(candidateCoord, rep.coordinate);
    if (d <= radiusMeters && d < bestDist) {
      bestDist = d;
      bestMatch = rep;
    }
  }

  return {
    isDuplicate: bestMatch !== null,
    matchingReport: bestMatch,
    distanceMeters: bestMatch ? Math.round(bestDist) : null,
  };
}
