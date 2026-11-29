'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Globe,
  Layers,
  PhoneCall,
  Recycle,
  Satellite,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { TiltStudioCard } from './TiltStudioCard';

interface HealthSnapshot {
  latencyMs: number;
  coverage: {
    areasAndLayouts: number;
    mappedRoadsAndLanes: number;
    landmarks3d: number;
    busRoutes: number;
    ambulanceUnits: number;
  };
  liveStore: {
    civicReports: number;
    activeGvpHotspots: number;
    activeUtilityOutages: number;
  };
}

interface StudioCinemaHeroProps {
  open: boolean;
  onEnter3D: () => void;
  onEnterSatellite: () => void;
  onEnterAtlas: () => void;
  onOpenStreetView: () => void;
}

/**
 * World-Class Cinematic 3D Entrance Stage floating cleanly over the LIVE orbiting
 * 3D Davangere Digital Twin. Disappears smoothly on enter — never replaces the live 3D app.
 */
export function StudioCinemaHero({
  open,
  onEnter3D,
  onEnterSatellite,
  onEnterAtlas,
  onOpenStreetView,
}: StudioCinemaHeroProps) {
  const [health, setHealth] = useState<HealthSnapshot | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HealthSnapshot | null) => {
        if (!cancelled && data?.coverage) setHealth(data);
      })
      .catch(() => {
        // graceful offline/fallback
      });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        e.preventDefault();
        onEnter3D();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onEnter3D]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="DAVANGERE ONE Studio Introduction"
      onClick={(e) => {
        if (e.target === e.currentTarget) onEnter3D();
      }}
      className="fixed inset-0 z-40 flex flex-col justify-between overflow-y-auto bg-gradient-to-t from-[#090A0B]/92 via-[#090A0B]/58 to-[#090A0B]/72 px-5 py-6 backdrop-blur-[3px] sm:px-10 sm:py-8"
    >
      {/* Top Bar: Minimal Swiss Monogram + Live Backend Health Pulse */}
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 studio-reveal">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-[#F2F4F6] text-xs font-extrabold tracking-tight text-[#090A0B] shadow-lg">
            D1
          </span>
          <div>
            <div className="text-[13.5px] font-semibold tracking-[-0.02em] text-[#F2F4F6]">
              DAVANGERE ONE
            </div>
            <div className="hud-mono text-[10px] text-[#8B949E]">
              SPATIAL CIVIC OS · KARNATAKA
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="studio-pill hidden items-center gap-2 rounded-full px-3 py-1.5 text-[10.5px] text-[#9DA4AE] md:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-[#22C58B] shadow-[0_0_8px_#22C58B]" />
            <span className="hud-mono">
              {health
                ? `LIVE API ${health.latencyMs}ms · ${health.coverage.areasAndLayouts} LAYOUTS · ${health.coverage.mappedRoadsAndLanes}+ LANES`
                : '3D TWIN ACTIVE · 36 LAYOUTS · 150+ LANES'}
            </span>
          </div>
          <button
            type="button"
            onClick={onEnter3D}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.06] px-4 text-xs font-medium text-[#F2F4F6] backdrop-blur-md hover:bg-white/[0.14]"
          >
            <span>Skip to 3D Map</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#22C58B]" />
          </button>
        </div>
      </div>

      {/* Center Editorial Hero — Transparent center lets the live orbiting 3D Davangere Twin shine behind! */}
      <div className="mx-auto my-auto flex w-full max-w-6xl flex-col items-start py-6">
        <div className="studio-reveal inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#0D0F12]/80 px-3.5 py-1 text-[11px] text-[#B8C0CA] backdrop-blur-md">
          <Sparkles className="h-3.5 w-3.5 text-[#22C58B]" />
          <span className="hud-mono tracking-wide">
            LIVE 3D DIGITAL TWIN · CAG REPORT NO. 11 OF 2025 BENCHMARK
          </span>
        </div>

        <h1 className="font-editorial studio-reveal-delay-1 mt-4 max-w-4xl text-5xl leading-[1.02] text-[#F2F4F6] drop-shadow-[0_8px_30px_rgba(0,0,0,0.65)] sm:text-7xl">
          Davangere, Alive in{' '}
          <span className="italic text-[#22C58B]">Three Dimensions.</span>
        </h1>

        <p className="studio-reveal-delay-2 mt-4 max-w-2xl text-sm leading-relaxed text-[#C4CCD6] sm:text-base">
          An architectural civic platform uniting Davangere’s 3D landmarks, HD Satellite lane
          mapping, 360° Street View, AI morning waste arrival prediction, bus transit, 108
          emergency telemetry, and open-data CAG audit proof.
        </p>

        {/* Primary Action Strip */}
        <div className="studio-reveal-delay-2 mt-6 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onEnter3D}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#F2F4F6] px-6 text-[13px] font-semibold text-[#090A0B] shadow-[0_12px_36px_rgba(242,244,246,0.2)] hover:bg-white"
          >
            <Compass className="h-4 w-4 text-[#090A0B]" />
            <span>Explore Live 3D City</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onEnterSatellite}
            className="studio-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-[13px] font-medium text-[#F2F4F6] hover:bg-[#191E24]"
          >
            <Satellite className="h-4 w-4 text-[#22C58B]" />
            <span>HD Satellite + Lanes</span>
          </button>

          <button
            type="button"
            onClick={onOpenStreetView}
            className="studio-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-[13px] font-medium text-[#F2F4F6] hover:bg-[#191E24]"
          >
            <Globe className="h-4 w-4 text-[#22C58B]" />
            <span>360° Street View</span>
          </button>

          <button
            type="button"
            onClick={onEnterAtlas}
            className="studio-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-[13px] font-medium text-[#F2F4F6] hover:bg-[#191E24]"
          >
            <Layers className="h-4 w-4 text-[#9DA4AE]" />
            <span>36 Areas Atlas</span>
          </button>
        </div>

        {/* 4 Interactive 3D-Tilting Studio Mission Cards */}
        <div className="studio-reveal-delay-3 mt-8 grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link href="/waste" className="block">
            <TiltStudioCard className="studio-panel h-full rounded-[18px] p-4 hover:border-white/[0.18]">
              <div className="flex items-center justify-between">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#22C58B]/15 text-[#22C58B]">
                  <Recycle className="h-4 w-4" />
                </span>
                <ArrowUpRight className="h-4 w-4 text-[#67707B]" />
              </div>
              <div className="mt-3 text-[13.5px] font-semibold text-[#F2F4F6]">
                Waste-AI Radar (AM)
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#9DA4AE]">
                3D, Satellite, 360° Street View &amp; doorstep AI arrival coach for 6:30–11 AM sweeps.
              </p>
            </TiltStudioCard>
          </Link>

          <Link href="/citypulse" className="block">
            <TiltStudioCard className="studio-panel h-full rounded-[18px] p-4 hover:border-white/[0.18]">
              <div className="flex items-center justify-between">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/[0.07] text-[#F2F4F6]">
                  <Activity className="h-4 w-4 text-[#22C58B]" />
                </span>
                <ArrowUpRight className="h-4 w-4 text-[#67707B]" />
              </div>
              <div className="mt-3 text-[13.5px] font-semibold text-[#F2F4F6]">
                CityPulse CAG Audit
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#9DA4AE]">
                Closed-loop MCC A Block proof, dept SLAs, GVP drain map &amp; 1-click Open CSV.
              </p>
            </TiltStudioCard>
          </Link>

          <Link href="/ambulance" className="block">
            <TiltStudioCard className="studio-panel h-full rounded-[18px] p-4 hover:border-white/[0.18]">
              <div className="flex items-center justify-between">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#E5484D]/15 text-[#E5484D]">
                  <PhoneCall className="h-4 w-4" />
                </span>
                <ArrowUpRight className="h-4 w-4 text-[#67707B]" />
              </div>
              <div className="mt-3 text-[13.5px] font-semibold text-[#F2F4F6]">
                108 Ambulance Fleet
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#9DA4AE]">
                8 ambulances with live status, direct unit lines, hospital corridors &amp; Street View.
              </p>
            </TiltStudioCard>
          </Link>

          <Link href="/pitch" className="block">
            <TiltStudioCard className="studio-panel h-full rounded-[18px] p-4 hover:border-white/[0.18]">
              <div className="flex items-center justify-between">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#E5A93B]/15 text-[#E5A93B]">
                  <Trophy className="h-4 w-4" />
                </span>
                <ArrowUpRight className="h-4 w-4 text-[#67707B]" />
              </div>
              <div className="mt-3 text-[13.5px] font-semibold text-[#F2F4F6]">
                1st-Place Stage Deck
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#9DA4AE]">
                5:00 timer, live Before/After footpath slider, 360° street proof &amp; Judge Q&amp;A.
              </p>
            </TiltStudioCard>
          </Link>
        </div>
      </div>

      {/* Bottom Whisper Cue */}
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 text-[11px] text-[#8B949E]">
        <span>Live 3D Davangere camera orbiting in background · Click anywhere or press Space to take full control</span>
        <span className="hud-mono">EN · ಕನ್ನಡ · हिंदी · ⌘K COMMAND</span>
      </div>
    </div>
  );
}
