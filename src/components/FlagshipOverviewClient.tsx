'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Box,
  Bus,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  Footprints,
  Globe,
  Play,
  Recycle,
  RotateCcw,
  ShieldCheck,
  Siren,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  BUS_ROUTES,
  BUS_STOP_PASSPORTS,
  DEMO_AMBULANCE_FLEET,
  ROAD_SEGMENTS,
} from '@/data/davangereGeo';
import {
  DAVANGERE_WASTE_FLEET_SEEDS,
  DAVANGERE_WASTE_STREETS,
} from '@/data/davangereWasteData';
import { computeCityPulseOutcomes } from '@/domain/cityPulseOutcomes';
import { calculatePriorityScore } from '@/domain/priorityScore';
import type { CivicReport, GarbageVulnerablePoint, Locale } from '@/domain/types';
import type {
  MissedCollectionTicket,
  UtilityOutageNotice,
  WasteOpsOverrideState,
} from '@/domain/wasteTypes';
import { useLocale } from '@/i18n/LocaleContext';

interface FlagshipOverviewClientProps {
  initialReports: CivicReport[];
  initialMissedTickets: MissedCollectionTicket[];
  initialOpsState: WasteOpsOverrideState;
  initialGvpHotspots: GarbageVulnerablePoint[];
  initialUtilityNotices: UtilityOutageNotice[];
  initialNowEpochMs: number;
}

const LOCALES: Array<{ code: Locale; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'हिंदी' },
];

const HERO_COPY: Record<
  Locale,
  {
    eyebrow: string;
    h1Top: string;
    h1Accent: string;
    lead: string;
    primaryCta: string;
    secondaryCta: string;
    auditCta: string;
  }
> = {
  en: {
    eyebrow: 'CAG Report No. 11 of 2025 · Davangere Smart City OS',
    h1Top: 'Know Davangere. Fix what breaks.',
    h1Accent: 'Prove the impact.',
    lead: 'One connected geospatial civic intelligence platform uniting post-construction footpath audits, Indian Road AI, verified door-to-door waste tracking, Bus Radar, 108 Ambulance connect, and BESCOM outage fix times — measured live.',
    primaryCta: 'Launch Live 3D City Map',
    secondaryCta: 'Run 5-Min Judge Demo',
    auditCta: 'CityPulse Open-Data Audit',
  },
  kn: {
    eyebrow: 'CAG ವರದಿ ಸಂಖ್ಯೆ 11 (2025) · ದಾವಣಗೆರೆ ಸ್ಮಾರ್ಟ್ ಸಿಟಿ ವೇದಿಕೆ',
    h1Top: 'ದಾವಣಗೆರೆಯನ್ನು ತಿಳಿಯಿರಿ. ಸಮಸ್ಯೆ ಪರಿಹರಿಸಿ.',
    h1Accent: 'ಪರಿಣಾಮವನ್ನು ಸಾಬೀತುಪಡಿಸಿ.',
    lead: 'ಫುಟ್‌ಪಾತ್ ಮತ್ತು ರಸ್ತೆ ದುರಸ್ತಿ AI, ಮನೆ-ಮನೆ ಕಸ ಸಂಗ್ರಹ ಟ್ರ್ಯಾಕಿಂಗ್, ಬಸ್ ರಾಡಾರ್, 108 ಆಂಬ್ಯುಲೆನ್ಸ್ ಮತ್ತು ಬೆಸ್ಕಾಂ ವಿದ್ಯುತ್ ಮಾಹಿತಿಯನ್ನು ಒಂದೇ ನಕ್ಷೆಯಲ್ಲಿ ಜೋಡಿಸುವ ನಾಗರಿಕ ವೇದಿಕೆ.',
    primaryCta: 'ಲೈವ್ 3D ನಗರ ನಕ್ಷೆ ತೆರೆಯಿರಿ',
    secondaryCta: '5-ನಿಮಿಷದ ಡೆಮೊ ಪ್ರಾರಂಭಿಸಿ',
    auditCta: 'ಸಿಟಿಪಲ್ಸ್ ಓಪನ್-ಡೇಟಾ ಆಡಿಟ್',
  },
  hi: {
    eyebrow: 'CAG रिपोर्ट संख्या 11 (2025) · दावणगेरे स्मार्ट सिटी प्लेटफ़ॉर्म',
    h1Top: 'दावणगेरे को जानें। खामियां सुधारें।',
    h1Accent: 'असर साबित करें।',
    lead: 'फुटपाथ और सड़क स्वास्थ्य AI, डोर-टू-डोर कचरा ट्रैकिंग, बस रडार, 108 एम्बुलेंस कनेक्ट और बेस्कॉम आउटेज फिक्स-टाइम को एक साथ जोड़ने वाला लाइव जियोस्पेशियल सिविक प्लेटफ़ॉर्म।',
    primaryCta: 'लाइव 3D शहर मैप खोलें',
    secondaryCta: '5-मिनट जज डेमो चलाएं',
    auditCta: 'सिटीपल्स ओपन-डेटा ऑडिट',
  },
};

const STAGE_SCRIPT = [
  {
    time: '0:00 – 0:50',
    step: '01',
    title: 'The CAG Documented Problem',
    script:
      'Cite CAG Report No. 11 of 2025: MCC A Block water tank footpath obstructed post-construction (< 1.2m IRC-103) and only 30 of 85 completed projects had impact assessments.',
    cta: 'Fly to MCC A Block in 3D',
    href: '/map?tab=civic&sub=cityPulse&focus=cag',
  },
  {
    time: '0:50 – 1:50',
    step: '02',
    title: 'Indian Road AI + 120m Duplicate Guard',
    script:
      'Show UYIR + IISc Urban Vision hazard classification auto-routing to DCC Engineering with 24–48h SLA while Indore 311 120m deduplication prevents duplicate spam.',
    cta: 'Open Citizen Report & AI',
    href: '/map?tab=civic&sub=community',
  },
  {
    time: '1:50 – 2:45',
    step: '03',
    title: 'Before/After Proof & Citizen Sign-Off',
    script:
      'Resolve the MCC A Block case with after-repair photo evidence, click Citizen Confirm Worked, and watch the live CITYPULSE Road Accessibility Score climb immediately.',
    cta: 'Open Live Audit Workbench',
    href: '/citypulse',
  },
  {
    time: '2:45 – 3:40',
    step: '04',
    title: 'Waste Radar & GVP Drain Hotspots',
    script:
      'Show Mangaluru-style strict 5-state verification (GPS passing != collected), explainable numerical ETA, stale GPS fallback, and Jo’trash stormwater drain GVP hotspots.',
    cta: 'Open Waste Radar in 3D',
    href: '/map?tab=waste',
  },
  {
    time: '3:40 – 4:25',
    step: '05',
    title: 'Bus Radar, 108 Ambulance & BESCOM',
    script:
      'Show 14 bus routes with BMTC-style timings, 8 clickable 108 ambulances with direct unit numbers, and BESCOM Power/Fiber outage fix times on the same 3D Davangere twin.',
    cta: 'Open 108 & Transit Twin',
    href: '/map?tab=insideBus',
  },
  {
    time: '4:25 – 5:00',
    step: '06',
    title: 'Honest Governance & Open-Data Export',
    script:
      'Highlight clear DEMO vs UNAVAILABLE disclosures (zero fake live municipal GPS) and download real CSV/JSON civic data straight from /api/citypulse.',
    cta: 'Download Open CSV Data',
    href: '/api/citypulse?format=csv',
  },
];

export function FlagshipOverviewClient(props: FlagshipOverviewClientProps) {
  const { locale, setLocale } = useLocale();
  const copy = HERO_COPY[locale] ?? HERO_COPY.en;

  const [reports, setReports] = useState<CivicReport[]>(props.initialReports);
  const [sliderPct, setSliderPct] = useState<number>(52);
  const [busy, setBusy] = useState(false);
  const [proofToast, setProofToast] = useState<string | null>(null);

  const outcomes = useMemo(
    () =>
      computeCityPulseOutcomes({
        segments: ROAD_SEGMENTS,
        reports,
        wasteStreets: DAVANGERE_WASTE_STREETS,
        missedTickets: props.initialMissedTickets,
        opsState: props.initialOpsState,
        gvpHotspots: props.initialGvpHotspots,
        utilityNotices: props.initialUtilityNotices,
        nowEpochMs: props.initialNowEpochMs,
      }),
    [
      reports,
      props.initialMissedTickets,
      props.initialOpsState,
      props.initialGvpHotspots,
      props.initialUtilityNotices,
      props.initialNowEpochMs,
    ]
  );

  const cagReport = useMemo(
    () =>
      reports.find((r) => r.id === 'rep-cag-mcc-footpath') ??
      reports.find((r) => !r.isAuthorityNotice) ??
      null,
    [reports]
  );

  const showToast = (msg: string) => {
    setProofToast(msg);
    setTimeout(() => setProofToast(null), 4000);
  };

  const handleResolveCag = async () => {
    if (!cagReport) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/reports/${cagReport.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'resolve_with_evidence',
          afterSummary:
            'MCC A Block water tank footpath cleared of utility pole & debris; flush >= 1.5m IRC-103 walkway verified.',
          verifiedBy: 'DCC Engineering Field Inspector (Demo)',
          walkabilityDelta: 'Restored >= 1.5m IRC-103 pedestrian continuity at MCC A Block',
          afterPhotoDataUrl: '/real-media/footpath-after-clean.jpg',
        }),
      });
      const json = (await res.json()) as { report?: CivicReport };
      if (res.ok && json.report) {
        setReports((prev) => prev.map((r) => (r.id === cagReport.id ? json.report! : r)));
        setSliderPct(82);
        showToast('After-repair proof saved! Now tap "2. Citizen Confirm" to watch CITYPULSE scores jump live.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCitizenConfirmCag = async (worked: boolean) => {
    if (!cagReport) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/reports/${cagReport.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'citizen_confirm_repair', worked }),
      });
      const json = (await res.json()) as { report?: CivicReport };
      if (res.ok && json.report) {
        setReports((prev) => prev.map((r) => (r.id === cagReport.id ? json.report! : r)));
        setSliderPct(worked ? 92 : 20);
        showToast(
          worked
            ? 'Citizen confirmation recorded! Road Accessibility & Civic SLA scores just updated above.'
            : 'Reopened for re-inspection — closed-loop accountability verified!'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const modules = [
    {
      num: '01',
      title: 'CITYPULSE Outcome Intelligence',
      badge: `${outcomes.civicResolution.scorePct}% SLA · OPEN DATA`,
      accent: 'border-cyan-400/35 hover:border-cyan-300/70',
      icon: <Activity className="h-5 w-5 text-cyan-300" />,
      desc: 'Closes the CAG 30/85 impact-assessment gap with live computed Road, Waste & Civic SLA indices, dept scorecards, and 1-click CSV/JSON export.',
      href: '/citypulse',
      cta: 'Open CityPulse Audit',
    },
    {
      num: '02',
      title: 'DAVANGERE ACCESS + Indian Road AI',
      badge: `${outcomes.roadAccessibility.scorePct}% ACCESS · IRC-103`,
      accent: 'border-emerald-400/35 hover:border-emerald-300/70',
      icon: <Footprints className="h-5 w-5 text-emerald-300" />,
      desc: 'Post-construction footpath continuity, Indian pothole & utility-cut AI classifier, 120m duplicate guard, Safer Walk routing, and before/after proof.',
      href: '/map?tab=civic&sub=cityPulse&focus=cag',
      cta: 'Inspect Roads & AI',
    },
    {
      num: '03',
      title: 'WASTE RADAR & GVP Hotspots',
      badge: `${DAVANGERE_WASTE_FLEET_SEEDS.filter((v) => v.role === 'door_to_door_tipper').length} TIPPERS · ${outcomes.wasteReliability.activeGvpHotspots} GVPs`,
      accent: 'border-lime-400/35 hover:border-lime-300/70',
      icon: <Recycle className="h-5 w-5 text-lime-300" />,
      desc: 'Door-to-door tipper ETA separated from bulk compactors, Mangaluru-style 5-state QR verification, stale GPS fallback, and Jo’trash drain hotspots.',
      href: '/map?tab=waste',
      cta: 'Track My Street Tipper',
    },
    {
      num: '04',
      title: 'BUS RADAR & Conveyance',
      badge: `${BUS_ROUTES.length} ROUTES · ${BUS_STOP_PASSPORTS.length} STOPS`,
      accent: 'border-sky-400/35 hover:border-sky-300/70',
      icon: <Bus className="h-5 w-5 text-sky-300" />,
      desc: 'Road-aligned 3D Davangere bus corridors, boarding-to-destination trip planner, BMTC-style timings, onboard mode, and 360° Google Street View.',
      href: '/map?tab=insideBus',
      cta: 'Open Live Conveyance',
    },
    {
      num: '05',
      title: '108 AMBULANCE & Emergency Connect',
      badge: `${DEMO_AMBULANCE_FLEET.length} UNITS · 108/112/100/101`,
      accent: 'border-rose-400/35 hover:border-rose-300/70',
      icon: <Siren className="h-5 w-5 text-rose-400" />,
      desc: 'Clickable 3D ambulance fleet showing live Engaged vs Available units, direct unit contact lines, official 108/112 portals, and CG/Bapuji/SSIMS locations.',
      href: '/ambulance',
      cta: 'Open 108 Fleet Portal',
    },
    {
      num: '06',
      title: 'BESCOM Power & Fiber Outage Hub',
      badge: `${outcomes.utilityTransparency.activePowerOutages + outcomes.utilityTransparency.activeFiberOutages} ACTIVE NOTICES`,
      accent: 'border-amber-400/35 hover:border-amber-300/70',
      icon: <Zap className="h-5 w-5 text-amber-300" />,
      desc: 'Clear BESCOM feeder maintenance & broadband fiber outage alerts with exact affected wards, reasons, expected fix times, 3D zone highlight & 1912 helpline.',
      href: '/map?tab=utilities',
      cta: 'Check My Ward Power/Net',
    },
  ];

  return (
    <div className="min-h-screen bg-[#060912] text-slate-100">
      {/* GLOBAL STICKY GLASS NAVIGATION */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#060912]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 font-black text-sm shadow-lg shadow-cyan-500/20">
              D1
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold tracking-tight text-white">DAVANGERE ONE</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-bold text-emerald-300 border border-emerald-400/30">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE PROTOTYPE
                </span>
              </div>
              <div className="text-[10px] text-slate-400">Davangere, Karnataka · Civic Intelligence OS</div>
            </div>
          </div>

          <nav className="hidden items-center gap-1 md:flex text-xs font-semibold text-slate-300">
            <a href="#proof" className="rounded-lg px-3 py-1.5 hover:bg-white/5 hover:text-white">
              CAG Proof
            </a>
            <a href="#modules" className="rounded-lg px-3 py-1.5 hover:bg-white/5 hover:text-white">
              6 Modules
            </a>
            <Link href="/citypulse" className="rounded-lg px-3 py-1.5 hover:bg-white/5 hover:text-white">
              CityPulse Audit
            </Link>
            <Link href="/ambulance" className="rounded-lg px-3 py-1.5 hover:bg-white/5 hover:text-white">
              108 Portal
            </Link>
            <a href="#pitch" className="rounded-lg px-3 py-1.5 hover:bg-white/5 hover:text-white">
              5-Min Pitch
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl border border-white/10 bg-white/5 p-0.5">
              <Globe className="ml-1.5 mr-1 hidden h-3.5 w-3.5 text-slate-400 sm:block" />
              {LOCALES.map((loc) => (
                <button
                  key={loc.code}
                  type="button"
                  onClick={() => setLocale(loc.code)}
                  className={`h-7 rounded-lg px-2 text-[11px] font-bold transition-colors ${
                    locale === loc.code
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {loc.label}
                </button>
              ))}
            </div>

            <Link
              href="/map"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-cyan-500/20 hover:bg-cyan-300"
            >
              <Box className="h-3.5 w-3.5" />
              <span>3D City Map</span>
            </Link>
          </div>
        </div>
      </header>

      {/* SECTION 1: EDITORIAL HERO + LIVE OUTCOME TELEMETRY */}
      <section className="relative overflow-hidden border-b border-white/10 architectural-grid">
        <div className="pointer-events-none absolute -top-32 left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full bg-gradient-to-r from-cyan-500/18 via-emerald-500/14 to-transparent blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 pb-14 pt-12 sm:px-6 lg:pt-16">
          <div className="max-w-3xl space-y-5">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-950/50 px-3.5 py-1 text-[11px] font-bold text-cyan-200">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              <span>{copy.eyebrow}</span>
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl lg:leading-[1.06]">
              {copy.h1Top}{' '}
              <span className="bg-gradient-to-r from-cyan-300 via-emerald-300 to-lime-300 bg-clip-text text-transparent">
                {copy.h1Accent}
              </span>
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              {copy.lead}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/map"
                className="inline-flex h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-6 text-sm font-extrabold text-slate-950 shadow-xl shadow-cyan-500/20 transition-transform hover:scale-[1.01]"
              >
                <Compass className="h-4 w-4" />
                <span>{copy.primaryCta}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                href="/map?tour=1"
                className="inline-flex h-12 items-center gap-2 rounded-2xl border border-emerald-400/45 bg-emerald-500/15 px-5 text-sm font-bold text-emerald-200 hover:bg-emerald-500/25"
              >
                <Play className="h-4 w-4" />
                <span>{copy.secondaryCta}</span>
              </Link>

              <Link
                href="/citypulse"
                className="inline-flex h-12 items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 text-sm font-bold text-slate-200 hover:bg-white/10"
              >
                <Activity className="h-4 w-4 text-cyan-300" />
                <span>{copy.auditCta}</span>
              </Link>
            </div>
          </div>

          {/* LIVE SERVER-COMPUTED CITYPULSE OUTCOME STRIP */}
          <div className="mt-10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-bold uppercase tracking-wider text-slate-400">
                Live CITYPULSE Outcome Telemetry (Computed from Stored Prototype Records)
              </span>
              <span className="hud-mono rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                PROJECT METRICS · NOT OFFICIAL GOVT RATINGS
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-cyan-400/30 bg-slate-950/80 p-4 backdrop-blur">
                <div className="flex items-center justify-between text-xs font-bold text-cyan-300">
                  <span>Road &amp; Footpath Access</span>
                  <span className="hud-mono text-[10px] text-slate-400">IRC-103</span>
                </div>
                <div className="hud-mono mt-1.5 text-3xl font-extrabold text-white">
                  {outcomes.roadAccessibility.scorePct}%
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {outcomes.roadAccessibility.resolvedConfirmedRepairs} verified fixed ·{' '}
                  {outcomes.roadAccessibility.openObstructions} open barriers
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-400/30 bg-slate-950/80 p-4 backdrop-blur">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-300">
                  <span>Waste Service Reliability</span>
                  <span className="hud-mono text-[10px] text-slate-400">SWM</span>
                </div>
                <div className="hud-mono mt-1.5 text-3xl font-extrabold text-white">
                  {outcomes.wasteReliability.scorePct}%
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {outcomes.wasteReliability.verifiedCollectionCount}/{outcomes.wasteReliability.scheduledStreets} QR verified ·{' '}
                  {outcomes.wasteReliability.activeGvpHotspots} active GVPs
                </div>
              </div>

              <div className="rounded-2xl border border-violet-400/30 bg-slate-950/80 p-4 backdrop-blur">
                <div className="flex items-center justify-between text-xs font-bold text-violet-300">
                  <span>Civic Resolution SLA</span>
                  <span className="hud-mono text-[10px] text-slate-400">311</span>
                </div>
                <div className="hud-mono mt-1.5 text-3xl font-extrabold text-white">
                  {outcomes.civicResolution.scorePct}%
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {outcomes.civicResolution.withinSlaPct}% within SLA ·{' '}
                  {outcomes.civicResolution.citizenConfirmedCount} citizen-confirmed
                </div>
              </div>

              <div className="rounded-2xl border border-amber-400/30 bg-slate-950/80 p-4 backdrop-blur">
                <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                  <span>Utility Outage Clarity</span>
                  <span className="hud-mono text-[10px] text-slate-400">BESCOM/NET</span>
                </div>
                <div className="hud-mono mt-1.5 text-3xl font-extrabold text-white">
                  {outcomes.utilityTransparency.withExpectedFixTimePct}%
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {outcomes.utilityTransparency.activePowerOutages} BESCOM ·{' '}
                  {outcomes.utilityTransparency.activeFiberOutages} Fiber active
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl space-y-16 px-4 py-14 sm:px-6">
        {/* SECTION 2: INTERACTIVE BEFORE/AFTER CAG PROOF & LIVE CLOSED-LOOP SANDBOX */}
        <section id="proof" className="scroll-mt-20 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="hud-mono text-[11px] font-extrabold uppercase tracking-wider text-rose-300">
                Why DAVANGERE ONE Wins · Live Closed-Loop Proof
              </div>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                From CAG-Documented Footpath Obstruction to Citizen-Confirmed Impact
              </h2>
            </div>
            <Link
              href="/map?tab=civic&sub=cityPulse&focus=cag"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
            >
              <span>Inspect MCC A Block in 3D</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {proofToast && (
            <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-100">
              ✓ {proofToast}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Interactive Drag Split-Slider: Before vs After */}
            <div className="lg:col-span-6 rounded-2xl border border-white/10 bg-slate-950/90 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">Interactive Before / After Evidence Slider</span>
                <span className="hud-mono text-[10px] text-slate-400">DRAG TO COMPARE · CC PHOTOS</span>
              </div>

              <div className="relative h-72 w-full overflow-hidden rounded-xl border border-white/15 bg-black select-none">
                {/* Base layer: BEFORE (Obstructed Footpath) */}
                <img
                  src="/real-media/feed-damaged-footpath.jpg"
                  alt="Before repair: Obstructed Davangere footpath below 1.2m IRC-103 standard"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                {/* Clipped layer: AFTER (Clear Continuous Corridor) */}
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
                >
                  <img
                    src="/real-media/footpath-after-clean.jpg"
                    alt="After repair: Clear continuous Karnataka IRC-103 pedestrian footpath"
                    className="h-full w-full object-cover"
                  />
                </div>

                {/* Vertical Divider Handle */}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(255,255,255,0.9)]"
                  style={{ left: `${sliderPct}%` }}
                >
                  <div className="absolute top-1/2 -left-4 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-slate-950/90 text-[10px] font-black text-cyan-300 shadow-lg">
                    ⇄
                  </div>
                </div>

                <span className="hud-mono absolute left-3 top-3 rounded-lg bg-emerald-500/90 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                  AFTER · ≥ 1.5m IRC-103 CLEAR
                </span>
                <span className="hud-mono absolute right-3 top-3 rounded-lg bg-rose-600/90 px-2 py-0.5 text-[10px] font-extrabold text-white">
                  BEFORE · CAG OBSTRUCTION
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="hud-mono text-[10px] font-bold text-rose-300">BEFORE</span>
                <input
                  type="range"
                  aria-label="Compare Before and After Footpath Repair"
                  min={5}
                  max={95}
                  value={sliderPct}
                  onChange={(e) => setSliderPct(Number(e.target.value))}
                  className="h-1.5 flex-1 cursor-ew-resize accent-cyan-400"
                />
                <span className="hud-mono text-[10px] font-bold text-emerald-300">AFTER</span>
              </div>
            </div>

            {/* Live API Interactive Closed-Loop Proof Card */}
            <div className="lg:col-span-6 rounded-2xl border border-emerald-400/35 bg-slate-900/60 p-5 flex flex-col justify-between space-y-4">
              {cagReport && (
                <>
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="hud-mono rounded-full border border-rose-400/45 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-200">
                        CAG AUDIT CASE · WARD 18
                      </span>
                      <span className="hud-mono rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[10px] font-bold text-cyan-200">
                        PRIORITY {calculatePriorityScore(cagReport.priorityInputs, null).effectiveScore}/100
                      </span>
                      <span className="hud-mono rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-200">
                        {cagReport.status.replace('_', ' ')}
                      </span>
                    </div>

                    <h3 className="text-lg font-extrabold text-white">{cagReport.title}</h3>
                    <p className="text-xs leading-relaxed text-slate-300">{cagReport.description}</p>

                    <div className="grid gap-2 sm:grid-cols-2 pt-1 text-[11px]">
                      <div className="rounded-xl border border-white/10 bg-black/35 p-2.5">
                        <div className="text-[9px] font-bold uppercase text-cyan-300">
                          Indian Road AI Routing
                        </div>
                        <div className="mt-0.5 font-bold text-white">
                          {cagReport.assignedDepartment ?? 'DCC Engineering Wing'}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          SLA Target: {cagReport.slaHours ?? 36}h · 120m Duplicate Guard Active
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-black/35 p-2.5">
                        <div className="text-[9px] font-bold uppercase text-emerald-300">
                          Closed-Loop Citizen Audit
                        </div>
                        <div className="mt-0.5 font-bold text-white">
                          {cagReport.citizenRepairConfirmed
                            ? 'Confirmed Clear by Citizen ✓'
                            : cagReport.status === 'resolved'
                            ? 'Awaiting Citizen Sign-Off'
                            : 'Active Repair In Progress'}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Live Road Score: <strong className="text-cyan-300">{outcomes.roadAccessibility.scorePct}%</strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Interactive Judge Action Buttons */}
                  <div className="space-y-2 border-t border-white/10 pt-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Try the live closed-loop right now (updates stored backend &amp; KPIs above):
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {cagReport.status !== 'resolved' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleResolveCag}
                          className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-400 px-4 text-xs font-extrabold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>1. Attach After-Repair Proof &amp; Resolve</span>
                        </button>
                      ) : !cagReport.citizenRepairConfirmed ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCitizenConfirmCag(true)}
                          className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 text-xs font-extrabold text-slate-950 hover:bg-emerald-300 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>2. Citizen Confirm Repair Worked (+Score!)</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCitizenConfirmCag(false)}
                          className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-500/15 px-4 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>Reset / Reopen Closed-Loop Demo</span>
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* SECTION 3: 6 FOCUSED, CONNECTED MODULES (ZERO BLOAT BENTO GRID) */}
        <section id="modules" className="scroll-mt-20 space-y-5">
          <div>
            <div className="hud-mono text-[11px] font-extrabold uppercase tracking-wider text-cyan-300">
              One Connected City Architecture · Six Focused Modules
            </div>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Every Feature Earns Its Place Against Davangere’s Real Problems
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {modules.map((m) => (
              <Link
                key={m.num}
                href={m.href}
                className={`group flex flex-col justify-between rounded-2xl border bg-slate-950/75 p-5 transition-all hover:-translate-y-0.5 hover:bg-slate-900/90 ${m.accent}`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 border border-white/10">
                      {m.icon}
                    </span>
                    <span className="hud-mono rounded-full bg-white/5 px-2.5 py-0.5 text-[10px] font-bold text-slate-300 border border-white/10">
                      {m.badge}
                    </span>
                  </div>
                  <div>
                    <div className="hud-mono text-[10px] font-bold text-slate-500">MODULE {m.num}</div>
                    <h3 className="text-base font-extrabold text-white group-hover:text-cyan-200">
                      {m.title}
                    </h3>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">{m.desc}</p>
                </div>

                <div className="mt-4 flex items-center gap-1.5 text-xs font-extrabold text-cyan-300">
                  <span>{m.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* SECTION 4: HONEST DATA GOVERNANCE (WHY JUDGES TRUST THIS TEAM) */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                <ShieldCheck className="h-4 w-4" />
                Engineering Honesty &amp; Municipal Integration Boundaries
              </div>
              <h2 className="mt-1 text-xl font-extrabold text-white">
                Zero Fabricated Government APIs. Clear Boundaries Between Live, Demo &amp; Pending.
              </h2>
            </div>
            <div className="flex gap-2">
              <a
                href="/api/citypulse?format=csv"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-400 px-3.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-300"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Open CSV</span>
              </a>
              <a
                href="/api/citypulse"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                <span>Open JSON</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3 text-xs">
            <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/20 p-4 space-y-1.5">
              <div className="hud-mono text-[10px] font-extrabold uppercase text-emerald-300">
                ✓ LIVE &amp; PERSISTED IN APP NOW
              </div>
              <ul className="space-y-1 text-slate-200">
                <li>• Real OSM Davangere roads, 30 landmarks &amp; Esri satellite</li>
                <li>• Citizen reports, Indian Road AI, 120m duplicate guard</li>
                <li>• Before/After proof, citizen sign-off &amp; live KPI scores</li>
                <li>• Missed waste tickets, GVP hotspots &amp; BESCOM notices</li>
                <li>• Verified 108/112/100/101/1912 emergency contacts</li>
              </ul>
            </div>

            <div className="rounded-xl border border-amber-400/35 bg-amber-950/20 p-4 space-y-1.5">
              <div className="hud-mono text-[10px] font-extrabold uppercase text-amber-300">
                ⚑ CLEARLY LABELLED DEMO SIMULATION
              </div>
              <ul className="space-y-1 text-slate-200">
                <li>• 24 road-aligned Davangere corridor buses (14 routes)</li>
                <li>• 6 door-to-door SWM auto-tippers + 2 bulk compactors</li>
                <li>• 8 clickable 108 ambulance units (Engaged / Available)</li>
                <li>• Seed CAG MCC A Block &amp; corridor showcase records</li>
                <li>• Controlled 8-step Waste Radar &amp; 6-step CAG stage tour</li>
              </ul>
            </div>

            <div className="rounded-xl border border-rose-400/35 bg-rose-950/20 p-4 space-y-1.5">
              <div className="hud-mono text-[10px] font-extrabold uppercase text-rose-300">
                ⊘ HONESTLY MARKED UNAVAILABLE (AWAITING MOU)
              </div>
              <ul className="space-y-1 text-slate-200">
                <li>• DSCL One City One App live ICCC SWM GPS feed</li>
                <li>• Official KSRTC live bus telemetry &amp; confirmed timetables</li>
                <li>• Live 108 Arogya Kavacha CAD dispatch feed</li>
                <li>• Live BESCOM feeder SCADA &amp; city CCTV camera feeds</li>
                <li>• Strictly deferred: Smart Parking (already DSCL active)</li>
              </ul>
            </div>
          </div>
        </section>

        {/* SECTION 5: 5-MINUTE HACKATHON STAGE PLAYBOOK */}
        <section id="pitch" className="scroll-mt-20 space-y-5">
          <div>
            <div className="hud-mono text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
              Judge Presentation Playbook · Ready For Stage
            </div>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              The 5-Minute 1st-Place Demonstration Flow
            </h2>
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {STAGE_SCRIPT.map((item) => (
              <div
                key={item.step}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-slate-950/80 p-4 space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="hud-mono rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-extrabold text-cyan-200">
                      BEAT {item.step}
                    </span>
                    <span className="hud-mono text-[10px] text-slate-400">{item.time}</span>
                  </div>
                  <h3 className="text-sm font-extrabold text-white">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-300">{item.script}</p>
                </div>

                {item.href.startsWith('/api/') ? (
                  <a
                    href={item.href}
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-300 hover:underline"
                  >
                    <span>{item.cta}</span>
                    <Download className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold text-cyan-300 hover:underline"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* CLEAN FOOTER */}
      <footer className="border-t border-white/10 bg-slate-950/90 py-8 text-xs text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <div>
            <strong className="text-white">DAVANGERE ONE</strong> · Independent Civic Prototype for Davangere, Karnataka (Not affiliated with DSCL / DCC / KSRTC / BESCOM).
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/map" className="hover:text-white">
              3D City Map
            </Link>
            <Link href="/citypulse" className="hover:text-white">
              CityPulse Audit
            </Link>
            <Link href="/ambulance" className="hover:text-white">
              108 Ambulance Portal
            </Link>
            <a href="/api/citypulse" className="hover:text-white">
              Open JSON API
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
