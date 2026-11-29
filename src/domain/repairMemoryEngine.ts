/**
 * DAVANGERE ONE — Repair Memory Spatial-Temporal Infrastructure Intelligence Engine.
 *
 * Pure deterministic, zero-fabrication domain module:
 * - Clusters historical civic incidents and recorded repairs within a geodesic radius (default 160m).
 * - Computes repeat failure counts, mean days between repairs, and premature failure intervals.
 * - Produces a 100% explainable rule-based recurrence risk score (0..100) with itemized factors
 *   and preventive engineering recommendations.
 * - Explicitly tags every record as `simulated_demo` or `local_recorded` (never claims live municipal DB).
 */

import { geodesicDistanceMeters } from './geoProjection';
import type { CivicReport, IssueCategory, LngLat } from './types';

export type RepairType =
  | 'temporary_patch'
  | 'slab_rehabilitation'
  | 'drain_desilt'
  | 'full_irc_rebuild';

export type RecurrencePattern =
  | 'chronic_structural'
  | 'repeated_patch_failure'
  | 'seasonal_monsoon'
  | 'isolated_first_report';

export type RiskLevel = 'low' | 'moderate' | 'high' | 'critical';

export interface RepairMemoryRecord {
  id: string;
  locationLabel: string;
  corridor: string;
  coordinate: LngLat;
  category: IssueCategory;
  department: string;
  repairType: RepairType;
  costBandInr: string;
  repairedAtIso: string;
  engineerNote: string;
  linkedReportId?: string | null;
  dataSourceTier: 'simulated_demo' | 'local_recorded';
  isDemoRunnerArtifact?: boolean;
}

export interface RiskScoreFactor {
  rule: string;
  points: number;
  detail: string;
}

export interface MatchedClusterReport {
  id: string;
  title: string;
  category: IssueCategory;
  status: string;
  createdAt: string;
  distanceMeters: number;
}

export interface RepairMemoryAnalysis {
  targetCoordinate: LngLat;
  category: IssueCategory;
  clusterRadiusMeters: number;
  nearbyReportsCount: number;
  sameCategoryReportsCount: number;
  previousRepairsCount: number;
  temporaryPatchCount: number;
  meanDaysBetweenRepairs: number | null;
  daysSinceLastRepair: number | null;
  recurrencePattern: RecurrencePattern;
  riskScore: number;
  riskLevel: RiskLevel;
  scoreFactors: RiskScoreFactor[];
  preventiveRecommendation: string;
  suggestedDepartment: string;
  suggestedSlaHours: number;
  matchedRepairs: RepairMemoryRecord[];
  matchedReports: MatchedClusterReport[];
}

export const MUNICIPAL_DEPARTMENTS = [
  'DCC Roads & Footpaths Wing',
  'DCC Stormwater & Drainage Wing',
  'Davangere Smart City Ltd (DSCL)',
  'BESCOM Electrical Division',
  'KUWSDB Water & UGD Wing',
  'Davangere Traffic Police / KSRTC',
] as const;

/**
 * Clearly disclosed SIMULATED historical repair archive anchored to verified Davangere corridors
 * so judges and planners can inspect spatial-temporal recurrence detection without fake live feeds.
 */
export const SEED_DEMO_REPAIR_HISTORY: RepairMemoryRecord[] = [
  {
    id: 'rm-seed-mcc-01',
    locationLabel: 'MCC A Block Water Tank Footpath',
    corridor: 'PB Road – MCC A Block Smart Corridor',
    coordinate: [75.91442, 14.45518],
    category: 'broken_footpath',
    department: 'DCC Roads & Footpaths Wing',
    repairType: 'temporary_patch',
    costBandInr: '₹38,000 – ₹48,000 (Demo Est.)',
    repairedAtIso: '2026-04-12T09:30:00.000Z',
    engineerNote:
      'SIMULATED DEMO RECORD: Cold-mix mortar infill placed over sunken interlock paver tiles without sub-base compaction.',
    linkedReportId: 'rep-cag-mcc-footpath',
    dataSourceTier: 'simulated_demo',
  },
  {
    id: 'rm-seed-mcc-02',
    locationLabel: 'MCC A Block Water Tank Footpath',
    corridor: 'PB Road – MCC A Block Smart Corridor',
    coordinate: [75.91438, 14.45524],
    category: 'broken_footpath',
    department: 'Davangere Smart City Ltd (DSCL)',
    repairType: 'temporary_patch',
    costBandInr: '₹42,000 – ₹55,000 (Demo Est.)',
    repairedAtIso: '2026-07-24T11:15:00.000Z',
    engineerNote:
      'SIMULATED DEMO RECORD: Re-laid 14 surface pavers following utility cable cut; underlying drain collar remained unsealed.',
    linkedReportId: 'rep-cag-mcc-footpath',
    dataSourceTier: 'simulated_demo',
  },
  {
    id: 'rm-seed-jayadeva-01',
    locationLabel: 'Jayadeva Circle Stormwater Grating',
    corridor: 'PB Road – Jayadeva Circle Arterial',
    coordinate: [75.92115, 14.46326],
    category: 'drainage_flooding',
    department: 'DCC Stormwater & Drainage Wing',
    repairType: 'drain_desilt',
    costBandInr: '₹24,000 – ₹32,000 (Demo Est.)',
    repairedAtIso: '2026-06-10T07:45:00.000Z',
    engineerNote:
      'SIMULATED DEMO RECORD: Manual pre-monsoon desilting of shoulder catch-pit; silt re-accumulated after heavy rain.',
    linkedReportId: null,
    dataSourceTier: 'simulated_demo',
  },
  {
    id: 'rm-seed-jayadeva-02',
    locationLabel: 'Jayadeva Circle East Drain Culvert',
    corridor: 'PB Road – Jayadeva Circle Arterial',
    coordinate: [75.92128, 14.46338],
    category: 'drainage_flooding',
    department: 'DCC Stormwater & Drainage Wing',
    repairType: 'drain_desilt',
    costBandInr: '₹29,000 – ₹38,000 (Demo Est.)',
    repairedAtIso: '2026-09-18T08:20:00.000Z',
    engineerNote:
      'SIMULATED DEMO RECORD: Emergency pump clearance & partial slab reseating after monsoon inundation.',
    linkedReportId: null,
    dataSourceTier: 'simulated_demo',
  },
  {
    id: 'rm-seed-shamanur-01',
    locationLabel: 'Shamanur Road – BIET Gate Trench',
    corridor: 'Shamanur Road College Corridor',
    coordinate: [75.90355, 14.44368],
    category: 'road_pothole',
    department: 'KUWSDB Water & UGD Wing',
    repairType: 'temporary_patch',
    costBandInr: '₹35,000 – ₹45,000 (Demo Est.)',
    repairedAtIso: '2026-08-05T10:00:00.000Z',
    engineerNote:
      'SIMULATED DEMO RECORD: Gravel backfill after UGD valve maintenance awaiting hot-mix bituminous restoration.',
    linkedReportId: null,
    dataSourceTier: 'simulated_demo',
  },
];

function departmentForCategory(category: IssueCategory): { department: string; slaHours: number } {
  switch (category) {
    case 'broken_footpath':
    case 'missing_crossing':
      return { department: 'DCC Roads & Footpaths Wing', slaHours: 24 };
    case 'drainage_flooding':
      return { department: 'DCC Stormwater & Drainage Wing', slaHours: 18 };
    case 'road_pothole':
      return { department: 'DCC Roads & Footpaths Wing', slaHours: 36 };
    case 'streetlight_out':
      return { department: 'BESCOM Electrical Division', slaHours: 24 };
    case 'bus_stop_damage':
      return { department: 'Davangere Smart City Ltd (DSCL)', slaHours: 48 };
    default:
      return { department: 'Davangere Smart City Ltd (DSCL)', slaHours: 48 };
  }
}

/**
 * Pure deterministic spatial-temporal recurrence analyzer for a given Davangere coordinate & issue type.
 */
export function analyzeRepairMemory(params: {
  targetCoordinate: LngLat;
  category: IssueCategory;
  reports: CivicReport[];
  repairHistory: RepairMemoryRecord[];
  radiusMeters?: number;
  nowEpochMs?: number;
}): RepairMemoryAnalysis {
  const radiusMeters = params.radiusMeters ?? 160;
  const nowMs = params.nowEpochMs ?? Date.now();

  const matchedReports: MatchedClusterReport[] = [];
  for (const rep of params.reports) {
    if (rep.isAuthorityNotice) continue;
    const dist = geodesicDistanceMeters(params.targetCoordinate, rep.coordinate);
    if (dist <= radiusMeters) {
      matchedReports.push({
        id: rep.id,
        title: rep.title,
        category: rep.category,
        status: rep.status,
        createdAt: rep.createdAt,
        distanceMeters: Math.round(dist),
      });
    }
  }
  matchedReports.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const sameCategoryReportsCount = matchedReports.filter(
    (r) => r.category === params.category
  ).length;
  const crossCategoryReportsCount = matchedReports.length - sameCategoryReportsCount;

  const matchedRepairs = params.repairHistory
    .filter((rec) => geodesicDistanceMeters(params.targetCoordinate, rec.coordinate) <= radiusMeters)
    .sort((a, b) => Date.parse(b.repairedAtIso) - Date.parse(a.repairedAtIso));

  const temporaryPatchCount = matchedRepairs.filter(
    (r) => r.repairType === 'temporary_patch'
  ).length;

  let meanDaysBetweenRepairs: number | null = null;
  if (matchedRepairs.length >= 2) {
    const timestamps = matchedRepairs
      .map((r) => Date.parse(r.repairedAtIso))
      .filter((t) => Number.isFinite(t))
      .sort((a, b) => a - b);
    if (timestamps.length >= 2) {
      let totalSpanDays = 0;
      for (let i = 1; i < timestamps.length; i += 1) {
        totalSpanDays += Math.max(1, (timestamps[i]! - timestamps[i - 1]!) / 86_400_000);
      }
      meanDaysBetweenRepairs = Math.round(totalSpanDays / (timestamps.length - 1));
    }
  }

  let daysSinceLastRepair: number | null = null;
  if (matchedRepairs.length > 0) {
    const latestMs = Date.parse(matchedRepairs[0]!.repairedAtIso);
    if (Number.isFinite(latestMs)) {
      daysSinceLastRepair = Math.max(0, Math.round((nowMs - latestMs) / 86_400_000));
    }
  }

  // Deterministic, itemized, explainable rule-based scoring (0..100)
  const scoreFactors: RiskScoreFactor[] = [];

  const extraSameCat = Math.max(0, sameCategoryReportsCount - 1);
  if (extraSameCat > 0) {
    const pts = Math.min(32, extraSameCat * 16);
    scoreFactors.push({
      rule: 'Spatial Repeat Incident Cluster',
      points: pts,
      detail: `${sameCategoryReportsCount} same-category reports within ${radiusMeters}m (${extraSameCat} repeat${extraSameCat > 1 ? 's' : ''}).`,
    });
  } else if (sameCategoryReportsCount === 1) {
    scoreFactors.push({
      rule: 'Active Verified Corridor Incident',
      points: 10,
      detail: `1 active ${params.category.replace(/_/g, ' ')} report logged at this parcel.`,
    });
  }

  if (crossCategoryReportsCount > 0) {
    const pts = Math.min(12, crossCategoryReportsCount * 6);
    scoreFactors.push({
      rule: 'Multi-Hazard Co-Location',
      points: pts,
      detail: `${crossCategoryReportsCount} adjacent civic defect(s) within ${radiusMeters}m indicate shared sub-surface stress.`,
    });
  }

  if (matchedRepairs.length > 0) {
    const pts = Math.min(30, matchedRepairs.length * 15);
    scoreFactors.push({
      rule: 'Prior Repair History at Parcel',
      points: pts,
      detail: `${matchedRepairs.length} prior maintenance intervention(s) recorded within ${radiusMeters}m.`,
    });
  }

  if (temporaryPatchCount >= 2) {
    scoreFactors.push({
      rule: 'Repeated Surface Patch Failure',
      points: 16,
      detail: `${temporaryPatchCount} temporary surface patches failed to hold; root structural cause remains unaddressed.`,
    });
  } else if (temporaryPatchCount === 1) {
    scoreFactors.push({
      rule: 'Prior Temporary Patch Detected',
      points: 8,
      detail: '1 temporary patch recorded previously; monitor for sub-base settlement.',
    });
  }

  if (meanDaysBetweenRepairs !== null && meanDaysBetweenRepairs <= 120) {
    scoreFactors.push({
      rule: 'Short Inter-Repair Failure Cycle',
      points: 14,
      detail: `Mean time between repairs is only ${meanDaysBetweenRepairs} days (threshold <= 120d).`,
    });
  } else if (meanDaysBetweenRepairs !== null && meanDaysBetweenRepairs <= 200) {
    scoreFactors.push({
      rule: 'Recurring Seasonal Failure Cycle',
      points: 8,
      detail: `Mean time between repairs is ${meanDaysBetweenRepairs} days (seasonal recurrence window).`,
    });
  }

  if (daysSinceLastRepair !== null && daysSinceLastRepair <= 150) {
    scoreFactors.push({
      rule: 'Premature Post-Repair Degradation',
      points: 8,
      detail: `Latest repair occurred ${daysSinceLastRepair} days ago — inside warranty / premature failure window.`,
    });
  }

  if (
    params.category === 'drainage_flooding' ||
    params.category === 'broken_footpath' ||
    params.category === 'road_pothole'
  ) {
    scoreFactors.push({
      rule: 'Pedestrian / Structural Safety Class',
      points: 6,
      detail: 'High-consequence road/footpath/drainage asset impacting commuter safety & monsoon resilience.',
    });
  }

  const rawScore = scoreFactors.reduce((sum, f) => sum + f.points, 0);
  const riskScore = Math.max(0, Math.min(100, rawScore));
  const riskLevel: RiskLevel =
    riskScore >= 75 ? 'critical' : riskScore >= 50 ? 'high' : riskScore >= 28 ? 'moderate' : 'low';

  let recurrencePattern: RecurrencePattern = 'isolated_first_report';
  if (temporaryPatchCount >= 2 || (matchedRepairs.length >= 2 && (meanDaysBetweenRepairs ?? 999) <= 130)) {
    recurrencePattern = 'repeated_patch_failure';
  } else if (params.category === 'drainage_flooding' && matchedRepairs.length >= 1) {
    recurrencePattern = 'seasonal_monsoon';
  } else if (matchedRepairs.length >= 2 || sameCategoryReportsCount >= 3) {
    recurrencePattern = 'chronic_structural';
  }

  const { department, slaHours } = departmentForCategory(params.category);

  let preventiveRecommendation =
    'Execute standard field inspection and record GPS-tagged before/after evidence upon completion.';
  if (recurrencePattern === 'repeated_patch_failure') {
    preventiveRecommendation =
      'STOP surface cold-mix patching. Commission full IRC-103 compacted sub-base reconstruction with sealed utility ducting & 24-month contractor defect liability.';
  } else if (recurrencePattern === 'seasonal_monsoon') {
    preventiveRecommendation =
      'Upgrade catch-pit with removable silt trap basket, re-grade shoulder slope, and schedule mandatory May pre-monsoon hydraulic flush.';
  } else if (recurrencePattern === 'chronic_structural') {
    preventiveRecommendation =
      'Joint DCC + KUWSDB sub-surface audit required to check leaking water/UGD line beneath pavement before re-surfacing.';
  }

  return {
    targetCoordinate: params.targetCoordinate,
    category: params.category,
    clusterRadiusMeters: radiusMeters,
    nearbyReportsCount: matchedReports.length,
    sameCategoryReportsCount,
    previousRepairsCount: matchedRepairs.length,
    temporaryPatchCount,
    meanDaysBetweenRepairs,
    daysSinceLastRepair,
    recurrencePattern,
    riskScore,
    riskLevel,
    scoreFactors,
    preventiveRecommendation,
    suggestedDepartment: department,
    suggestedSlaHours: riskLevel === 'critical' ? Math.min(slaHours, 24) : slaHours,
    matchedRepairs,
    matchedReports,
  };
}
