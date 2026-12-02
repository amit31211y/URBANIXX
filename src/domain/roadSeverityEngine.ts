/**
 * IRC:82 Pothole Visual Severity Classification, Bounding-Box Geometry,
 * Karnataka PWD / DCC / DSCL Defect Liability Period (DLP) Warranty Engine,
 * Spatial Road-Section Lookup, Formal Complaint Dossier Formatter, and
 * Ward-Wise Road Health Analytics Aggregator for URBANIX • ROADTRACE.
 *
 * Standards referenced:
 * - IRC:82 (Indian Roads Congress: Code of Practice for Maintenance of Bituminous Road Surfaces)
 *   • Small:  ~25 mm depth, ~200 mm diameter
 *   • Medium: 25–50 mm depth, ~500 mm diameter
 *   • Large:  > 50 mm depth, > 500 mm diameter
 * - Karnataka PWD / ULB (DCC / DSCL) Defect Liability Period (DLP):
 *   • Bituminous resurfacing/overlay (BC): 24 months (2 years)
 *   • Major new bituminous construction (DBM/BM+BC): 36–60 months (3–5 years)
 *   • Cement Concrete (CC) rigid roads: 60–120 months (5–10 years)
 *
 * Honesty note: Monocular smartphone photo estimates are AI-assisted visual triage
 * pending physical field measurement by an authorised municipal engineer.
 */

import { haversineMeters } from './busProvider';
import {
  computeRoadReliabilityIndex,
  type ContractorRecord,
  type RoadSection,
} from './roadtraceEngine';
import type { CivicReport, LngLat } from './types';

export type IrcSeverityTier = 'small' | 'medium' | 'large';
export type PavementType = 'BC' | 'DBM' | 'CC';
export type DlpStatusKind = 'active' | 'expired' | 'unlinked';

export interface DefectBoundingBox {
  /** Left offset percentage (0–100) */
  xPct: number;
  /** Top offset percentage (0–100) */
  yPct: number;
  /** Width percentage (0–100) */
  wPct: number;
  /** Height percentage (0–100) */
  hPct: number;
  label: string;
  severity: IrcSeverityTier;
}

export interface IrcSeverityAssessment {
  tier: IrcSeverityTier;
  code: 'IRC:82-SMALL' | 'IRC:82-MEDIUM' | 'IRC:82-LARGE';
  depthGuidelineMm: string;
  diameterGuidelineMm: string;
  repairMethod: string;
  priorityWeight: number;
  advisoryNote: string;
}

export interface DlpWarrantyStatus {
  status: DlpStatusKind;
  pavementType: PavementType | null;
  pavementLabel: string;
  dlpMonths: number | null;
  completionDate: string | null;
  expiryDateIso: string | null;
  monthsRemaining: number;
  monthsElapsed: number;
  recommendation: string;
}

export interface NearestRoadLookup {
  section: RoadSection;
  distanceMeters: number;
  contractor: ContractorRecord | null;
  warranty: DlpWarrantyStatus;
}

export interface WardHealthRow {
  wardNumber: number;
  wardName: string;
  identified: number;
  repaired: number;
  open: number;
  recurring: number;
  underActiveWarranty: number;
  avgRri: number | null;
}

export interface WardAnalyticsSummary {
  totalIdentified: number;
  totalRepaired: number;
  totalOpen: number;
  totalRecurring: number;
  openUnderActiveWarranty: number;
  activeWarrantyRoads: number;
  expiredWarrantyRoads: number;
  unlinkedRoads: number;
  wards: WardHealthRow[];
}

export const OFFICIAL_DAVANGERE_CHANNELS = {
  dccHelplineWhatsapp: '8277234444',
  dccOfficePhone: '08192-252899',
  janaspandanaHelpline: '1902',
  portalLabel: 'Janaspandana (Karnataka iPGRS) / DCC Grievance Cell',
} as const;

export const PAVEMENT_TYPE_LABELS: Record<PavementType, string> = {
  BC: 'Bituminous Concrete Overlay (BC · 2-yr DLP)',
  DBM: 'Major Bituminous Road (DBM+BC · 3–5 yr DLP)',
  CC: 'Cement Concrete Rigid Road (CC · 5–10 yr DLP)',
};

/**
 * Classifies road distress into official IRC:82 severity tiers (`small`, `medium`, `large`)
 * from visual signals, AI seriousness score, or bounding-box coverage area.
 */
export function classifyIrc82Severity(params: {
  darkPocketRatio?: number;
  seriousnessScore?: number;
  boundingBoxAreaPct?: number;
  explicitTier?: IrcSeverityTier | null;
}): IrcSeverityAssessment {
  let tier: IrcSeverityTier = 'medium';

  if (params.explicitTier === 'small' || params.explicitTier === 'medium' || params.explicitTier === 'large') {
    tier = params.explicitTier;
  } else {
    const pocket = params.darkPocketRatio ?? 0.07;
    const score = params.seriousnessScore ?? 65;
    const boxArea = params.boundingBoxAreaPct ?? 14;

    if (score >= 80 || pocket >= 0.14 || boxArea >= 24) {
      tier = 'large';
    } else if (score <= 55 && pocket < 0.06 && boxArea < 10) {
      tier = 'small';
    } else {
      tier = 'medium';
    }
  }

  if (tier === 'small') {
    return {
      tier: 'small',
      code: 'IRC:82-SMALL',
      depthGuidelineMm: '~25 mm',
      diameterGuidelineMm: '~200 mm',
      repairMethod: 'Clean cavity thoroughly and fill with dense/open-graded bituminous premix or cold mix.',
      priorityWeight: 48,
      advisoryNote: 'AI-assisted IRC:82 visual triage pending field measurement by an authorised engineer.',
    };
  }

  if (tier === 'large') {
    return {
      tier: 'large',
      code: 'IRC:82-LARGE',
      depthGuidelineMm: '> 50 mm',
      diameterGuidelineMm: '> 500 mm',
      repairMethod:
        'Deep excavation into base/sub-base layers, moisture drainage check, stabilization, layered rebuild & heavy mechanical compaction.',
      priorityWeight: 90,
      advisoryNote: 'AI-assisted IRC:82 visual triage pending field measurement by an authorised engineer.',
    };
  }

  return {
    tier: 'medium',
    code: 'IRC:82-MEDIUM',
    depthGuidelineMm: '25 – 50 mm',
    diameterGuidelineMm: '~500 mm',
    repairMethod:
      'Cut and square damaged edges, apply bituminous tack coat, fill with hot/cold premix, and mechanically compact flush with road level.',
    priorityWeight: 70,
    advisoryNote: 'AI-assisted IRC:82 visual triage pending field measurement by an authorised engineer.',
  };
}

/**
 * Clamps and normalizes a visual bounding box (either from live Vision LLM or
 * local client-side dark-pocket pixel scan) into clean 0–100 SVG percentages.
 */
export function normalizeDefectBoundingBox(params: {
  rawBox?: { xPct: number; yPct: number; wPct: number; hPct: number } | null;
  severity: IrcSeverityTier;
  label?: string;
}): DefectBoundingBox {
  const defaultSizes: Record<IrcSeverityTier, { x: number; y: number; w: number; h: number }> = {
    small: { x: 38, y: 54, w: 24, h: 20 },
    medium: { x: 28, y: 46, w: 42, h: 30 },
    large: { x: 18, y: 38, w: 60, h: 40 },
  };
  const fallback = defaultSizes[params.severity];
  const src = params.rawBox;

  const wPct = Math.round(Math.min(76, Math.max(16, src ? src.wPct : fallback.w)));
  const hPct = Math.round(Math.min(62, Math.max(14, src ? src.hPct : fallback.h)));
  const xPct = Math.round(Math.min(96 - wPct, Math.max(4, src ? src.xPct : fallback.x)));
  const yPct = Math.round(Math.min(94 - hPct, Math.max(10, src ? src.yPct : fallback.y)));

  const tierTag = params.severity.toUpperCase();
  return {
    xPct,
    yPct,
    wPct,
    hPct,
    label: params.label ?? `Road Distress · ${tierTag} (IRC:82)`,
    severity: params.severity,
  };
}

/**
 * Computes Karnataka PWD / DCC / DSCL Defect Liability Period (DLP) warranty status
 * from contract completion date and DLP months.
 */
export function computeDlpWarrantyStatus(params: {
  completionDate: string | null | undefined;
  dlpMonths: number | null | undefined;
  pavementType?: PavementType | null;
  referenceDateMs?: number;
}): DlpWarrantyStatus {
  const pType = params.pavementType ?? null;
  const pavementLabel = pType ? PAVEMENT_TYPE_LABELS[pType] : 'Unverified Pavement Record';

  if (!params.completionDate || !params.dlpMonths || params.dlpMonths <= 0) {
    return {
      status: 'unlinked',
      pavementType: pType,
      pavementLabel,
      dlpMonths: null,
      completionDate: null,
      expiryDateIso: null,
      monthsRemaining: 0,
      monthsElapsed: 0,
      recommendation:
        'No verified KPPP work order or Defect Liability Period on file yet. Route to Ward Engineer for contract check and routine inspection.',
    };
  }

  const startDate = new Date(params.completionDate);
  if (Number.isNaN(startDate.getTime())) {
    return {
      status: 'unlinked',
      pavementType: pType,
      pavementLabel,
      dlpMonths: params.dlpMonths,
      completionDate: null,
      expiryDateIso: null,
      monthsRemaining: 0,
      monthsElapsed: 0,
      recommendation:
        'Completion date unavailable in linked record. Verify work-order completion certificate before assigning budget.',
    };
  }

  const expiryDate = new Date(startDate.getTime());
  expiryDate.setUTCMonth(expiryDate.getUTCMonth() + params.dlpMonths);

  const nowMs = params.referenceDateMs ?? Date.now();
  const msPerMonth = 30.4375 * 86_400_000;
  const elapsed = Math.max(0, Math.floor((nowMs - startDate.getTime()) / msPerMonth));
  const remainingRaw = (expiryDate.getTime() - nowMs) / msPerMonth;

  if (nowMs <= expiryDate.getTime()) {
    const monthsRemaining = Math.max(1, Math.ceil(remainingRaw));
    return {
      status: 'active',
      pavementType: pType,
      pavementLabel,
      dlpMonths: params.dlpMonths,
      completionDate: params.completionDate,
      expiryDateIso: expiryDate.toISOString().slice(0, 10),
      monthsRemaining,
      monthsElapsed: elapsed,
      recommendation: `Road is inside its ${params.dlpMonths}-month Defect Liability Period (${monthsRemaining} mo remaining). Recommend joint engineering inspection for contractor warranty rectification before approving fresh public spend.`,
    };
  }

  const monthsExpiredAgo = Math.max(1, Math.floor(-remainingRaw));
  return {
    status: 'expired',
    pavementType: pType,
    pavementLabel,
    dlpMonths: params.dlpMonths,
    completionDate: params.completionDate,
    expiryDateIso: expiryDate.toISOString().slice(0, 10),
    monthsRemaining: 0,
    monthsElapsed: elapsed,
    recommendation: `Contract DLP (${params.dlpMonths} mo) elapsed ~${monthsExpiredAgo} mo ago on ${expiryDate.toISOString().slice(0, 10)}. Eligible for routine DCC Ward Engineering maintenance budget.`,
  };
}

/**
 * Matches a dropped map pin or citizen GPS coordinate to the closest persistent
 * RoadSection and automatically resolves its linked KPPP contract & DLP warranty.
 */
export function findNearestRoadSection(
  coordinate: LngLat,
  sections: RoadSection[],
  contractors: ContractorRecord[],
  maxMeters = 2200,
  referenceDateMs?: number
): NearestRoadLookup | null {
  let bestSection: RoadSection | null = null;
  let bestDist = Infinity;

  for (const sec of sections) {
    const d = haversineMeters(coordinate, sec.coordinate);
    if (d < bestDist) {
      bestDist = d;
      bestSection = sec;
    }
  }

  if (!bestSection || bestDist > maxMeters) return null;

  const contractor = bestSection.contractorId
    ? contractors.find((c) => c.id === bestSection.contractorId) ?? null
    : null;

  const completionDate = bestSection.dlpCompletionDate ?? contractor?.completionDate ?? bestSection.lastRepairDate;
  const dlpMonths = bestSection.dlpMonths ?? contractor?.defectLiabilityMonths ?? null;

  const warranty = computeDlpWarrantyStatus({
    completionDate,
    dlpMonths,
    pavementType: bestSection.pavementType ?? null,
    referenceDateMs,
  });

  return {
    section: bestSection,
    distanceMeters: Math.round(bestDist),
    contractor,
    warranty,
  };
}

/**
 * Builds a clean, structured plain-text civic complaint dossier ready to paste
 * into Davangere City Corporation WhatsApp (8277234444) or Karnataka Janaspandana (1902).
 */
export function formatOfficialComplaintText(params: {
  complaintId: string;
  timestampIso: string;
  title: string;
  description: string;
  coordinate: LngLat;
  locationLabel: string;
  photoCount: number;
  irc: IrcSeverityAssessment;
  lookup: NearestRoadLookup | null;
}): string {
  const { complaintId, timestampIso, title, description, coordinate, locationLabel, photoCount, irc, lookup } =
    params;

  const warrantyLine = lookup
    ? lookup.warranty.status === 'active'
      ? `ACTIVE DLP WARRANTY (${lookup.warranty.monthsRemaining} months remaining · expires ${lookup.warranty.expiryDateIso})`
      : lookup.warranty.status === 'expired'
      ? `WARRANTY EXPIRED (${lookup.warranty.expiryDateIso}) — Routine Maintenance`
      : 'UNLINKED / NO VERIFIED CONTRACT RECORD ON FILE'
    : 'UNLINKED ROAD SECTION — Field GIS Lookup Required';

  const lines = [
    `URBANIX • ROADTRACE OFFICIAL DEFECT DOSSIER`,
    `==================================================`,
    `Reference ID     : ${complaintId}`,
    `Captured At      : ${timestampIso.replace('T', ' ').slice(0, 19)} UTC`,
    `Defect Title     : ${title}`,
    `Citizen Notes    : ${description}`,
    `Evidence Photos  : ${photoCount} verified street photo(s)`,
    `Exact GPS        : ${coordinate[1].toFixed(5)}°N, ${coordinate[0].toFixed(5)}°E`,
    `Map Link         : https://maps.google.com/?q=${coordinate[1].toFixed(5)},${coordinate[0].toFixed(5)}`,
    `Location / Ward  : ${locationLabel}${lookup ? ` (Ward ${lookup.section.wardNumber} · ${lookup.section.wardName})` : ''}`,
    `Road Section ID  : ${lookup ? `${lookup.section.id} (${lookup.distanceMeters}m match)` : 'Pending GIS Assignment'}`,
    ``,
    `--- IRC:82 VISUAL SEVERITY TRIAGE (AI-ASSISTED) ---`,
    `Severity Tier    : ${irc.tier.toUpperCase()} (${irc.code})`,
    `Ref Dimensions   : Depth ${irc.depthGuidelineMm} | Width ${irc.diameterGuidelineMm}`,
    `Prescribed Fix   : ${irc.repairMethod}`,
    ``,
    `--- CONTRACT & WARRANTY (DLP) CHECK [DEMO RECORD] ---`,
    `Warranty Status  : ${warrantyLine}`,
    `Pavement Type    : ${lookup?.warranty.pavementLabel ?? 'Pending Inspection'}`,
    `Authority / Role : ${lookup?.section.responsibleOfficerRole ?? 'DCC Assistant Executive Engineer (Ward)'}`,
    `Tender / WO Ref  : ${lookup?.contractor ? `${lookup.contractor.tenderRef} / ${lookup.contractor.workOrderId} (DEMO)` : lookup?.section.workOrderId ?? 'None linked'}`,
    `Contractor       : ${lookup?.contractor?.businessName ?? 'Not linked on file'}`,
    `Action Advised   : ${lookup?.warranty.recommendation ?? 'Schedule authorised site inspection.'}`,
    ``,
    `--- OFFICIAL ESCALATION CHANNELS (DAVANGERE) ---`,
    `DCC WhatsApp/Help: ${OFFICIAL_DAVANGERE_CHANNELS.dccHelplineWhatsapp} (Office: ${OFFICIAL_DAVANGERE_CHANNELS.dccOfficePhone})`,
    `Janaspandana     : ${OFFICIAL_DAVANGERE_CHANNELS.janaspandanaHelpline} (Karnataka iPGRS)`,
    `Note: Demo tender/contractor fields are clearly labelled DEMO pending live KPPP feed.`,
  ];

  return lines.join('\n');
}

/**
 * Aggregates ward-wise Road Health Analytics (Identified vs. Repaired vs. Open vs. Active DLP Warranty)
 * across Davangere RoadSections and live citizen reports.
 */
export function computeWardRoadAnalytics(
  sections: RoadSection[],
  reports: CivicReport[],
  contractors: ContractorRecord[],
  referenceDateMs?: number
): WardAnalyticsSummary {
  const wardMap = new Map<
    number,
    {
      wardNumber: number;
      wardName: string;
      identified: number;
      repaired: number;
      open: number;
      recurring: number;
      underActiveWarranty: number;
      rriScores: number[];
    }
  >();

  let activeWarrantyRoads = 0;
  let expiredWarrantyRoads = 0;
  let unlinkedRoads = 0;

  for (const sec of sections) {
    const contractor = sec.contractorId
      ? contractors.find((c) => c.id === sec.contractorId) ?? null
      : null;
    const warranty = computeDlpWarrantyStatus({
      completionDate: sec.dlpCompletionDate ?? contractor?.completionDate ?? sec.lastRepairDate,
      dlpMonths: sec.dlpMonths ?? contractor?.defectLiabilityMonths ?? null,
      pavementType: sec.pavementType ?? null,
      referenceDateMs,
    });

    if (warranty.status === 'active') activeWarrantyRoads += 1;
    else if (warranty.status === 'expired') expiredWarrantyRoads += 1;
    else unlinkedRoads += 1;

    const existing = wardMap.get(sec.wardNumber) ?? {
      wardNumber: sec.wardNumber,
      wardName: sec.wardName,
      identified: 0,
      repaired: 0,
      open: 0,
      recurring: 0,
      underActiveWarranty: 0,
      rriScores: [],
    };

    const isResolved = sec.currentStatus === 'verified_resolved' || sec.currentStatus === 'monitoring';
    const sectionIdentified = Math.max(1, sec.verifiedRecordCount);
    const sectionOpen = isResolved
      ? Math.max(0, sec.recurringDefectsCount)
      : Math.max(1, sec.recurringDefectsCount + 1);
    const sectionRepaired = Math.max(0, sectionIdentified - sectionOpen);

    existing.identified += sectionIdentified;
    existing.repaired += sectionRepaired;
    existing.open += sectionOpen;
    existing.recurring += sec.recurringDefectsCount;
    if (warranty.status === 'active' && sectionOpen > 0) {
      existing.underActiveWarranty += sectionOpen;
    }

    const rri = computeRoadReliabilityIndex(sec);
    if (rri.score !== null) existing.rriScores.push(rri.score);

    wardMap.set(sec.wardNumber, existing);
  }

  // Fold live citizen reports into their nearest ward so charts react immediately on submission
  for (const rep of reports) {
    const match = findNearestRoadSection(rep.coordinate, sections, contractors, 4000, referenceDateMs);
    if (!match) continue;
    const row = wardMap.get(match.section.wardNumber);
    if (!row) continue;

    row.identified += 1;
    if (rep.status === 'resolved') {
      row.repaired += 1;
    } else {
      row.open += 1;
      if (match.warranty.status === 'active') {
        row.underActiveWarranty += 1;
      }
    }
  }

  const wards: WardHealthRow[] = Array.from(wardMap.values())
    .map((w) => ({
      wardNumber: w.wardNumber,
      wardName: w.wardName,
      identified: w.identified,
      repaired: w.repaired,
      open: w.open,
      recurring: w.recurring,
      underActiveWarranty: w.underActiveWarranty,
      avgRri:
        w.rriScores.length > 0
          ? Math.round((w.rriScores.reduce((a, b) => a + b, 0) / w.rriScores.length) * 10) / 10
          : null,
    }))
    .sort((a, b) => b.open - a.open || b.identified - a.identified);

  const totalIdentified = wards.reduce((sum, w) => sum + w.identified, 0);
  const totalRepaired = wards.reduce((sum, w) => sum + w.repaired, 0);
  const totalOpen = wards.reduce((sum, w) => sum + w.open, 0);
  const totalRecurring = wards.reduce((sum, w) => sum + w.recurring, 0);
  const openUnderActiveWarranty = wards.reduce((sum, w) => sum + w.underActiveWarranty, 0);

  return {
    totalIdentified,
    totalRepaired,
    totalOpen,
    totalRecurring,
    openUnderActiveWarranty,
    activeWarrantyRoads,
    expiredWarrantyRoads,
    unlinkedRoads,
    wards,
  };
}
