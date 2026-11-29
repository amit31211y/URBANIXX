'use client';

import React from 'react';
import { ChevronLeft, ChevronRight, Presentation, X } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleContext';

export interface PresentationStep {
  step: number;
  title: string;
  caption: string;
}

export const PRESENTATION_STEPS: PresentationStep[] = [
  {
    step: 1,
    title: 'Overview: Davangere, Connected.',
    caption: 'Map-led landing experience with clear corridor coverage and honest DEMO disclosure.',
  },
  {
    step: 2,
    title: '3D Davangere City Map',
    caption: 'Interactive MapLibre 3D view with OpenStreetMap buildings, Kundavada Kere, and hospital landmarks.',
  },
  {
    step: 3,
    title: 'Bus Radar (Demo Simulation)',
    caption: 'Multiple buses animated smoothly along real Davangere roads with Mode A (Unavailable) vs Mode B (Demo).',
  },
  {
    step: 4,
    title: 'Select & Follow a Bus',
    caption: 'Inspect DVG-101A route progress, next stop, stop timeline, and camera follow mode.',
  },
  {
    step: 5,
    title: 'Explore a Bus Stop Passport',
    caption: 'Inspect shelter, seating, lighting, footpath, ramp, and safe crossing attributes at Jayadeva Circle.',
  },
  {
    step: 6,
    title: 'Street-to-Seat Walkability Router',
    caption: 'Compare Shortest vs Easier Walking with Dijkstra barrier penalties and exact Data-Confidence label.',
  },
  {
    step: 7,
    title: 'CityPulse Explainable Priority Score',
    caption: 'Inspect the 5-factor formula breakdown and verified Before/After repair evidence.',
  },
  {
    step: 8,
    title: 'Community Feed & Reporting',
    caption: 'Database-backed local feed, confirmations, comments, and live issue reporting.',
  },
  {
    step: 9,
    title: 'Emergency Connect (108 & Hospitals)',
    caption: 'One-tap verified 108 calling and hospital locations without fake dispatch claims.',
  },
  {
    step: 10,
    title: 'Switch Languages (EN / ಕನ್ನಡ / हिन्दी)',
    caption: 'Full three-language interface with self-hosted Inter, Noto Sans Kannada, and Noto Sans Devanagari.',
  },
];

interface PresentationTourBarProps {
  currentStepIndex: number;
  onSelectStep: (index: number) => void;
  onClose: () => void;
}

export function PresentationTourBar({
  currentStepIndex,
  onSelectStep,
  onClose,
}: PresentationTourBarProps) {
  const { t } = useLocale();
  const current = PRESENTATION_STEPS[currentStepIndex] ?? PRESENTATION_STEPS[0]!;

  return (
    <div
      role="region"
      aria-label={t.presentation.title}
      className="fixed bottom-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 rounded-2xl border-2 border-[#172B3A] bg-[#172B3A] px-4 py-3 text-white shadow-2xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E9A23B] text-[#172B3A]">
            <Presentation className="h-4 w-4" />
          </span>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#E9A23B]">
              {t.presentation.title} · {t.presentation.stepOf} {current.step} /{' '}
              {PRESENTATION_STEPS.length}
            </div>
            <div className="text-sm font-bold leading-snug">{current.title}</div>
            <div className="text-xs text-[#F4F5F1]/85">{current.caption}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentStepIndex === 0}
            onClick={() => onSelectStep(Math.max(0, currentStepIndex - 1))}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/25 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>{t.presentation.prev}</span>
          </button>
          <button
            type="button"
            disabled={currentStepIndex === PRESENTATION_STEPS.length - 1}
            onClick={() =>
              onSelectStep(Math.min(PRESENTATION_STEPS.length - 1, currentStepIndex + 1))
            }
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#E9A23B] px-3.5 py-1.5 text-xs font-bold text-[#172B3A] hover:opacity-90 disabled:opacity-40"
          >
            <span>{t.presentation.next}</span>
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.presentation.close}
            className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-white/25 px-2.5 text-white hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
