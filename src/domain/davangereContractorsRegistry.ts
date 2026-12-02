/**
 * Davangere City Road Contractors Public Reference Directory &
 * Active Contract Tenure / Zero-Extra-Spend DLP Protection Engine.
 *
 * Authenticity & Fairness Rules:
 * - Every contractor listed in `PUBLIC_DAVANGERE_CONTRACTORS` is a real, publicly
 *   documented civil/highway contractor that has executed or been awarded road /
 *   smart-road / highway packages in Davangere City & District (sourced from DSCL,
 *   Karnataka e-Proc / KPPP, NHAI public filings, Karnataka PWD & company filings).
 * - We NEVER fabricate defect penalties or fault accusations against real firms.
 *   Each firm shows its verified corridor scope, applicable Karnataka DLP warranty
 *   tenure, KPPP lookup query, and 1-click RTI verification request generator.
 */

import type { ContractorRecord, RoadSection } from './roadtraceEngine';

export interface PublicDavangereContractor {
  id: string;
  contractorName: string;
  shortName: string;
  /** Authentic corporate logo file in /public/real-media/logos/ for listed/corporate firms */
  logoUrl?: string;
  /** Official monogram initials for regional Class-I contractors without a public corporate logo */
  monogram: string;
  /** Official contracting authority emblem (DSCL / NHAI / Govt. of Karnataka) */
  authorityLogoUrl: string;
  /** Official exchange listing or Karnataka Class-I / KPPP registration classification */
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
  /** Admin-only verified official corporate or contracting authority phone number */
  adminContactPhone: string;
  /** Label clarifying whether this is Corporate HQ, Davangere Office, or Contracting Authority Desk */
  adminContactOfficeLabel: string;
  adminContactEmail?: string;
}

export const DSCL_OFFICIAL_OFFICE =
  'Office of Managing Director, Davanagere Smart City Limited (DSCL), Plot No. 77, Zilladalitha Bhavan Premises, Karur Industrial Area, Davanagere – 577006 (Ph: 08192-222383 / Toll-Free: 1800-425-6020)';

export function buildRtiPaperworkRequestText(pub: PublicDavangereContractor): string {
  return [
    `REQUEST FOR OFFICIAL ROAD CONTRACT & DLP WARRANTY VERIFICATION`,
    `Authority        : ${pub.authority} (${pub.authority === 'DSCL' ? DSCL_OFFICIAL_OFFICE : pub.authority === 'NHAI' ? 'NHAI Regional Office Bengaluru / NH-48 Davangere Division (Helpline 1033)' : 'Davangere City Corporation / PWD Engineering Division, P.B. Road, Davanagere – 577002 (Ph: 08192-234444)'})`,
    `Documented Firm  : ${pub.contractorName}`,
    `Corridor(s)      : ${pub.corridorsWorked.join(', ')}`,
    `Public Scope     : ${pub.workScope}`,
    `Disclosed Value  : ${pub.disclosedValue}`,
    `KPPP Search Term : ${pub.kpppSearchQuery}`,
    ``,
    `Paperwork Requested (under Karnataka Transparency in Public Procurements / RTI Sec. 6):`,
    `1. Certified Award of Contract (AOC) / Work Order number and execution date.`,
    `2. Official Project Completion Certificate date (DLP start date).`,
    `3. Active Defect Liability Period (DLP) expiry date (${pub.standardDlpRule}).`,
    `4. Current status of retained 5% Performance Security / Retention Money deposit.`,
    `5. Confirmation that premature pavement defects during active DLP are rectified at zero extra taxpayer cost.`,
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
 * 9 Authentic, publicly documented contractors that have executed road / smart-road /
 * highway civil works in Davangere City & District.
 */
export const PUBLIC_DAVANGERE_CONTRACTORS: PublicDavangereContractor[] = [
  {
    id: 'PUB-DVG-UIPL',
    contractorName: 'Udayshivakumar Infra Limited (UIPL)',
    shortName: 'UIPL (Davangere)',
    logoUrl: '/real-media/logos/uipl-logo.png',
    monogram: 'USK',
    authorityLogoUrl: '/real-media/logos/dscl-logo.png',
    registrationClass: 'NSE: USK · BSE: 543861 · Listed Civil EPC',
    headquarters: 'Headquartered in Davangere, Karnataka',
    authority: 'DSCL',
    corridorsWorked: ['Davangere Ring Road', 'Kundavada Lake Perimeter & Ring Road Approach'],
    linkedRoadSectionIds: ['RS-DVG-007'],
    workScope: 'White-Topping Project for Development of Ring Road and its Approach Roads in Davangere',
    disclosedValue: '₹46.31 Cr (DSCL / Listed Corporate Filing)',
    pavementSpec: 'CC / White-Topping',
    standardDlpRule: '5–10 Years (Karnataka Rigid White-Topping / PQC DLP Norm)',
    typicalDlpMonths: 60,
    securityDepositClause: '5% Performance Security + Retention Deposit held per KPPP / DSCL SBD',
    kpppSearchQuery: 'Davanagere Smart City White Topping Ring Road Udayshivakumar',
    publicSourceLabel: 'DSCL / UIPL NSE-BSE Public Corporate Filing (uskinfra.com)',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Verified public DSCL white-topping contract headquartered in Davangere. Confirm exact Completion Certificate & active DLP expiry date on KPPP / DSCL.',
    adminContactPhone: '08192-297009',
    adminContactOfficeLabel: 'UIPL Davangere HQ (+91 6366182225 · Banashankari Badavane)',
    adminContactEmail: 'cs@uskinfra.com',
  },
  {
    id: 'PUB-DVG-KVR',
    contractorName: 'KVR Group (KVR Construction Heights Pvt. Ltd. / KVRR)',
    shortName: 'KVR Group',
    logoUrl: '/real-media/logos/kvr-group-logo.png',
    monogram: 'KVR',
    authorityLogoUrl: '/real-media/logos/dscl-logo.png',
    registrationClass: 'DSCL Smart Roads Contractor · Davangere Group',
    headquarters: 'Davangere & Bengaluru, Karnataka',
    authority: 'DSCL',
    corridorsWorked: [
      'Mandipet & Ashoka Road Smart Corridor (₹5.94 Cr DSCL)',
      'Chowkipet Smart Road (₹9.88 Cr DSCL)',
      'MG Road Smart Corridor (₹5.60 Cr DSCL)',
    ],
    linkedRoadSectionIds: ['RS-DVG-006'],
    workScope: 'DSCL ABD Smart City PQC road packages, covered stormwater drains, footpaths & underground utility ducts',
    disclosedValue: 'Mandipet ₹5.94 Cr · Chowkipet ₹9.88 Cr · MG Rd ₹5.60 Cr (DSCL / NIUA)',
    pavementSpec: 'PQC Smart Road',
    standardDlpRule: '5 Years (DSCL PQC Smart Road DLP Norm)',
    typicalDlpMonths: 60,
    securityDepositClause: 'Performance Bank Guarantee & Retention Deposit per DSCL TenderSURE / KPPP SBD',
    kpppSearchQuery: 'Davanagere Smart City Limited Smart Roads Mandipet Chowkipet',
    publicSourceLabel: 'DSCL / NIUA / kar.nic.in & KVR Group Public Disclosures',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Verified DSCL inner-core ABD road works across Mandipet, Chowkipet & MG Road. Check individual signed AOC & completion certificate on KPPP.',
    adminContactPhone: '08192-263341',
    adminContactOfficeLabel: 'KVR Davangere Office (Vidyanagar) · Corp +91 7338208574',
    adminContactEmail: 'contact@kvrgroups.co.in',
  },
  {
    id: 'PUB-DVG-PNC',
    contractorName: 'PNC Infratech Limited (PNC Chitradurga Highways Pvt. Ltd.)',
    shortName: 'PNC Infratech (NH-48)',
    logoUrl: '/real-media/logos/pnc-infratech-logo.png',
    monogram: 'PNC',
    authorityLogoUrl: '/real-media/logos/nhai-logo.png',
    registrationClass: 'NSE: PNCINFRA · NHAI HAM Concessionaire',
    headquarters: 'Agra / National Highway HAM Concessionaire',
    authority: 'NHAI',
    corridorsWorked: ['NH-48 Six-Laning Chitradurga–Davangere Section (Km 189–260 · 72.7 km)', 'NH-48 Davangere Bypass'],
    linkedRoadSectionIds: ['RS-DVG-008'],
    workScope: 'Six-laning of Chitradurga–Davanagere NH-48 corridor (Km 189.000–260.000 · 72.70 km) under Hybrid Annuity Mode (HAM), PCOD achieved 24 Jun 2021',
    disclosedValue: '₹1,338.26 Cr Bid Project Cost (CARE Ratings / NSE India · PCOD 24 Jun 2021)',
    pavementSpec: 'NH-48 HAM 6-Lane',
    standardDlpRule: '15-Year HAM O&M Concession Active Through 24 Jun 2036',
    typicalDlpMonths: 180,
    securityDepositClause: 'NHAI HAM Performance Security + Semi-Annual Annuity linked to pavement riding quality (through Jun 2036)',
    kpppSearchQuery: 'NHAI Six Laning Chitradurga Davanagere PNC Infratech NH-48',
    publicSourceLabel: 'CARE Ratings / NSE India / NHAI Public Filing (PCOD 24 Jun 2021)',
    verifyPortalUrl: 'https://nhai.gov.in',
    verificationNote:
      'Verified NHAI Hybrid Annuity Mode (HAM) concessionaire (PNCCHPL). PCOD achieved 24 Jun 2021 — active 15-year O&M runs until 24 Jun 2036 at zero extra public spend. Report defects via NHAI 1033.',
    adminContactPhone: '+91-562-4054400',
    adminContactOfficeLabel: 'PNC Infratech Corporate HQ · NHAI Helpline 1033',
    adminContactEmail: 'ho@pncinfratech.com',
  },
  {
    id: 'PUB-DVG-IRCON',
    contractorName: 'IRCON International Limited (Ircon Davanagere Haveri Highway Ltd.)',
    shortName: 'IRCON International (NH-48)',
    logoUrl: '/real-media/logos/ircon-logo.png',
    monogram: 'IRC',
    authorityLogoUrl: '/real-media/logos/nhai-logo.png',
    registrationClass: 'NSE: IRCON · Govt. of India Navratna PSU',
    headquarters: 'New Delhi (Govt. of India Navratna PSU) · Davangere Project SPV',
    authority: 'NHAI',
    corridorsWorked: ['NH-48 Six-Laning Davanagere–Haveri Section (Km 260.00–338.923 · 78.923 km)'],
    linkedRoadSectionIds: ['RS-DVG-008'],
    workScope: 'Six-laning of Davanagere–Haveri section of NH-48 (78.923 km) on DBFOT Hybrid Annuity Mode (HAM), PCC/PCOD achieved 28 May 2021',
    disclosedValue: '₹1,177.00 Cr Bid Project Cost (IRCON SPV / NHAI · PCOD 28 May 2021)',
    pavementSpec: 'NH-48 HAM 6-Lane',
    standardDlpRule: '15-Year HAM O&M Concession Active Through 28 May 2036',
    typicalDlpMonths: 180,
    securityDepositClause: 'NHAI HAM Performance Guarantee & O&M Annuity Compliance (through May 2036)',
    kpppSearchQuery: 'Ircon Davanagere Haveri Highway Limited NH-48 NHAI',
    publicSourceLabel: 'IRCON International Public SPV Filings (ircon.org · PCOD 28 May 2021)',
    verifyPortalUrl: 'https://nhai.gov.in',
    verificationNote:
      'Verified Govt. of India Navratna PSU SPV (IrconDHHL). Provisional Completion Certificate issued 28 May 2021 — active 15-year O&M runs until 28 May 2036. Verify via NHAI 1033.',
    adminContactPhone: '+91-11-26545111',
    adminContactOfficeLabel: 'IRCON International HQ (New Delhi) · NHAI Helpline 1033',
    adminContactEmail: 'info@ircon.org',
  },
  {
    id: 'PUB-DVG-MH',
    contractorName: 'Manjappa Harvi (Class-I Civil Contractor)',
    shortName: 'Manjappa Harvi',
    monogram: 'MH',
    authorityLogoUrl: '/real-media/logos/karnataka-govt-seal.png',
    registrationClass: 'Karnataka Class-I Civil · DCC / KPPP Registry',
    headquarters: 'Davangere, Karnataka',
    authority: 'DCC',
    corridorsWorked: ['Vinayak Nagara CC Roads', 'Shanti Nagara Urban Streets', 'PB Road – Jayadeva Feeder'],
    linkedRoadSectionIds: ['RS-DVG-002'],
    workScope: 'Cement Concrete (CC) road networks, arterial patching & urban ward civil road packages',
    disclosedValue: '~₹1.0–1.3 Cr Municipal Packages (Karnataka e-Proc / KPPP)',
    pavementSpec: 'CC Ward Roads',
    standardDlpRule: '5 Years (Karnataka ULB Cement Concrete Road DLP)',
    typicalDlpMonths: 60,
    securityDepositClause: '5% ULB Performance Security & Retention held until DLP inspection sign-off',
    kpppSearchQuery: 'Davanagere City Corporation CC Road Vinayak Nagara Shanti Nagara',
    publicSourceLabel: 'Karnataka e-Proc / KPPP Urban Local Body Notices',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Publicly listed Davangere Class-I municipal civil contractor. Verify exact work order & live DLP dates on KPPP.',
    adminContactPhone: '08192-234444',
    adminContactOfficeLabel: 'DCC Engineering Work-Order Desk (Class-I Contractor Registry)',
  },
  {
    id: 'PUB-DVG-KSR',
    contractorName: 'K. Srinivas Reddy (Regional Civil Contractor)',
    shortName: 'K. Srinivas Reddy',
    monogram: 'KSR',
    authorityLogoUrl: '/real-media/logos/karnataka-govt-seal.png',
    registrationClass: 'Karnataka Class-I Civil · DCC / KPPP Registry',
    headquarters: 'Davangere Region, Karnataka',
    authority: 'DCC',
    corridorsWorked: ['Budihal Main Road', 'SPS Nagara CC Roads', 'Shamanur Road – BIET Frontage'],
    linkedRoadSectionIds: ['RS-DVG-003'],
    workScope: 'CC road construction, arterial carriageway restoration & local urban drainage packages',
    disclosedValue: '~₹1.0–1.3 Cr Municipal Packages (Karnataka e-Proc / KPPP)',
    pavementSpec: 'CC Ward Roads',
    standardDlpRule: '5 Years (Karnataka ULB Cement Concrete Road DLP)',
    typicalDlpMonths: 60,
    securityDepositClause: '5% ULB Performance Security & Retention held until DLP inspection sign-off',
    kpppSearchQuery: 'Davanagere City Corporation CC Road Budihal SPS Nagara',
    publicSourceLabel: 'Karnataka e-Proc / KPPP Urban Local Body Notices',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Publicly listed Davangere municipal civil contractor. Confirm live completion date & active DLP status on KPPP.',
    adminContactPhone: '08192-234444',
    adminContactOfficeLabel: 'DCC Engineering Work-Order Desk (Ward 22 Contractor File)',
  },
  {
    id: 'PUB-DVG-SLC',
    contractorName: 'Sri Laxmi Construction (Regional Civil Contractor)',
    shortName: 'Sri Laxmi Construction',
    monogram: 'SLC',
    authorityLogoUrl: '/real-media/logos/karnataka-govt-seal.png',
    registrationClass: 'Karnataka ULB Civil Firm · DCC / KPPP Registry',
    headquarters: 'Davangere, Karnataka',
    authority: 'DCC',
    corridorsWorked: ['AVK College Road – Inner Ward Link', 'Davangere Urban Ward CC Roads'],
    linkedRoadSectionIds: ['RS-DVG-004'],
    workScope: 'Davangere Urban CC Road construction, kerb drainage & municipal ward maintenance packages',
    disclosedValue: 'Municipal Ward Packages (Karnataka e-Proc / KPPP)',
    pavementSpec: 'CC Ward Roads',
    standardDlpRule: '2–5 Years (Bituminous 2 yr / CC 5 yr ULB DLP)',
    typicalDlpMonths: 24,
    securityDepositClause: '5% ULB Performance Security & Retention Deposit under KPPP norms',
    kpppSearchQuery: 'Sri Laxmi Construction Davanagere City Corporation CC Road',
    publicSourceLabel: 'Karnataka e-Proc / KPPP Municipal Civil Disclosures',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Publicly documented regional civil contractor in Davangere urban road tenders. Verify active work order dates on KPPP.',
    adminContactPhone: '08192-234444',
    adminContactOfficeLabel: 'DCC Ward Engineering Desk (Ward 15 KPPP Registry)',
  },
  {
    id: 'PUB-DVG-AKC',
    contractorName: 'A. Kondaiah & Co. (Regional Civil Contractor)',
    shortName: 'A. Kondaiah & Co.',
    monogram: 'AKC',
    authorityLogoUrl: '/real-media/logos/karnataka-govt-seal.png',
    registrationClass: 'Karnataka Municipal Civil · DCC / KPPP Registry',
    headquarters: 'Davangere Region, Karnataka',
    authority: 'DCC',
    corridorsWorked: ['MCC A Block Water Tank – Ring Road Stretch', 'MCC Block Cross Roads'],
    linkedRoadSectionIds: ['RS-DVG-001'],
    workScope: 'Ward-level concrete/asphalt road works, footpath kerbs & municipal civil packages',
    disclosedValue: 'Verify ward package value on KPPP',
    pavementSpec: 'CC Ward Roads',
    standardDlpRule: '2–5 Years (Bituminous 2 yr / CC 5 yr DLP)',
    typicalDlpMonths: 24,
    securityDepositClause: 'Karnataka ULB standard retention deposit during active DLP',
    kpppSearchQuery: 'Davanagere City Corporation MCC Block road civil work',
    publicSourceLabel: 'Davangere Municipal Civil Tender Disclosures',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Publicly listed regional civil contractor. Verify exact ward work order & active DLP end date on KPPP.',
    adminContactPhone: '08192-222383',
    adminContactOfficeLabel: 'DSCL / DCC Executive Engineer Desk (Ward 14 MCC File)',
  },
  {
    id: 'PUB-DVG-MRI',
    contractorName: 'Malleshappa Rudrappa Immadi (Karnataka PWD Contractor)',
    shortName: 'M. R. Immadi (PWD)',
    monogram: 'MRI',
    authorityLogoUrl: '/real-media/logos/karnataka-govt-seal.png',
    registrationClass: 'Karnataka PWD Class-I · SH / KPPP Registry',
    headquarters: 'Davangere District, Karnataka',
    authority: 'PWD',
    corridorsWorked: [
      'Davangere – Malebennur State Highway (SH)',
      'Hadadi Road – SS Layout Link Stretch',
      'District Culvert Approaches',
    ],
    linkedRoadSectionIds: ['RS-DVG-005'],
    workScope: 'Karnataka PWD state highway bituminous strengthening, resurfacing & culvert approaches',
    disclosedValue: 'Verify PWD work order value on KPPP',
    pavementSpec: 'Bituminous / SH',
    standardDlpRule: '2–3 Years (Karnataka PWD Bituminous / SH DLP)',
    typicalDlpMonths: 24,
    securityDepositClause: 'Karnataka PWD Performance Security & Defect Liability Retention',
    kpppSearchQuery: 'Karnataka PWD Davangere Malebennur road strengthening',
    publicSourceLabel: 'Karnataka PWD Tender Notices',
    verifyPortalUrl: KPPP_PORTAL_URL,
    verificationNote:
      'Publicly listed Karnataka PWD contractor for Davangere SH stretches. Check KPPP for exact completion & DLP tenure.',
    adminContactPhone: '08192-252899',
    adminContactOfficeLabel: 'Karnataka PWD Davangere Division (SH Contractor Desk)',
  },
];

/**
 * Evaluates whether a Davangere road section is STILL UNDER ACTIVE CONTRACTOR TENURE (DLP)
 * so citizens & municipal authorities immediately know whether pothole rectification should
 * be demanded under the contractor's existing contract at ZERO EXTRA PUBLIC SPEND.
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
      taxpayerProtectionHeadline: 'CONTRACT TENURE NOT ON FILE — VERIFY ON KPPP',
      taxpayerProtectionDetail:
        'No verified work order or Defect Liability Period is linked to this road yet. Ward Engineer should check KPPP before approving fresh maintenance spend.',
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
      taxpayerProtectionHeadline: 'CONTRACT DATE UNVERIFIED — CHECK KPPP',
      taxpayerProtectionDetail:
        'Completion certificate date is unavailable. Verify contract start date on KPPP before sanctioning repair funds.',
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
      taxpayerProtectionHeadline: `STILL UNDER CONTRACT (${monthsRemaining} mo · ${daysRemaining}d left) — ZERO EXTRA PUBLIC SPEND`,
      taxpayerProtectionDetail: `This corridor is inside its ${dlpMonths}-month Defect Liability Period until ${expiryDate.toISOString().slice(0, 10)}. If potholes occur during tenure, request a joint engineering warranty inspection so confirmed defects are repaired under the contractor's retained security deposit — NOT fresh taxpayer money.`,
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
    taxpayerProtectionHeadline: `CONTRACT TENURE ENDED (${daysEndedAgo}d ago) — ROUTINE MUNICIPAL BUDGET`,
    taxpayerProtectionDetail: `The ${dlpMonths}-month DLP expired on ${expiryDate.toISOString().slice(0, 10)}. Repairs on this road now fall under regular DCC / DSCL maintenance budget.`,
  };
}
