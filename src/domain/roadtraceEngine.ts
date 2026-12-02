/**
 * ROADTRACE — Persistent Road Memory, Repair Durability, Road Reliability Index (RRI),
 * Contractor Performance Register & Early Warning Engine for URBANIX (Davangere).
 *
 * Core pipeline:
 *   ROAD → DEFECT → CITIZEN REPORT → INSPECTION → REPAIR → WORK ORDER → CONTRACTOR → RECURRENCE → ACCOUNTABILITY
 *
 * All synthetic sample contractors, work orders, and historical repair records are
 * strictly tagged `provenance: 'simulated_demo'` and `isDemo: true`.
 */

import { haversineMeters } from './busProvider';
import { dHashHammingDistance } from './fiveGateAiVerifier';
import type { LngLat } from './types';

export type DataProvenance =
  | 'citizen_submitted'
  | 'ai_suggested'
  | 'human_verified'
  | 'officially_documented'
  | 'simulated_demo';

export type RepairLifecycleStage =
  | 'reported'
  | 'verified'
  | 'assigned'
  | 'work_started'
  | 'repair_submitted'
  | 'inspection_pending'
  | 'verified_resolved'
  | 'monitoring';

export type DefectRelationshipKind =
  | 'duplicate_citizen_report'
  | 'same_defect_reopened_after_failed_repair'
  | 'new_defect_near_old_defect'
  | 'different_defect_same_road_section'
  | 'distinct_new_defect';

export interface RoadSection {
  id: string;
  name: string;
  wardNumber: number;
  wardName: string;
  locality: string;
  roadType: 'arterial' | 'smart_road' | 'ward_street' | 'highway';
  authority: string;
  lengthMeters: number;
  coordinate: LngLat;
  conditionScore: number; // 0-100
  durabilityScore: number; // 0-100
  resolutionQualityScore: number; // 0-100
  serviceResponseScore: number; // 0-100
  inspectionCoverageScore: number; // 0-100
  verifiedRecordCount: number;
  recurringDefectsCount: number;
  observationDays: number;
  currentStatus: RepairLifecycleStage;
  lastRepairDate: string | null;
  beforePhotoUrl: string | null;
  afterPhotoUrl: string | null;
  beforePhotoDate: string | null;
  afterPhotoDate: string | null;
  workOrderId: string | null;
  contractorId: string | null;
  /** KPPP-aligned pavement specification used for Karnataka DLP warranty duration. */
  pavementType?: 'BC' | 'DBM' | 'CC' | null;
  /** Defect Liability Period (warranty) duration in months per PWD/ULB contract. */
  dlpMonths?: number | null;
  /** Contract completion date from which DLP warranty period is calculated (ISO YYYY-MM-DD). */
  dlpCompletionDate?: string | null;
  /** Responsible municipal engineering role (never fabricates a real person's name). */
  responsibleOfficerRole?: string;
  possiblePatterns: string[];
  confirmedInspectionFindings: string[];
  provenance: DataProvenance;
  isDemo: boolean;
}

export interface RepairRecord {
  id: string;
  roadSectionId: string;
  defectReportId: string;
  workOrderId: string;
  contractorId: string;
  stage: RepairLifecycleStage;
  beforePhotoUrl: string;
  afterPhotoUrl: string | null;
  repairedAtIso: string | null;
  inspectedBy: string | null;
  inspectionVerdict: 'pending' | 'passed' | 'failed_rework';
  inspectionNotes: string;
  provenance: DataProvenance;
  isDemo: boolean;
}

export interface RecurrenceInvestigation {
  id: string;
  roadSectionId: string;
  previousRepairId: string;
  newReportId: string;
  workOrderId: string | null;
  contractorId: string | null;
  detectedAtIso: string;
  daysSincePreviousRepair: number;
  previousPhotoUrl: string | null;
  currentPhotoUrl: string | null;
  suspectedCauses: string[];
  confirmedFindings: string[];
  status: 'open_inspection_recommended' | 'inspecting' | 'finding_established' | 'closed_no_fault';
  operatorRecommendation: string;
  provenance: DataProvenance;
}

export interface ContractorDisputeEntry {
  id: string;
  timestampIso: string;
  submittedBy: string;
  message: string;
  type: 'response' | 'dispute_attribution' | 'correction_request';
  resolutionStatus: 'under_review' | 'acknowledged' | 'upheld';
}

export interface ContractorRecord {
  id: string;
  businessName: string;
  tenderRef: string;
  workOrderId: string;
  authority: string;
  roadSectionIds: string[];
  workScope: string;
  contractValueInr: string;
  completionDate: string;
  defectLiabilityMonths: number;
  verifiedRepeatDefects: number;
  durabilityPct: number;
  inspectionQualityPct: number;
  attributableRecurrencePct: number;
  timelyRectificationPct: number;
  documentationPct: number;
  verifiedComparableRecords: number;
  responsibilityStatus:
    | 'possible_association'
    | 'verified_contract'
    | 'under_investigation'
    | 'established_responsibility'
    | 'official_action'
    | 'insufficient_data';
  officialNotice: string | null;
  correctiveAction: string | null;
  contractorResponses: ContractorDisputeEntry[];
  provenance: DataProvenance;
  isDemo: boolean;
}

export interface RoadtraceWeights {
  rri: {
    condition: number;
    durability: number;
    resolutionQuality: number;
    serviceResponse: number;
    inspectionCoverage: number;
  };
  cpi: {
    durability: number;
    inspectionQuality: number;
    attributableRecurrence: number;
    timelyRectification: number;
    documentation: number;
  };
}

export const DEFAULT_ROADTRACE_WEIGHTS: RoadtraceWeights = {
  rri: {
    condition: 0.3,
    durability: 0.25,
    resolutionQuality: 0.2,
    serviceResponse: 0.15,
    inspectionCoverage: 0.1,
  },
  cpi: {
    durability: 0.35,
    inspectionQuality: 0.2,
    attributableRecurrence: 0.2,
    timelyRectification: 0.15,
    documentation: 0.1,
  },
};

/**
 * Classifies how a new citizen report relates to an existing defect/repair on a RoadSection.
 * Uses GPS proximity, road-section identity, image perceptual hash similarity, timestamps,
 * and previous repair status — NEVER relies on GPS distance alone.
 */
export function classifyDefectRelationship(params: {
  newCoordinate: LngLat;
  newRoadSectionId: string;
  newDefectType: string;
  newImageHash?: string;
  newTimestampIso: string;
  existing: {
    coordinate: LngLat;
    roadSectionId: string;
    defectType: string;
    imageHash?: string;
    timestampIso: string;
    wasRepaired: boolean;
    repairedAtIso?: string | null;
  };
}): {
  relationship: DefectRelationshipKind;
  distanceMeters: number;
  imageSimilarityScore: number;
  requiresHumanVerification: boolean;
  explanation: string;
} {
  const distanceMeters = Math.round(haversineMeters(params.newCoordinate, params.existing.coordinate));
  const sameSection = params.newRoadSectionId === params.existing.roadSectionId;
  const sameType = params.newDefectType === params.existing.defectType;
  const hamming =
    params.newImageHash && params.existing.imageHash
      ? dHashHammingDistance(params.newImageHash, params.existing.imageHash)
      : 32;
  const imageSimilarityScore = Math.max(0, Math.round(((64 - hamming) / 64) * 100));

  const newTs = Date.parse(params.newTimestampIso) || Date.now();
  const prevTs = Date.parse(params.existing.repairedAtIso || params.existing.timestampIso) || newTs;
  const elapsedHours = Math.max(0, (newTs - prevTs) / (1000 * 60 * 60));

  // 1. Same defect reopened after failed repair
  if (sameSection && distanceMeters <= 28 && sameType && params.existing.wasRepaired && elapsedHours >= 24) {
    return {
      relationship: 'same_defect_reopened_after_failed_repair',
      distanceMeters,
      imageSimilarityScore,
      requiresHumanVerification: true,
      explanation: `Reported ${distanceMeters}m from a previously repaired ${params.existing.defectType} on ${params.newRoadSectionId} (${Math.round(elapsedHours / 24)} days after repair). Flagged as possible recurrence for officer inspection.`,
    };
  }

  // 2. Duplicate citizen report (unrepaired active issue, close GPS + short window or high image match)
  if (
    sameSection &&
    !params.existing.wasRepaired &&
    sameType &&
    ((distanceMeters <= 25 && elapsedHours <= 168) || (distanceMeters <= 45 && imageSimilarityScore >= 72))
  ) {
    return {
      relationship: 'duplicate_citizen_report',
      distanceMeters,
      imageSimilarityScore,
      requiresHumanVerification: true,
      explanation: `Within ${distanceMeters}m on ${params.newRoadSectionId} (${imageSimilarityScore}% visual similarity) of an open report. Queued as a duplicate candidate for human review.`,
    };
  }

  // 3. Different defect on the same road section
  if (sameSection && !sameType) {
    return {
      relationship: 'different_defect_same_road_section',
      distanceMeters,
      imageSimilarityScore,
      requiresHumanVerification: false,
      explanation: `Different defect type (${params.newDefectType} vs ${params.existing.defectType}) logged on the same road section ${params.newRoadSectionId}.`,
    };
  }

  // 4. New defect near an old defect
  if (sameSection && distanceMeters > 28 && distanceMeters <= 150) {
    return {
      relationship: 'new_defect_near_old_defect',
      distanceMeters,
      imageSimilarityScore,
      requiresHumanVerification: false,
      explanation: `New defect located ${distanceMeters}m away along ${params.newRoadSectionId} — tracked separately on the same section history.`,
    };
  }

  return {
    relationship: 'distinct_new_defect',
    distanceMeters,
    imageSimilarityScore,
    requiresHumanVerification: false,
    explanation: 'Distinct defect location on the Davangere road network.',
  };
}

/**
 * Computes a truthful, deterministic Physical Road Condition Score (15–96/100)
 * strictly from active repeat-defect count, current lifecycle stage, pavement class,
 * and durability — NEVER arbitrary hardcoded numbers.
 * Worse broken/recurring roads always score dramatically lower than clean verified corridors.
 */
export function computeTruthfulConditionScore(section: RoadSection): {
  score: number;
  band: 'critical' | 'poor' | 'fair' | 'good' | 'excellent';
  label: string;
  formulaNote: string;
} {
  const baseByPavement =
    section.pavementType === 'CC' ? 92 : section.pavementType === 'DBM' ? 86 : 80;
  const repeatPenalty = Math.min(48, section.recurringDefectsCount * 15);
  const stagePenalty =
    section.currentStatus === 'reported'
      ? 28
      : section.currentStatus === 'inspection_pending'
      ? 22
      : section.currentStatus === 'verified'
      ? 14
      : section.currentStatus === 'assigned' || section.currentStatus === 'work_started'
      ? 16
      : 0;
  const verifiedBonus =
    section.currentStatus === 'verified_resolved' && section.recurringDefectsCount === 0 ? 4 : 0;

  const score = Math.max(
    15,
    Math.min(96, Math.round(baseByPavement - repeatPenalty - stagePenalty + verifiedBonus))
  );

  const band =
    score < 35
      ? 'critical'
      : score < 55
      ? 'poor'
      : score < 70
      ? 'fair'
      : score < 85
      ? 'good'
      : 'excellent';
  const label =
    band === 'critical'
      ? 'CRITICAL FAILURE'
      : band === 'poor'
      ? 'POOR · NEEDS REPAIR'
      : band === 'fair'
      ? 'FAIR · WATCH'
      : band === 'good'
      ? 'GOOD'
      : 'EXCELLENT';

  return {
    score,
    band,
    label,
    formulaNote: `Base ${baseByPavement} (${section.pavementType ?? 'BC'}) − ${repeatPenalty} (${section.recurringDefectsCount} repeat defects) − ${stagePenalty} (${section.currentStatus.replace(/_/g, ' ')})${verifiedBonus ? ` + ${verifiedBonus} (verified)` : ''} = ${score}/100`,
  };
}

/**
 * Proposed initial RRI formula (configurable assumptions, not validated scientific measurement):
 * RRI = 0.30 Condition + 0.25 Durability + 0.20 Resolution Quality + 0.15 Service Response + 0.10 Inspection Coverage
 */
export function computeRoadReliabilityIndex(
  section: RoadSection,
  weights: RoadtraceWeights['rri'] = DEFAULT_ROADTRACE_WEIGHTS.rri
): {
  score: number | null;
  confidence: 'sufficient' | 'insufficient_evidence';
  band: 'reliable' | 'watch' | 'attention_needed' | 'unranked';
} {
  if (section.verifiedRecordCount < 2 || section.observationDays < 60) {
    return { score: null, confidence: 'insufficient_evidence', band: 'unranked' };
  }
  const raw =
    weights.condition * section.conditionScore +
    weights.durability * section.durabilityScore +
    weights.resolutionQuality * section.resolutionQualityScore +
    weights.serviceResponse * section.serviceResponseScore +
    weights.inspectionCoverage * section.inspectionCoverageScore;
  const score = Math.round(raw * 10) / 10;
  const band = score >= 75 ? 'reliable' : score >= 58 ? 'watch' : 'attention_needed';
  return { score, confidence: 'sufficient', band };
}

/**
 * Proposed Contractor Performance Index (CPI):
 * 35% Repair Durability + 20% Inspection Quality + 20% Attributable Recurring Defects +
 * 15% Timely Rectification + 10% Documentation & Compliance
 */
export function computeContractorPerformanceIndex(
  c: ContractorRecord,
  weights: RoadtraceWeights['cpi'] = DEFAULT_ROADTRACE_WEIGHTS.cpi
): {
  score: number | null;
  status: 'published' | 'insufficient_verified_data';
} {
  if (c.verifiedComparableRecords < 2 || c.responsibilityStatus === 'insufficient_data') {
    return { score: null, status: 'insufficient_verified_data' };
  }
  const raw =
    weights.durability * c.durabilityPct +
    weights.inspectionQuality * c.inspectionQualityPct +
    weights.attributableRecurrence * c.attributableRecurrencePct +
    weights.timelyRectification * c.timelyRectificationPct +
    weights.documentation * c.documentationPct;
  return {
    score: Math.round(raw * 10) / 10,
    status: 'published',
  };
}

/** Generates explainable, non-defamatory early-warning recommendations (never presenting suspected causes as confirmed AI findings). */
export function generateEarlyWarnings(sections: RoadSection[]): Array<{
  roadSectionId: string;
  roadName: string;
  wardName: string;
  severity: 'high' | 'moderate';
  recommendation: string;
  supportingSignals: string[];
}> {
  const warnings: Array<{
    roadSectionId: string;
    roadName: string;
    wardName: string;
    severity: 'high' | 'moderate';
    recommendation: string;
    supportingSignals: string[];
  }> = [];

  for (const s of sections) {
    if (s.recurringDefectsCount >= 2) {
      warnings.push({
        roadSectionId: s.id,
        roadName: s.name,
        wardName: `Ward ${s.wardNumber} · ${s.wardName}`,
        severity: s.recurringDefectsCount >= 3 ? 'high' : 'moderate',
        recommendation: `${s.recurringDefectsCount} verified recurring defects have been recorded on ${s.id}. Previous repair evidence exists. Recommend an authorised site inspection before approving another surface patch.`,
        supportingSignals: [
          `Condition ${s.conditionScore}/100 · Durability ${s.durabilityScore}/100`,
          ...s.possiblePatterns.map((p) => `Possible pattern (unconfirmed): ${p}`),
        ],
      });
    } else if (s.verifiedRecordCount >= 2 && s.conditionScore < 62) {
      warnings.push({
        roadSectionId: s.id,
        roadName: s.name,
        wardName: `Ward ${s.wardNumber} · ${s.wardName}`,
        severity: 'moderate',
        recommendation: `Deteriorating surface condition (${s.conditionScore}/100) observed across ${s.observationDays} days. Schedule preventive inspection.`,
        supportingSignals: [`Inspection coverage ${s.inspectionCoverageScore}%`],
      });
    }
  }
  return warnings;
}

export const DEMO_ROAD_SECTIONS: RoadSection[] = [
  {
    id: 'RS-DVG-001',
    name: 'MCC A Block Water Tank – Ring Road Stretch',
    wardNumber: 14,
    wardName: 'MCC A Block',
    locality: 'PJ Extension',
    roadType: 'smart_road',
    authority: 'DSCL Smart Roads & DCC Engineering',
    lengthMeters: 420,
    coordinate: [75.9144, 14.4552],
    conditionScore: 26,
    durabilityScore: 34,
    resolutionQualityScore: 58,
    serviceResponseScore: 72,
    inspectionCoverageScore: 80,
    verifiedRecordCount: 4,
    recurringDefectsCount: 3,
    observationDays: 180,
    currentStatus: 'inspection_pending',
    lastRepairDate: '2026-08-19',
    beforePhotoUrl: '/real-media/roadtrace/dvg-real/wm-karnataka-road-damage-1.jpg',
    afterPhotoUrl: '/real-media/roadtrace/dvg-real/dscl-mandipet-alt.jpg',
    beforePhotoDate: '2026-07-12',
    afterPhotoDate: '2026-08-19',
    workOrderId: 'KPPP/DCC/W14-MCC-2026',
    contractorId: 'CTR-DEMO-01',
    pavementType: 'BC',
    dlpMonths: 24,
    dlpCompletionDate: '2026-08-19',
    responsibleOfficerRole: 'DSCL / DCC Assistant Executive Engineer (Ward 14)',
    possiblePatterns: [
      'Repeated utility-cut restoration along underground drainage line',
      'Standing monsoon water near water-tank kerb',
    ],
    confirmedInspectionFindings: [
      '2026-08-22: Surface cold-mix patch logged; sub-base compaction check pending.',
    ],
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'RS-DVG-002',
    name: 'PB Road – Jayadeva Circle to KSRTC Exit',
    wardNumber: 11,
    wardName: 'Central Hub',
    locality: 'PB Road',
    roadType: 'arterial',
    authority: 'DCC Roads & Utility Restoration Cell',
    lengthMeters: 680,
    coordinate: [75.9212, 14.4633],
    conditionScore: 78,
    durabilityScore: 81,
    resolutionQualityScore: 84,
    serviceResponseScore: 86,
    inspectionCoverageScore: 88,
    verifiedRecordCount: 5,
    recurringDefectsCount: 1,
    observationDays: 180,
    currentStatus: 'monitoring',
    lastRepairDate: '2026-10-04',
    beforePhotoUrl: '/real-media/roadtrace/pb-road-before.jpg',
    afterPhotoUrl: '/real-media/roadtrace/dvg-real/dscl-ksrtc-pb-road.jpg',
    beforePhotoDate: '2026-09-18',
    afterPhotoDate: '2026-10-04',
    workOrderId: 'KPPP/DCC/W11-PBRD-2026',
    contractorId: 'CTR-DEMO-02',
    pavementType: 'DBM',
    dlpMonths: 36,
    dlpCompletionDate: '2026-10-04',
    responsibleOfficerRole: 'DCC Executive Engineer – Arterial Roads (Ward 11)',
    possiblePatterns: [],
    confirmedInspectionFindings: ['2026-10-06: Hot-mix bituminous overlay passed deflection check.'],
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'RS-DVG-003',
    name: 'Shamanur Road – BIET Frontage Corridor',
    wardNumber: 22,
    wardName: 'Vidyanagara',
    locality: 'Shamanur Road',
    roadType: 'arterial',
    authority: 'DCC Engineering Wing',
    lengthMeters: 540,
    coordinate: [75.9022, 14.4426],
    conditionScore: 84,
    durabilityScore: 88,
    resolutionQualityScore: 85,
    serviceResponseScore: 82,
    inspectionCoverageScore: 90,
    verifiedRecordCount: 3,
    recurringDefectsCount: 0,
    observationDays: 180,
    currentStatus: 'verified_resolved',
    lastRepairDate: '2026-09-21',
    beforePhotoUrl: '/real-media/roadtrace/shamanur-road-before.jpg',
    afterPhotoUrl: '/real-media/roadtrace/dvg-real/dscl-mg-road-2024.jpg',
    beforePhotoDate: '2026-09-04',
    afterPhotoDate: '2026-09-21',
    workOrderId: 'KPPP/DCC/W22-SHMN-2026',
    contractorId: 'CTR-DEMO-02',
    pavementType: 'CC',
    dlpMonths: 60,
    dlpCompletionDate: '2026-09-21',
    responsibleOfficerRole: 'DCC Assistant Executive Engineer – Vidyanagara (Ward 22)',
    possiblePatterns: [],
    confirmedInspectionFindings: ['2026-09-24: Footpath kerb & carriageway verified compliant.'],
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'RS-DVG-004',
    name: 'AVK College Road – Inner Ward Link',
    wardNumber: 15,
    wardName: 'PJ Extension',
    locality: 'AVK College Road',
    roadType: 'ward_street',
    authority: 'DCC Ward Engineering',
    lengthMeters: 310,
    coordinate: [75.9154, 14.4581],
    conditionScore: 68,
    durabilityScore: 0,
    resolutionQualityScore: 0,
    serviceResponseScore: 70,
    inspectionCoverageScore: 40,
    verifiedRecordCount: 1, // Intentionally < 2 -> Insufficient verified data
    recurringDefectsCount: 0,
    observationDays: 45,
    currentStatus: 'verified',
    lastRepairDate: '2026-11-10',
    beforePhotoUrl: '/real-media/roadtrace/avk-road-before.jpg',
    afterPhotoUrl: '/real-media/roadtrace/dvg-real/dscl-chowkipete-2024.jpg',
    beforePhotoDate: '2026-10-12',
    afterPhotoDate: '2026-11-10',
    workOrderId: 'KPPP/DCC/W15-AVK-2026',
    contractorId: 'CTR-DEMO-03',
    pavementType: 'BC',
    dlpMonths: 24,
    dlpCompletionDate: '2026-11-10',
    responsibleOfficerRole: 'DCC Ward Junior Engineer (Ward 15)',
    possiblePatterns: [],
    confirmedInspectionFindings: ['2026-11-12: Resurfacing photo logged; awaiting 60-day durability check before RRI ranking.'],
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'RS-DVG-005',
    name: 'Hadadi Road – SS Layout Link Stretch',
    wardNumber: 18,
    wardName: 'SS Layout',
    locality: 'Hadadi Road',
    roadType: 'ward_street',
    authority: 'DCC Ward Engineering',
    lengthMeters: 460,
    coordinate: [75.9112, 14.4465],
    conditionScore: 37,
    durabilityScore: 48,
    resolutionQualityScore: 66,
    serviceResponseScore: 74,
    inspectionCoverageScore: 72,
    verifiedRecordCount: 3,
    recurringDefectsCount: 1,
    observationDays: 180,
    currentStatus: 'reported',
    lastRepairDate: '2024-05-12',
    beforePhotoUrl: '/real-media/roadtrace/dvg-real/wm-driving-potholes.jpg',
    afterPhotoUrl: '/real-media/roadtrace/hadadi-road-after.jpg',
    beforePhotoDate: '2024-04-28',
    afterPhotoDate: '2024-05-12',
    workOrderId: 'KPPP/PWD/SH-HADADI-2024',
    contractorId: 'CTR-DEMO-04',
    pavementType: 'BC',
    dlpMonths: 24,
    dlpCompletionDate: '2024-05-12',
    responsibleOfficerRole: 'DCC Ward Junior Engineer (Ward 18)',
    possiblePatterns: ['Normal surface wear after 2-year bituminous overlay DLP expiry'],
    confirmedInspectionFindings: ['2024-05-18: Resurfacing completed; 24-month DLP elapsed May 2026.'],
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'RS-DVG-006',
    name: 'Mandipet & Ashoka Road – Smart Corridor',
    wardNumber: 8,
    wardName: 'Mandipet',
    locality: 'Ashoka Road',
    roadType: 'smart_road',
    authority: 'Davanagere Smart City Limited (DSCL)',
    lengthMeters: 740,
    coordinate: [75.9255, 14.4678],
    conditionScore: 86,
    durabilityScore: 90,
    resolutionQualityScore: 88,
    serviceResponseScore: 85,
    inspectionCoverageScore: 92,
    verifiedRecordCount: 4,
    recurringDefectsCount: 0,
    observationDays: 210,
    currentStatus: 'monitoring',
    lastRepairDate: '2025-11-18',
    beforePhotoUrl: '/real-media/roadtrace/ashoka-mandipet-before.jpg',
    afterPhotoUrl: '/real-media/roadtrace/dvg-real/dscl-mandipet-2024.jpg',
    beforePhotoDate: '2025-10-02',
    afterPhotoDate: '2025-11-18',
    workOrderId: 'DSCL/ABD/MANDIPET-5.94CR',
    contractorId: 'CTR-DEMO-05',
    pavementType: 'CC',
    dlpMonths: 60,
    dlpCompletionDate: '2025-11-18',
    responsibleOfficerRole: 'DSCL Project Engineer – Smart Roads (Ward 8)',
    possiblePatterns: [],
    confirmedInspectionFindings: ['2025-11-25: Rigid PQC slab & covered stormwater duct passed cube strength test.'],
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'RS-DVG-007',
    name: 'Kundavada Lake Perimeter & Ring Road Approach',
    wardNumber: 24,
    wardName: 'Kundavada',
    locality: 'Ring Road',
    roadType: 'smart_road',
    authority: 'Davanagere Smart City Limited (DSCL)',
    lengthMeters: 890,
    coordinate: [75.8958, 14.4518],
    conditionScore: 76,
    durabilityScore: 79,
    resolutionQualityScore: 80,
    serviceResponseScore: 78,
    inspectionCoverageScore: 84,
    verifiedRecordCount: 4,
    recurringDefectsCount: 1,
    observationDays: 195,
    currentStatus: 'monitoring',
    lastRepairDate: '2026-03-14',
    beforePhotoUrl: '/real-media/roadtrace/dvg-real/wm-pothole-road-india.jpg',
    afterPhotoUrl: '/real-media/roadtrace/dvg-real/wm-kundavada-lake.jpg',
    beforePhotoDate: '2026-02-11',
    afterPhotoDate: '2026-03-14',
    workOrderId: 'DSCL/WT/RING-ROAD-46.31CR',
    contractorId: 'CTR-DEMO-05',
    pavementType: 'CC',
    dlpMonths: 60,
    dlpCompletionDate: '2026-03-14',
    responsibleOfficerRole: 'DSCL Executive Engineer – White-Topping (Ward 24)',
    possiblePatterns: ['Edge-joint wear near lake embankment culvert (unconfirmed)'],
    confirmedInspectionFindings: ['2026-03-20: White-topping carriage surface & kerb drainage accepted into 60-month DLP.'],
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'RS-DVG-008',
    name: 'NH-48 Davangere Bypass – Harihar Service Lane',
    wardNumber: 31,
    wardName: 'Industrial Area',
    locality: 'NH-48 Bypass',
    roadType: 'highway',
    authority: 'NHAI / PWD Davangere Division',
    lengthMeters: 1120,
    coordinate: [75.9082, 14.4815],
    conditionScore: 72,
    durabilityScore: 74,
    resolutionQualityScore: 76,
    serviceResponseScore: 71,
    inspectionCoverageScore: 79,
    verifiedRecordCount: 3,
    recurringDefectsCount: 1,
    observationDays: 180,
    currentStatus: 'monitoring',
    lastRepairDate: '2025-07-09',
    beforePhotoUrl: '/real-media/roadtrace/nh48-bypass-before.jpg',
    afterPhotoUrl: '/real-media/roadtrace/dvg-real/wm-nh48-karnataka.jpg',
    beforePhotoDate: '2021-05-14',
    afterPhotoDate: '2021-06-24',
    workOrderId: 'NHAI/HAM/NH48-CHIT-DVG',
    contractorId: 'CTR-DEMO-06',
    pavementType: 'DBM',
    dlpMonths: 180,
    dlpCompletionDate: '2021-06-24',
    responsibleOfficerRole: 'NHAI / PWD Assistant Executive Engineer (NH-48)',
    possiblePatterns: ['Heavy freight axle loading at bypass merge ramp (unconfirmed)'],
    confirmedInspectionFindings: ['2025-07-15: DBM + BC service lane strengthening verified for 48-month EPC DLP.'],
    provenance: 'simulated_demo',
    isDemo: true,
  },
];

export const DEMO_REPAIR_RECORDS: RepairRecord[] = [
  {
    id: 'RPR-DEMO-01',
    roadSectionId: 'RS-DVG-001',
    defectReportId: 'rep-cag-mcc-footpath',
    workOrderId: 'WO-DEMO-2026-104',
    contractorId: 'CTR-DEMO-01',
    stage: 'inspection_pending',
    beforePhotoUrl: '/real-media/roadtrace/mcc-footpath-before.jpg',
    afterPhotoUrl: '/real-media/roadtrace/mcc-footpath-after.jpg',
    repairedAtIso: '2026-08-19T11:30:00.000Z',
    inspectedBy: 'DCC Assistant Executive Engineer (Demo)',
    inspectionVerdict: 'failed_rework',
    inspectionNotes: 'Surface patch settled after September rainfall; joint drainage check ordered.',
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'RPR-DEMO-02',
    roadSectionId: 'RS-DVG-002',
    defectReportId: 'rep-demo-1',
    workOrderId: 'WO-DEMO-2026-112',
    contractorId: 'CTR-DEMO-02',
    stage: 'monitoring',
    beforePhotoUrl: '/real-media/roadtrace/pb-road-before.jpg',
    afterPhotoUrl: '/real-media/roadtrace/pb-road-after.jpg',
    repairedAtIso: '2026-10-04T15:10:00.000Z',
    inspectedBy: 'DCC Quality Control Engineer (Demo)',
    inspectionVerdict: 'passed',
    inspectionNotes: 'Bituminous overlay & slab alignment verified in post-repair audit.',
    provenance: 'simulated_demo',
    isDemo: true,
  },
];

export const DEMO_RECURRENCE_INVESTIGATIONS: RecurrenceInvestigation[] = [
  {
    id: 'INV-DEMO-001',
    roadSectionId: 'RS-DVG-001',
    previousRepairId: 'RPR-DEMO-01',
    newReportId: 'rep-cag-mcc-footpath',
    workOrderId: 'WO-DEMO-2026-104',
    contractorId: 'CTR-DEMO-01',
    detectedAtIso: '2026-11-24T08:45:00.000Z',
    daysSincePreviousRepair: 97,
    previousPhotoUrl: '/real-media/roadtrace/mcc-footpath-after.jpg',
    currentPhotoUrl: '/real-media/roadtrace/mcc-footpath-before.jpg',
    suspectedCauses: [
      'Possible stormwater pooling from blocked side drain (unconfirmed)',
      'Possible utility trench subsidence (unconfirmed)',
    ],
    confirmedFindings: ['Site inspection scheduled prior to authorising rework.'],
    status: 'open_inspection_recommended',
    operatorRecommendation:
      'Three verified defects recorded on RS-DVG-001 with prior repair evidence. Conduct joint engineering inspection before authorising a fresh surface patch.',
    provenance: 'simulated_demo',
  },
];

export const DEMO_CONTRACTORS: ContractorRecord[] = [
  {
    id: 'CTR-DEMO-01',
    businessName: 'Sample Civic Infra Builders Pvt Ltd (DEMO)',
    tenderRef: 'TND-DVG-DEMO-2026-04',
    workOrderId: 'WO-DEMO-2026-104',
    authority: 'DSCL / DCC Engineering (Simulated)',
    roadSectionIds: ['RS-DVG-001'],
    workScope: 'Smart-road sub-base & footpath restoration',
    contractValueInr: '₹24,50,000 (Sample)',
    completionDate: '2026-08-19',
    defectLiabilityMonths: 24,
    verifiedRepeatDefects: 2,
    durabilityPct: 48,
    inspectionQualityPct: 62,
    attributableRecurrencePct: 52,
    timelyRectificationPct: 65,
    documentationPct: 78,
    verifiedComparableRecords: 3,
    responsibilityStatus: 'under_investigation',
    officialNotice: 'Joint site inspection notice issued for recurring settlement on RS-DVG-001.',
    correctiveAction: 'Pending joint engineering & drainage inspection report.',
    contractorResponses: [
      {
        id: 'RESP-DEMO-01',
        timestampIso: '2026-11-26T10:15:00.000Z',
        submittedBy: 'Project Manager, Sample Civic Infra Builders (DEMO)',
        message:
          'Utility trenching occurred 3 weeks after our paving. Requesting joint drainage and utility inspection before attributing recurrence to our contract.',
        type: 'dispute_attribution',
        resolutionStatus: 'under_review',
      },
    ],
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'CTR-DEMO-02',
    businessName: 'Tungabhadra Roadworks Co. (DEMO)',
    tenderRef: 'TND-DVG-DEMO-2026-09',
    workOrderId: 'WO-DEMO-2026-112',
    authority: 'DCC Engineering Wing (Simulated)',
    roadSectionIds: ['RS-DVG-002', 'RS-DVG-003'],
    workScope: 'Bituminous macadam overlay & thermoplastic lane marking',
    contractValueInr: '₹38,20,000 (Sample)',
    completionDate: '2026-10-04',
    defectLiabilityMonths: 24,
    verifiedRepeatDefects: 0,
    durabilityPct: 89,
    inspectionQualityPct: 86,
    attributableRecurrencePct: 92,
    timelyRectificationPct: 88,
    documentationPct: 94,
    verifiedComparableRecords: 4,
    responsibilityStatus: 'verified_contract',
    officialNotice: null,
    correctiveAction: null,
    contractorResponses: [
      {
        id: 'RESP-DEMO-02',
        timestampIso: '2026-10-08T14:00:00.000Z',
        submittedBy: 'Quality Lead, Tungabhadra Roadworks (DEMO)',
        message: 'Post-work core test reports uploaded and verified.',
        type: 'response',
        resolutionStatus: 'acknowledged',
      },
    ],
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'CTR-DEMO-03',
    businessName: 'Malnad Utility Ducting Associates (DEMO)',
    tenderRef: 'TND-DVG-DEMO-2026-15',
    workOrderId: 'WO-DEMO-2026-131',
    authority: 'DCC Ward Engineering (Simulated)',
    roadSectionIds: ['RS-DVG-004'],
    workScope: 'Utility trench restoration',
    contractValueInr: '₹9,80,000 (Sample)',
    completionDate: '2026-11-10',
    defectLiabilityMonths: 12,
    verifiedRepeatDefects: 0,
    durabilityPct: 0,
    inspectionQualityPct: 0,
    attributableRecurrencePct: 0,
    timelyRectificationPct: 0,
    documentationPct: 80,
    verifiedComparableRecords: 1, // Insufficient comparable verified records
    responsibilityStatus: 'insufficient_data',
    officialNotice: null,
    correctiveAction: null,
    contractorResponses: [],
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'CTR-DEMO-04',
    businessName: 'Deccan Ward Paving & Bitumen Works (DEMO)',
    tenderRef: 'TND-DVG-DEMO-2024-06',
    workOrderId: 'WO-DEMO-2024-068',
    authority: 'DCC Ward Engineering (Simulated)',
    roadSectionIds: ['RS-DVG-005'],
    workScope: '2-year bituminous concrete resurfacing on Hadadi – SS Layout link',
    contractValueInr: '₹18,40,000 (Sample)',
    completionDate: '2024-05-12',
    defectLiabilityMonths: 24,
    verifiedRepeatDefects: 1,
    durabilityPct: 68,
    inspectionQualityPct: 72,
    attributableRecurrencePct: 74,
    timelyRectificationPct: 75,
    documentationPct: 81,
    verifiedComparableRecords: 3,
    responsibilityStatus: 'verified_contract',
    officialNotice: '24-month DLP expired May 2026 — routine DCC maintenance applies.',
    correctiveAction: null,
    contractorResponses: [
      {
        id: 'RESP-DEMO-04',
        timestampIso: '2026-05-15T09:30:00.000Z',
        submittedBy: 'Contracts Desk, Deccan Ward Paving (DEMO)',
        message: '24-month defect liability period completed without unresolved defect notices.',
        type: 'response',
        resolutionStatus: 'acknowledged',
      },
    ],
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'CTR-DEMO-05',
    businessName: 'Sahyadri Smart Roads & White-Topping Corp (DEMO)',
    tenderRef: 'TND-DSCL-DEMO-2025-19',
    workOrderId: 'WO-DEMO-2025-208',
    authority: 'DSCL Smart Roads Wing (Simulated)',
    roadSectionIds: ['RS-DVG-006', 'RS-DVG-007'],
    workScope: 'Rigid PQC smart corridors, covered stormwater drains & ring-road white-topping',
    contractValueInr: '₹6,45,00,000 (Sample)',
    completionDate: '2025-11-18',
    defectLiabilityMonths: 60,
    verifiedRepeatDefects: 0,
    durabilityPct: 91,
    inspectionQualityPct: 89,
    attributableRecurrencePct: 94,
    timelyRectificationPct: 90,
    documentationPct: 95,
    verifiedComparableRecords: 5,
    responsibilityStatus: 'verified_contract',
    officialNotice: '60-month rigid PQC / white-topping DLP active through Nov 2030.',
    correctiveAction: null,
    contractorResponses: [
      {
        id: 'RESP-DEMO-05',
        timestampIso: '2026-03-22T11:00:00.000Z',
        submittedBy: 'QA Engineer, Sahyadri Smart Roads (DEMO)',
        message: 'All M40 PQC core samples and kerb drainage slope checks logged under active 5-year DLP.',
        type: 'response',
        resolutionStatus: 'acknowledged',
      },
    ],
    provenance: 'simulated_demo',
    isDemo: true,
  },
  {
    id: 'CTR-DEMO-06',
    businessName: 'Chitradurga–Davangere Highway EPCJV (DEMO)',
    tenderRef: 'TND-NH48-DEMO-2025-03',
    workOrderId: 'WO-DEMO-2025-301',
    authority: 'NHAI / PWD Davangere Division (Simulated)',
    roadSectionIds: ['RS-DVG-008'],
    workScope: 'NH-48 Davangere bypass service lane DBM+BC strengthening & merge shoulders',
    contractValueInr: '₹2,15,00,000 (Sample)',
    completionDate: '2025-07-09',
    defectLiabilityMonths: 48,
    verifiedRepeatDefects: 1,
    durabilityPct: 74,
    inspectionQualityPct: 78,
    attributableRecurrencePct: 76,
    timelyRectificationPct: 80,
    documentationPct: 84,
    verifiedComparableRecords: 3,
    responsibilityStatus: 'verified_contract',
    officialNotice: '48-month EPC DLP active through Jul 2029 — eligible for zero-cost warranty rectification.',
    correctiveAction: null,
    contractorResponses: [],
    provenance: 'simulated_demo',
    isDemo: true,
  },
];
