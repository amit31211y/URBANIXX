'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Award,
  Box,
  Bus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Globe,
  HelpCircle,
  Pause,
  Play,
  Recycle,
  RotateCcw,
  Satellite,
  ShieldCheck,
  Siren,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { ROAD_SEGMENTS } from '@/data/davangereGeo';
import { DAVANGERE_WASTE_STREETS } from '@/data/davangereWasteData';
import { computeCityPulseOutcomes } from '@/domain/cityPulseOutcomes';
import { calculatePriorityScore } from '@/domain/priorityScore';
import type { CivicReport, GarbageVulnerablePoint } from '@/domain/types';
import type {
  MissedCollectionTicket,
  UtilityOutageNotice,
  WasteOpsOverrideState,
} from '@/domain/wasteTypes';
import {
  GeoSatelliteStreetModal,
  type GeoInspectionTarget,
} from './GeoSatelliteStreetModal';

interface PitchDeckClientProps {
  initialReports: CivicReport[];
  initialMissedTickets: MissedCollectionTicket[];
  initialOpsState: WasteOpsOverrideState;
  initialGvpHotspots: GarbageVulnerablePoint[];
  initialUtilityNotices: UtilityOutageNotice[];
  initialNowEpochMs: number;
}

const SLIDE_TITLES = [
  '1. CAG Audit Hook',
  '2. Live Before/After Proof',
  '3. Karnataka Architecture',
  '4. Global Benchmark Edge',
  '5. Live Demo Launchpad',
  '6. Pilot & Judge Q&A',
];

const JUDGE_QA = [
  {
    q: 'Q1: What if DSCL / KSRTC refuses to give you live GPS feeds?',
    a: 'We built an explicit adapter boundary (`NullLiveWasteProvider` & `NullLiveBusProvider`). Today Mode A honestly reports `UNAVAILABLE`, automatically degrading to ward timetables and citizen verification — zero fake GPS. For our 30-day Ward 29 pilot, a single ₹1,800 AIS-140/4G GPS dongle on 1 auto-tipper lights up live telemetry immediately while MOU access is finalized.',
  },
  {
    q: 'Q2: Davangere already has "One City One App" — why build DAVANGERE ONE?',
    a: 'CAG Report No. 11 of 2025 proved that construction and complaint intake are NOT enough: footpaths became obstructed after completion and only 30 of 85 projects had impact assessments. DAVANGERE ONE is the missing post-construction outcome-measurement layer (Indian Road AI + 120m duplicate guard + Before/After Citizen Sign-Off + Open CSV/JSON audit).',
  },
  {
    q: 'Q3: Why did you separate Waste Radar onto its own portal instead of putting garbage trucks with buses?',
    a: 'Real Karnataka municipal operations! In Davangere and across Karnataka, door-to-door SWM auto-tippers run strictly on the 6:30–11:00 AM morning shift, separate from 24×7 city buses and 108 ambulances. Combining them clogs transit maps and confuses citizens — separating them mirrors real DCC/KSRTC departmental boundaries.',
  },
  {
    q: 'Q4: How do you stop pranksters or fake reports flooding municipal officers?',
    a: 'Three layers: (1) AI Anti-Prank & Media Telemetry Guard checks uploaded photo/video resolution and frame entropy to block blank/meme uploads, (2) 120-meter Spatial Duplicate Guard forces nearby citizens to corroborate (+1) existing open tickets instead of creating duplicates, and (3) every citizen report starts `CITIZEN-SUBMITTED (unverified)` until verified.',
  },
  {
    q: 'Q5: How do Kannada-speaking senior citizens or low-literacy users benefit?',
    a: 'Full English, Kannada (ಕನ್ನಡ), and Hindi (हिंदी) UI localization, 1-tap verified 108/112/100/101/1912 dialers, saved home ward persistence (no repeated searching for morning garbage arrival or BESCOM power cuts), and Safer Walk routes avoiding broken footpaths.',
  },
  {
    q: 'Q6: What is the realistic cost & timeline to pilot this in Davangere?',
    a: 'Zero cost to citizens. A 30-day Ward 29 (Vidyanagara + MCC A Block) pilot costs under ₹50,000 using open-source PostGIS + MapLibre + 1 pilot GPS tracker + 500 field-labelled Davangere road photos to upgrade our local heuristic Indian Road AI classifier to a measured quantized ONNX model.',
  },
];

export function PitchDeckClient(props: PitchDeckClientProps) {
  const [slide, setSlide] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(300); // 5:00 exact hackathon stage clock
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [reports, setReports] = useState<CivicReport[]>(props.initialReports);
  const [sliderPct, setSliderPct] = useState<number>(50);
  const [busy, setBusy] = useState<boolean>(false);
  const [openQaIdx, setOpenQaIdx] = useState<number | null>(0);
  const [toast, setToast] = useState<string | null>(null);
  const [geoModalTarget, setGeoModalTarget] = useState<GeoInspectionTarget | null>(null);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') setSlide((s) => Math.min(SLIDE_TITLES.length - 1, s + 1));
      if (e.key === 'ArrowLeft') setSlide((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const timerColor =
    secondsLeft <= 30
      ? 'border-rose-400 bg-rose-500/20 text-rose-200'
      : secondsLeft <= 90
      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
      : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200';

  const handleResolveLive = async () => {
    if (!cagReport) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/reports/${cagReport.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'resolve_with_evidence',
          afterSummary:
            'MCC A Block water tank footpath cleared & flush interlocking tiles verified (>= 1.5m IRC-103 clear).',
          verifiedBy: 'DCC Engineering Field Inspector (Demo)',
          walkabilityDelta: 'Restored >= 1.5m IRC-103 corridor at MCC A Block',
          afterPhotoDataUrl: '/real-media/footpath-after-clean.jpg',
        }),
      });
      const json = (await res.json()) as { report?: CivicReport };
      if (res.ok && json.report) {
        setReports((prev) => prev.map((r) => (r.id === cagReport.id ? json.report! : r)));
        setSliderPct(84);
        setToast('After-repair footpath evidence attached! Now tap "2. Citizen Confirm" to watch scores jump!');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmLive = async (worked: boolean) => {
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
        setSliderPct(worked ? 92 : 22);
        setToast(
          worked
            ? 'LIVE PROOF COMPLETE: Road Accessibility & Civic SLA scores just recalculated!'
            : 'Reopened for re-inspection — closed-loop accountability verified!'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="architectural-grid min-h-screen bg-[#090A0B] text-[#F2F4F6] flex flex-col">
      {/* STAGE PRESENTER TOP CONTROL BAR */}
      <header className="sticky top-0 z-30 border-b border-white/[0.075] bg-[#090A0B]/90 backdrop-blur-xl px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-2.5 text-xs font-medium text-[#E6E9EC] hover:bg-white/[0.1]"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#22C58B]" />
              <span>3D City</span>
            </Link>
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#E5A93B]" />
              <span className="text-[13.5px] font-semibold tracking-[-0.02em] text-[#F2F4F6]">
                DAVANGERE ONE · 1st-Place Stage Presenter
              </span>
            </div>
          </div>

          {/* Slide Navigation Dots */}
          <div className="flex flex-wrap items-center gap-1 rounded-[10px] bg-black/45 p-0.5 ring-1 ring-white/[0.06]">
            {SLIDE_TITLES.map((title, idx) => (
              <button
                key={title}
                type="button"
                onClick={() => setSlide(idx)}
                className={`rounded-[8px] px-2.5 py-1 text-[10.5px] font-medium transition-colors ${
                  slide === idx
                    ? 'bg-[#F2F4F6] font-semibold text-[#090A0B]'
                    : 'text-[#8B949E] hover:text-[#F2F4F6]'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>

          {/* Live 5:00 Hackathon Stage Countdown Timer */}
          <div className="flex items-center gap-1.5">
            <div
              className={`hud-mono inline-flex h-8 items-center gap-1.5 rounded-[10px] border px-3 text-xs font-semibold ${timerColor}`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>
                {mm}:{ss}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="inline-flex h-8 items-center gap-1 rounded-[10px] bg-[#22C58B] px-3 text-xs font-semibold text-[#06120D] hover:bg-[#2BD99B]"
            >
              {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{timerRunning ? 'Pause' : 'Start 5:00'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setSecondsLeft(300);
              }}
              aria-label="Reset 5 minute timer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-white/[0.09] bg-white/[0.04] text-[#9DA4AE] hover:bg-white/[0.1] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* WIDESCREEN STAGE SLIDE CANVAS */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        {toast && (
          <div className="mb-4 rounded-[12px] border border-[#22C58B]/35 bg-[#22C58B]/10 px-4 py-2.5 text-xs font-medium text-[#F2F4F6]">
            ✓ {toast}
          </div>
        )}

        {/* SLIDE 1: THE CAG AUDIT HOOK — Editorial Serif Presentation */}
        {slide === 0 && (
          <div className="studio-panel space-y-6 rounded-[24px] p-7 sm:p-11">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-white/[0.04] px-3.5 py-1 text-[11px] font-medium text-[#9DA4AE]">
              <Award className="h-3.5 w-3.5 text-[#22C58B]" />
              <span className="hud-mono">SLIDE 1 / 6 (0:00 – 0:45) · GROUNDED IN CAG REPORT NO. 11 OF 2025</span>
            </div>
            <h1 className="font-editorial text-4xl text-[#F2F4F6] sm:text-6xl leading-[1.06]">
              Davangere built Smart Roads.{' '}
              <span className="italic text-[#22C58B]">
                Nobody measured if citizens could still walk on them.
              </span>
            </h1>
            <p className="max-w-3xl text-sm sm:text-[15px] text-[#9DA4AE] leading-relaxed">
              Tabled in Parliament on <strong className="text-[#F2F4F6]">29 January 2026</strong>, the CAG audit of Karnataka’s Smart Cities Mission documented the exact operational gaps we engineered <strong className="text-[#F2F4F6]">DAVANGERE ONE</strong> to close:
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="studio-card rounded-[16px] p-4">
                <div className="hud-mono text-3xl font-semibold text-[#E5484D]">30 / 85</div>
                <div className="mt-1.5 text-xs font-semibold text-[#F2F4F6]">Completed Projects Audited</div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#8B949E]">
                  55 completed Davangere projects lacked impact assessments; none benchmarked baseline metrics.
                </p>
              </div>
              <div className="studio-card rounded-[16px] p-4">
                <div className="hud-mono text-3xl font-semibold text-[#E5A93B]">&lt; 1.2m</div>
                <div className="mt-1.5 text-xs font-semibold text-[#F2F4F6]">MCC A Block Footpath</div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#8B949E]">
                  CAG recorded post-construction footpath obstructions failing IRC-103 pedestrian continuity.
                </p>
              </div>
              <div className="studio-card rounded-[16px] p-4">
                <div className="hud-mono text-3xl font-semibold text-[#F2F4F6]">Re-Dug</div>
                <div className="mt-1.5 text-xs font-semibold text-[#F2F4F6]">Missing Utility Ducts</div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#8B949E]">
                  Uncoordinated UGD, water, BESCOM &amp; fiber digging repeatedly damages newly paved roads.
                </p>
              </div>
              <div className="studio-card rounded-[16px] p-4">
                <div className="hud-mono text-3xl font-semibold text-[#22C58B]">6:30–11</div>
                <div className="mt-1.5 text-xs font-semibold text-[#F2F4F6]">Morning SWM Visibility</div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#8B949E]">
                  Waste tracking not fully integrated with ICCC; residents wait daily without arrival ETAs or QR proof.
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/40 p-3 text-xs text-cyan-200">
              <strong>Speaker Cue:</strong> &ldquo;We didn’t guess Davangere’s problems — we pulled them directly from Parliament’s January 2026 CAG audit. Let me prove our closed-loop fix live right now.&rdquo;
            </div>
          </div>
        )}

        {/* SLIDE 2: LIVE CLOSED-LOOP BEFORE/AFTER PROOF (GENUINE KARNATAKA FOOTPATH PHOTOS!) */}
        {slide === 1 && (
          <div className="space-y-5 rounded-3xl border border-emerald-400/35 bg-slate-950/90 p-6 sm:p-8 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="hud-mono text-xs font-extrabold text-emerald-300">
                  SLIDE 2 / 6 (0:45 – 1:45) · LIVE CLOSED-LOOP PROOF ON STAGE
                </div>
                <h2 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
                  MCC A Block Footpath: Before/After Evidence → Live CITYPULSE Score Jump
                </h2>
              </div>
              <div className="flex gap-2">
                <div className="rounded-xl border border-cyan-400/40 bg-cyan-950/50 px-3 py-1.5 text-center">
                  <div className="text-[9px] font-bold text-cyan-300">ROAD ACCESS</div>
                  <div className="hud-mono text-xl font-black text-white">
                    {outcomes.roadAccessibility.scorePct}%
                  </div>
                </div>
                <div className="rounded-xl border border-violet-400/40 bg-violet-950/50 px-3 py-1.5 text-center">
                  <div className="text-[9px] font-bold text-violet-300">CIVIC SLA</div>
                  <div className="hud-mono text-xl font-black text-white">
                    {outcomes.civicResolution.scorePct}%
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-2.5">
                <div className="relative h-72 w-full overflow-hidden rounded-2xl border border-white/15 bg-black select-none">
                  {/* Base: BEFORE broken obstructed Karnataka footpath */}
                  <img
                    src="/real-media/feed-damaged-footpath.jpg"
                    alt="Before repair: broken Karnataka interlocking footpath blocked by bollards"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  {/* Clipped: AFTER genuine clean Karnataka paved footpath with Kannada green sign */}
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
                  >
                    <img
                      src="/real-media/footpath-after-clean.jpg"
                      alt="After repair: clean wide Karnataka interlocking paved footpath with shade trees"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_#fff]"
                    style={{ left: `${sliderPct}%` }}
                  >
                    <div className="absolute top-1/2 -left-4 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-slate-950 text-xs font-black text-cyan-300">
                      ⇄
                    </div>
                  </div>
                  <span className="hud-mono absolute left-3 top-3 rounded-lg bg-emerald-500/95 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                    AFTER · ≥ 1.5m IRC-103 CLEAR FOOTPATH
                  </span>
                  <span className="hud-mono absolute right-3 top-3 rounded-lg bg-rose-600/95 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                    BEFORE · OBSTRUCTED FOOTPATH
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="hud-mono text-[10px] font-bold text-rose-300">BEFORE</span>
                  <input
                    type="range"
                    aria-label="Drag to compare Before and After Karnataka Footpath"
                    min={5}
                    max={95}
                    value={sliderPct}
                    onChange={(e) => setSliderPct(Number(e.target.value))}
                    className="h-1.5 flex-1 cursor-ew-resize accent-emerald-400"
                  />
                  <span className="hud-mono text-[10px] font-bold text-emerald-300">AFTER</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                  <span>Real Creative Commons Karnataka footpath photos (Wikimedia Commons) demonstrating before/after audit verification.</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setGeoModalTarget({
                          coordinate: [75.9144, 14.4552],
                          label: 'MCC A Block Water Tank · CAG Footpath Site',
                          subtitle: 'Live 360° Google Street View — Ward 21, Davangere',
                          initialMode: 'sv',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#34D399] px-2.5 py-1 text-[10px] font-extrabold text-[#08100D] hover:bg-emerald-300"
                    >
                      <Globe className="h-3 w-3" /> 360° Street View Live
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGeoModalTarget({
                          coordinate: [75.9144, 14.4552],
                          label: 'MCC A Block Water Tank · HD Satellite View',
                          subtitle: 'Ward 21 · Davangere Smart City Audit Site',
                          initialMode: 'k',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25"
                    >
                      <Satellite className="h-3 w-3" /> HD Satellite
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-white/10 bg-slate-900/70 p-4 space-y-3">
                {cagReport && (
                  <>
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="hud-mono rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                          PRIORITY {calculatePriorityScore(cagReport.priorityInputs, null).effectiveScore}/100
                        </span>
                        <span className="hud-mono rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-200">
                          {cagReport.status.replace('_', ' ')}
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-white">{cagReport.title}</h3>
                      <p className="text-xs text-slate-300">
                        <strong>Indian Road AI:</strong> Auto-routed to{' '}
                        <span className="text-cyan-300">{cagReport.assignedDepartment}</span> (
                        {cagReport.slaHours ?? 36}h SLA) with 120m spatial duplicate guard active.
                      </p>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-white/10">
                      <div className="text-[10px] font-bold uppercase text-amber-300">
                        Click live during your pitch — mutates real backend API:
                      </div>
                      {cagReport.status !== 'resolved' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleResolveLive}
                          className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-400 text-xs font-extrabold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>1. Attach After-Repair Proof &amp; Resolve</span>
                        </button>
                      ) : !cagReport.citizenRepairConfirmed ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleConfirmLive(true)}
                          className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-400 text-xs font-extrabold text-slate-950 hover:bg-emerald-300 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>2. Citizen Confirm Worked (Watch Score Jump!)</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleConfirmLive(false)}
                          className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-500/15 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>Reset / Reopen Proof Demo</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SLIDE 3: KARNATAKA-AUTHENTIC SEPARATED ARCHITECTURE */}
        {slide === 2 && (
          <div className="space-y-6 rounded-3xl border border-white/15 bg-slate-950/90 p-6 sm:p-10 shadow-2xl">
            <div className="hud-mono text-xs font-extrabold text-cyan-300">
              SLIDE 3 / 6 (1:45 – 2:35) · DOMAIN-AUTHENTIC SEPARATED ARCHITECTURE
            </div>
            <h2 className="text-3xl font-extrabold text-white">
              One Intelligence Core. Clean Operational Separation Built for Real Karnataka Cities.
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-cyan-400/35 bg-cyan-950/20 p-5 space-y-2">
                <div className="flex items-center gap-2 text-cyan-300 font-extrabold">
                  <Bus className="h-5 w-5" /> 24×7 Transit &amp; 108 Emergency Twin (`/`)
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Real OSM 3D Davangere roads, 30 landmarks, 14 bus routes, BMTC-style Conveyance timings, 8 clickable 108 ambulances, and BESCOM/Fiber outage fix times — <strong>zero morning garbage vehicles mixed into transit traffic</strong>.
                </p>
              </div>
              <div className="rounded-2xl border border-lime-400/40 bg-lime-950/25 p-5 space-y-2">
                <div className="flex items-center gap-2 text-lime-300 font-extrabold">
                  <Recycle className="h-5 w-5" /> Separate Morning-Shift Waste Radar (`/waste`)
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Dedicated <strong>6:30–11:00 AM Karnataka SWM portal</strong>. Separates door-to-door auto-tippers from bulk compactors, enforces Mangaluru-style 5-state QR verification (passing != collected), stale GPS fallback, and Jo’trash GVP stormwater drain hotspots.
                </p>
              </div>
              <div className="rounded-2xl border border-violet-400/35 bg-violet-950/20 p-5 space-y-2">
                <div className="flex items-center gap-2 text-violet-300 font-extrabold">
                  <Activity className="h-5 w-5" /> CITYPULSE Open-Data Audit (`/citypulse`)
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Measures live Road Accessibility, Waste Reliability, and Department SLA performance directly from stored records — with 1-click CSV &amp; JSON Open Data export.
                </p>
              </div>
              <div className="rounded-2xl border border-amber-400/35 bg-amber-950/20 p-5 space-y-2">
                <div className="flex items-center gap-2 text-amber-300 font-extrabold">
                  <ShieldCheck className="h-5 w-5" /> Zero Fabricated Live Government APIs
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Every simulated feed is badged <code className="text-amber-300">DEMO DATA</code>; unauthorised DSCL/KSRTC feeds report <code className="text-rose-300">UNAVAILABLE</code>; stale GPS (&gt; 120s) reverts to timetable fallback automatically.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* SLIDE 4: NATIONAL & INTERNATIONAL BENCHMARK EDGE */}
        {slide === 3 && (
          <div className="space-y-6 rounded-3xl border border-white/15 bg-slate-950/90 p-6 sm:p-10 shadow-2xl">
            <div className="hud-mono text-xs font-extrabold text-amber-300">
              SLIDE 4 / 6 (2:35 – 3:25) · PROVEN NATIONAL &amp; GLOBAL BENCHMARKS
            </div>
            <h2 className="text-3xl font-extrabold text-white">
              Adapted From Award-Winning Municipal Systems — Zero Gimmicks Copied.
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/15 text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="py-2.5 pr-3">Benchmark</th>
                    <th className="py-2.5 px-3">Proven Mechanism Adopted</th>
                    <th className="py-2.5 pl-3">What We Rejected (No BS)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-slate-200">
                  <tr>
                    <td className="py-3 pr-3 font-extrabold text-cyan-300">UYIR 2025 &amp; IISc Urban Vision</td>
                    <td className="py-3 px-3">Indian road/footpath/utility-cut AI defect classification &amp; SLA routing</td>
                    <td className="py-3 pl-3 text-slate-400">Claiming city-wide deep-learning accuracy without field labels</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-extrabold text-lime-300">Mangaluru NIUA &amp; Jo’trash</td>
                    <td className="py-3 px-3">Strict 5-state QR verification + GVP drain-blockage hotspot map</td>
                    <td className="py-3 pl-3 text-slate-400">Marking houses served just because a truck drove nearby</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-extrabold text-emerald-300">Indore 311 &amp; Pune PMC CARE</td>
                    <td className="py-3 px-3">120m duplicate guard, dept SLA scorecards &amp; BESCOM/Fiber fix ETAs</td>
                    <td className="py-3 pl-3 text-slate-400">Duplicating DSCL’s active Smart Parking project</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-extrabold text-violet-300">Taipei Open Data &amp; Shaping Power</td>
                    <td className="py-3 px-3">Open CSV/JSON civic export + surveyed Safer Walk routing</td>
                    <td className="py-3 pl-3 text-slate-400">Unsupported predictive crime AI &amp; fake weather heatmaps</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SLIDE 5: LIVE 1-CLICK STAGE DEMO LAUNCHPAD */}
        {slide === 4 && (
          <div className="space-y-6 rounded-3xl border border-cyan-400/35 bg-slate-950/90 p-6 sm:p-10 shadow-2xl">
            <div className="hud-mono text-xs font-extrabold text-cyan-300">
              SLIDE 5 / 6 (3:25 – 4:15) · LIVE STAGE DEMO LAUNCHPAD
            </div>
            <h2 className="text-3xl font-extrabold text-white">
              Click Any Module to Demonstrate Live on Stage
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Link
                href="/"
                className="group rounded-2xl border border-cyan-400/40 bg-cyan-950/30 p-5 space-y-2 hover:bg-cyan-900/40"
              >
                <Box className="h-7 w-7 text-cyan-300" />
                <div className="text-base font-extrabold text-white">3D City &amp; Transit</div>
                <p className="text-xs text-slate-300">30 landmarks, 14 bus routes, BMTC timings &amp; BESCOM Hub.</p>
                <div className="inline-flex items-center gap-1 text-xs font-extrabold text-cyan-300">
                  Launch Live <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </Link>
              <Link
                href="/waste"
                className="group rounded-2xl border border-lime-400/40 bg-lime-950/30 p-5 space-y-2 hover:bg-lime-900/40"
              >
                <Recycle className="h-7 w-7 text-lime-300" />
                <div className="text-base font-extrabold text-white">Morning Waste Portal</div>
                <p className="text-xs text-slate-300">6:30–11 AM SWM tippers, QR proof &amp; GVP drain hotspots.</p>
                <div className="inline-flex items-center gap-1 text-xs font-extrabold text-lime-300">
                  Launch Live <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </Link>
              <Link
                href="/citypulse"
                className="group rounded-2xl border border-emerald-400/40 bg-emerald-950/30 p-5 space-y-2 hover:bg-emerald-900/40"
              >
                <Activity className="h-7 w-7 text-emerald-300" />
                <div className="text-base font-extrabold text-white">CityPulse Audit</div>
                <p className="text-xs text-slate-300">CAG closure matrix, dept SLAs &amp; 1-click Open CSV export.</p>
                <div className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-300">
                  Launch Live <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </Link>
              <Link
                href="/ambulance"
                className="group rounded-2xl border border-rose-400/40 bg-rose-950/30 p-5 space-y-2 hover:bg-rose-900/40"
              >
                <Siren className="h-7 w-7 text-rose-400" />
                <div className="text-base font-extrabold text-white">108 Fleet Portal</div>
                <p className="text-xs text-slate-300">8 ambulance units, direct lines &amp; verified 108/112/100/101.</p>
                <div className="inline-flex items-center gap-1 text-xs font-extrabold text-rose-300">
                  Launch Live <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </Link>
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/?tab=utilities"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-4 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
              >
                <Zap className="h-4 w-4" /> Jump Directly to BESCOM &amp; Fiber Outage Hub
              </Link>
              <button
                type="button"
                onClick={() =>
                  setGeoModalTarget({
                    coordinate: [75.9212, 14.4633],
                    label: 'Davangere City Center · Jayadeva Circle (All 36 Layouts)',
                    subtitle: 'Live Google 360° Street View & HD Satellite Proof on Stage',
                    initialMode: 'sv',
                  })
                }
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#34D399] px-4 text-xs font-extrabold text-[#08100D] hover:bg-emerald-300"
              >
                <Globe className="h-4 w-4" /> Pop Open 360° Street View &amp; Satellite
              </button>
              <a
                href="/api/citypulse?format=csv"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-400 px-4 text-xs font-extrabold text-slate-950 hover:bg-emerald-300"
              >
                <Download className="h-4 w-4" /> Download Live Open-Data CSV
              </a>
            </div>
          </div>
        )}

        {/* SLIDE 6: 30-DAY WARD 29 PILOT & KILLER JUDGE Q&A ARSENAL */}
        {slide === 5 && (
          <div className="space-y-5 rounded-3xl border border-amber-400/35 bg-slate-950/90 p-6 sm:p-8 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="hud-mono text-xs font-extrabold text-amber-300">
                  SLIDE 6 / 6 (4:15 – 5:00) · 30-DAY PILOT ROADMAP &amp; JUDGE Q&amp;A ARSENAL
                </div>
                <h2 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
                  Ready for Ward 29 DSCL Pilot Tomorrow — Plus Knockout Judge Q&amp;A
                </h2>
              </div>
              <span className="hud-mono rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-extrabold text-emerald-300 border border-emerald-400/40">
                ₹0 CITIZEN COST · &lt; ₹50K PILOT
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-3 text-xs">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                <div className="hud-mono text-[10px] font-extrabold text-cyan-300">WEEK 1–2</div>
                <div className="font-bold text-white mt-0.5">PostGIS + 1 Ward 29 GPS Tipper</div>
                <p className="mt-1 text-slate-300">Connect 1 real Vidyanagara tipper + MCC A Block footpath audit baseline.</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                <div className="hud-mono text-[10px] font-extrabold text-emerald-300">WEEK 3</div>
                <div className="font-bold text-white mt-0.5">500 Davangere Road Photos</div>
                <p className="mt-1 text-slate-300">Train quantized Indian Road AI model on real Davangere potholes &amp; footpaths.</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                <div className="hud-mono text-[10px] font-extrabold text-amber-300">WEEK 4</div>
                <div className="font-bold text-white mt-0.5">DCC Commissioner Outcome Brief</div>
                <p className="mt-1 text-slate-300">Publish first 30-day verified Road Access, SWM &amp; SLA impact report.</p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-300">
                <HelpCircle className="h-4 w-4" />
                Click Any Tough Judge Question for Your 20-Second Knockout Answer:
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                {JUDGE_QA.map((item, idx) => {
                  const open = openQaIdx === idx;
                  return (
                    <div
                      key={item.q}
                      className={`rounded-xl border p-3 transition-colors ${
                        open
                          ? 'border-cyan-400/50 bg-cyan-950/30'
                          : 'border-white/10 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenQaIdx(open ? null : idx)}
                        className="flex w-full items-start justify-between gap-2 text-left text-xs font-extrabold text-white"
                      >
                        <span>{item.q}</span>
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300 mt-0.5" />
                      </button>
                      {open && (
                        <p className="mt-2 border-t border-white/10 pt-2 text-[11px] leading-relaxed text-emerald-100">
                          {item.a}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* BOTTOM PREV / NEXT STAGE CONTROLS */}
        <div className="mt-6 flex items-center justify-between">
          <button
            type="button"
            disabled={slide === 0}
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-bold text-white hover:bg-white/15 disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" /> Previous Slide
          </button>

          <div className="hud-mono text-xs text-slate-400">
            {SLIDE_TITLES[slide]} · Use ← / → Keyboard Arrows
          </div>

          <button
            type="button"
            disabled={slide === SLIDE_TITLES.length - 1}
            onClick={() => setSlide((s) => Math.min(SLIDE_TITLES.length - 1, s + 1))}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-cyan-400 px-5 text-xs font-extrabold text-slate-950 hover:bg-cyan-300 disabled:opacity-35"
          >
            Next Slide <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </main>
      <GeoSatelliteStreetModal
        target={geoModalTarget}
        onClose={() => setGeoModalTarget(null)}
      />
    </div>
  );
}
