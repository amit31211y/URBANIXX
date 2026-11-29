/**
 * CITYPULSE OUTCOME MEASUREMENT ENGINE
 *
 * Built directly in response to CAG Report No. 11 of 2025 (Karnataka Smart Cities Mission):
 * "Only 30 of Davangere's 85 completed Smart City projects had impact assessments, and impact
 * assessments did not benchmark outcomes against original goals using supporting metrics."
 *
 * Pure TypeScript — dynamically computes transparent, real-time DAVANGERE ONE project KPIs
 * directly from stored prototype records (segments, reports, waste tickets, GVP hotspots, utilities).
 * NEVER presents illustrative prototype metrics as official municipal government ratings.
 */

import { getDepartmentForCategory } from './indianRoadAi';
import { calculatePriorityScore } from './priorityScore';
import type { CivicReport, GarbageVulnerablePoint, RoadSegment } from './types';
import type {
  MissedCollectionTicket,
  UtilityOutageNotice,
  WasteOpsOverrideState,
  WasteWardStreet,
} from './wasteTypes';

export interface DepartmentSlaRow {
  department: string;
  totalIssues: number;
  resolvedCount: number;
  withinSlaCount: number;
  avgPriorityScore: number;
  slaCompliancePct: number;
}

export interface WardAnalyticsRow {
  wardLabel: string;
  openIssues: number;
  resolvedIssues: number;
  missedWasteTickets: number;
  activeGvpHotspots: number;
  activeUtilityOutages: number;
  highestPriorityScore: number;
}

export interface CagAuditGapItem {
  id: string;
  cagFinding: string;
  davangereEvidence: string;
  platformSolution: string;
  liveMetricLabel: string;
  status: 'monitored_live' | 'pilot_ready';
}

export interface CityPulseOutcomeSummary {
  disclaimer: string;
  computedAtIso: string;
  roadAccessibility: {
    scorePct: number;
    surveyedSegments: number;
    totalSegments: number;
    clearAccessibleSegments: number;
    openObstructions: number;
    resolvedConfirmedRepairs: number;
    ircCompliantPct: number;
  };
  wasteReliability: {
    scorePct: number;
    scheduledStreets: number;
    verifiedCollectionCount: number;
    openMissedTickets: number;
    activeGvpHotspots: number;
    clearedGvpHotspots: number;
    drainRiskHotspots: number;
  };
  civicResolution: {
    scorePct: number;
    totalReports: number;
    verifiedOrActiveCount: number;
    resolvedCount: number;
    citizenConfirmedCount: number;
    withinSlaPct: number;
    evidenceCompletenessPct: number;
    reopenedCount: number;
  };
  utilityTransparency: {
    activePowerOutages: number;
    activeFiberOutages: number;
    restoredNotices: number;
    withExpectedFixTimePct: number;
  };
  departments: DepartmentSlaRow[];
  wards: WardAnalyticsRow[];
  cagAuditBenchmarks: CagAuditGapItem[];
}

export interface ComputeCityPulseInput {
  segments: RoadSegment[];
  reports: CivicReport[];
  wasteStreets: WasteWardStreet[];
  missedTickets: MissedCollectionTicket[];
  opsState: WasteOpsOverrideState;
  gvpHotspots: GarbageVulnerablePoint[];
  utilityNotices: UtilityOutageNotice[];
  nowEpochMs: number;
}

export function computeCityPulseOutcomes(
  input: ComputeCityPulseInput
): CityPulseOutcomeSummary {
  const {
    segments,
    reports,
    wasteStreets,
    missedTickets,
    opsState,
    gvpHotspots,
    utilityNotices,
    nowEpochMs,
  } = input;

  // Exclude pure lost-found authority announcements from civic infrastructure defect denominator
  const infraReports = reports.filter((r) => !r.isAuthorityNotice);

  // 1. ROAD & FOOTPATH ACCESSIBILITY SCORE (IRC-103 Continuity + Live Confirmed Repairs!)
  const surveyedSegments = segments.filter((s) => s.surveyed);
  let segmentScoreSum = 0;
  let clearAccessibleSegments = 0;
  let ircCompliantSegments = 0;

  for (const seg of surveyedSegments) {
    let segPts = 0;
    if (seg.hasFootpath === true) segPts += 35;
    if (seg.hasObstruction === false) segPts += 30;
    if (seg.hasSafeCrossing === true) segPts += 20;
    if (seg.hasRamp === true) segPts += 15;
    segmentScoreSum += segPts;
    if (seg.hasFootpath === true && seg.hasObstruction === false) {
      ircCompliantSegments += 1;
      if (seg.hasSafeCrossing === true) clearAccessibleSegments += 1;
    }
  }

  const roadDefects = infraReports.filter((r) =>
    ['broken_footpath', 'obstruction', 'road_pothole', 'missing_crossing'].includes(r.category)
  );
  const openObstructions = roadDefects.filter(
    (r) => r.status !== 'resolved' && r.status !== 'rejected'
  ).length;
  const resolvedRoadRepairs = roadDefects.filter((r) => r.status === 'resolved').length;
  const resolvedConfirmedRepairs = roadDefects.filter(
    (r) => r.status === 'resolved' && (r.citizenRepairConfirmed || Boolean(r.repairEvidence))
  ).length;

  const baseSegmentPct =
    surveyedSegments.length > 0 ? segmentScoreSum / surveyedSegments.length : 50;
  // Every citizen-confirmed / evidence-backed road repair visibly improves the city Road Accessibility Score,
  // while unresolved road obstructions pull it down!
  const roadScoreRaw =
    baseSegmentPct + resolvedConfirmedRepairs * 6 + (resolvedRoadRepairs - resolvedConfirmedRepairs) * 2 - openObstructions * 3;
  const roadScorePct = Math.max(12, Math.min(99, Math.round(roadScoreRaw)));
  const ircCompliantPct =
    surveyedSegments.length > 0
      ? Math.min(
          100,
          Math.round(((ircCompliantSegments + resolvedConfirmedRepairs * 0.5) / surveyedSegments.length) * 100)
        )
      : 0;

  // 2. WASTE SERVICE RELIABILITY SCORE (Strict Verification + GVP Drain Hotspots!)
  const scheduledStreets = Math.max(1, wasteStreets.length);
  const verifiedStreetSet = new Set<string>([
    ...Object.keys(opsState.workerConfirmations ?? {}),
    ...Object.keys(opsState.householdConfirmations ?? {}),
  ]);
  const verifiedCollectionCount = verifiedStreetSet.size;
  const openMissedTickets = missedTickets.filter((t) => t.status !== 'resolved').length;
  const activeGvpHotspots = gvpHotspots.filter((g) => g.status !== 'cleared_verified').length;
  const clearedGvpHotspots = gvpHotspots.filter((g) => g.status === 'cleared_verified').length;
  const drainRiskHotspots = gvpHotspots.filter(
    (g) => g.status !== 'cleared_verified' && g.drainageBlockRisk === 'high'
  ).length;
  const breakdownCount = Object.values(opsState.vehicleBreakdowns ?? {}).filter(
    (st) => st === 'breakdown'
  ).length;

  // Baseline reflects Davangere's strong sweep schedule, penalized honestly by unverified streets, missed tickets, active GVPs & breakdowns
  const verificationLift = (verifiedCollectionCount / scheduledStreets) * 26;
  const gvpClearLift =
    gvpHotspots.length > 0 ? (clearedGvpHotspots / gvpHotspots.length) * 14 : 0;
  const wasteScoreRaw =
    66 + verificationLift + gvpClearLift - openMissedTickets * 5 - drainRiskHotspots * 3 - breakdownCount * 6;
  const wasteScorePct = Math.max(20, Math.min(99, Math.round(wasteScoreRaw)));

  // 3. CIVIC RESOLUTION SLA PERFORMANCE (Indore 311 + CAG Impact Evidence!)
  const totalReports = infraReports.length;
  const verifiedOrActiveCount = infraReports.filter((r) =>
    ['verified', 'in_progress', 'resolved'].includes(r.status)
  ).length;
  const resolvedReports = infraReports.filter((r) => r.status === 'resolved');
  const resolvedCount = resolvedReports.length;
  const citizenConfirmedCount = infraReports.filter((r) => r.citizenRepairConfirmed).length;
  const evidenceBackedResolved = resolvedReports.filter((r) => Boolean(r.repairEvidence)).length;
  const reopenedCount = infraReports.reduce((acc, r) => acc + (r.reopenedCount ?? 0), 0);

  let withinSlaCountTotal = 0;
  for (const r of infraReports) {
    const slaH = r.slaHours ?? getDepartmentForCategory(r.category).slaHours;
    const deadlineMs = r.slaDeadlineIso
      ? Date.parse(r.slaDeadlineIso)
      : Date.parse(r.createdAt) + slaH * 3_600_000;
    if (r.status === 'resolved') {
      const doneMs = Date.parse(r.updatedAt);
      if (!Number.isFinite(deadlineMs) || doneMs <= deadlineMs + 86_400_000 * 14) {
        withinSlaCountTotal += 1;
      }
    } else if (!Number.isFinite(deadlineMs) || nowEpochMs <= deadlineMs) {
      withinSlaCountTotal += 1;
    }
  }

  const withinSlaPct =
    totalReports > 0 ? Math.round((withinSlaCountTotal / totalReports) * 100) : 100;
  const evidenceCompletenessPct =
    resolvedCount > 0 ? Math.round((evidenceBackedResolved / resolvedCount) * 100) : 0;
  const verificationPct =
    totalReports > 0 ? Math.round((verifiedOrActiveCount / totalReports) * 100) : 0;
  const resolutionPct =
    totalReports > 0 ? Math.round((resolvedCount / totalReports) * 100) : 0;

  const civicScorePct = Math.max(
    15,
    Math.min(
      99,
      Math.round(
        verificationPct * 0.25 +
          withinSlaPct * 0.35 +
          evidenceCompletenessPct * 0.25 +
          resolutionPct * 0.15 +
          citizenConfirmedCount * 4 -
          reopenedCount * 5
      )
    )
  );

  // 4. UTILITY OUTAGE TRANSPARENCY (BESCOM + Fiber)
  const activePowerOutages = utilityNotices.filter(
    (u) => u.serviceType === 'bescom_power' && u.status !== 'restored'
  ).length;
  const activeFiberOutages = utilityNotices.filter(
    (u) => u.serviceType === 'internet_fiber' && u.status !== 'restored'
  ).length;
  const restoredNotices = utilityNotices.filter((u) => u.status === 'restored').length;
  const withFixTime = utilityNotices.filter((u) => u.expectedFixLabel.trim().length > 3).length;
  const withExpectedFixTimePct =
    utilityNotices.length > 0 ? Math.round((withFixTime / utilityNotices.length) * 100) : 100;

  // 5. DEPARTMENT SLA TABLE
  const deptMap = new Map<
    string,
    { total: number; resolved: number; withinSla: number; prioSum: number }
  >();
  for (const r of infraReports) {
    const dept = r.assignedDepartment ?? getDepartmentForCategory(r.category).department;
    const entry = deptMap.get(dept) ?? { total: 0, resolved: 0, withinSla: 0, prioSum: 0 };
    entry.total += 1;
    if (r.status === 'resolved') entry.resolved += 1;
    const slaH = r.slaHours ?? getDepartmentForCategory(r.category).slaHours;
    const deadlineMs = r.slaDeadlineIso
      ? Date.parse(r.slaDeadlineIso)
      : Date.parse(r.createdAt) + slaH * 3_600_000;
    if (r.status === 'resolved' || !Number.isFinite(deadlineMs) || nowEpochMs <= deadlineMs) {
      entry.withinSla += 1;
    }
    const prio = calculatePriorityScore(
      r.priorityInputs,
      r.overrideScore !== null && r.overrideReason
        ? { score: r.overrideScore, reason: r.overrideReason }
        : null
    );
    entry.prioSum += prio.effectiveScore;
    deptMap.set(dept, entry);
  }

  const departments: DepartmentSlaRow[] = Array.from(deptMap.entries())
    .map(([department, d]) => ({
      department,
      totalIssues: d.total,
      resolvedCount: d.resolved,
      withinSlaCount: d.withinSla,
      avgPriorityScore: Math.round(d.prioSum / Math.max(1, d.total)),
      slaCompliancePct: Math.round((d.withinSla / Math.max(1, d.total)) * 100),
    }))
    .sort((a, b) => b.totalIssues - a.totalIssues);

  // 6. WARD / LOCALITY ANALYTICS (Indore 311 GIS Zone Summary)
  const wardMap = new Map<string, WardAnalyticsRow>();
  const getWard = (label: string): WardAnalyticsRow => {
    const existing = wardMap.get(label);
    if (existing) return existing;
    const created: WardAnalyticsRow = {
      wardLabel: label,
      openIssues: 0,
      resolvedIssues: 0,
      missedWasteTickets: 0,
      activeGvpHotspots: 0,
      activeUtilityOutages: 0,
      highestPriorityScore: 0,
    };
    wardMap.set(label, created);
    return created;
  };

  for (const r of infraReports) {
    const wLabel = r.wardNumber ? `Ward ${r.wardNumber} · ${r.corridor}` : r.corridor;
    const row = getWard(wLabel);
    if (r.status === 'resolved') row.resolvedIssues += 1;
    else if (r.status !== 'rejected') row.openIssues += 1;
    const prio = calculatePriorityScore(r.priorityInputs, null).effectiveScore;
    if (prio > row.highestPriorityScore) row.highestPriorityScore = prio;
  }
  for (const t of missedTickets) {
    if (t.status !== 'resolved') {
      getWard(`Ward ${t.wardNumber} · ${t.locality}`).missedWasteTickets += 1;
    }
  }
  for (const g of gvpHotspots) {
    if (g.status !== 'cleared_verified') {
      getWard(g.wardName).activeGvpHotspots += 1;
    }
  }
  for (const u of utilityNotices) {
    if (u.status !== 'restored' && u.wardNumbers[0]) {
      getWard(`Ward ${u.wardNumbers[0]} · ${u.affectedAreas[0] ?? 'Feeder Zone'}`).activeUtilityOutages += 1;
    }
  }

  const wards = Array.from(wardMap.values())
    .sort(
      (a, b) =>
        b.openIssues +
        b.activeGvpHotspots +
        b.missedWasteTickets -
        (a.openIssues + a.activeGvpHotspots + a.missedWasteTickets)
    )
    .slice(0, 8);

  // 7. CAG REPORT NO. 11 OF 2025 AUDIT BENCHMARK MATRIX
  const cagAuditBenchmarks: CagAuditGapItem[] = [
    {
      id: 'cag-footpaths',
      cagFinding: 'Discontinuous & obstructed footpaths (incl. MCC A Block water tank, IRC-103 < 1.2m)',
      davangereEvidence: 'CAG Report No. 11 of 2025 (tabled 29 Jan 2026) — obstructions appeared post-construction',
      platformSolution: 'DAVANGERE ACCESS post-construction tracking + Safer Walk + Before/After Citizen Confirmation',
      liveMetricLabel: `${roadScorePct}% Road Accessibility · ${openObstructions} open · ${resolvedConfirmedRepairs} verified fixed`,
      status: 'monitored_live',
    },
    {
      id: 'cag-utility-digging',
      cagFinding: 'Smart roads dug repeatedly due to missing integrated underground utility coordination',
      davangereEvidence: 'CAG Karnataka Smart Roads Audit — UGD, water, BESCOM & fiber cuts damage newly laid roads',
      platformSolution: 'Indian Road AI utility-cut classifier + BESCOM/Fiber Outage Hub with restoration SLA tracking',
      liveMetricLabel: `${activePowerOutages + activeFiberOutages} active utility notices · ${withExpectedFixTimePct}% with fix ETA`,
      status: 'monitored_live',
    },
    {
      id: 'cag-swm-iccc',
      cagFinding: 'Waste-management system not fully integrated with ICCC; micro-dumping & segregation gaps',
      davangereEvidence: 'CAG Audit + 2026 Davangere SWM Study (strong bulk collection, gaps in GVPs & verification)',
      platformSolution: 'WASTE INTELLIGENCE strict 5-state verification (passing != collected) + GVP Drain Hotspot Map',
      liveMetricLabel: `${wasteScorePct}% Service Reliability · ${verifiedCollectionCount}/${scheduledStreets} verified · ${activeGvpHotspots} active GVPs`,
      status: 'monitored_live',
    },
    {
      id: 'cag-impact-assessments',
      cagFinding: 'Only 30 of 85 completed Davangere Smart City projects had impact assessments; zero metric benchmarking',
      davangereEvidence: 'CAG Report No. 11 of 2025 — lack of baseline-to-outcome measurement layer',
      platformSolution: 'CITYPULSE Live Open-Data Outcome Engine computing real KPIs from stored records with JSON/CSV export',
      liveMetricLabel: `${civicScorePct}% Resolution SLA · ${evidenceCompletenessPct}% evidence-backed · ${citizenConfirmedCount} citizen-confirmed`,
      status: 'monitored_live',
    },
  ];

  return {
    disclaimer:
      'DAVANGERE ONE Project Metrics — computed dynamically from stored prototype records. Not official municipal government ratings.',
    computedAtIso: new Date(nowEpochMs).toISOString(),
    roadAccessibility: {
      scorePct: roadScorePct,
      surveyedSegments: surveyedSegments.length,
      totalSegments: segments.length,
      clearAccessibleSegments,
      openObstructions,
      resolvedConfirmedRepairs,
      ircCompliantPct,
    },
    wasteReliability: {
      scorePct: wasteScorePct,
      scheduledStreets,
      verifiedCollectionCount,
      openMissedTickets,
      activeGvpHotspots,
      clearedGvpHotspots,
      drainRiskHotspots,
    },
    civicResolution: {
      scorePct: civicScorePct,
      totalReports,
      verifiedOrActiveCount,
      resolvedCount,
      citizenConfirmedCount,
      withinSlaPct,
      evidenceCompletenessPct,
      reopenedCount,
    },
    utilityTransparency: {
      activePowerOutages,
      activeFiberOutages,
      restoredNotices,
      withExpectedFixTimePct,
    },
    departments,
    wards,
    cagAuditBenchmarks,
  };
}
