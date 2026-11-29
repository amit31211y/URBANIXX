'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Navigation,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  Siren,
  X,
} from 'lucide-react';
import type { LiveSimTelemetry } from '@/domain/trafficSimulator';
import type { CityAiMode } from '@/domain/types';
import { useLocale } from '@/i18n/LocaleContext';

export interface TourStepDef {
  step: number;
  title: string;
  caption: string;
}

export const JUDGE_TOUR_STEPS: TourStepDef[] = [
  {
    step: 1,
    title: 'STEP 1 — THE CAG PROBLEM: MCC A BLOCK FOOTPATH',
    caption:
      'CAG Report No. 11 of 2025 documented post-construction footpath obstruction at MCC A Block water tank (< 1.2m IRC-103) and incomplete impact assessments (30/85 projects).',
  },
  {
    step: 2,
    title: 'STEP 2 — CITIZEN REPORT + INDIAN ROAD AI + 120m DUPLICATE GUARD',
    caption:
      'UYIR + IISc Urban Vision + Indore 311: Photo defect classification auto-routes to DCC Engineering with SLA target while blocking duplicate spam within 120m.',
  },
  {
    step: 3,
    title: 'STEP 3 — CITYPULSE SLA, BEFORE/AFTER PROOF & CITIZEN SIGN-OFF',
    caption:
      'Attach After-Repair proof and tap Citizen Confirm — watch the live Road Accessibility & Civic SLA Outcome Scores update dynamically!',
  },
  {
    step: 4,
    title: 'STEP 4 — WASTE INTELLIGENCE: DOOR-TO-DOOR ETA & GVP HOTSPOTS',
    caption:
      'Mangaluru QR verification (GPS passing != collected), explainable numerical ETA, stale GPS fallback & Jo’trash stormwater drain GVP hotspots.',
  },
  {
    step: 5,
    title: 'STEP 5 — BUS RADAR, CONVEYANCE & 108 AMBULANCE CONNECT',
    caption:
      '14 Davangere bus routes with BMTC-style timings & onboard mode plus 8 clickable 3D ambulances with verified 108/112/100/101 emergency connect.',
  },
  {
    step: 6,
    title: 'STEP 6 — BESCOM/FIBER OUTAGES & /CITYPULSE OPEN-DATA AUDIT',
    caption:
      'Transparent BESCOM power & internet maintenance fix times + Taipei/Indore-style /citypulse executive dashboard with 1-click CSV & JSON export.',
  },
];

interface HudBottomBarProps {
  aiMode: CityAiMode;
  telemetry: LiveSimTelemetry;
  tourOpen: boolean;
  tourStepIndex: number;
  isPlaying: boolean;
  onSelectTourStep: (index: number) => void;
  onTogglePlay: () => void;
  onCloseTour: () => void;
  onQuickGps: () => void;
  onQuickEmergency: () => void;
}

export function HudBottomBar({
  aiMode,
  telemetry,
  tourOpen,
  tourStepIndex,
  isPlaying,
  onSelectTourStep,
  onTogglePlay,
  onCloseTour,
  onQuickGps,
  onQuickEmergency,
}: HudBottomBarProps) {
  const { t } = useLocale();

  useEffect(() => {
    if (!tourOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        onSelectTourStep(Math.min(JUDGE_TOUR_STEPS.length - 1, tourStepIndex + 1));
      } else if (e.key === 'ArrowLeft') {
        onSelectTourStep(Math.max(0, tourStepIndex - 1));
      } else if (e.key === 'Escape') {
        onCloseTour();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tourOpen, tourStepIndex, onSelectTourStep, onCloseTour]);

  if (tourOpen) {
    const step = JUDGE_TOUR_STEPS[tourStepIndex] ?? JUDGE_TOUR_STEPS[0]!;
    return (
      <div className="studio-panel fixed bottom-4 left-1/2 z-30 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 rounded-[18px] px-4 py-3.5 text-[#F2F4F6]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#22C58B]/15 text-[#22C58B] ring-1 ring-[#22C58B]/25">
              <Presentation className="h-4 w-4" />
            </span>
            <div>
              <div className="hud-mono text-[10px] font-medium uppercase tracking-wider text-[#22C58B]">
                {t.presentation.title.toUpperCase()} · {step.step} / {JUDGE_TOUR_STEPS.length}
              </div>
              <div className="mt-0.5 text-[13.5px] font-semibold tracking-[-0.01em] text-[#F2F4F6]">
                {step.title}
              </div>
              <div className="mt-0.5 text-[11.5px] leading-relaxed text-[#9DA4AE]">
                {step.caption}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {tourStepIndex === JUDGE_TOUR_STEPS.length - 1 && (
              <Link
                href="/citypulse"
                className="inline-flex h-8 items-center gap-1 rounded-[10px] bg-[#22C58B] px-3 text-xs font-semibold text-[#06120D] hover:bg-[#2BD99B]"
              >
                <Activity className="h-3.5 w-3.5" />
                <span>Open /citypulse</span>
              </Link>
            )}
            <button
              type="button"
              onClick={onTogglePlay}
              className="inline-flex h-8 items-center rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-2.5 text-[#E6E9EC] hover:bg-white/[0.1]"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              disabled={tourStepIndex === 0}
              onClick={() => onSelectTourStep(Math.max(0, tourStepIndex - 1))}
              className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-2.5 text-xs font-medium text-[#E6E9EC] hover:bg-white/[0.1] disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" /> {t.presentation.prev}
            </button>
            <button
              type="button"
              disabled={tourStepIndex === JUDGE_TOUR_STEPS.length - 1}
              onClick={() =>
                onSelectTourStep(Math.min(JUDGE_TOUR_STEPS.length - 1, tourStepIndex + 1))
              }
              className="inline-flex h-8 items-center gap-1 rounded-[10px] bg-[#F2F4F6] px-3 text-xs font-semibold text-[#090A0B] hover:bg-white disabled:opacity-35"
            >
              {t.presentation.next} <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onSelectTourStep(0)}
              className="inline-flex h-8 items-center rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-2 text-[#9DA4AE] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onCloseTour}
              aria-label={t.presentation.close}
              className="inline-flex h-8 items-center rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-2 text-[#9DA4AE] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Quiet, minimal Apple-Maps-grade bottom obsidian telemetry capsule
  const isHeavy = aiMode === 'normal' || telemetry.queuedVehicles > 10;

  return (
    <div className="studio-pill fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full px-4 py-1.5 text-xs">
      <div className="flex items-center gap-2">
        <span
          className={`h-2 w-2 rounded-full ${
            isHeavy
              ? 'bg-[#E5484D] shadow-[0_0_8px_rgba(229,72,77,0.7)]'
              : 'bg-[#22C58B] shadow-[0_0_8px_rgba(34,197,139,0.7)]'
          }`}
        />
        <span className="text-[12px] font-medium tracking-[-0.01em] text-[#F2F4F6]">
          {isHeavy ? t.hud.heavyTrafficStatus : t.hud.smoothAiStatus}
        </span>
      </div>

      <span className="hidden h-3.5 w-px bg-white/[0.1] sm:block" />

      <div className="hud-mono hidden items-center gap-3.5 text-[11px] sm:flex">
        <span className="text-[#8B949E]">
          {t.hud.waitLabel}{' '}
          <strong className={aiMode === 'smart_ai' ? 'text-[#22C58B]' : 'text-[#F2F4F6]'}>
            {telemetry.estimatedBusWaitMin}m
          </strong>
        </span>
        <span className="text-[#8B949E]">
          {t.hud.speedLabel}{' '}
          <strong className={aiMode === 'smart_ai' ? 'text-[#22C58B]' : 'text-[#F2F4F6]'}>
            {telemetry.avgBusSpeedKmh} km/h
          </strong>
        </span>
        <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[9.5px] font-medium text-[#9DA4AE]">
          DEMO SIM
        </span>
      </div>

      <span className="h-3.5 w-px bg-white/[0.1]" />

      <button
        type="button"
        onClick={onQuickGps}
        className="inline-flex h-7 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.05] px-2.5 text-[11px] font-medium text-[#E6E9EC] hover:bg-white/[0.11]"
      >
        <Navigation className="h-3 w-3 text-[#22C58B]" />
        <span>{t.hud.myGpsShort}</span>
      </button>

      <button
        type="button"
        onClick={onQuickEmergency}
        className="inline-flex h-7 items-center gap-1 rounded-full bg-[#E5484D]/90 px-2.5 text-[11px] font-semibold text-white hover:bg-[#E5484D]"
      >
        <Siren className="h-3 w-3" />
        <span>108</span>
      </button>
    </div>
  );
}
