'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  FileJson,
  Footprints,
  Globe,
  Recycle,
  RotateCcw,
  Satellite,
  ShieldCheck,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { ROAD_SEGMENTS } from '@/data/davangereGeo';
import { DAVANGERE_WASTE_STREETS } from '@/data/davangereWasteData';
import { computeCityPulseOutcomes } from '@/domain/cityPulseOutcomes';
import { calculatePriorityScore } from '@/domain/priorityScore';
import type { CivicReport, GarbageVulnerablePoint, LngLat } from '@/domain/types';
import type {
  MissedCollectionTicket,
  UtilityOutageNotice,
  WasteOpsOverrideState,
} from '@/domain/wasteTypes';
import {
  GeoSatelliteStreetModal,
  type GeoInspectionTarget,
} from './GeoSatelliteStreetModal';
import { PortalSatelliteMap, type PortalMapMarker } from './PortalSatelliteMap';
import { RepairMemoryPanel } from './RepairMemoryPanel';

interface CityPulseDashboardClientProps {
  initialReports: CivicReport[];
  initialMissedTickets: MissedCollectionTicket[];
  initialOpsState: WasteOpsOverrideState;
  initialGvpHotspots: GarbageVulnerablePoint[];
  initialUtilityNotices: UtilityOutageNotice[];
  initialNowEpochMs: number;
}

const BENCHMARKS = [
  {
    name: 'CAG Report No. 11 of 2025',
    origin: 'Parliament · 29 Jan 2026',
    role: 'Primary Davangere Audit',
    adopted: 'MCC A Block footpath IRC-103 tracking, utility road-cut SLA & 30/85 impact measurement layer.',
  },
  {
    name: 'UYIR Road Safety & IISc Urban Vision',
    origin: 'Coimbatore & Bengaluru · 2025',
    role: 'Indian Road AI',
    adopted: 'Indian pothole/footpath/drain hazard classification & highway/municipal repair escalation.',
  },
  {
    name: 'SMKC Civic Challenge & Indore 311',
    origin: 'Sangli & Indore · India',
    role: 'Civic GIS & SLA Ops',
    adopted: '120m spatial duplicate guard, ward cross-service analytics & department SLA tracking.',
  },
  {
    name: 'Mangaluru NIUA ICCC & Jo’trash',
    origin: 'Karnataka & Johannesburg',
    role: 'Waste Intelligence',
    adopted: 'Strict 5-state verification (GPS passing != collected) + GVP stormwater drain hotspots.',
  },
  {
    name: 'Pune PMC CARE · Taipei · Jakarta',
    origin: 'IEEE Smart Cities 2024–2025',
    role: 'Open-Data City Platform',
    adopted: 'Cross-department transparency, utility shutdown ETAs & 1-click JSON/CSV open-data export.',
  },
];

export function CityPulseDashboardClient(props: CityPulseDashboardClientProps) {
  const [reports, setReports] = useState<CivicReport[]>(props.initialReports);
  const [missedTickets, setMissedTickets] = useState<MissedCollectionTicket[]>(
    props.initialMissedTickets
  );
  const [opsState, setOpsState] = useState<WasteOpsOverrideState>(props.initialOpsState);
  const [gvpHotspots, setGvpHotspots] = useState<GarbageVulnerablePoint[]>(
    props.initialGvpHotspots
  );
  const [utilityNotices] = useState<UtilityOutageNotice[]>(props.initialUtilityNotices);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [streetModalTarget, setStreetModalTarget] = useState<GeoInspectionTarget | null>(null);
  const [mapFocus, setMapFocus] = useState<{ coord: LngLat; zoom?: number; seq: number } | null>(null);

  const openGeoInspector = (coord: LngLat, label: string, initialMode: 'sv' | 'k' | 'm' = 'sv') => {
    setStreetModalTarget({ coordinate: [...coord], label, initialMode });
  };

  const cityPulseMarkers = useMemo<PortalMapMarker[]>(() => {
    const repMarkers: PortalMapMarker[] = reports.slice(0, 14).map((r) => ({
      id: r.id,
      label: r.title.slice(0, 22),
      subtitle: `${r.category} · ${r.status}`,
      coordinate: r.coordinate,
      color: r.status === 'resolved' ? '#059669' : r.id === 'rep-cag-mcc-footpath' ? '#E11D48' : '#D97706',
      badge: r.id === 'rep-cag-mcc-footpath' ? 'CAG' : r.status === 'resolved' ? '✓' : '!',
      active: r.id === 'rep-cag-mcc-footpath',
    }));
    const gvpMarkers: PortalMapMarker[] = gvpHotspots.map((g) => ({
      id: g.id,
      label: g.name.slice(0, 18),
      subtitle: g.wardName,
      coordinate: g.coordinate,
      color: g.status === 'cleared_verified' ? '#047857' : '#B91C1C',
      badge: 'GVP',
    }));
    return [...repMarkers, ...gvpMarkers];
  }, [reports, gvpHotspots]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const outcomes = useMemo(
    () =>
      computeCityPulseOutcomes({
        segments: ROAD_SEGMENTS,
        reports,
        wasteStreets: DAVANGERE_WASTE_STREETS,
        missedTickets,
        opsState,
        gvpHotspots,
        utilityNotices,
        nowEpochMs: props.initialNowEpochMs,
      }),
    [reports, missedTickets, opsState, gvpHotspots, utilityNotices, props.initialNowEpochMs]
  );

  const cagFlagship = useMemo(
    () =>
      reports.find((r) => r.id === 'rep-cag-mcc-footpath') ??
      reports.find((r) => !r.isAuthorityNotice) ??
      null,
    [reports]
  );

  const handleResolveWithEvidence = async (reportId: string) => {
    setBusyId(reportId);
    try {
      const res = await fetch(`/api/reports/${reportId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'resolve_with_evidence',
          afterSummary:
            'Obstruction cleared, interlocking footpath tiles relaid flush & >= 1.5m IRC-103 continuous pedestrian corridor verified.',
          verifiedBy: 'DCC Engineering Field Inspector (Demo)',
          walkabilityDelta: 'Restored >= 1.5m IRC-103 width & removed MCC A Block barrier',
          afterPhotoDataUrl: '/real-media/footpath-after-clean.jpg',
        }),
      });
      const data = (await res.json()) as { report?: CivicReport; error?: string };
      if (res.ok && data.report) {
        setReports((prev) => prev.map((r) => (r.id === reportId ? data.report! : r)));
        showToast('Before/After proof attached & marked Resolved — now confirm as a Citizen to boost CITYPULSE!');
      } else {
        showToast(data.error ?? 'Could not update report.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCitizenConfirm = async (reportId: string, worked: boolean) => {
    setBusyId(reportId);
    try {
      const res = await fetch(`/api/reports/${reportId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'citizen_confirm_repair',
          worked,
          note: worked
            ? 'Verified on site: MCC A Block water tank footpath is now clear and safe for pedestrians.'
            : 'Obstruction returned after repair — reopened for DCC Engineering inspection.',
        }),
      });
      const data = (await res.json()) as { report?: CivicReport; error?: string };
      if (res.ok && data.report) {
        setReports((prev) => prev.map((r) => (r.id === reportId ? data.report! : r)));
        showToast(
          worked
            ? 'Citizen Confirmation recorded! Live CITYPULSE Road Accessibility & SLA Scores updated.'
            : 'Issue reopened for re-inspection — closed-loop accountability active.'
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleGvpAction = async (
    hotspotId: string,
    action: 'clear_gvp_hotspot' | 'report_gvp_recurrence'
  ) => {
    setBusyId(hotspotId);
    try {
      const res = await fetch('/api/waste', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, hotspotId }),
      });
      const data = (await res.json()) as {
        missedTickets?: MissedCollectionTicket[];
        opsState?: WasteOpsOverrideState;
        gvpHotspots?: GarbageVulnerablePoint[];
      };
      if (res.ok) {
        if (data.missedTickets) setMissedTickets(data.missedTickets);
        if (data.opsState) setOpsState(data.opsState);
        if (data.gvpHotspots) setGvpHotspots(data.gvpHotspots);
        showToast(
          action === 'clear_gvp_hotspot'
            ? 'GVP Hotspot verified cleared — Waste Service Reliability Score updated!'
            : 'Hotspot recurrence logged — escalated to DCC SWM Health Wing.'
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="architectural-grid min-h-screen bg-[#090A0B] text-[#F2F4F6]">
      {/* Studio Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.075] bg-[#090A0B]/88 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-3 text-xs font-medium text-[#E6E9EC] hover:bg-white/[0.1]"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#22C58B]" />
              <span>3D City &amp; Transit</span>
            </Link>
            <Link
              href="/waste"
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-3 text-xs font-medium text-[#E6E9EC] hover:bg-white/[0.1]"
            >
              <Recycle className="h-3.5 w-3.5 text-[#22C58B]" />
              <span>Waste (AM Shift)</span>
            </Link>
            <Link
              href="/pitch"
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-3 text-xs font-medium text-[#E6E9EC] hover:bg-white/[0.1]"
            >
              <span>1st-Place Pitch</span>
            </Link>
            <div className="pl-1">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#22C58B]" />
                <h1 className="text-sm font-semibold tracking-[-0.02em] text-[#F2F4F6] sm:text-[15px]">
                  DAVANGERE ONE · CITYPULSE Open-Data Intelligence
                </h1>
              </div>
              <p className="text-[11px] text-[#67707B]">
                Measured Civic Outcomes · CAG Report No. 11 of 2025 Audit Benchmark · Live Stored Records
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/citypulse?format=csv"
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-[#F2F4F6] px-3.5 text-xs font-semibold text-[#090A0B] hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Open CSV</span>
            </a>
            <a
              href="/api/citypulse"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-3 text-xs font-medium text-[#E6E9EC] hover:bg-white/[0.1]"
            >
              <FileJson className="h-3.5 w-3.5 text-[#22C58B]" />
              <span>Open JSON API</span>
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        {/* Editorial Page Hero */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.07] pb-6">
          <div>
            <div className="hud-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#22C58B]">
              OPEN CIVIC TELEMETRY · DAVANAGERE SMART CITY AUDIT
            </div>
            <h2 className="font-editorial mt-1.5 text-3xl text-[#F2F4F6] sm:text-5xl">
              Measured Outcomes, Not Unverified Claims.
            </h2>
          </div>
          <span className="hud-mono rounded-full border border-white/[0.09] bg-white/[0.04] px-3 py-1 text-[10px] font-medium text-[#9DA4AE]">
            DEMO + LIVE STORED RECORDS
          </span>
        </div>

        {/* Quiet Transparency Disclosure */}
        <div className="studio-card flex flex-wrap items-center justify-between gap-2 rounded-[14px] px-4 py-3 text-xs text-[#9DA4AE]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#E5A93B]" />
            <span>
              <strong className="text-[#F2F4F6]">Transparent Project Metrics:</strong> {outcomes.disclaimer}
            </span>
          </div>
        </div>

        {toast && (
          <div className="rounded-[12px] border border-[#22C58B]/35 bg-[#22C58B]/10 px-4 py-2.5 text-xs font-medium text-[#F2F4F6]">
            ✓ {toast}
          </div>
        )}

        {/* STAGE 8 FLAGSHIP: REPAIR MEMORY INFRASTRUCTURE INTELLIGENCE & 11-STEP JUDGE DEMO */}
        <section aria-label="Repair Memory Infrastructure Intelligence">
          <RepairMemoryPanel
            reports={reports}
            onReportsChange={setReports}
            onFocusCoordinate={(coord) => setMapFocus({ coord, zoom: 16.5, seq: Date.now() })}
          />
        </section>

        {/* 4 STUDIO OBSIDIAN KPI CARDS (Clean Swiss Precision, Zero Neon Rainbow Gradients!) */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="studio-card rounded-[16px] p-5">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#9DA4AE]">
              <span className="inline-flex items-center gap-1.5">
                <Footprints className="h-3.5 w-3.5 text-[#22C58B]" /> Road Accessibility
              </span>
              <span className="hud-mono text-[10px] text-[#67707B]">IRC-103</span>
            </div>
            <div className="hud-mono mt-3 text-4xl font-semibold tracking-tight text-[#F2F4F6]">
              {outcomes.roadAccessibility.scorePct}%
            </div>
            <p className="mt-2 text-[11px] text-[#8B949E]">
              {outcomes.roadAccessibility.clearAccessibleSegments}/
              {outcomes.roadAccessibility.surveyedSegments} surveyed clear ·{' '}
              <span className="font-medium text-[#22C58B]">
                {outcomes.roadAccessibility.resolvedConfirmedRepairs} verified fixed
              </span>{' '}
              · {outcomes.roadAccessibility.openObstructions} open
            </p>
          </div>

          <div className="studio-card rounded-[16px] p-5">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#9DA4AE]">
              <span className="inline-flex items-center gap-1.5">
                <Recycle className="h-3.5 w-3.5 text-[#22C58B]" /> Waste Reliability
              </span>
              <span className="hud-mono text-[10px] text-[#67707B]">SWM</span>
            </div>
            <div className="hud-mono mt-3 text-4xl font-semibold tracking-tight text-[#F2F4F6]">
              {outcomes.wasteReliability.scorePct}%
            </div>
            <p className="mt-2 text-[11px] text-[#8B949E]">
              {outcomes.wasteReliability.verifiedCollectionCount}/
              {outcomes.wasteReliability.scheduledStreets} QR/home verified ·{' '}
              <span className="font-medium text-[#E5A93B]">
                {outcomes.wasteReliability.activeGvpHotspots} active GVPs
              </span>{' '}
              ({outcomes.wasteReliability.drainRiskHotspots} drain-risk)
            </p>
          </div>

          <div className="studio-card rounded-[16px] p-5">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#9DA4AE]">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#22C58B]" /> Civic SLA Performance
              </span>
              <span className="hud-mono text-[10px] text-[#67707B]">311</span>
            </div>
            <div className="hud-mono mt-3 text-4xl font-semibold tracking-tight text-[#F2F4F6]">
              {outcomes.civicResolution.scorePct}%
            </div>
            <p className="mt-2 text-[11px] text-[#8B949E]">
              {outcomes.civicResolution.withinSlaPct}% within SLA ·{' '}
              {outcomes.civicResolution.evidenceCompletenessPct}% photo-proven ·{' '}
              <span className="font-medium text-[#22C58B]">
                {outcomes.civicResolution.citizenConfirmedCount} citizen-confirmed
              </span>
            </p>
          </div>

          <div className="studio-card rounded-[16px] p-5">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#9DA4AE]">
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-[#E5A93B]" /> Utility Transparency
              </span>
              <span className="hud-mono text-[10px] text-[#67707B]">BESCOM/NET</span>
            </div>
            <div className="hud-mono mt-3 text-4xl font-semibold tracking-tight text-[#F2F4F6]">
              {outcomes.utilityTransparency.withExpectedFixTimePct}%
            </div>
            <p className="mt-2 text-[11px] text-[#8B949E]">
              {outcomes.utilityTransparency.activePowerOutages} BESCOM feeder cuts ·{' '}
              {outcomes.utilityTransparency.activeFiberOutages} fiber cuts ·{' '}
              {outcomes.utilityTransparency.restoredNotices} restored
            </p>
          </div>
        </section>

        {/* LIVE SATELLITE + EVERY-LANE + 360° STREET VIEW CIVIC AUDIT MAP */}
        <section>
          <PortalSatelliteMap
            title="DAVANGERE CITYPULSE · Live Satellite, 36 Layouts & CAG Audit Street-View Map"
            markers={cityPulseMarkers}
            focusCoord={mapFocus}
            heightClass="h-[380px]"
            onSelectMarker={(m) =>
              setMapFocus({ coord: m.coordinate, zoom: 16.3, seq: Date.now() })
            }
            onOpenStreetView={(coord, label, mode) =>
              openGeoInspector(coord, label, mode ?? 'sv')
            }
          />
        </section>

        {/* FLAGSHIP 5-MINUTE JUDGE PROOF WORKBENCH: CAG MCC A BLOCK CLOSED-LOOP */}
        {cagFlagship && (
          <section className="rounded-2xl border border-emerald-400/40 bg-slate-900/70 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="hud-mono rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-200 border border-rose-400/40">
                    CAG REPORT NO. 11 OF 2025 · FLAGSHIP PROOF
                  </span>
                  <span className="hud-mono rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[10px] font-bold text-cyan-200">
                    PRIORITY {calculatePriorityScore(cagFlagship.priorityInputs, null).effectiveScore}/100
                  </span>
                  <span className="hud-mono rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-200">
                    STATUS: {cagFlagship.status.replace('_', ' ')}
                  </span>
                </div>
                <h2 className="mt-2 text-lg font-extrabold text-white">{cagFlagship.title}</h2>
                <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-300">
                  {cagFlagship.description}
                </p>
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-300">
                  <span>
                    <strong className="text-cyan-300">Department:</strong>{' '}
                    {cagFlagship.assignedDepartment ?? 'DCC Engineering Wing'}
                  </span>
                  <span>
                    <strong className="text-amber-300">SLA Target:</strong> {cagFlagship.slaHours ?? 36}h
                  </span>
                  <span>
                    <strong className="text-emerald-300">Citizen Confirmed:</strong>{' '}
                    {cagFlagship.citizenRepairConfirmed ? 'YES ✓' : 'Pending Citizen Sign-off'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openGeoInspector(
                      cagFlagship.coordinate,
                      `${cagFlagship.title} (CAG Audit Site)`,
                      'sv'
                    )
                  }
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3.5 text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Globe className="h-4 w-4" />
                  <span>360° Street View</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openGeoInspector(
                      cagFlagship.coordinate,
                      `${cagFlagship.title} (HD Satellite)`,
                      'k'
                    )
                  }
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <Satellite className="h-4 w-4" />
                  <span>HD Satellite</span>
                </button>
                {cagFlagship.status !== 'resolved' ? (
                  <button
                    type="button"
                    disabled={busyId === cagFlagship.id}
                    onClick={() => handleResolveWithEvidence(cagFlagship.id)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-cyan-400 px-4 text-xs font-extrabold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>1. Attach After-Repair Proof &amp; Resolve</span>
                  </button>
                ) : !cagFlagship.citizenRepairConfirmed ? (
                  <button
                    type="button"
                    disabled={busyId === cagFlagship.id}
                    onClick={() => handleCitizenConfirm(cagFlagship.id, true)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-400 px-4 text-xs font-extrabold text-slate-950 hover:bg-emerald-300 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>2. Citizen Confirm Repair Worked (+Score!)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === cagFlagship.id}
                    onClick={() => handleCitizenConfirm(cagFlagship.id, false)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-500/15 px-4 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Test Closed-Loop Reopen</span>
                  </button>
                )}
              </div>
            </div>

            {cagFlagship.repairEvidence && (
              <div className="grid gap-3 rounded-xl border border-emerald-400/30 bg-emerald-950/25 p-3 md:grid-cols-2">
                <div className="flex gap-3">
                  <img
                    src={cagFlagship.photoDataUrl ?? '/real-media/feed-damaged-footpath.jpg'}
                    alt="Before repair"
                    className="h-20 w-28 shrink-0 rounded-lg object-cover border border-white/10"
                  />
                  <div className="text-xs">
                    <div className="font-extrabold text-rose-300">
                      BEFORE ({cagFlagship.repairEvidence.beforeDate})
                    </div>
                    <p className="mt-0.5 text-slate-300">{cagFlagship.repairEvidence.beforeSummary}</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <img
                    src={
                      cagFlagship.repairEvidence.afterPhotoDataUrl ??
                      '/real-media/footpath-after-clean.jpg'
                    }
                    alt="After repair: Clean paved Karnataka footpath"
                    className="h-20 w-28 shrink-0 rounded-lg object-cover border border-emerald-400/40"
                  />
                  <div className="text-xs">
                    <div className="font-extrabold text-emerald-300">
                      AFTER ({cagFlagship.repairEvidence.afterDate})
                    </div>
                    <p className="mt-0.5 text-slate-200">{cagFlagship.repairEvidence.afterSummary}</p>
                    <p className="mt-1 font-bold text-cyan-300">
                      Impact: {cagFlagship.repairEvidence.walkabilityDelta}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* CAG AUDIT GAP CLOSURE MATRIX */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-cyan-300">
            CAG Report No. 11 of 2025 — Davangere Smart City Audit Closure Matrix
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {outcomes.cagAuditBenchmarks.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-white/10 bg-slate-950/80 p-3.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-extrabold text-white">{item.cagFinding}</div>
                  <span className="hud-mono shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                    TRACKED LIVE
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">{item.davangereEvidence}</p>
                <p className="text-[11px] text-cyan-200">
                  <strong>DAVANGERE ONE:</strong> {item.platformSolution}
                </p>
                <div className="hud-mono rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300">
                  Live Metric: {item.liveMetricLabel}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* DEPARTMENT SLA + WARD CROSS-SERVICE ANALYTICS (INDORE 311 PATTERN) */}
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-3">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-white">
              Department SLA Accountability (Indore 311 Pattern)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="py-2 pr-2">Department</th>
                    <th className="py-2 px-2">Issues</th>
                    <th className="py-2 px-2">Resolved</th>
                    <th className="py-2 px-2">Avg Prio</th>
                    <th className="py-2 pl-2 text-right">SLA %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {outcomes.departments.map((d) => (
                    <tr key={d.department}>
                      <td className="py-2.5 pr-2 font-semibold text-slate-100">{d.department}</td>
                      <td className="hud-mono py-2.5 px-2">{d.totalIssues}</td>
                      <td className="hud-mono py-2.5 px-2 text-emerald-300">{d.resolvedCount}</td>
                      <td className="hud-mono py-2.5 px-2 text-amber-300">{d.avgPriorityScore}</td>
                      <td className="hud-mono py-2.5 pl-2 text-right font-bold text-cyan-300">
                        {d.slaCompliancePct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-3">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-white">
              Ward Cross-Service Risk Index (Roads + Waste + GVPs + BESCOM)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="py-2 pr-2">Ward / Corridor</th>
                    <th className="py-2 px-2">Open</th>
                    <th className="py-2 px-2">Fixed</th>
                    <th className="py-2 px-2">Missed SWM</th>
                    <th className="py-2 pl-2 text-right">GVPs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {outcomes.wards.map((w) => (
                    <tr key={w.wardLabel}>
                      <td className="py-2.5 pr-2 font-semibold text-slate-100">{w.wardLabel}</td>
                      <td className="hud-mono py-2.5 px-2 text-rose-300">{w.openIssues}</td>
                      <td className="hud-mono py-2.5 px-2 text-emerald-300">{w.resolvedIssues}</td>
                      <td className="hud-mono py-2.5 px-2 text-amber-300">{w.missedWasteTickets}</td>
                      <td className="hud-mono py-2.5 pl-2 text-right text-orange-300">
                        {w.activeGvpHotspots}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* GARBAGE VULNERABLE POINTS (GVP) & DRAINAGE BLOCKAGE HOTSPOTS (JO'TRASH + SMKC) */}
        <section className="rounded-2xl border border-emerald-400/25 bg-slate-900/60 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-emerald-300">
                <Trash2 className="h-4 w-4" />
                Garbage Vulnerable Points (GVP) &amp; Stormwater Drain-Blockage Tracker
              </h2>
              <p className="text-[11px] text-slate-400">
                Adapted from Jo’trash (#hacksMYCITY 1st Prize) &amp; SMKC 2026 — prevents micro-dumping from clogging Davangere monsoon drains.
              </p>
            </div>
            <Link
              href="/waste"
              className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
            >
              Open Separate Morning-Shift Waste Portal →
            </Link>
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {gvpHotspots.map((g) => {
              const cleared = g.status === 'cleared_verified';
              return (
                <div
                  key={g.id}
                  className={`rounded-xl border p-3.5 space-y-2 ${
                    cleared
                      ? 'border-emerald-400/35 bg-emerald-950/25'
                      : g.drainageBlockRisk === 'high'
                      ? 'border-rose-400/45 bg-rose-950/20'
                      : 'border-amber-400/35 bg-slate-950/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-white">{g.name}</div>
                      <div className="text-[10px] text-slate-400">{g.wardName}</div>
                    </div>
                    <span
                      className={`hud-mono shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        cleared
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : g.drainageBlockRisk === 'high'
                          ? 'bg-rose-500/25 text-rose-200'
                          : 'bg-amber-500/25 text-amber-200'
                      }`}
                    >
                      {cleared ? 'CLEARED ✓' : `DRAIN RISK: ${g.drainageBlockRisk}`}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300">{g.segregationGapNote}</p>
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3 text-amber-400" />
                      Recurrence: <strong className="text-white">{g.recurrenceCount}×</strong>
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => openGeoInspector(g.coordinate, `${g.name} (${g.wardName})`, 'sv')}
                        className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25"
                      >
                        360° View
                      </button>
                      {!cleared ? (
                        <button
                          type="button"
                          disabled={busyId === g.id}
                          onClick={() => handleGvpAction(g.id, 'clear_gvp_hotspot')}
                          className="rounded-lg bg-emerald-400 px-2 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-emerald-300"
                        >
                          Verify Cleared
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === g.id}
                          onClick={() => handleGvpAction(g.id, 'report_gvp_recurrence')}
                          className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25"
                        >
                          Log Recurrence
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* NATIONAL & INTERNATIONAL HACKATHON BENCHMARK LINEAGE */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-5 space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-300">
            Verified National &amp; International Benchmark Architecture
          </h2>
          <div className="grid gap-3 md:grid-cols-5">
            {BENCHMARKS.map((b) => (
              <div key={b.name} className="rounded-xl border border-white/10 bg-slate-950/75 p-3 space-y-1">
                <div className="text-[10px] font-extrabold uppercase text-cyan-300">{b.role}</div>
                <div className="text-xs font-bold text-white">{b.name}</div>
                <div className="text-[10px] text-slate-400">{b.origin}</div>
                <p className="pt-1 text-[11px] leading-snug text-slate-300">{b.adopted}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
      <GeoSatelliteStreetModal
        target={streetModalTarget}
        onClose={() => setStreetModalTarget(null)}
      />
    </div>
  );
}
