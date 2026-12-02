'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crosshair,
  ExternalLink,
  Globe,
  Home,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Recycle,
  RotateCcw,
  Satellite,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trophy,
  Truck,
  Wrench,
} from 'lucide-react';
import {
  DAVANGERE_AREAS_ATLAS,
  searchDavangereAtlas,
} from '@/data/davangereAtlas';
import { DAVANGERE_CENTER } from '@/data/davangereGeo';
import {
  DAVANGERE_SWM_AUTHORITY_INFO,
  DAVANGERE_WASTE_FLEET_SEEDS,
  DAVANGERE_WASTE_STREETS,
  SEED_WASTE_VALIDATION_RECORDS,
} from '@/data/davangereWasteData';
import {
  cumulativeDistances,
  haversineMeters,
  interpolateAlongLine,
} from '@/domain/busProvider';
import type { GarbageVulnerablePoint, LngLat } from '@/domain/types';
import {
  evaluateBaselinePredictionAccuracy,
  predictWasteArrivalForLocation,
} from '@/domain/wasteEtaEngine';
import { DemoWasteSimulationProvider } from '@/domain/wasteProvider';
import type {
  CollectionVerificationState,
  MissedCollectionTicket,
  WasteDataMode,
  WasteOpsOverrideState,
  WasteVehicleState,
} from '@/domain/wasteTypes';
import {
  GeoSatelliteStreetModal,
  type GeoInspectionTarget,
} from './GeoSatelliteStreetModal';
import { WasteWardMapCanvas } from './WasteWardMapCanvas';

type WasteViewId = 'tracker' | 'hotspots' | 'verify' | 'ops';

const DEMO_STEPS = [
  { step: 1, title: 'Locality Locked (Ward 29)', progress: 0.14, verification: 'unverified' as CollectionVerificationState },
  { step: 2, title: 'Tipper KA-17-G-5501 Assigned', progress: 0.24, verification: 'unverified' as CollectionVerificationState },
  { step: 3, title: 'Following Ward 29 Street Route', progress: 0.36, verification: 'unverified' as CollectionVerificationState },
  { step: 4, title: 'Explainable ETA Tightens', progress: 0.45, verification: 'unverified' as CollectionVerificationState },
  { step: 5, title: 'Arrival Alert Sent (≤ 15m)', progress: 0.50, verification: 'unverified' as CollectionVerificationState },
  { step: 6, title: 'Stopped at Street (Unverified)', progress: 0.56, verification: 'stopped_at_street' as CollectionVerificationState },
  { step: 7, title: 'Worker QR Confirmed', progress: 0.58, verification: 'worker_confirmed' as CollectionVerificationState },
  { step: 8, title: 'Household Confirmed (Complete)', progress: 0.64, verification: 'household_confirmed' as CollectionVerificationState },
];

interface WastePortalClientProps {
  initialMissedTickets: MissedCollectionTicket[];
  initialOpsState: WasteOpsOverrideState;
  initialGvpHotspots: GarbageVulnerablePoint[];
}

export function WastePortalClient(props: WastePortalClientProps) {
  const [activeView, setActiveView] = useState<WasteViewId>('tracker');
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [showEtaMath, setShowEtaMath] = useState<boolean>(false);

  const [wasteDataMode, setWasteDataMode] = useState<WasteDataMode>('demo');
  const [simulateStaleGps, setSimulateStaleGps] = useState(false);
  const [selectedStreetId, setSelectedStreetId] = useState('st-vidya-4th');
  const [selectedAreaId, setSelectedAreaId] = useState('area-vidyanagara');
  const [wardSearch, setWardSearch] = useState('');
  const [showAllAreas, setShowAllAreas] = useState(false);
  const [streetModalTarget, setStreetModalTarget] = useState<GeoInspectionTarget | null>(null);
  const [savedHomeStreetId, setSavedHomeStreetId] = useState<string | null>(null);
  const [savedHomeCustom, setSavedHomeCustom] = useState<{
    coord: LngLat;
    label: string;
    streetId: string;
  } | null>(null);
  const [targetLocation, setTargetLocation] = useState<{
    coord: LngLat;
    label: string;
    kind: 'gps' | 'home' | 'desired';
  }>({
    coord: [75.9154, 14.4392],
    label: 'Vidyanagara · 4th Cross (Ward 29)',
    kind: 'desired',
  });
  const [dropPinMode, setDropPinMode] = useState(false);
  const [gpsStatusNote, setGpsStatusNote] = useState<string | null>(null);
  const [showSecondaryTrucks, setShowSecondaryTrucks] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(true);

  const [missedTickets, setMissedTickets] = useState<MissedCollectionTicket[]>(
    props.initialMissedTickets
  );
  const [opsState, setOpsState] = useState<WasteOpsOverrideState>(props.initialOpsState);
  const [gvpHotspots, setGvpHotspots] = useState<GarbageVulnerablePoint[]>(
    props.initialGvpHotspots
  );
  const [demoStepIndex, setDemoStepIndex] = useState<number | null>(null);
  const [demoAutoPlaying, setDemoAutoPlaying] = useState(false);
  const [replayProgress, setReplayProgress] = useState<number | null>(null);
  const [wasteVehicles, setWasteVehicles] = useState<WasteVehicleState[]>([]);
  const [focusCoord, setFocusCoord] = useState<{ coord: LngLat; seq: number } | null>(null);
  const [liveNowMs, setLiveNowMs] = useState<number>(() => Date.UTC(2026, 10, 28, 2, 15, 0));
  const [isMorningShiftNow, setIsMorningShiftNow] = useState<boolean>(true);

  // Simple missed collection form state
  const [missedNotes, setMissedNotes] = useState('');
  const [missedMsg, setMissedMsg] = useState<string | null>(null);
  const [missedErr, setMissedErr] = useState<string | null>(null);
  const [submittingMissed, setSubmittingMissed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    const computeMorningClockMs = () => {
      const now = new Date();
      const mins = now.getHours() * 60 + now.getMinutes();
      const inShift = mins >= 6 * 60 + 30 && mins <= 11 * 60;
      setIsMorningShiftNow(inShift);
      if (inShift) return now.getTime();
      // Outside 6:30-11:00 AM, anchor Demo Morning Shift clock cleanly to 07:15 AM today!
      const demoMorning = new Date(now);
      demoMorning.setHours(7, 15, now.getSeconds(), 0);
      return demoMorning.getTime();
    };
    setLiveNowMs(computeMorningClockMs());
    const id = setInterval(() => setLiveNowMs(computeMorningClockMs()), 10_000);
    try {
      const saved = window.localStorage.getItem('dvg_saved_home_street_id');
      if (saved && DAVANGERE_WASTE_STREETS.some((s) => s.id === saved)) {
        setSavedHomeStreetId(saved);
        setSelectedStreetId(saved);
      }
      const savedPin = window.localStorage.getItem('dvg_saved_home_custom_pin');
      if (savedPin) {
        const parsed = JSON.parse(savedPin) as {
          coord: LngLat;
          label: string;
          streetId: string;
        };
        if (Array.isArray(parsed.coord) && parsed.coord.length === 2 && parsed.label) {
          setSavedHomeCustom(parsed);
          setTargetLocation({
            coord: parsed.coord,
            label: `Home · ${parsed.label}`,
            kind: 'home',
          });
        }
      }
    } catch {
      // ignore storage errors
    }
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!demoAutoPlaying || demoStepIndex === null) return;
    if (demoStepIndex >= DEMO_STEPS.length - 1) {
      setDemoAutoPlaying(false);
      return;
    }
    const t = setTimeout(() => {
      setDemoStepIndex((idx) => (idx === null ? null : Math.min(DEMO_STEPS.length - 1, idx + 1)));
    }, 2200);
    return () => clearTimeout(t);
  }, [demoAutoPlaying, demoStepIndex]);

  const handleSaveCurrentAsHome = useCallback(() => {
    const cleanLabel = targetLocation.label.replace(/^Home · /i, '');
    const record = {
      coord: [...targetLocation.coord] as LngLat,
      label: cleanLabel,
      streetId: selectedStreetId,
    };
    setSavedHomeCustom(record);
    setSavedHomeStreetId(selectedStreetId);
    setTargetLocation({
      coord: record.coord,
      label: `Home · ${cleanLabel}`,
      kind: 'home',
    });
    try {
      window.localStorage.setItem('dvg_saved_home_street_id', selectedStreetId);
      window.localStorage.setItem('dvg_saved_home_custom_pin', JSON.stringify(record));
    } catch {
      // ignore storage errors
    }
    pushToast(`Saved "${cleanLabel}" as Home — auto-predicts every morning!`);
  }, [targetLocation, selectedStreetId, pushToast]);

  const handleUseMyLiveGps = useCallback(() => {
    setDropPinMode(false);
    const applyCoord = (coord: LngLat, label: string, note: string) => {
      // Snap to nearest Davangere Atlas area so ward & street stay in sync
      let nearest = DAVANGERE_AREAS_ATLAS[0]!;
      let best = Infinity;
      for (const a of DAVANGERE_AREAS_ATLAS) {
        const d = haversineMeters(coord, a.coordinate);
        if (d < best) {
          best = d;
          nearest = a;
        }
      }
      setSelectedAreaId(nearest.id);
      setSelectedStreetId(nearest.assignedWasteStreetId);
      setTargetLocation({ coord, label, kind: 'gps' });
      setFocusCoord({ coord: [...coord], seq: Date.now() + Math.random() });
      setGpsStatusNote(note);
      pushToast(note);
    };

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      applyCoord(
        [75.9154, 14.4392],
        'My Location · Vidyanagara 4th Cross (Demo GPS)',
        'Browser GPS unavailable — locked demo GPS at Vidyanagara 4th Cross.'
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const realCoord: LngLat = [pos.coords.longitude, pos.coords.latitude];
        const distKm = haversineMeters(realCoord, DAVANGERE_CENTER) / 1000;
        if (distKm > 25) {
          applyCoord(
            [75.9212, 14.4633],
            'My Location · Jayadeva Circle (Demo GPS)',
            `Live GPS is ~${Math.round(distKm)} km outside Davangere — placed GPS lock at Jayadeva Circle!`
          );
        } else {
          let nearest = DAVANGERE_AREAS_ATLAS[0]!;
          let best = Infinity;
          for (const a of DAVANGERE_AREAS_ATLAS) {
            const d = haversineMeters(realCoord, a.coordinate);
            if (d < best) {
              best = d;
              nearest = a;
            }
          }
          applyCoord(
            realCoord,
            `My Live GPS · Near ${nearest.name.split('(')[0]!.trim()}`,
            `Live Davangere GPS locked (${Math.round(best)}m from ${nearest.name.split('(')[0]!.trim()})!`
          );
        }
      },
      () => {
        applyCoord(
          [75.9144, 14.4552],
          'My Location · MCC A Block (Demo GPS)',
          'GPS permission declined — placed demo GPS at MCC A Block. Tap any map spot anytime!'
        );
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }, [pushToast]);

  const handleDropTargetPin = useCallback(
    (coord: LngLat, nearestLabel: string) => {
      setDropPinMode(false);
      let nearest = DAVANGERE_AREAS_ATLAS[0]!;
      let best = Infinity;
      for (const a of DAVANGERE_AREAS_ATLAS) {
        const d = haversineMeters(coord, a.coordinate);
        if (d < best) {
          best = d;
          nearest = a;
        }
      }
      setSelectedAreaId(nearest.id);
      setSelectedStreetId(nearest.assignedWasteStreetId);
      setTargetLocation({
        coord: [...coord],
        label: `Desired · ${nearestLabel}`,
        kind: 'desired',
      });
      setFocusCoord({ coord: [...coord], seq: Date.now() + Math.random() });
      setActiveView('tracker');
      setInspectorOpen(true);
      setGpsStatusNote(`AI locked onto custom pin near ${nearestLabel}`);
      pushToast(`AI ETA calculated for ${nearestLabel}!`);
    },
    [pushToast]
  );

  const wasteProvider = useMemo(
    () => new DemoWasteSimulationProvider(DAVANGERE_WASTE_FLEET_SEEDS, DAVANGERE_WASTE_STREETS),
    []
  );

  useEffect(() => {
    let sec = 0;
    const computeFleet = (elapsed: number): WasteVehicleState[] => {
      if (wasteDataMode !== 'demo') return [];
      const nowMs = Date.now();
      const raw = wasteProvider.getVehicles(elapsed, nowMs, opsState, simulateStaleGps);
      return raw.map((veh) => {
        let overrideProgress: number | null = null;
        let overrideVerif: CollectionVerificationState | null = null;
        if (demoStepIndex !== null && veh.vehicleId === 'swm-tipper-1') {
          const stepSpec = DEMO_STEPS[demoStepIndex];
          if (stepSpec) {
            overrideProgress = stepSpec.progress;
            overrideVerif = stepSpec.verification;
          }
        } else if (replayProgress !== null && veh.role === 'door_to_door_tipper') {
          overrideProgress = Math.max(0.02, Math.min(0.98, replayProgress));
        }
        if (overrideProgress === null) return veh;
        const cum = cumulativeDistances(veh.routeCoordinates);
        const totalM = Math.max(1, cum[cum.length - 1] ?? 1);
        const pose = interpolateAlongLine(veh.routeCoordinates, cum, overrideProgress * totalM);
        return {
          ...veh,
          coordinate: pose.coordinate,
          headingDeg: pose.headingDeg,
          progressRatio: overrideProgress,
          verificationState: overrideVerif ?? veh.verificationState,
          stopEvents: overrideVerif
            ? veh.stopEvents.map((ev) =>
                ev.streetId === 'st-vidya-4th'
                  ? { ...ev, status: overrideVerif!, updatedIso: new Date(nowMs).toISOString() }
                  : ev
              )
            : veh.stopEvents,
        };
      });
    };

    setWasteVehicles(computeFleet(0));
    const timer = setInterval(() => {
      if (demoStepIndex === null && replayProgress === null) sec += 2.2;
      setWasteVehicles(computeFleet(sec));
    }, 1100);
    return () => clearInterval(timer);
  }, [wasteDataMode, opsState, simulateStaleGps, demoStepIndex, replayProgress, wasteProvider]);

  const mapVehicles = useMemo(
    () =>
      showSecondaryTrucks
        ? wasteVehicles
        : wasteVehicles.filter((v) => v.role === 'door_to_door_tipper'),
    [wasteVehicles, showSecondaryTrucks]
  );

  const selectedStreet = useMemo(
    () =>
      DAVANGERE_WASTE_STREETS.find((s) => s.id === selectedStreetId) ??
      DAVANGERE_WASTE_STREETS[0]!,
    [selectedStreetId]
  );

  const savedHomeStreet = useMemo(
    () =>
      savedHomeStreetId
        ? DAVANGERE_WASTE_STREETS.find((s) => s.id === savedHomeStreetId) ?? null
        : null,
    [savedHomeStreetId]
  );

  const locationAi = useMemo(
    () =>
      predictWasteArrivalForLocation({
        targetCoord: targetLocation.coord,
        targetLabel: targetLocation.label,
        vehicles: wasteVehicles,
        fallbackStreet: selectedStreet,
        nowEpochMs: liveNowMs,
        preferredVehicleId: selectedStreet.assignedVehicleId,
        aiMode: 'smart_ai',
        forceScheduleOnly: wasteDataMode === 'schedule_only',
      }),
    [targetLocation, wasteVehicles, selectedStreet, liveNowMs, wasteDataMode]
  );

  const assignedVehicle = locationAi.matchedVehicle;

  const verificationState: CollectionVerificationState = useMemo(() => {
    if (demoStepIndex !== null && selectedStreet.id === 'st-vidya-4th') {
      return DEMO_STEPS[demoStepIndex]!.verification;
    }
    if (opsState.householdConfirmations[selectedStreet.id]) return 'household_confirmed';
    if (opsState.workerConfirmations[selectedStreet.id]) return 'worker_confirmed';
    const stopEv = assignedVehicle?.stopEvents.find((e) => e.streetId === selectedStreet.id);
    return stopEv?.status ?? 'unverified';
  }, [demoStepIndex, opsState, selectedStreet.id, assignedVehicle]);

  const baselineMetrics = useMemo(
    () => evaluateBaselinePredictionAccuracy(SEED_WASTE_VALIDATION_RECORDS),
    []
  );

  const flyTo = useCallback((coord: LngLat) => {
    setFocusCoord({ coord: [...coord], seq: Date.now() + Math.random() });
  }, []);

  const callWastePatch = async (payload: Record<string, unknown>, successMsg: string) => {
    const res = await fetch('/api/waste', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as {
      missedTickets?: MissedCollectionTicket[];
      opsState?: WasteOpsOverrideState;
      gvpHotspots?: GarbageVulnerablePoint[];
    };
    if (res.ok) {
      if (json.missedTickets) setMissedTickets(json.missedTickets);
      if (json.opsState) setOpsState(json.opsState);
      if (json.gvpHotspots) setGvpHotspots(json.gvpHotspots);
      pushToast(successMsg);
    }
  };

  const handleSubmitMissed = async (e: React.FormEvent) => {
    e.preventDefault();
    setMissedErr(null);
    setMissedMsg(null);
    setSubmittingMissed(true);
    try {
      const res = await fetch('/api/waste', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streetId: selectedStreet.id,
          notes: missedNotes,
          photoDataUrl: null,
          website: '',
        }),
      });
      const json = (await res.json()) as { ticket?: MissedCollectionTicket; error?: string };
      if (res.ok && json.ticket) {
        setMissedTickets((prev) => [json.ticket!, ...prev]);
        setMissedNotes('');
        setMissedMsg(`Ticket #${json.ticket.id} logged & synced to CityPulse!`);
        pushToast('Missed pickup reported & synced to Municipal Ops.');
      } else {
        setMissedErr(json.error ?? 'Could not submit missed pickup report.');
      }
    } finally {
      setSubmittingMissed(false);
    }
  };

  const VERIF_BADGE: Record<CollectionVerificationState, { label: string; cls: string }> = {
    unverified: { label: 'NOT YET COLLECTED', cls: 'bg-zinc-800 text-zinc-300 border-zinc-700' },
    passed_locality: {
      label: 'PASSED NEARBY · NOT CONFIRMED',
      cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    },
    stopped_at_street: {
      label: 'STOPPED AT STREET · AWAITING QR',
      cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    },
    worker_confirmed: {
      label: 'WORKER QR CONFIRMED ✓',
      cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    },
    household_confirmed: {
      label: 'CITIZEN CONFIRMED COLLECTED ✓',
      cls: 'bg-emerald-400 text-zinc-950 border-emerald-300',
    },
  };

  const activeGvpCount = gvpHotspots.filter((g) => g.status !== 'cleared_verified').length;

  return (
    <div className="flex min-h-screen flex-col bg-[#090A0B] text-[#F2F4F6] md:h-screen md:flex-row md:overflow-hidden">
      {/* ==================== LEFT ARCHITECTURAL SIDEBAR RAIL ==================== */}
      <aside className="hud-scroll order-2 flex w-full shrink-0 flex-col justify-between border-t border-white/[0.07] bg-[#0D0F12] px-3 py-4 md:order-1 md:h-full md:w-[240px] md:border-r md:border-t-0 md:overflow-y-auto">
        <div className="space-y-5">
          {/* Clean Brand & Back-to-Transit Link */}
          <div className="px-2 space-y-2.5">
            <div className="flex items-center justify-between">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400 hover:text-emerald-400 transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>3D Transit &amp; 108</span>
              </Link>
              <span className="hud-mono rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                AM SHIFT
              </span>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <Recycle className="h-4 w-4 text-emerald-400" />
                <h1 className="text-sm font-bold tracking-tight text-white">
                  DAVANGERE WASTE RADAR
                </h1>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Karnataka 06:30–11:00 AM · Separate SWM
              </p>
            </div>
          </div>

          {/* VIEW MENU (Clean Icon + Bold Title + Subtle Subtitle, Emerald Active!) */}
          <div className="space-y-1">
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              VIEW
            </div>
            {(
              [
                [
                  'tracker',
                  'Live Tracker',
                  'Assigned tipper ETA & route',
                  <Truck key="t" className="h-4 w-4" />,
                ],
                [
                  'hotspots',
                  'GVP Hotspots',
                  `${activeGvpCount} drain-blocking dump sites`,
                  <AlertTriangle key="h" className="h-4 w-4" />,
                ],
                [
                  'verify',
                  'Verify & Report',
                  'QR proof & missed pickup',
                  <CheckCircle2 key="v" className="h-4 w-4" />,
                ],
                [
                  'ops',
                  'SWM Ops & Demo',
                  '8-step demo, replay & fleet',
                  <SlidersHorizontal key="o" className="h-4 w-4" />,
                ],
              ] as Array<[WasteViewId, string, string, React.ReactNode]>
            ).map(([id, title, subtitle, icon]) => {
              const active = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveView(id);
                    setInspectorOpen(true);
                  }}
                  className={`flex w-full items-start gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors ${
                    active
                      ? 'bg-[#171D1D] text-white'
                      : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                  }`}
                >
                  <span className={`mt-0.5 shrink-0 ${active ? 'text-emerald-400' : 'text-zinc-500'}`}>
                    {icon}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={`block text-[13px] leading-tight ${
                        active ? 'font-bold text-white' : 'font-semibold text-zinc-300'
                      }`}
                    >
                      {title}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                      {subtitle}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* REGION / ALL 36 DAVANGERE AREAS & LANES MENU */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-2.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                DAVANGERE WARD
              </span>
              <span className="hud-mono text-[9px] font-bold text-emerald-400">
                {DAVANGERE_AREAS_ATLAS.length} AREAS
              </span>
            </div>
            <div className="relative px-1">
              <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                value={wardSearch}
                onChange={(e) => setWardSearch(e.target.value)}
                placeholder="Find area, layout, cross, lane..."
                className="h-7.5 w-full rounded-lg border border-white/[0.08] bg-black/50 pl-7 pr-2 text-[11px] text-white placeholder:text-zinc-500 focus:border-emerald-400/50 focus-visible:outline-2 focus-visible:outline-[#0d7480]"
              />
            </div>
            <div className="grid grid-cols-2 gap-1 lg:grid-cols-1">
              {(() => {
                const matches = searchDavangereAtlas(wardSearch, 'All');
                const visible =
                  wardSearch.trim() || showAllAreas ? matches : matches.slice(0, 7);
                return visible.map((area) => {
                  const active = selectedAreaId === area.id;
                  const isHome = savedHomeStreetId === area.assignedWasteStreetId;
                  return (
                    <button
                      key={area.id}
                      type="button"
                      onClick={() => {
                        setSelectedAreaId(area.id);
                        setSelectedStreetId(area.assignedWasteStreetId);
                        setTargetLocation({
                          coord: [...area.coordinate],
                          label: `${area.name.split('(')[0]!.trim()} (Ward ${area.wardNumber})`,
                          kind: 'desired',
                        });
                        setDropPinMode(false);
                        flyTo(area.coordinate);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'bg-[#171D1D] text-white ring-1 ring-white/[0.06]'
                          : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <MapIcon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active ? 'text-emerald-400' : 'text-zinc-500'
                          }`}
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-[12.5px] font-semibold leading-tight">
                            {area.name.split('(')[0]!.trim()}
                          </span>
                          <span className="block truncate text-[9.5px] text-zinc-500">
                            W{area.wardNumber} · {area.mainRoads[0]}
                          </span>
                        </span>
                      </span>
                      {isHome && (
                        <span className="hud-mono shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                          HOME
                        </span>
                      )}
                    </button>
                  );
                });
              })()}
            </div>
            {!wardSearch.trim() && (
              <button
                type="button"
                onClick={() => setShowAllAreas((v) => !v)}
                className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] py-1.5 text-[10.5px] font-bold text-emerald-300 hover:bg-white/[0.07]"
              >
                {showAllAreas
                  ? 'Show Compact List ▲'
                  : `Show All ${DAVANGERE_AREAS_ATLAS.length} Davangere Areas & Lanes ▾`}
              </button>
            )}
          </div>
        </div>

        {/* Clean Bottom Portal Links */}
        <div className="mt-5 border-t border-white/[0.07] pt-3 px-1 flex items-center gap-1.5">
          <Link
            href="/citypulse"
            className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-white/[0.05] text-[11px] font-semibold text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <Activity className="h-3.5 w-3.5 text-emerald-400" /> CityPulse
          </Link>
          <Link
            href="/pitch"
            className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-amber-400 text-[11px] font-extrabold text-zinc-950 hover:bg-amber-300"
          >
            <Trophy className="h-3.5 w-3.5" /> Pitch
          </Link>
        </div>
      </aside>

      {/* ==================== MAP FIRST! HUGE FULL-VIEWPORT INTERACTIVE DAVANGERE WARD MAP ==================== */}
      <main className="relative order-1 flex flex-col md:order-2 md:h-full md:flex-1 md:min-w-0">
        <div className="relative h-[58vh] min-h-[400px] w-full shrink-0 md:h-full md:flex-1">
          <WasteWardMapCanvas
            wasteVehicles={mapVehicles}
            selectedStreet={selectedStreet}
            savedHomeStreet={savedHomeStreet}
            targetLocation={targetLocation}
            matchedVehicle={assignedVehicle}
            pickupPointOnRoute={locationAi.pickupPointOnRoute}
            gvpHotspots={gvpHotspots}
            focusCoord={focusCoord}
            dropPinMode={dropPinMode}
            onToggleDropPinMode={() => setDropPinMode((d) => !d)}
            onDropTargetPin={handleDropTargetPin}
            onOpenStreetView={(coord, label, mode) =>
              setStreetModalTarget({
                coordinate: [...coord],
                label,
                initialMode: mode ?? 'sv',
              })
            }
            onSelectVehicle={(vehicleId) => {
              const match = DAVANGERE_WASTE_STREETS.find((s) => s.assignedVehicleId === vehicleId);
              if (match) setSelectedStreetId(match.id);
              setActiveView('tracker');
              setInspectorOpen(true);
              const veh = wasteVehicles.find((v) => v.vehicleId === vehicleId);
              if (veh) flyTo(veh.coordinate);
            }}
          />

          {/* Crisp Top-Left Shift Status Pill Floating Cleanly Over Map */}
          <div className="pointer-events-auto absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#0E1111]/90 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 backdrop-blur-md shadow-xl">
              <Sun className="h-3.5 w-3.5 text-amber-400" />
              <span>Morning Shift · 06:30–11:00 AM IST</span>
              <span className="hud-mono rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                {isMorningShiftNow ? 'ACTIVE' : 'DEMO AM CLOCK'}
              </span>
            </div>

            {!inspectorOpen && (
              <button
                type="button"
                onClick={() => setInspectorOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-[#0E1111]/95 px-3 text-[11px] font-bold text-emerald-300 shadow-xl hover:bg-[#171D1D]"
              >
                <PanelRightOpen className="h-3.5 w-3.5" />
                <span>Show Details</span>
              </button>
            )}
          </div>

          {toast && (
            <div className="absolute left-1/2 top-14 z-30 -translate-x-1/2 rounded-xl border border-emerald-400/45 bg-[#0E1111]/95 px-4 py-2 text-xs font-bold text-emerald-200 shadow-2xl">
              ✓ {toast}
            </div>
          )}
        </div>

        {/* ==================== ONE CLEAN COLLAPSIBLE RIGHT STUDIO INSPECTOR ==================== */}
        {inspectorOpen && (
          <section className="studio-panel hud-scroll relative z-20 w-full border-t border-white/[0.08] p-4 text-xs lg:absolute lg:right-3 lg:top-20 lg:max-h-[calc(100vh-6.25rem)] lg:w-[356px] lg:overflow-y-auto lg:rounded-[18px]">
            <div className="mb-3 flex items-start justify-between gap-2 border-b border-white/[0.08] pb-2.5">
              <div>
                <div className="hud-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  {selectedStreet.wardName}
                </div>
                <div className="text-sm font-bold text-white leading-snug">
                  {selectedStreet.streetName}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                aria-label="Collapse details panel"
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <PanelRightClose className="h-4 w-4" />
              </button>
            </div>

            {/* -------- VIEW 1: LIVE AI TRACKER (MY LOCATION · HOME · DESIRED PLACE!) -------- */}
            {activeView === 'tracker' && (
              <div className="space-y-3">
                {/* 3 Instant Target Mode Pills: My Location (GPS) · My Home · Pin Desired Place */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={handleUseMyLiveGps}
                    className={`inline-flex h-8 items-center justify-center gap-1 rounded-xl border text-[10.5px] font-bold transition-colors ${
                      targetLocation.kind === 'gps'
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    <LocateFixed className="h-3.5 w-3.5" /> My Location
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (savedHomeCustom) {
                        setSelectedStreetId(savedHomeCustom.streetId);
                        setTargetLocation({
                          coord: [...savedHomeCustom.coord],
                          label: `Home · ${savedHomeCustom.label}`,
                          kind: 'home',
                        });
                        flyTo(savedHomeCustom.coord);
                        pushToast(`Switched to Saved Home (${savedHomeCustom.label})`);
                      } else {
                        handleSaveCurrentAsHome();
                      }
                    }}
                    className={`inline-flex h-8 items-center justify-center gap-1 rounded-xl border text-[10.5px] font-bold transition-colors ${
                      targetLocation.kind === 'home'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    <Home className="h-3.5 w-3.5" /> {savedHomeCustom ? 'My Home' : 'Set Home'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDropPinMode((d) => !d);
                      pushToast('Tap ANY street, house, or cross on the map to get instant AI ETA!');
                    }}
                    className={`inline-flex h-8 items-center justify-center gap-1 rounded-xl border text-[10.5px] font-bold transition-colors ${
                      dropPinMode || targetLocation.kind === 'desired'
                        ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                        : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5" /> Desired Place
                  </button>
                </div>

                {gpsStatusNote && (
                  <div className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200">
                    {gpsStatusNote}
                  </div>
                )}

                {/* BIG SCANNABLE AI ARRIVAL HERO FOR YOUR EXACT LOCATION */}
                <div className="rounded-xl border border-emerald-400/30 bg-[#131919] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="hud-mono rounded bg-[#34D399] px-2 py-0.5 text-[11px] font-extrabold text-[#08100D]">
                      {assignedVehicle?.regNumber ?? 'KA-17-G-5501'}
                    </span>
                    <span className="hud-mono text-[10px] font-bold text-zinc-300">
                      {locationAi.mode === 'schedule_fallback'
                        ? 'SCHEDULE FALLBACK'
                        : `${(locationAi.remainingRouteMeters / 1000).toFixed(2)} km · ~${locationAi.estimatedStopsAhead} stops`}
                    </span>
                  </div>

                  <div className="text-[10.5px] text-zinc-400">
                    Target: <strong className="text-white">{targetLocation.label}</strong>
                    {locationAi.doorstepWalkMeters > 15 && (
                      <span className="text-sky-300"> ({locationAi.doorstepWalkMeters}m to lane)</span>
                    )}
                  </div>

                  {wasteDataMode === 'live' ? (
                    <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                      <strong>Live DSCL ICCC Feed UNAVAILABLE publicly.</strong> Showing published morning timetable ({selectedStreet.scheduledWindowStart} – {selectedStreet.scheduledWindowEnd}).
                    </div>
                  ) : (
                    <div className="flex items-end justify-between">
                      <div>
                        <div className="text-[10px] text-zinc-400">AI Predicted Arrival</div>
                        <div className="hud-mono text-xl font-extrabold text-white">
                          {locationAi.alreadyPassed
                            ? 'Passed Street'
                            : `${locationAi.predictedWindowStart} – ${locationAi.predictedWindowEnd}`}
                        </div>
                      </div>
                      {!locationAi.alreadyPassed && (
                        <div className="hud-mono text-right">
                          <div className="text-base font-extrabold text-[#34D399]">
                            {locationAi.etaMinLow}–{locationAi.etaMinHigh}m
                          </div>
                          <div className="text-[9px] uppercase text-zinc-400">
                            {locationAi.confidenceScorePct}% AI conf.
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ACTIONABLE WASTE-AI BIN READINESS COACH! */}
                  <div
                    className={`rounded-xl border p-2.5 space-y-1 ${
                      locationAi.readinessStage === 'bring_out_now'
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                        : locationAi.readinessStage === 'get_ready'
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-100'
                        : locationAi.readinessStage === 'passed'
                        ? 'border-rose-400/45 bg-rose-500/15 text-rose-100'
                        : 'border-cyan-400/35 bg-cyan-500/10 text-cyan-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10.5px] font-extrabold">
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        <span>{locationAi.coachHeadline}</span>
                      </span>
                      <span className="hud-mono shrink-0 rounded bg-black/35 px-1.5 py-0.5 text-[9px]">
                        AI COACH
                      </span>
                    </div>
                    <p className="text-[10px] leading-snug opacity-90">{locationAi.coachDetail}</p>
                  </div>

                  {/* Strict 5-State Verification Pill */}
                  <div
                    className={`hud-mono flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[10px] font-bold ${VERIF_BADGE[verificationState].cls}`}
                  >
                    <span>{VERIF_BADGE[verificationState].label}</span>
                    <span>
                      {assignedVehicle
                        ? `${Math.round(assignedVehicle.progressRatio * 100)}% route`
                        : 'AM shift'}
                    </span>
                  </div>
                </div>

                {/* 3 Simple 1-Tap Citizen Controls */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      assignedVehicle
                        ? flyTo(assignedVehicle.coordinate)
                        : flyTo(targetLocation.coord)
                    }
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-xl bg-[#34D399] text-[11px] font-extrabold text-[#08100D] hover:bg-emerald-300"
                  >
                    <Crosshair className="h-3.5 w-3.5" /> Track Van
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCurrentAsHome}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <Home className="h-3.5 w-3.5" /> Save Home
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAlertsEnabled((a) => !a);
                      pushToast(
                        !alertsEnabled
                          ? `Smart AI Alert armed: notifies 15m & 5m before ${assignedVehicle?.regNumber ?? 'tipper'} reaches your spot!`
                          : 'Arrival alert muted.'
                      );
                    }}
                    className={`inline-flex h-9 items-center justify-center gap-1 rounded-xl border text-[11px] font-bold ${
                      alertsEnabled
                        ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                        : 'border-white/10 bg-white/5 text-zinc-400'
                    }`}
                  >
                    {alertsEnabled ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
                    {alertsEnabled ? 'Alerts On' : 'Alerts'}
                  </button>
                </div>

                {/* DUAL 360° STREET VIEW: LIVE TIPPER'S CURRENT STREET vs YOUR DOORSTEP! */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const c = assignedVehicle?.coordinate ?? targetLocation.coord;
                      setStreetModalTarget({
                        coordinate: [...c],
                        label: `Live Tipper ${assignedVehicle?.regNumber ?? 'KA-17-G-5501'} · Current Street`,
                        subtitle: `${assignedVehicle?.routeName ?? selectedStreet.wardName} · See where the vehicle is right now!`,
                        initialMode: 'sv',
                      });
                    }}
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-xl border border-emerald-400/45 bg-emerald-500/15 text-[10.5px] font-extrabold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <Globe className="h-3.5 w-3.5" /> 360° Tipper Now
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStreetModalTarget({
                        coordinate: [...targetLocation.coord],
                        label: `${targetLocation.label} · Pickup Gate`,
                        subtitle: '360° Street View & HD Satellite of your target spot',
                        initialMode: 'sv',
                      })
                    }
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-[10.5px] font-bold text-cyan-200 hover:bg-cyan-500/20"
                  >
                    <Satellite className="h-3.5 w-3.5" /> 360° My Spot
                  </button>
                </div>

                {/* Every Main Road, Cross & Lane in Selected Area */}
                {(() => {
                  const area = DAVANGERE_AREAS_ATLAS.find((a) => a.id === selectedAreaId);
                  if (!area) return null;
                  return (
                    <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-bold text-emerald-300">
                          {area.name.split('(')[0]!.trim()} · Roads &amp; Lanes
                        </span>
                        <span className="hud-mono text-zinc-500">PIN {area.pincode}</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {[...area.mainRoads, ...area.crossesAndLanes].map((lane) => (
                          <span
                            key={lane}
                            className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] text-zinc-200"
                          >
                            {lane}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Segregation Schedule Strip */}
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-2">
                    <div className="font-bold text-emerald-300">Wet Waste (Green Bin)</div>
                    <div className="text-zinc-300">{selectedStreet.wetWasteDays}</div>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-2">
                    <div className="font-bold text-sky-300">Dry Waste (Blue Bin)</div>
                    <div className="text-zinc-300">{selectedStreet.dryWasteDays}</div>
                  </div>
                </div>

                {/* Collapsible Explainable AI Attribution Bars (XAI!) */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02]">
                  <button
                    type="button"
                    onClick={() => setShowEtaMath((s) => !s)}
                    className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-bold text-zinc-300 hover:text-white"
                  >
                    <span>Explainable Waste-AI Factors &amp; GPS Freshness</span>
                    {showEtaMath ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                  {showEtaMath && (
                    <div className="border-t border-white/[0.07] px-3 py-2.5 space-y-2 text-[10px]">
                      {locationAi.attributions.map((attr) => (
                        <div key={attr.label} className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-zinc-300">{attr.label}</span>
                            <span className="hud-mono shrink-0 font-bold text-[#34D399]">
                              +{attr.minutes}m ({attr.pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                            <div
                              className="h-full rounded-full bg-[#34D399]"
                              style={{ width: `${Math.max(8, Math.min(100, attr.pct))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                      {locationAi.delayReasons.length > 0 && (
                        <div className="rounded-lg bg-amber-500/10 px-2 py-1 text-amber-200">
                          {locationAi.delayReasons[0]}
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-1 text-[9px] text-zinc-500">
                        <span>
                          GPS age: {assignedVehicle ? `${assignedVehicle.gpsAgeSeconds}s` : 'N/A'} · MAE ±
                          {baselineMetrics.maeMinutes}m
                        </span>
                        <a
                          href={DAVANGERE_SWM_AUTHORITY_INFO.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-cyan-300 hover:underline"
                        >
                          DSCL OCOA <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* -------- VIEW 2: GVP STORMWATER DRAIN HOTSPOTS -------- */}
            {activeView === 'hotspots' && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-zinc-400">
                  Tap any Garbage Vulnerable Point (GVP) to fly the map directly there and verify cleanup.
                </p>
                {gvpHotspots.map((g) => {
                  const cleared = g.status === 'cleared_verified';
                  return (
                    <div
                      key={g.id}
                      className={`rounded-xl border p-2.5 space-y-1.5 ${
                        cleared
                          ? 'border-emerald-500/35 bg-emerald-950/20'
                          : g.drainageBlockRisk === 'high'
                          ? 'border-rose-500/40 bg-rose-950/20'
                          : 'border-white/10 bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => flyTo(g.coordinate)}
                          className="text-left"
                        >
                          <div className="font-bold text-white hover:text-emerald-300">{g.name}</div>
                          <div className="text-[10px] text-zinc-400">{g.wardName}</div>
                        </button>
                        <span
                          className={`hud-mono shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            cleared
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : g.drainageBlockRisk === 'high'
                              ? 'bg-rose-500/20 text-rose-200'
                              : 'bg-amber-500/20 text-amber-200'
                          }`}
                        >
                          {cleared ? 'CLEARED ✓' : `DRAIN ${g.drainageBlockRisk}`}
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-300">{g.segregationGapNote}</p>
                      <div className="flex items-center justify-between pt-0.5">
                        <span className="hud-mono text-[9px] text-zinc-400">
                          Recurrence: <strong className="text-white">{g.recurrenceCount}×</strong>
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setStreetModalTarget({
                                coordinate: [...g.coordinate],
                                label: `GVP: ${g.name} (${g.wardName})`,
                                subtitle: g.segregationGapNote,
                                initialMode: 'sv',
                              })
                            }
                            className="rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25"
                          >
                            360° View
                          </button>
                          <button
                            type="button"
                            onClick={() => flyTo(g.coordinate)}
                            className="rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold text-zinc-200 hover:bg-white/20"
                          >
                            Focus
                          </button>
                          {!cleared ? (
                            <button
                              type="button"
                              onClick={() =>
                                callWastePatch(
                                  { action: 'clear_gvp_hotspot', hotspotId: g.id },
                                  `Verified ${g.name} cleared!`
                                )
                              }
                              className="rounded-lg bg-emerald-400 px-2.5 py-1 text-[10px] font-extrabold text-zinc-950 hover:bg-emerald-300"
                            >
                              Verify Cleared
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                callWastePatch(
                                  { action: 'report_gvp_recurrence', hotspotId: g.id },
                                  'Recurrence logged to SWM Ops.'
                                )
                              }
                              className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-200"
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
            )}

            {/* -------- VIEW 3: STRICT 5-STATE VERIFICATION & REPORT MISSED PICKUP -------- */}
            {activeView === 'verify' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-white/10 bg-[#131919] p-3 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-300 text-[11px]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Mangaluru-Style Strict Verification
                  </div>
                  <p className="text-[10px] text-zinc-400">
                    GPS passing nearby never marks your home collected. Only explicit QR or household confirmation completes today’s pickup.
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        callWastePatch(
                          { action: 'household_confirm', streetId: selectedStreet.id },
                          'Household collection confirmed!'
                        )
                      }
                      className="h-8 rounded-lg bg-emerald-400 text-[10px] font-extrabold text-zinc-950 hover:bg-emerald-300"
                    >
                      <Check className="mr-1 inline h-3 w-3" /> I Handed Over Waste
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        callWastePatch(
                          { action: 'worker_confirm', streetId: selectedStreet.id },
                          'DCC Worker QR scan recorded!'
                        )
                      }
                      className="h-8 rounded-lg border border-emerald-400/40 bg-emerald-500/15 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      Worker QR Confirm
                    </button>
                  </div>
                </div>

                <form
                  onSubmit={handleSubmitMissed}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-2"
                >
                  <div className="font-bold text-white">Report Missed Morning Pickup</div>
                  <textarea
                    required
                    minLength={10}
                    rows={2}
                    value={missedNotes}
                    onChange={(e) => setMissedNotes(e.target.value)}
                    placeholder={`e.g. Auto-tipper did not enter ${selectedStreet.streetName} before 9:30 AM`}
                    className="w-full rounded-lg border border-white/10 bg-[#0B0E0E] p-2 text-xs text-white placeholder:text-zinc-500"
                  />
                  {missedMsg && (
                    <div className="rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[10px] font-bold text-emerald-300">
                      {missedMsg}
                    </div>
                  )}
                  {missedErr && (
                    <div className="rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-[10px] font-bold text-rose-300">
                      {missedErr}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={submittingMissed}
                    className="h-8 w-full rounded-lg bg-rose-600 text-[11px] font-extrabold text-white hover:bg-rose-500 disabled:opacity-50"
                  >
                    {submittingMissed ? 'Logging...' : 'Submit Missed Pickup → CityPulse'}
                  </button>
                </form>

                {missedTickets.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase text-zinc-500">
                      Open Missed-Pickup Queue ({missedTickets.length})
                    </div>
                    {missedTickets.slice(0, 3).map((tk) => (
                      <div
                        key={tk.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-[10px]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold text-white">
                            Ward {tk.wardNumber} · {tk.locality}
                          </div>
                          <div className="truncate text-zinc-400">{tk.status}</div>
                        </div>
                        {tk.status !== 'resolved' && (
                          <button
                            type="button"
                            onClick={() =>
                              callWastePatch(
                                { action: 'resolve_missed', ticketId: tk.id, status: 'resolved' },
                                'Missed pickup ticket resolved!'
                              )
                            }
                            className="shrink-0 rounded bg-emerald-500/20 px-2 py-1 text-[9px] font-bold text-emerald-300"
                          >
                            Resolve
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* -------- VIEW 4: SWM OPS, 8-STEP DEMO & DATA FEED CONTROLS -------- */}
            {activeView === 'ops' && (
              <div className="space-y-3">
                {/* 8-Step Stage Demo */}
                <div className="rounded-xl border border-amber-400/35 bg-amber-950/20 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-200">8-Step Controlled Demo</span>
                    <span className="hud-mono text-[10px] font-bold text-amber-300">
                      {demoStepIndex !== null ? `STEP ${demoStepIndex + 1}/8` : 'READY'}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStreetId('st-vidya-4th');
                        setWasteDataMode('demo');
                        setDemoStepIndex(0);
                        setDemoAutoPlaying(true);
                        flyTo(DAVANGERE_WASTE_STREETS[0]!.coordinate);
                      }}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-400 text-[11px] font-extrabold text-zinc-950"
                    >
                      <Play className="h-3.5 w-3.5" /> Auto-Run
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDemoAutoPlaying(false);
                        setDemoStepIndex((i) => ((i ?? -1) + 1) % DEMO_STEPS.length);
                      }}
                      className="h-8 rounded-lg bg-white/10 px-3 text-[11px] font-bold text-white"
                    >
                      Next →
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDemoAutoPlaying(false);
                        setDemoStepIndex(null);
                      }}
                      aria-label="Reset demo"
                      className="h-8 rounded-lg bg-white/5 px-2.5 text-zinc-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {demoStepIndex !== null && (
                    <div className="rounded-lg bg-black/40 px-2.5 py-1.5 text-[10px] font-semibold text-emerald-200">
                      {DEMO_STEPS[demoStepIndex]!.step}. {DEMO_STEPS[demoStepIndex]!.title}
                    </div>
                  )}
                </div>

                {/* Data Feed Mode & Stale GPS Testing */}
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
                  <div className="text-[10px] font-bold uppercase text-zinc-400">
                    GPS Source &amp; Failure Drills
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        ['demo', 'DEMO DATA'],
                        ['live', 'Live ICCC'],
                        ['schedule_only', 'Schedule'],
                      ] as Array<[WasteDataMode, string]>
                    ).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setWasteDataMode(m)}
                        className={`h-7 rounded-lg text-[10px] font-bold ${
                          wasteDataMode === m
                            ? 'bg-emerald-400 text-zinc-950'
                            : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSimulateStaleGps((s) => !s)}
                      className={`h-7 rounded-lg text-[10px] font-bold ${
                        simulateStaleGps
                          ? 'bg-rose-500 text-white'
                          : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {simulateStaleGps ? 'Stale GPS Active!' : 'Test Stale GPS'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSecondaryTrucks((s) => !s)}
                      className={`h-7 rounded-lg text-[10px] font-bold ${
                        showSecondaryTrucks
                          ? 'bg-orange-500 text-zinc-950'
                          : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {showSecondaryTrucks ? 'Bulk Trucks ON' : 'Bulk Trucks OFF'}
                    </button>
                  </div>
                </div>

                {/* Historical Route Replay Slider */}
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-zinc-300">
                      <Clock className="mr-1 inline h-3 w-3 text-emerald-400" />
                      Morning Sweep Replay
                    </span>
                    <span className="hud-mono text-emerald-300">
                      {replayProgress === null ? 'LIVE' : `${Math.round(replayProgress * 100)}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Replay morning waste sweep"
                    min={0}
                    max={100}
                    value={replayProgress === null ? 45 : Math.round(replayProgress * 100)}
                    onChange={(e) => {
                      setDemoStepIndex(null);
                      setReplayProgress(Number(e.target.value) / 100);
                    }}
                    className="w-full accent-emerald-400"
                  />
                </div>

                {/* Quick Breakdown / Backup Dispatch */}
                {assignedVehicle && (
                  <button
                    type="button"
                    onClick={() =>
                      callWastePatch(
                        {
                          action: 'vehicle_status',
                          vehicleId: assignedVehicle.vehicleId,
                          status:
                            assignedVehicle.operationalStatus === 'breakdown'
                              ? 'replacement_dispatched'
                              : assignedVehicle.operationalStatus === 'replacement_dispatched'
                              ? 'active'
                              : 'breakdown',
                        },
                        `Updated ${assignedVehicle.regNumber} dispatch status!`
                      )
                    }
                    className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    {assignedVehicle.operationalStatus === 'breakdown'
                      ? 'Dispatch Replacement Tipper'
                      : assignedVehicle.operationalStatus === 'replacement_dispatched'
                      ? 'Restore Normal Tipper'
                      : `Simulate Breakdown (${assignedVehicle.regNumber})`}
                  </button>
                )}
              </div>
            )}
          </section>
        )}
      </main>
      <GeoSatelliteStreetModal
        target={streetModalTarget}
        onClose={() => setStreetModalTarget(null)}
      />
    </div>
  );
}
