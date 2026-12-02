/**
 * Davangere Road Package Contractor Reference (Anonymised Demo Registry) &
 * Work-Order DLP Reference Helper.
 *
 * Ethics & Accuracy Policy:
 * - All contractor entries are anonymised (`Contractor A` through `Contractor I`) so no real
 *   company is publicly ranked, blamed, or attributed without verified per-work-order official records.
 * - Warranty / Defect Liability Period (DLP) terms apply strictly **as per each individual work order
 *   (DLP clause)** and must be verified against the signed Award of Contract (AOC) on Karnataka KPPP.
 */

import type { ContractorRecord, RoadSection } from './roadtraceEngine';

export interface PublicDavangereContractor {
  id: string;
  contractorName: string;
  shortName: string;
  /** Optional logo; omitted for anonymised contractor records */
  logoUrl?: string;
  /** Anonymised identifier crest (CA..CI) */
  monogram: string;
  /** Contracting authority emblem (DSCL / NHAI / Govt. of Karnataka) */
  authorityLogoUrl: string;
  registrationClass: string;
  headquarters?: string;
  authority: 'DSCL' | 'DCC' | 'PWD' | 'NHAI';
  corridorsWorked: string[];
  linkedRoadSectionIds: string[];
  workScope: string;
  disclosedValue: string;
  pavementSpec:
    | 'CC / White-Topping'
    | 'PQC Smart Road'
    | 'CC Ward Roads'
    | 'Bituminous / SH'
    | 'NH-48 HAM 6-Lane';
  standardDlpRule: string;
  typicalDlpMonths: number;
  securityDepositClause: string;
  kpppSearchQuery: string;
  publicSourceLabel: string;
  verifyPortalUrl: string;
  verificationNote: string;
  /** Admin-only official public contracting authority desk phone (never a personal number) */
  adminContactPhone: string;
  adminContactOfficeLabel: string;
  adminContactEmail?: string;
}

export const DSCL_OFFICIAL_OFFICE =
  'Office of Managing Director, Davanagere Smart City Limited (DSCL), Plot No. 77, Zilladalitha Bhavan Premises, Karur Industrial Area, Davangere – 577006 (Public Desk: 08192-222383)';

export function buildRtiPaperworkRequestText(pub: PublicDavangereContractor): string {
  return [
    `REQUEST FOR OFFICIAL ROAD CONTRACT & DLP WORK-ORDER VERIFICATION`,
    `Authority        : ${pub.authority} (${pub.authority === 'DSCL' ? DSCL_OFFICIAL_OFFICE : pub.authority === 'NHAI' ? 'NHAI Regional Office / NH-48 Helpline 1033' : 'Davangere City Corporation / PWD Engineering Division, P.B. Road, Davangere – 577002 (Public Desk: 08192-234444)'})`,
    `Package Ref      : ${pub.contractorName}`,
    `Corridor(s)      : ${pub.corridorsWorked.join(', ')}`,
    `Scope            : ${pub.workScope}`,
    `KPPP Search Term : ${pub.kpppSearchQuery}`,
    ``,
    `Paperwork Requested (under Karnataka Transparency in Public Procurements / RTI Sec. 6):`,
    `1. Certified Award of Contract (AOC) / Work Order number and execution date.`,
    `2. Official Project Completion Certificate date.`,
    `3. Applicable Defect Liability Period (DLP) clause as per the signed work order.`,
    `4. Current status of performance security / retention clause, if applicable.`,
  ].join('\n');
}

export interface ContractTenureProtection {
  status: 'under_contract_no_extra_spend' | 'tenure_ended_routine_budget' | 'unlinked_verify_kppp';
  isUnderActiveContract: boolean;
  startDateIso: string | null;
  expiryDateIso: string | null;
  dlpMonths: number | null;
  daysRemaining: number;
  monthsRemaining: number;
  elapsedPct: number;
  taxpayerProtectionHeadline: string;
  taxpayerProtectionDetail: string;
}

export const KPPP_PORTAL_URL = 'https://kppp.karnataka.gov.in';

/**
 * 9 Anonymised contractor slots (`Contractor A` through `Contractor I`) mapped to
 * Davangere pilot road packages. Real firm names are intentionally withheld until
 * linked directly to verified signed KPPP work orders.
 */
export const PUBLIC_DAVANGERE_CONTRACTORS: PublicDavangereContractor[] = [
  {
    id: 'PUB-DVG-UIPL',
    contractorName: 'Contractor A (DSCL Ring Road Package — Anonymised)',
    shortName: 'Contractor A',
    monogram: 'CA',
    authorityLogoUrl: '/real-media/logos/dscl-logo.png',
    registrationClass: 'Anonymised Demo Record · Verify AOC on KPPP',
    headquarters: 'Davangere Pilot Corridor',
    authority: 'DSCL',
    corridorsWorked: ['Davangere Ring Road', 'Kundavada Lake Perimeter & Ring Road Approach'],
    linkedRoadSectionIds: ['RS-DVG-007'],
    workScope: 'White-topping / rigid pavement package for Ring Road and approach roads (demo mapping)',
    disclosedValue: 'As per signed KPPP work order',
    pavementSpec: 'CC / White-Topping',
    standardDlpRule: 'As per each individual work order (verify DLP clause on KPPP)',
    typicalDlpMonths: 60,
    securityDepositClause: 'As per signed DSCL / KPPP work order terms',
    kpppSearchQuery: 'Davanagere Smart City White Topping Ring Road',
    publicSourceLabel: 'Anonymised Demo Mapping — Verify on KPPP',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Contractor name is anonymised until a signed Completion Certificate & DLP work order is attached.',
    adminContactPhone: '08192-222383',
    adminContactOfficeLabel: 'DSCL Public Engineering Desk (Verify Contractor on KPPP)',
  },
  {
    id: 'PUB-DVG-KVR',
    contractorName: 'Contractor B (DSCL ABD Smart Roads — Anonymised)',
    shortName: 'Contractor B',
    monogram: 'CB',
    authorityLogoUrl: '/real-media/logos/dscl-logo.png',
    registrationClass: 'Anonymised Demo Record · Verify AOC on KPPP',
    headquarters: 'Davangere ABD Zone',
    authority: 'DSCL',
    corridorsWorked: [
      'Mandipet & Ashoka Road Smart Corridor',
      'Chowkipet Smart Road',
      'MG Road Smart Corridor',
    ],
    linkedRoadSectionIds: ['RS-DVG-006'],
    workScope: 'Smart road PQC carriageway, covered stormwater drains & footpath packages (demo mapping)',
    disclosedValue: 'As per signed KPPP work order',
    pavementSpec: 'PQC Smart Road',
    standardDlpRule: 'As per each individual work order (verify DLP clause on KPPP)',
    typicalDlpMonths: 60,
    securityDepositClause: 'As per signed DSCL / KPPP work order terms',
    kpppSearchQuery: 'Davanagere Smart City Limited Smart Roads Mandipet Chowkipet',
    publicSourceLabel: 'Anonymised Demo Mapping — Verify on KPPP',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Contractor name is anonymised. Verify individual signed AOC & completion dates on KPPP.',
    adminContactPhone: '08192-222383',
    adminContactOfficeLabel: 'DSCL Public Engineering Desk (ABD Smart Roads)',
  },
  {
    id: 'PUB-DVG-PNC',
    contractorName: 'Contractor C (NH-48 South Bypass Package — Anonymised)',
    shortName: 'Contractor C',
    monogram: 'CC',
    authorityLogoUrl: '/real-media/logos/nhai-logo.png',
    registrationClass: 'Anonymised Demo Record · Verify Concession on NHAI',
    headquarters: 'NH-48 Corridor',
    authority: 'NHAI',
    corridorsWorked: ['NH-48 Chitradurga–Davangere Section', 'NH-48 Davangere Bypass'],
    linkedRoadSectionIds: ['RS-DVG-008'],
    workScope: 'National Highway 6-lane bypass & service-lane maintenance corridor (demo mapping)',
    disclosedValue: 'As per NHAI concession agreement',
    pavementSpec: 'NH-48 HAM 6-Lane',
    standardDlpRule: 'As per each individual work order / NHAI concession agreement',
    typicalDlpMonths: 180,
    securityDepositClause: 'As per NHAI O&M concession terms',
    kpppSearchQuery: 'NHAI Six Laning Chitradurga Davanagere NH-48',
    publicSourceLabel: 'Anonymised Demo Mapping — Verify via NHAI 1033',
    verifyPortalUrl: 'https://nhai.gov.in',
    verificationNote:
      'Contractor name is anonymised. Report national highway defects directly via NHAI Helpline 1033.',
    adminContactPhone: '1033',
    adminContactOfficeLabel: 'NHAI National Highway Public Helpline (1033)',
  },
  {
    id: 'PUB-DVG-IRCON',
    contractorName: 'Contractor D (NH-48 North Bypass Package — Anonymised)',
    shortName: 'Contractor D',
    monogram: 'CD',
    authorityLogoUrl: '/real-media/logos/nhai-logo.png',
    registrationClass: 'Anonymised Demo Record · Verify Concession on NHAI',
    headquarters: 'NH-48 Corridor',
    authority: 'NHAI',
    corridorsWorked: ['NH-48 Davanagere–Haveri Section'],
    linkedRoadSectionIds: ['RS-DVG-008'],
    workScope: 'National Highway bypass & merge-shoulder maintenance corridor (demo mapping)',
    disclosedValue: 'As per NHAI concession agreement',
    pavementSpec: 'NH-48 HAM 6-Lane',
    standardDlpRule: 'As per each individual work order / NHAI concession agreement',
    typicalDlpMonths: 180,
    securityDepositClause: 'As per NHAI O&M concession terms',
    kpppSearchQuery: 'NHAI Davanagere Haveri NH-48',
    publicSourceLabel: 'Anonymised Demo Mapping — Verify via NHAI 1033',
    verifyPortalUrl: 'https://nhai.gov.in',
    verificationNote:
      'Contractor name is anonymised. Verify concession & O&M records via NHAI.',
    adminContactPhone: '1033',
    adminContactOfficeLabel: 'NHAI National Highway Public Helpline (1033)',
  },
  {
    id: 'PUB-DVG-MH',
    contractorName: 'Contractor E (Ward 11 Arterial Package — Anonymised)',
    shortName: 'Contractor E',
    monogram: 'CE',
    authorityLogoUrl: '/real-media/logos/karnataka-govt-seal.png',
    registrationClass: 'Anonymised Demo Record · Verify on KPPP',
    headquarters: 'Davangere Ward 11',
    authority: 'DCC',
    corridorsWorked: ['PB Road – Jayadeva Feeder', 'Ward 11 Urban Streets'],
    linkedRoadSectionIds: ['RS-DVG-002'],
    workScope: 'Arterial patching & municipal ward civil road package (demo mapping)',
    disclosedValue: 'As per signed KPPP work order',
    pavementSpec: 'CC Ward Roads',
    standardDlpRule: 'As per each individual work order (verify DLP clause on KPPP)',
    typicalDlpMonths: 60,
    securityDepositClause: 'As per signed DCC / KPPP work order terms',
    kpppSearchQuery: 'Davanagere City Corporation Ward 11 Road Work Order',
    publicSourceLabel: 'Anonymised Demo Mapping — Verify on KPPP',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Contractor name is anonymised. Verify exact work order & DLP dates on KPPP.',
    adminContactPhone: '08192-234444',
    adminContactOfficeLabel: 'DCC Engineering Work-Order Public Desk',
  },
  {
    id: 'PUB-DVG-KSR',
    contractorName: 'Contractor F (Ward 22 Shamanur Package — Anonymised)',
    shortName: 'Contractor F',
    monogram: 'CF',
    authorityLogoUrl: '/real-media/logos/karnataka-govt-seal.png',
    registrationClass: 'Anonymised Demo Record · Verify on KPPP',
    headquarters: 'Davangere Ward 22',
    authority: 'DCC',
    corridorsWorked: ['Shamanur Road – BIET Frontage', 'Ward 22 Urban Streets'],
    linkedRoadSectionIds: ['RS-DVG-003'],
    workScope: 'Carriageway restoration & local urban drainage package (demo mapping)',
    disclosedValue: 'As per signed KPPP work order',
    pavementSpec: 'CC Ward Roads',
    standardDlpRule: 'As per each individual work order (verify DLP clause on KPPP)',
    typicalDlpMonths: 60,
    securityDepositClause: 'As per signed DCC / KPPP work order terms',
    kpppSearchQuery: 'Davanagere City Corporation Ward 22 Road Work Order',
    publicSourceLabel: 'Anonymised Demo Mapping — Verify on KPPP',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Contractor name is anonymised. Confirm live completion date & DLP clause on KPPP.',
    adminContactPhone: '08192-234444',
    adminContactOfficeLabel: 'DCC Engineering Work-Order Public Desk',
  },
  {
    id: 'PUB-DVG-SLC',
    contractorName: 'Contractor G (Ward 15 Inner Link Package — Anonymised)',
    shortName: 'Contractor G',
    monogram: 'CG',
    authorityLogoUrl: '/real-media/logos/karnataka-govt-seal.png',
    registrationClass: 'Anonymised Demo Record · Verify on KPPP',
    headquarters: 'Davangere Ward 15',
    authority: 'DCC',
    corridorsWorked: ['AVK College Road – Inner Ward Link'],
    linkedRoadSectionIds: ['RS-DVG-004'],
    workScope: 'Ward road construction & kerb drainage maintenance (demo mapping)',
    disclosedValue: 'As per signed KPPP work order',
    pavementSpec: 'CC Ward Roads',
    standardDlpRule: 'As per each individual work order (verify DLP clause on KPPP)',
    typicalDlpMonths: 24,
    securityDepositClause: 'As per signed DCC / KPPP work order terms',
    kpppSearchQuery: 'Davanagere City Corporation Ward 15 Road Work Order',
    publicSourceLabel: 'Anonymised Demo Mapping — Verify on KPPP',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Contractor name is anonymised. Verify active work order dates on KPPP.',
    adminContactPhone: '08192-234444',
    adminContactOfficeLabel: 'DCC Ward Engineering Public Desk',
  },
  {
    id: 'PUB-DVG-AKC',
    contractorName: 'Contractor H (Ward 14 MCC A Block Package — Anonymised)',
    shortName: 'Contractor H',
    monogram: 'CH',
    authorityLogoUrl: '/real-media/logos/karnataka-govt-seal.png',
    registrationClass: 'Anonymised Demo Record · Verify on KPPP',
    headquarters: 'Davangere Ward 14',
    authority: 'DCC',
    corridorsWorked: ['MCC A Block Water Tank – Ring Road Stretch'],
    linkedRoadSectionIds: ['RS-DVG-001'],
    workScope: 'Ward-level road resurfacing & footpath kerb works (demo mapping)',
    disclosedValue: 'As per signed KPPP work order',
    pavementSpec: 'CC Ward Roads',
    standardDlpRule: 'As per each individual work order (verify DLP clause on KPPP)',
    typicalDlpMonths: 24,
    securityDepositClause: 'As per signed DCC / KPPP work order terms',
    kpppSearchQuery: 'Davanagere City Corporation Ward 14 MCC Block Road Work Order',
    publicSourceLabel: 'Anonymised Demo Mapping — Verify on KPPP',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Contractor name is anonymised. Verify exact ward work order & DLP end date on KPPP.',
    adminContactPhone: '08192-222383',
    adminContactOfficeLabel: 'DSCL / DCC Executive Engineer Public Desk',
  },
  {
    id: 'PUB-DVG-MRI',
    contractorName: 'Contractor I (Ward 18 Hadadi Link Package — Anonymised)',
    shortName: 'Contractor I',
    monogram: 'CI',
    authorityLogoUrl: '/real-media/logos/karnataka-govt-seal.png',
    registrationClass: 'Anonymised Demo Record · Verify on KPPP',
    headquarters: 'Davangere Ward 18',
    authority: 'PWD',
    corridorsWorked: ['Hadadi Road – SS Layout Link Stretch'],
    linkedRoadSectionIds: ['RS-DVG-005'],
    workScope: 'Bituminous strengthening, resurfacing & culvert approaches (demo mapping)',
    disclosedValue: 'As per signed PWD / KPPP work order',
    pavementSpec: 'Bituminous / SH',
    standardDlpRule: 'As per each individual work order (verify DLP clause on KPPP)',
    typicalDlpMonths: 24,
    securityDepositClause: 'As per signed PWD / KPPP work order terms',
    kpppSearchQuery: 'Karnataka PWD Davangere Hadadi Road Work Order',
    publicSourceLabel: 'Anonymised Demo Mapping — Verify on KPPP',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Contractor name is anonymised. Check KPPP for exact completion & DLP work order terms.',
    adminContactPhone: '08192-252899',
    adminContactOfficeLabel: 'Karnataka PWD Davangere Division Public Desk',
  },
];

/**
 * Evaluates demo work-order DLP dates for a road section.
 * Warranty applicability always depends on each individual signed work order (DLP clause).
 */
export function computeContractTenureProtection(params: {
  section: RoadSection;
  contractor: ContractorRecord | null;
  referenceDateMs?: number;
}): ContractTenureProtection {
  const completionDate =
    params.section.dlpCompletionDate ?? params.contractor?.completionDate ?? null;
  const dlpMonths =
    params.section.dlpMonths ?? params.contractor?.defectLiabilityMonths ?? null;

  if (!completionDate || !dlpMonths || dlpMonths <= 0) {
    return {
      status: 'unlinked_verify_kppp',
      isUnderActiveContract: false,
      startDateIso: null,
      expiryDateIso: null,
      dlpMonths: null,
      daysRemaining: 0,
      monthsRemaining: 0,
      elapsedPct: 0,
      taxpayerProtectionHeadline: 'WORK ORDER NOT LINKED — VERIFY DLP ON KPPP',
      taxpayerProtectionDetail:
        'Warranty / DLP terms apply strictly as per each individual signed work order. Ward Engineer should verify the AOC on KPPP before sanctioning repair funds.',
    };
  }

  const startMs = Date.parse(completionDate);
  if (Number.isNaN(startMs)) {
    return {
      status: 'unlinked_verify_kppp',
      isUnderActiveContract: false,
      startDateIso: null,
      expiryDateIso: null,
      dlpMonths,
      daysRemaining: 0,
      monthsRemaining: 0,
      elapsedPct: 0,
      taxpayerProtectionHeadline: 'WORK ORDER DATE UNVERIFIED — CHECK KPPP',
      taxpayerProtectionDetail:
        'Completion date is unavailable. Verify the signed work order and DLP clause on KPPP.',
    };
  }

  const expiryDate = new Date(startMs);
  expiryDate.setUTCMonth(expiryDate.getUTCMonth() + dlpMonths);
  const expiryMs = expiryDate.getTime();
  const nowMs = params.referenceDateMs ?? Date.now();
  const totalMs = Math.max(86_400_000, expiryMs - startMs);
  const elapsedPct = Math.min(100, Math.max(0, Math.round(((nowMs - startMs) / totalMs) * 100)));

  if (nowMs <= expiryMs) {
    const daysRemaining = Math.max(1, Math.ceil((expiryMs - nowMs) / 86_400_000));
    const monthsRemaining = Math.max(1, Math.ceil(daysRemaining / 30.4375));
    return {
      status: 'under_contract_no_extra_spend',
      isUnderActiveContract: true,
      startDateIso: completionDate,
      expiryDateIso: expiryDate.toISOString().slice(0, 10),
      dlpMonths,
      daysRemaining,
      monthsRemaining,
      elapsedPct,
      taxpayerProtectionHeadline: `WITHIN WORK-ORDER DLP WINDOW (${monthsRemaining} mo · ${daysRemaining}d left — verify signed AOC)`,
      taxpayerProtectionDetail: `Demo work-order tenure runs until ${expiryDate.toISOString().slice(0, 10)} (${dlpMonths}-month clause). Actual warranty obligations apply strictly as per each individual signed work order on KPPP.`,
    };
  }

  const daysEndedAgo = Math.max(1, Math.floor((nowMs - expiryMs) / 86_400_000));
  return {
    status: 'tenure_ended_routine_budget',
    isUnderActiveContract: false,
    startDateIso: completionDate,
    expiryDateIso: expiryDate.toISOString().slice(0, 10),
    dlpMonths,
    daysRemaining: 0,
    monthsRemaining: 0,
    elapsedPct: 100,
    taxpayerProtectionHeadline: `WORK-ORDER DLP ENDED (${daysEndedAgo}d ago) — ROUTINE MAINTENANCE SCOPE`,
    taxpayerProtectionDetail: `The logged ${dlpMonths}-month work-order DLP ended on ${expiryDate.toISOString().slice(0, 10)}. Verify on KPPP whether a newer maintenance contract applies.`,
  };
}
