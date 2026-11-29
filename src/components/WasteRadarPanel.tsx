'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Crosshair,
  ExternalLink,
  Home,
  MapPin,
  Play,
  Radio,
  Recycle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Truck,
  Wrench,
} from 'lucide-react';
import {
  DAVANGERE_SWM_AUTHORITY_INFO,
  DAVANGERE_WASTE_STREETS,
  SEED_GVP_HOTSPOTS,
  SEED_WASTE_VALIDATION_RECORDS,
} from '@/data/davangereWasteData';
import { analyzeUploadedMediaFile } from '@/domain/reportAiVerifier';
import type { CityAiMode, CivicReport, GarbageVulnerablePoint, LngLat } from '@/domain/types';
import {
  evaluateBaselinePredictionAccuracy,
  predictWasteArrival,
} from '@/domain/wasteEtaEngine';
import type {
  CollectionVerificationState,
  MissedCollectionTicket,
  WasteDataMode,
  WasteNotificationItem,
  WasteNotificationPrefs,
  WasteOpsOverrideState,
  WasteVehicleState,
} from '@/domain/wasteTypes';

const DEFAULT_NOTIF_PREFS: WasteNotificationPrefs = {
  enteringLocality: true,
  etaWithin15Min: true,
  approachingStreet: true,
  collectionConfirmed: true,
  serviceDelayed: true,
  breakdownReplacement: true,
  browserPushEnabled: false,
};

const DEMO_STEPS = [
  {
    step: 1,
    title: 'Resident Selects Locality',
    detail: 'Home street locked to Ward 29 · Vidyanagara 4th Cross (saved with consent).',
    progress: 0.14,
    status: 'active' as const,
    verification: 'unverified' as CollectionVerificationState,
  },
  {
    step: 2,
    title: 'Assigned Door-to-Door Tipper on 3D Map',
    detail: 'KA-17-G-5501 (Primary Door-to-Door Auto-Tipper, separate from Secondary Compactors) appears on 3D Davangere map.',
    progress: 0.24,
    status: 'active' as const,
    verification: 'unverified' as CollectionVerificationState,
  },
  {
    step: 3,
    title: 'Vehicle Follows Ward 29 Street Route',
    detail: 'Auto-tipper progresses along Chigateri → Vidyanagara sweep with live GPS heartbeat.',
    progress: 0.36,
    status: 'active' as const,
    verification: 'unverified' as CollectionVerificationState,
  },
  {
    step: 4,
    title: 'Explainable ETA Window Tightens',
    detail: 'Numerical baseline ETA recalculates from distance, dwell average & traffic: narrows to 6–9 min.',
    progress: 0.45,
    status: 'approaching' as const,
    verification: 'unverified' as CollectionVerificationState,
  },
  {
    step: 5,
    title: 'Resident Receives Arrival Alert',
    detail: 'Opt-in smart notification fires: "KA-17-G-5501 entering Vidyanagara — ETA within 15 min!"',
    progress: 0.50,
    status: 'approaching' as const,
    verification: 'unverified' as CollectionVerificationState,
  },
  {
    step: 6,
    title: 'Tipper Stops at Street (Not Yet Confirmed)',
    detail: 'Vehicle halts at 4th Cross. Strict verification: passing/stopping alone does NOT mark household served!',
    progress: 0.56,
    status: 'active' as const,
    verification: 'stopped_at_street' as CollectionVerificationState,
  },
  {
    step: 7,
    title: 'Authorised Worker QR Confirmation',
    detail: 'Simulated DCC SWM Worker QR / Operational Record confirms segregated wet+dry pickup.',
    progress: 0.58,
    status: 'active' as const,
    verification: 'worker_confirmed' as CollectionVerificationState,
  },
  {
    step: 8,
    title: 'Collection Completed (DEMO DATA)',
    detail: 'Resident sees verified completion status + updated Ward 29 coverage in Municipal Ops.',
    progress: 0.64,
    status: 'completed' as const,
    verification: 'household_confirmed' as CollectionVerificationState,
  },
];

interface WasteRadarPanelProps {
  wasteVehicles: WasteVehicleState[];
  wasteDataMode: WasteDataMode;
  onChangeWasteDataMode: (mode: WasteDataMode) => void;
  simulateStaleGps: boolean;
  onToggleStaleGps: () => void;
  selectedStreetId: string;
  onSelectStreetId: (id: string) => void;
  savedHomeStreetId: string | null;
  onSaveHomeStreet: (id: string | null) => void;
  showSecondaryTrucks: boolean;
  onToggleSecondaryTrucks: () => void;
  aiMode: CityAiMode;
  hasIncident: boolean;
  missedTickets: MissedCollectionTicket[];
  opsState: WasteOpsOverrideState;
  gvpHotspots?: GarbageVulnerablePoint[];
  onMissedTicketCreated: (ticket: MissedCollectionTicket, linkedReport: CivicReport) => void;
  onOpsStateUpdated: (
    tickets: MissedCollectionTicket[],
    ops: WasteOpsOverrideState,
    gvpHotspots?: GarbageVulnerablePoint[]
  ) => void;
  demoStepIndex: number | null;
  onSetDemoStepIndex: (step: number | null) => void;
  replayProgress: number | null;
  onSetReplayProgress: (val: number | null) => void;
  onLocateWasteVehicle: (vehicleId: string, coord: LngLat) => void;
  onFlyTo: (coord: LngLat, zoom?: number, pitch?: number, bearing?: number) => void;
}

export function WasteRadarPanel(props: WasteRadarPanelProps) {
  const [subView, setSubView] = useState<'citizen' | 'hotspots' | 'demo' | 'admin'>('citizen');
  const [streetSearch, setStreetSearch] = useState('');
  const [consentChecked, setConsentChecked] = useState(true);
  const [notifPrefs, setNotifPrefs] = useState<WasteNotificationPrefs>(DEFAULT_NOTIF_PREFS);
  const [notifInbox, setNotifInbox] = useState<WasteNotificationItem[]>([]);
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [missedNotes, setMissedNotes] = useState('');
  const [missedPhoto, setMissedPhoto] = useState<string | null>(null);
  const [missedMsg, setMissedMsg] = useState<string | null>(null);
  const [missedErr, setMissedErr] = useState<string | null>(null);
  const [submittingMissed, setSubmittingMissed] = useState(false);
  const [demoAutoPlaying, setDemoAutoPlaying] = useState(false);
  const [liveClockMs, setLiveClockMs] = useState<number>(() => Date.UTC(2026, 10, 28, 2, 0, 0));
  const firedEventKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setLiveClockMs(Date.now());
    const id = setInterval(() => setLiveClockMs(Date.now()), 10_000);
    try {
      const savedPrefs = window.localStorage.getItem('dvg_waste_notif_prefs');
      if (savedPrefs) setNotifPrefs(JSON.parse(savedPrefs) as WasteNotificationPrefs);
    } catch {
      // ignore storage errors
    }
    return () => clearInterval(id);
  }, []);

  const updateNotifPref = <K extends keyof WasteNotificationPrefs>(
    key: K,
    val: WasteNotificationPrefs[K]
  ) => {
    setNotifPrefs((prev) => {
      const next = { ...prev, [key]: val };
      try {
        window.localStorage.setItem('dvg_waste_notif_prefs', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const pushThrottledNotification = (
    eventKey: string,
    title: string,
    body: string,
    severity: 'info' | 'success' | 'warning'
  ) => {
    if (firedEventKeysRef.current.has(eventKey)) return;
    firedEventKeysRef.current.add(eventKey);
    const item: WasteNotificationItem = {
      id: `wn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      eventKey,
      title,
      body,
      severity,
      createdIso: new Date().toISOString(),
      isDemo: true,
    };
    setNotifInbox((prev) => [item, ...prev].slice(0, 6));

    if (
      notifPrefs.browserPushEnabled &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'granted'
    ) {
      try {
        new window.Notification(title, { body });
      } catch {
        // fallback cleanly to in-app alert banner
      }
    }
  };

  const handleRequestBrowserPush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushStatusMsg('Browser notifications unsupported here — in-app alerts remain active.');
      return;
    }
    const perm = await window.Notification.requestPermission();
    if (perm === 'granted') {
      updateNotifPref('browserPushEnabled', true);
      setPushStatusMsg('Browser Push Notifications enabled for Waste Radar!');
    } else {
      updateNotifPref('browserPushEnabled', false);
      setPushStatusMsg('Push permission declined — in-app smart alerts remain active.');
    }
  };

  const selectedStreet = useMemo(
    () =>
      DAVANGERE_WASTE_STREETS.find((s) => s.id === props.selectedStreetId) ??
      DAVANGERE_WASTE_STREETS[0]!,
    [props.selectedStreetId]
  );

  const filteredStreets = useMemo(() => {
    const q = streetSearch.trim().toLowerCase();
    if (!q) return DAVANGERE_WASTE_STREETS;
    return DAVANGERE_WASTE_STREETS.filter(
      (s) =>
        s.locality.toLowerCase().includes(q) ||
        s.wardName.toLowerCase().includes(q) ||
        s.streetName.toLowerCase().includes(q) ||
        String(s.wardNumber).includes(q)
    );
  }, [streetSearch]);

  const assignedVehicle = useMemo(() => {
    if (props.wasteDataMode === 'live') return null;
    const found =
      props.wasteVehicles.find(
        (v) => v.vehicleId === selectedStreet.assignedVehicleId && v.role === 'door_to_door_tipper'
      ) ?? null;
    if (!found) return null;
    if (props.demoStepIndex !== null) {
      const ds = DEMO_STEPS[props.demoStepIndex]!;
      return {
        ...found,
        progressRatio: ds.progress,
        operationalStatus: ds.status,
        verificationState: ds.verification,
      };
    }
    return found;
  }, [props.wasteDataMode, props.wasteVehicles, selectedStreet, props.demoStepIndex]);

  const etaPrediction = useMemo(
    () =>
      predictWasteArrival({
        vehicle: assignedVehicle,
        street: selectedStreet,
        nowEpochMs: liveClockMs,
        aiMode: props.aiMode,
        hasMonsoonOrRushIncident: props.hasIncident,
        forceScheduleOnly: props.wasteDataMode === 'schedule_only',
      }),
    [assignedVehicle, selectedStreet, liveClockMs, props.aiMode, props.hasIncident, props.wasteDataMode]
  );

  // Trigger smart throttled notifications based on live vehicle/demo status
  useEffect(() => {
    if (!assignedVehicle || assignedVehicle.isStaleGps) return;
    if (notifPrefs.etaWithin15Min && etaPrediction.etaMinLow > 0 && etaPrediction.etaMinLow <= 15 && !etaPrediction.alreadyPassed) {
      pushThrottledNotification(
        `eta15-${selectedStreet.id}-${assignedVehicle.vehicleId}`,
        `Waste Tipper ETA ~${etaPrediction.etaMinLow}–${etaPrediction.etaMinHigh} min`,
        `${assignedVehicle.regNumber} approaching ${selectedStreet.locality} (${selectedStreet.streetName}). [DEMO DATA]`,
        'info'
      );
    }
    if (notifPrefs.breakdownReplacement && assignedVehicle.operationalStatus === 'breakdown') {
      pushThrottledNotification(
        `brk-${assignedVehicle.vehicleId}`,
        `Vehicle Breakdown Alert · ${assignedVehicle.regNumber}`,
        `Assigned auto-tipper stalled in Ward ${selectedStreet.wardNumber}. Awaiting replacement dispatch. [DEMO DATA]`,
        'warning'
      );
    }
    if (notifPrefs.collectionConfirmed && (assignedVehicle.verificationState === 'worker_confirmed' || assignedVehicle.verificationState === 'household_confirmed')) {
      pushThrottledNotification(
        `conf-${selectedStreet.id}`,
        `Waste Collection Confirmed · Ward ${selectedStreet.wardNumber}`,
        `Verified pickup recorded for ${selectedStreet.streetName}. [DEMO DATA]`,
        'success'
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    assignedVehicle?.vehicleId,
    assignedVehicle?.operationalStatus,
    assignedVehicle?.verificationState,
    etaPrediction.etaMinLow,
    selectedStreet.id,
  ]);

  // Controlled 8-step demo auto-stepper
  useEffect(() => {
    if (!demoAutoPlaying || props.demoStepIndex === null) return;
    if (props.demoStepIndex >= DEMO_STEPS.length - 1) {
      setDemoAutoPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      const nextIdx = Math.min(DEMO_STEPS.length - 1, props.demoStepIndex! + 1);
      props.onSetDemoStepIndex(nextIdx);
    }, 2600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoAutoPlaying, props.demoStepIndex]);

  const streetVerificationState: CollectionVerificationState = useMemo(() => {
    if (props.demoStepIndex !== null) {
      return DEMO_STEPS[props.demoStepIndex]!.verification;
    }
    if (props.opsState.householdConfirmations[selectedStreet.id]) return 'household_confirmed';
    if (props.opsState.workerConfirmations[selectedStreet.id]) return 'worker_confirmed';
    const stopEv = assignedVehicle?.stopEvents.find((e) => e.streetId === selectedStreet.id);
    return stopEv?.status ?? 'unverified';
  }, [props.demoStepIndex, props.opsState, selectedStreet.id, assignedVehicle]);

  const baselineMetrics = useMemo(
    () => evaluateBaselinePredictionAccuracy(SEED_WASTE_VALIDATION_RECORDS),
    []
  );

  const callWastePatch = async (payload: Record<string, unknown>) => {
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
    if (res.ok && json.missedTickets && json.opsState) {
      props.onOpsStateUpdated(json.missedTickets, json.opsState, json.gvpHotspots);
    }
  };

  const handleMissedPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      setMissedErr('Photo exceeds 1.8 MB limit.');
      return;
    }
    const analyzed = await analyzeUploadedMediaFile(file);
    if (analyzed.mediaType === 'photo') setMissedPhoto(analyzed.dataUrl);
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
          photoDataUrl: missedPhoto,
          website: '',
        }),
      });
      const json = (await res.json()) as {
        ticket?: MissedCollectionTicket;
        cityPulseReport?: CivicReport;
        error?: string;
      };
      if (res.ok && json.ticket && json.cityPulseReport) {
        props.onMissedTicketCreated(json.ticket, json.cityPulseReport);
        setMissedNotes('');
        setMissedPhoto(null);
        setMissedMsg(
          `Missed collection ticket #${json.ticket.id} logged & linked directly to CityPulse + Municipal Ops!`
        );
      } else {
        setMissedErr(json.error ?? 'Could not submit missed collection report.');
      }
    } finally {
      setSubmittingMissed(false);
    }
  };

  const tippers = props.wasteVehicles.filter((v) => v.role === 'door_to_door_tipper');
  const compactors = props.wasteVehicles.filter((v) => v.role === 'secondary_compactor');

  return (
    <div className="space-y-3">
      {/* Header Banner + Real Indian Auto-Tipper Photo */}
      <div className="overflow-hidden rounded-xl border border-lime-400/40 bg-lime-950/30">
        <div className="relative h-24 w-full bg-slate-950">
          <img
            src="/real-media/waste-auto-tipper.jpg"
            alt="Municipal Door-to-Door Segregated Waste Collection Vehicle (Wikimedia Commons)"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
          <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-lime-300">
                <Recycle className="h-3.5 w-3.5" />
                WASTE RADAR · DAVANGERE SWM
              </div>
              <div className="text-xs font-extrabold text-white leading-tight">
                Door-to-Door Garbage Vehicle Tracker
              </div>
            </div>
            <span className="hud-mono rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950">
              DEMO DATA
            </span>
          </div>
        </div>

        {/* 4 Separate Views: Citizen | GVP Drain Hotspots | 8-Step Controlled Demo | Municipal Ops */}
        <div className="grid grid-cols-4 gap-1 bg-black/40 p-1.5">
          {(
            [
              ['citizen', 'My Street'],
              ['hotspots', 'GVP Map'],
              ['demo', '8-Step'],
              ['admin', 'SWM Ops'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSubView(key);
                if (key !== 'demo') {
                  setDemoAutoPlaying(false);
                  props.onSetDemoStepIndex(null);
                }
                if (key !== 'admin') {
                  props.onSetReplayProgress(null);
                }
              }}
              className={`h-7 rounded-lg text-[10px] font-extrabold transition-colors ${
                subView === key
                  ? 'bg-lime-400 text-slate-950'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Data Source Transparency & Stale GPS Guard */}
      <div className="rounded-xl border border-white/10 bg-white/5 p-2.5 space-y-2">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-bold text-slate-300">Municipal GPS Feed Mode</span>
          <a
            href={DAVANGERE_SWM_AUTHORITY_INFO.officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-bold text-cyan-300 hover:underline"
          >
            DSCL OCOA <ExternalLink className="h-3 w-3" />
          </a>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(
            [
              ['demo', 'DEMO DATA'],
              ['live', 'Live ICCC'],
              ['schedule_only', 'Schedule Only'],
            ] as Array<[WasteDataMode, string]>
          ).map(([m, lbl]) => (
            <button
              key={m}
              type="button"
              onClick={() => props.onChangeWasteDataMode(m)}
              className={`h-7 rounded-lg text-[10px] font-bold ${
                props.wasteDataMode === m
                  ? m === 'live'
                    ? 'bg-rose-500 text-white'
                    : 'bg-cyan-400 text-slate-950'
                  : 'bg-black/35 text-slate-300 hover:bg-white/10'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {props.wasteDataMode === 'live' && (
          <div className="rounded-lg border border-rose-400/40 bg-rose-950/40 p-2 text-[10px] text-rose-200 space-y-1">
            <div className="font-extrabold">Authorised Live Feed: UNAVAILABLE</div>
            <p className="text-[9px] leading-relaxed">
              {DAVANGERE_SWM_AUTHORITY_INFO.apiAccessStatus} Contact:{' '}
              <strong>{DAVANGERE_SWM_AUTHORITY_INFO.operatorAuthority}</strong>. Falling back to
              published ward schedule below.
            </p>
          </div>
        )}

        <div className="flex items-center justify-between text-[9px] text-slate-400">
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={props.simulateStaleGps}
              onChange={props.onToggleStaleGps}
              className="accent-amber-400"
            />
            <span>Test Stale GPS Fallback (&gt;120s old)</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={props.showSecondaryTrucks}
              onChange={props.onToggleSecondaryTrucks}
              className="accent-orange-400"
            />
            <span>Secondary Trucks</span>
          </label>
        </div>
      </div>

      {/* ==================== SUB-VIEW 1: CITIZEN EXPERIENCE ==================== */}
      {subView === 'citizen' && (
        <>
          {/* 1. Locality, Ward & Street Selection + Save Home With Consent */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white">
                <Home className="h-3.5 w-3.5 text-lime-400" />
                Your Locality, Ward &amp; Street
              </span>
              {props.savedHomeStreetId === selectedStreet.id && (
                <span className="hud-mono rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                  HOME SAVED
                </span>
              )}
            </div>

            <input
              type="text"
              value={streetSearch}
              onChange={(e) => setStreetSearch(e.target.value)}
              placeholder="Filter ward or street (Vidyanagara, PJ Ext, Mandipet)..."
              className="h-8 w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 text-[11px] text-white placeholder:text-slate-400"
            />

            <select
              aria-label="Select Davangere Ward and Street"
              value={selectedStreet.id}
              onChange={(e) => props.onSelectStreetId(e.target.value)}
              className="h-9 w-full rounded-lg border border-lime-400/40 bg-slate-950 px-2 text-[11px] font-semibold text-white"
            >
              {filteredStreets.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.wardName} — {st.streetName}
                </option>
              ))}
            </select>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[9px] text-slate-300">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="accent-lime-400"
                />
                <span>Save home street locally on this device</span>
              </label>
              {props.savedHomeStreetId === selectedStreet.id ? (
                <button
                  type="button"
                  onClick={() => props.onSaveHomeStreet(null)}
                  className="rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-rose-500/30"
                >
                  Clear Home
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!consentChecked}
                  onClick={() => props.onSaveHomeStreet(selectedStreet.id)}
                  className="rounded-lg bg-lime-400 px-2.5 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-lime-300 disabled:opacity-40"
                >
                  Save Home
                </button>
              )}
            </div>
          </div>

          {/* 2. Assigned Door-to-Door Vehicle Card (Strictly Separated from Secondary Bulk Trucks!) */}
          <div className="rounded-xl border border-lime-400/35 bg-slate-950/90 p-3 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="hud-mono rounded bg-lime-400 px-2 py-0.5 text-xs font-extrabold text-slate-950">
                    {assignedVehicle?.regNumber ?? 'SCHEDULE MODE'}
                  </span>
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                    DOOR-TO-DOOR TIPPER
                  </span>
                </div>
                <div className="mt-1 text-[11px] font-bold text-white">
                  {assignedVehicle?.routeName ?? `${selectedStreet.wardName} Assigned Sweep`}
                </div>
              </div>
              {assignedVehicle && (
                <button
                  type="button"
                  onClick={() =>
                    props.onLocateWasteVehicle(assignedVehicle.vehicleId, assignedVehicle.coordinate)
                  }
                  className="shrink-0 inline-flex h-8 items-center gap-1 rounded-lg bg-cyan-400 px-2.5 text-[10px] font-extrabold text-slate-950 hover:bg-cyan-300"
                >
                  <Crosshair className="h-3.5 w-3.5" /> 3D Map
                </button>
              )}
            </div>

            {assignedVehicle && (
              <>
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-lg bg-white/5 p-1.5">
                    <div className="text-[8px] text-slate-400">PROGRESS</div>
                    <div className="hud-mono text-xs font-extrabold text-lime-300">
                      {Math.round(assignedVehicle.progressRatio * 100)}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/5 p-1.5">
                    <div className="text-[8px] text-slate-400">LAST GPS</div>
                    <div
                      className={`hud-mono text-xs font-extrabold ${
                        assignedVehicle.isStaleGps ? 'text-rose-400' : 'text-emerald-300'
                      }`}
                    >
                      {assignedVehicle.isStaleGps
                        ? `STALE ${assignedVehicle.gpsAgeSeconds}s`
                        : `${assignedVehicle.gpsAgeSeconds}s ago`}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/5 p-1.5">
                    <div className="text-[8px] text-slate-400">STATUS</div>
                    <div className="hud-mono text-[10px] font-extrabold uppercase text-amber-300">
                      {assignedVehicle.operationalStatus.replace('_', ' ')}
                    </div>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-lime-400 to-emerald-400 transition-all"
                    style={{ width: `${Math.round(assignedVehicle.progressRatio * 100)}%` }}
                  />
                </div>
              </>
            )}

            {/* 3. Explainable Numerical AI Arrival Prediction */}
            <div className="rounded-xl border border-cyan-400/35 bg-cyan-950/30 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-cyan-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Arrival Window Prediction
                </span>
                <span
                  className={`hud-mono rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                    etaPrediction.confidence === 'high'
                      ? 'bg-emerald-500/25 text-emerald-300'
                      : etaPrediction.confidence === 'medium'
                      ? 'bg-amber-500/25 text-amber-200'
                      : 'bg-rose-500/25 text-rose-200'
                  }`}
                >
                  {etaPrediction.confidence} CONFIDENCE
                </span>
              </div>

              <div className="flex items-end justify-between gap-2">
                <div>
                  <div className="hud-mono text-lg font-extrabold text-white leading-tight">
                    {etaPrediction.alreadyPassed
                      ? 'Passed Street'
                      : `${etaPrediction.predictedWindowStart} – ${etaPrediction.predictedWindowEnd}`}
                  </div>
                  <div className="text-[9px] text-cyan-200">{etaPrediction.modelStageLabel}</div>
                </div>
                {!etaPrediction.alreadyPassed && (
                  <div className="hud-mono text-right">
                    <div className="text-sm font-extrabold text-lime-300">
                      {etaPrediction.etaMinLow}–{etaPrediction.etaMinHigh} min
                    </div>
                    <div className="text-[9px] text-slate-300">
                      {etaPrediction.approachingLocality ? 'Approaching Locality!' : `${etaPrediction.distanceMeters} m away`}
                    </div>
                  </div>
                )}
              </div>

              {etaPrediction.delayReasons.length > 0 && (
                <div className="rounded-lg bg-amber-500/15 px-2 py-1.5 text-[10px] text-amber-200 space-y-0.5">
                  {etaPrediction.delayReasons.map((r) => (
                    <div key={r}>• {r}</div>
                  ))}
                </div>
              )}

              <div className="space-y-1 border-t border-white/10 pt-1.5">
                {etaPrediction.factors.map((f) => (
                  <div key={f.label} className="flex items-center justify-between text-[9px] text-slate-300">
                    <span>{f.label}</span>
                    <span className="hud-mono font-bold text-cyan-200">
                      {f.impactMinutes > 0 ? `+${f.impactMinutes}m` : 'Base'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Strict 5-State Collection Verification (Passing != Collected!) */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Today&apos;s Collection Verification
              </span>
              <span className="hud-mono rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-white uppercase">
                {streetVerificationState.replace(/_/g, ' ')}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1 text-center text-[8px] font-bold">
              {(
                [
                  ['unverified', 'Pending'],
                  ['passed_locality', 'Passed'],
                  ['stopped_at_street', 'Stopped'],
                  ['worker_confirmed', 'Worker QR'],
                  ['household_confirmed', 'Home OK'],
                ] as Array<[CollectionVerificationState, string]>
              ).map(([stKey, lbl]) => {
                const isCurr = streetVerificationState === stKey;
                const isVerified =
                  stKey === 'worker_confirmed' || stKey === 'household_confirmed';
                return (
                  <div
                    key={stKey}
                    className={`rounded-lg py-1.5 px-0.5 border ${
                      isCurr
                        ? isVerified
                          ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                          : 'border-amber-300 bg-amber-400/25 text-amber-100'
                        : 'border-white/10 bg-black/30 text-slate-400'
                    }`}
                  >
                    {lbl}
                  </div>
                );
              })}
            </div>

            <p className="text-[9px] text-slate-400">
              Strict Accountability: A vehicle merely passing nearby is marked <strong>Passed</strong> — NEVER served until Worker QR or Household confirmation.
            </p>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  callWastePatch({ action: 'household_confirm', streetId: selectedStreet.id })
                }
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-emerald-500 text-[10px] font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Handover
              </button>
              <button
                type="button"
                onClick={() => props.onFlyTo(selectedStreet.coordinate, 16.5, 60, -18)}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 text-[10px] font-bold text-slate-200 hover:bg-white/15"
              >
                <MapPin className="h-3.5 w-3.5 text-lime-400" /> View My Street
              </button>
            </div>
          </div>

          {/* 5. Smart Opt-In Notifications + Browser Push */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-cyan-300">
                <BellRing className="h-3.5 w-3.5" />
                Smart Arrival Alerts (Opt-In)
              </span>
              <button
                type="button"
                onClick={handleRequestBrowserPush}
                className={`rounded-lg px-2 py-0.5 text-[9px] font-extrabold ${
                  notifPrefs.browserPushEnabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/35'
                }`}
              >
                {notifPrefs.browserPushEnabled ? 'Push ON ✓' : 'Enable Push'}
              </button>
            </div>
            {pushStatusMsg && (
              <div className="rounded bg-cyan-500/15 px-2 py-1 text-[9px] text-cyan-200">
                {pushStatusMsg}
              </div>
            )}
            <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-200">
              {(
                [
                  ['enteringLocality', 'Entering locality'],
                  ['etaWithin15Min', 'ETA within 15 min'],
                  ['approachingStreet', 'Approaching street'],
                  ['collectionConfirmed', 'Collection confirmed'],
                  ['serviceDelayed', 'Service delayed'],
                  ['breakdownReplacement', 'Breakdown / backup'],
                ] as Array<[keyof WasteNotificationPrefs, string]>
              ).map(([k, lbl]) => (
                <label key={k} className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-black/30 px-2 py-1">
                  <input
                    type="checkbox"
                    checked={Boolean(notifPrefs[k])}
                    onChange={(e) => updateNotifPref(k, e.target.checked)}
                    className="accent-lime-400"
                  />
                  <span className="truncate">{lbl}</span>
                </label>
              ))}
            </div>
            {notifInbox.length > 0 && (
              <div className="space-y-1 border-t border-white/10 pt-1.5">
                {notifInbox.slice(0, 2).map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-lime-400/30 bg-lime-950/35 px-2 py-1.5 text-[10px]"
                  >
                    <div className="font-bold text-lime-200">
                      <Bell className="mr-1 inline h-3 w-3" />
                      {n.title}
                    </div>
                    <div className="text-[9px] text-slate-300">{n.body}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 6. Upcoming Segregated Collection Schedule */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-1.5 text-[10px]">
            <div className="font-extrabold uppercase tracking-wider text-slate-300">
              Upcoming Segregated Schedule · Ward {selectedStreet.wardNumber}
            </div>
            <div className="flex justify-between rounded bg-black/30 px-2 py-1">
              <span className="text-emerald-300 font-bold">🟢 Wet / Organic Waste</span>
              <span className="text-slate-200">{selectedStreet.wetWasteDays}</span>
            </div>
            <div className="flex justify-between rounded bg-black/30 px-2 py-1">
              <span className="text-sky-300 font-bold">🔵 Dry Recyclables (DWCC)</span>
              <span className="text-slate-200">{selectedStreet.dryWasteDays}</span>
            </div>
            <div className="flex justify-between rounded bg-black/30 px-2 py-1">
              <span className="text-rose-300 font-bold">🔴 Domestic Sanitary</span>
              <span className="text-slate-200">{selectedStreet.sanitaryWasteDays}</span>
            </div>
            <div className="text-[9px] text-slate-400">
              Standard Ward Window: {selectedStreet.scheduledWindowStart} – {selectedStreet.scheduledWindowEnd}
            </div>
          </div>

          {/* 7. Report Missed Collection (Connected to CityPulse + Anti-Duplicate Guard!) */}
          <form
            onSubmit={handleSubmitMissed}
            className="rounded-xl border border-rose-400/35 bg-rose-950/20 p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-rose-200">
                <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                Report Missed Collection
              </span>
              <span className="text-[9px] text-slate-400">Synced to CityPulse</span>
            </div>
            <textarea
              required
              minLength={10}
              rows={2}
              value={missedNotes}
              onChange={(e) => setMissedNotes(e.target.value)}
              placeholder={`Describe missed pickup on ${selectedStreet.streetName} (min 10 chars)...`}
              className="w-full rounded-lg border border-white/15 bg-slate-950 p-2 text-xs text-white"
            />
            <label className="flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 text-[10px] font-bold text-cyan-200 hover:bg-white/10">
              <Camera className="h-3.5 w-3.5" />
              <span>{missedPhoto ? 'Street Photo Attached ✓' : 'Attach Optional Street Photo'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleMissedPhoto}
                className="hidden"
              />
            </label>
            {missedMsg && (
              <div className="rounded bg-emerald-500/20 px-2 py-1.5 text-[10px] font-semibold text-emerald-200">
                {missedMsg}
              </div>
            )}
            {missedErr && (
              <div className="rounded bg-rose-500/25 px-2 py-1.5 text-[10px] font-semibold text-rose-200">
                {missedErr}
              </div>
            )}
            <button
              type="submit"
              disabled={submittingMissed}
              className="h-8 w-full rounded-lg bg-rose-500 text-xs font-extrabold text-white hover:bg-rose-400 disabled:opacity-50"
            >
              {submittingMissed ? 'Filing Missed Ticket...' : 'Submit Missed Collection Report'}
            </button>
          </form>
        </>
      )}

      {/* ==================== SUB-VIEW: GVP DRAINAGE-RISK HOTSPOTS (JO'TRASH + SMKC) ==================== */}
      {subView === 'hotspots' && (
        <div className="space-y-2.5">
          <div className="rounded-xl border border-amber-400/40 bg-amber-950/25 p-2.5 text-[10px] text-amber-100 space-y-1">
            <div className="font-extrabold text-amber-300">
              Garbage Vulnerable Points (GVP) &amp; Drain-Blockage Risk
            </div>
            <p className="text-slate-300">
              Adapted from <strong>Jo’trash</strong> &amp; <strong>SMKC 2026</strong>: Davangere already achieves high bulk collection (~97%), so eliminating micro-dumping near stormwater drains &amp; improving wet/dry segregation is the highest-impact win.
            </p>
          </div>

          {(props.gvpHotspots && props.gvpHotspots.length > 0 ? props.gvpHotspots : SEED_GVP_HOTSPOTS).map(
            (gvp) => {
              const cleared = gvp.status === 'cleared_verified';
              return (
                <div
                  key={gvp.id}
                  className={`rounded-xl border p-2.5 space-y-1.5 ${
                    cleared
                      ? 'border-emerald-400/40 bg-emerald-950/25'
                      : gvp.drainageBlockRisk === 'high'
                      ? 'border-rose-400/45 bg-rose-950/25'
                      : 'border-white/15 bg-white/5'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold text-white text-[11px]">{gvp.name}</div>
                      <div className="text-[10px] text-slate-400">{gvp.wardName}</div>
                    </div>
                    <span
                      className={`hud-mono shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        cleared
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : gvp.drainageBlockRisk === 'high'
                          ? 'bg-rose-500/25 text-rose-200'
                          : 'bg-amber-500/25 text-amber-200'
                      }`}
                    >
                      {cleared ? 'CLEARED ✓' : `DRAIN ${gvp.drainageBlockRisk}`}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-300 leading-snug">{gvp.segregationGapNote}</p>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                    <span className="hud-mono text-[9px] text-amber-300">
                      Recurrence: <strong>{gvp.recurrenceCount}×</strong>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => props.onFlyTo(gvp.coordinate, 16.4, 60, -18)}
                        className="inline-flex h-6 items-center gap-1 rounded bg-cyan-500/20 px-2 text-[9px] font-bold text-cyan-200 hover:bg-cyan-500/35"
                      >
                        <Crosshair className="h-3 w-3" /> 3D
                      </button>
                      {!cleared ? (
                        <button
                          type="button"
                          onClick={() =>
                            callWastePatch({ action: 'clear_gvp_hotspot', hotspotId: gvp.id })
                          }
                          className="h-6 rounded bg-emerald-400 px-2 text-[9px] font-extrabold text-slate-950 hover:bg-emerald-300"
                        >
                          Verify Cleared
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            callWastePatch({ action: 'report_gvp_recurrence', hotspotId: gvp.id })
                          }
                          className="h-6 rounded border border-amber-400/40 bg-amber-500/15 px-2 text-[9px] font-bold text-amber-200"
                        >
                          Log Recurrence
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            }
          )}
        </div>
      )}

      {/* ==================== SUB-VIEW 2: 8-STEP CONTROLLED PRESENTATION DEMO ==================== */}
      {subView === 'demo' && (
        <div className="rounded-xl border border-amber-400/45 bg-amber-950/25 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-amber-200">
              8-Step Hackathon Stage Demo (DEMO DATA)
            </span>
            <span className="hud-mono rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950">
              STEP {(props.demoStepIndex ?? 0) + 1} / 8
            </span>
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                props.onSelectStreetId('st-vidya-4th');
                props.onChangeWasteDataMode('demo');
                props.onSetDemoStepIndex(0);
                setDemoAutoPlaying(true);
                props.onFlyTo(DAVANGERE_WASTE_STREETS[0]!.coordinate, 16.3, 60, -18);
              }}
              className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-lime-400 text-[11px] font-extrabold text-slate-950 hover:bg-lime-300"
            >
              <Play className="h-3.5 w-3.5" /> Auto-Run 8 Steps
            </button>
            <button
              type="button"
              onClick={() => {
                setDemoAutoPlaying(false);
                const next = ((props.demoStepIndex ?? -1) + 1) % DEMO_STEPS.length;
                props.onSelectStreetId('st-vidya-4th');
                props.onSetDemoStepIndex(next);
              }}
              className="inline-flex h-8 items-center justify-center rounded-lg bg-cyan-400 px-3 text-[11px] font-extrabold text-slate-950"
            >
              Next →
            </button>
            <button
              type="button"
              onClick={() => {
                setDemoAutoPlaying(false);
                props.onSetDemoStepIndex(null);
              }}
              aria-label="Reset demo"
              className="inline-flex h-8 items-center justify-center rounded-lg bg-white/10 px-2.5 text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <ol className="space-y-1.5">
            {DEMO_STEPS.map((s, idx) => {
              const active = props.demoStepIndex === idx;
              const done = props.demoStepIndex !== null && idx < props.demoStepIndex;
              return (
                <li key={s.step}>
                  <button
                    type="button"
                    onClick={() => {
                      setDemoAutoPlaying(false);
                      props.onSelectStreetId('st-vidya-4th');
                      props.onSetDemoStepIndex(idx);
                      if (assignedVehicle) {
                        props.onLocateWasteVehicle(assignedVehicle.vehicleId, assignedVehicle.coordinate);
                      }
                    }}
                    className={`w-full rounded-lg border p-2 text-left transition-all ${
                      active
                        ? 'border-lime-300 bg-lime-400/20'
                        : done
                        ? 'border-emerald-400/30 bg-emerald-950/30'
                        : 'border-white/10 bg-black/30 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-extrabold text-white">
                        {s.step}. {s.title}
                      </span>
                      {done && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                      {active && (
                        <span className="hud-mono rounded bg-lime-400 px-1 py-0.5 text-[8px] font-extrabold text-slate-950">
                          LIVE
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-300">{s.detail}</p>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {/* ==================== SUB-VIEW 3: MUNICIPAL WASTE OPERATIONS ADMIN DASHBOARD ==================== */}
      {subView === 'admin' && (
        <div className="space-y-2.5">
          {/* Operational KPIs + Honest Baseline Prediction Accuracy */}
          <div className="rounded-xl border border-cyan-400/35 bg-cyan-950/30 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase text-cyan-300">
                DCC Municipal Waste Operations (DEMO DATA)
              </span>
              <span className="hud-mono text-[9px] font-bold text-amber-300">ICCC VIEW</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-lg bg-black/35 p-2">
                <div className="text-[8px] text-slate-400">TIPPERS / COMP.</div>
                <div className="hud-mono text-sm font-extrabold text-lime-300">
                  {tippers.length} / {compactors.length}
                </div>
              </div>
              <div className="rounded-lg bg-black/35 p-2">
                <div className="text-[8px] text-slate-400">BASELINE MAE</div>
                <div className="hud-mono text-sm font-extrabold text-cyan-300">
                  ±{baselineMetrics.maeMinutes}m
                </div>
              </div>
              <div className="rounded-lg bg-black/35 p-2">
                <div className="text-[8px] text-slate-400">ON-TIME RATE</div>
                <div className="hud-mono text-sm font-extrabold text-emerald-400">
                  {baselineMetrics.onTimeReliabilityPct}%
                </div>
              </div>
            </div>
            <div className="text-[9px] text-slate-300">
              Measured over {baselineMetrics.sampleCount} historical demo sweeps ({baselineMetrics.withinFiveMinPct}% within ±5 min). Trained ML upgrade activates only after 30 days of verified live GPS logs.
            </div>
          </div>

          {/* Historical Route Replay Scrubber */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="inline-flex items-center gap-1 font-bold text-white">
                <Clock className="h-3.5 w-3.5 text-cyan-400" />
                Historical Route Replay (3D Map)
              </span>
              <span className="hud-mono text-lime-300">
                {props.replayProgress === null ? 'LIVE SIM' : `${Math.round(props.replayProgress * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={props.replayProgress === null ? 50 : Math.round(props.replayProgress * 100)}
              onChange={(e) => props.onSetReplayProgress(Number(e.target.value) / 100)}
              className="w-full accent-lime-400"
            />
            {props.replayProgress !== null && (
              <button
                type="button"
                onClick={() => props.onSetReplayProgress(null)}
                className="text-[9px] font-bold text-cyan-300 hover:underline"
              >
                Resume Real-Time Demo Sweep →
              </button>
            )}
          </div>

          {/* Fleet Management: Door-to-Door Tippers + Secondary Compactors + Breakdown / Replacement */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">
              Active Fleet &amp; Breakdown Dispatch ({props.wasteVehicles.length})
            </div>
            {props.wasteVehicles.map((v) => (
              <div
                key={v.vehicleId}
                className="rounded-xl border border-white/10 bg-white/5 p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`hud-mono rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                          v.role === 'door_to_door_tipper'
                            ? 'bg-lime-400 text-slate-950'
                            : 'bg-orange-400 text-slate-950'
                        }`}
                      >
                        {v.regNumber}
                      </span>
                      <span className="text-[9px] font-bold uppercase text-slate-300">
                        {v.role === 'door_to_door_tipper' ? 'Primary Tipper' : 'Secondary Compactor'}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-slate-300">
                      {v.localityCoverage} · {Math.round(v.progressRatio * 100)}% complete
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => props.onLocateWasteVehicle(v.vehicleId, v.coordinate)}
                    className="shrink-0 rounded bg-cyan-500/20 px-2 py-1 text-[9px] font-bold text-cyan-200"
                  >
                    3D
                  </button>
                </div>

                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      callWastePatch({
                        action: 'vehicle_status',
                        vehicleId: v.vehicleId,
                        status: v.operationalStatus === 'breakdown' ? 'replacement_dispatched' : 'breakdown',
                      })
                    }
                    className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[9px] font-bold text-amber-200 hover:bg-amber-500/35"
                  >
                    <Wrench className="h-2.5 w-2.5" />
                    {v.operationalStatus === 'breakdown' ? 'Dispatch Backup' : 'Sim Breakdown'}
                  </button>
                  {v.operationalStatus !== 'active' && (
                    <button
                      type="button"
                      onClick={() =>
                        callWastePatch({
                          action: 'vehicle_status',
                          vehicleId: v.vehicleId,
                          status: 'active',
                        })
                      }
                      className="rounded bg-emerald-500/25 px-2 py-0.5 text-[9px] font-bold text-emerald-200"
                    >
                      Restore Active
                    </button>
                  )}
                  {v.role === 'door_to_door_tipper' && (
                    <button
                      type="button"
                      onClick={() =>
                        callWastePatch({
                          action: 'worker_confirm',
                          streetId:
                            DAVANGERE_WASTE_STREETS.find((s) => s.assignedVehicleId === v.vehicleId)?.id ??
                            'st-vidya-4th',
                        })
                      }
                      className="rounded bg-lime-400/20 px-2 py-0.5 text-[9px] font-bold text-lime-200 hover:bg-lime-400/35"
                    >
                      Worker QR Confirm
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Missed Streets Resolution Queue */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase text-rose-300">
              Missed Streets Action Queue ({props.missedTickets.length})
            </div>
            {props.missedTickets.map((tk) => (
              <div
                key={tk.id}
                className="rounded-xl border border-rose-400/30 bg-rose-950/20 p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-white">
                    Ward {tk.wardNumber} · {tk.locality}
                  </span>
                  <span className="hud-mono rounded bg-white/10 px-1.5 py-0.5 text-[9px] uppercase text-amber-300">
                    {tk.status}
                  </span>
                </div>
                <div className="text-[10px] text-slate-300">{tk.streetName}</div>
                <div className="text-[10px] text-slate-400">{tk.notes}</div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      callWastePatch({ action: 'resolve_missed', ticketId: tk.id, status: 'dispatched' })
                    }
                    className="rounded bg-amber-400/20 px-2 py-1 text-[9px] font-bold text-amber-200"
                  >
                    <Truck className="mr-1 inline h-3 w-3" /> Dispatch Crew
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      callWastePatch({ action: 'resolve_missed', ticketId: tk.id, status: 'resolved' })
                    }
                    className="rounded bg-emerald-500/25 px-2 py-1 text-[9px] font-bold text-emerald-200"
                  >
                    <Check className="mr-1 inline h-3 w-3" /> Mark Resolved
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Privacy & Reliability Disclosure */}
          <div className="rounded-xl border border-white/10 bg-black/35 p-2.5 text-[9px] text-slate-400 space-y-1">
            <div className="font-bold text-slate-200">
              <Radio className="mr-1 inline h-3 w-3 text-cyan-400" />
              Privacy &amp; Official Integration Note
            </div>
            <p>
              Displays only authorised public-facing vehicle IDs &amp; ward routes. Zero personal worker
              details or private household info exposed. Official municipal portal:{' '}
              <span className="text-cyan-300">{DAVANGERE_SWM_AUTHORITY_INFO.officialUrl}</span>.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
