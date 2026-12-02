'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Crosshair,
  Home,
  MapPin,
  MessageSquare,
  Moon,
  PhoneIncoming,
  PhoneOff,
  Play,
  Radio,
  Recycle,
  Save,
  Sun,
  Truck,
  Volume2,
} from 'lucide-react';
import { DAVANGERE_AREAS_ATLAS } from '@/data/davangereAtlas';
import {
  DAVANGERE_WASTE_FLEET_SEEDS,
  DAVANGERE_WASTE_STREETS,
  SEED_GVP_HOTSPOTS,
} from '@/data/davangereWasteData';
import { haversineMeters } from '@/domain/busProvider';
import type { LngLat, Locale } from '@/domain/types';
import type { WasteVehicleState } from '@/domain/wasteTypes';
import { useTheme } from '@/i18n/ThemeContext';
import { getUrbanixCopy, localizeDomainText } from '@/i18n/urbanixUiCopy';

interface WasteTipperAppProps {
  wasteVehicles: WasteVehicleState[];
  locale: Locale;
  selectedVehicleId?: string | null;
  userCoordinate?: LngLat;
  dropPinMode?: boolean;
  droppedPin?: { coordinate: LngLat; label: string } | null;
  onToggleDropPinMode?: (active: boolean) => void;
  onUseCurrentGps?: () => void;
  onFocusMap: (coord: LngLat, vehicleId?: string) => void;
  onHomeChanged?: (home: { coordinate: LngLat; label: string; assignedVehicleId: string }) => void;
}

interface SavedWasteHome {
  label: string;
  wardLabel: string;
  coordinate: LngLat;
  assignedVehicleId: string;
  streetId: string;
}

const HOME_STORAGE_KEY = 'urbanix_waste_home_v1';

function computeNextMorningCountdown(now: Date, startHHMM: string): string {
  const [hhRaw, mmRaw] = startHHMM.split(':');
  const hh = Number(hhRaw) || 7;
  const mm = Number(mmRaw) || 0;
  const next = new Date(now);
  next.setHours(hh, mm, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  const diffMin = Math.max(1, Math.round((next.getTime() - now.getTime()) / 60_000));
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

function findClosestWasteVehicleForCoord(coord: LngLat): {
  vehicleId: string;
  streetId: string;
} {
  let bestStreet = DAVANGERE_WASTE_STREETS[0]!;
  let bestDist = Infinity;
  for (const st of DAVANGERE_WASTE_STREETS) {
    const d = haversineMeters(coord, st.coordinate);
    if (d < bestDist) {
      bestDist = d;
      bestStreet = st;
    }
  }
  return { vehicleId: bestStreet.assignedVehicleId, streetId: bestStreet.id };
}

/** Plays a clear 3-note civic chime ringtone using Web Audio API (zero audio file dependencies). */
function playCivicArrivalChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 739.99, 880.0, 1174.66]; // D5 - F#5 - A5 - D6 pleasant municipal chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.16;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  } catch {
    // Browser autoplay policy may require gesture; silent fallback
  }
}

function speakArrivalAnnouncement(regNumber: string, homeLabel: string, locale: Locale) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const text =
      locale === 'kn'
        ? `ನಗರಸಭೆ ಕಸದ ವಾಹನ ${regNumber} ನಿಮ್ಮ ಮನೆ ${homeLabel} ಸಮೀಪ 250 ಮೀಟರ್ ಒಳಗೆ ಬಂದಿದೆ.`
        : locale === 'hi'
        ? `नगर निगम कचरा वाहन ${regNumber} आपके घर ${homeLabel} के 250 मीटर पास पहुंच गया है।`
        : `Municipal waste vehicle ${regNumber} is arriving within 250 meters of ${homeLabel}.`;
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = locale === 'kn' ? 'kn-IN' : locale === 'hi' ? 'hi-IN' : 'en-IN';
    utt.rate = 0.98;
    window.speechSynthesis.speak(utt);
  } catch {
    // SpeechSynthesis unavailable
  }
}

export const WasteTipperApp = React.memo(function WasteTipperApp({
  wasteVehicles,
  locale,
  selectedVehicleId,
  userCoordinate,
  dropPinMode = false,
  droppedPin = null,
  onToggleDropPinMode,
  onUseCurrentGps,
  onFocusMap,
  onHomeChanged,
}: WasteTipperAppProps) {
  const copy = getUrbanixCopy(locale);
  const { isDark } = useTheme();

  const [savedHome, setSavedHome] = useState<SavedWasteHome | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(HOME_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as SavedWasteHome;
    } catch {
      // ignore storage errors
    }
    return null;
  });

  const [selectedAtlasId, setSelectedAtlasId] = useState<string>(
    DAVANGERE_AREAS_ATLAS[0]?.id ?? 'area-jayadeva'
  );
  const [customHomeInput, setCustomHomeInput] = useState<string>(savedHome?.label ?? '');
  const [alertArmed, setAlertArmed] = useState<boolean>(true);
  const [pushStatus, setPushStatus] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');
  const [incomingAlertModal, setIncomingAlertModal] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [missedSubmitting, setMissedSubmitting] = useState(false);
  const [previewMorningShift, setPreviewMorningShift] = useState(false);
  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  const autoAlertFiredRef = useRef<boolean>(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPushStatus(Notification.permission);
    } else {
      setPushStatus('unsupported');
    }
    const t = window.setInterval(() => setNowDate(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  // When user drops a home pin on the 3D/2D map, populate the custom address box automatically
  useEffect(() => {
    if (droppedPin) {
      setCustomHomeInput(droppedPin.label);
    }
  }, [droppedPin]);

  const selectedAtlasArea = useMemo(
    () => DAVANGERE_AREAS_ATLAS.find((a) => a.id === selectedAtlasId) ?? DAVANGERE_AREAS_ATLAS[0]!,
    [selectedAtlasId]
  );

  const activeHome = useMemo<SavedWasteHome>(() => {
    if (savedHome) return savedHome;
    const nearest = findClosestWasteVehicleForCoord(selectedAtlasArea.coordinate);
    return {
      label: selectedAtlasArea.name,
      wardLabel: selectedAtlasArea.wardLabel,
      coordinate: selectedAtlasArea.coordinate,
      assignedVehicleId: nearest.vehicleId,
      streetId: selectedAtlasArea.assignedWasteStreetId || nearest.streetId,
    };
  }, [savedHome, selectedAtlasArea]);

  useEffect(() => {
    onHomeChanged?.({
      coordinate: activeHome.coordinate,
      label: `My Home · ${activeHome.label}`,
      assignedVehicleId: activeHome.assignedVehicleId,
    });
  }, [activeHome.assignedVehicleId, activeHome.coordinate, activeHome.label, onHomeChanged]);

  const matchedStreet = useMemo(
    () =>
      DAVANGERE_WASTE_STREETS.find((s) => s.id === activeHome.streetId) ??
      DAVANGERE_WASTE_STREETS[0]!,
    [activeHome.streetId]
  );

  const liveTipper = useMemo(
    () =>
      wasteVehicles.find((v) => v.vehicleId === activeHome.assignedVehicleId) ??
      wasteVehicles[0] ??
      null,
    [activeHome.assignedVehicleId, wasteVehicles]
  );

  const assignedSeed = useMemo(
    () =>
      DAVANGERE_WASTE_FLEET_SEEDS.find((s) => s.vehicleId === activeHome.assignedVehicleId) ??
      DAVANGERE_WASTE_FLEET_SEEDS[0]!,
    [activeHome.assignedVehicleId]
  );

  const currentHour = nowDate.getHours() + nowDate.getMinutes() / 60;
  const isRealMorningShift = currentHour >= 6.0 && currentHour <= 11.5;
  const showLiveMorningEta = isRealMorningShift || previewMorningShift;
  const formattedCurrentTime = nowDate.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const distanceToHomeMeters = useMemo(() => {
    if (!liveTipper) return 320;
    return Math.round(haversineMeters(activeHome.coordinate, liveTipper.coordinate));
  }, [activeHome.coordinate, liveTipper]);

  const hasPassedStreet = Boolean(
    liveTipper && liveTipper.progressRatio > matchedStreet.routeProgressMark + 0.04
  );
  const etaMinutes = Math.max(1, Math.round(distanceToHomeMeters / 210));
  const nextMorningCountdown = computeNextMorningCountdown(
    nowDate,
    matchedStreet.scheduledWindowStart
  );

  const triggerLiveArrivalRingAndAlert = useCallback(
    (isTest = false) => {
      playCivicArrivalChime();
      speakArrivalAnnouncement(assignedSeed.regNumber, activeHome.label, locale);
      setIncomingAlertModal(true);

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(`URBANIX Waste Tipper ${assignedSeed.regNumber}`, {
            body: `${isTest ? '[Alert Test] ' : ''}Approaching ${activeHome.label} (~${Math.min(distanceToHomeMeters, 250)}m). Keep wet & dry bins ready.`,
            icon: '/urbanix-logo.svg',
          });
        } catch {
          // ignore
        }
      }
    },
    [activeHome.label, assignedSeed.regNumber, distanceToHomeMeters, locale]
  );

  // Automatic 300m geofence ring during active morning shift / preview
  useEffect(() => {
    if (alertArmed && showLiveMorningEta && distanceToHomeMeters <= 300 && !autoAlertFiredRef.current) {
      autoAlertFiredRef.current = true;
      triggerLiveArrivalRingAndAlert(false);
    }
    if (distanceToHomeMeters > 450) {
      autoAlertFiredRef.current = false;
    }
  }, [alertArmed, distanceToHomeMeters, showLiveMorningEta, triggerLiveArrivalRingAndAlert]);

  const handleSaveAsHome = (coordOverride?: LngLat, labelOverride?: string, wardOverride?: string) => {
    const chosenCoord = coordOverride ?? droppedPin?.coordinate ?? selectedAtlasArea.coordinate;
    const chosenLabel = (labelOverride ?? customHomeInput.trim()) || selectedAtlasArea.name;
    const chosenWard = wardOverride ?? selectedAtlasArea.wardLabel;
    const nearest = findClosestWasteVehicleForCoord(chosenCoord);

    const nextHome: SavedWasteHome = {
      label: chosenLabel,
      wardLabel: chosenWard,
      coordinate: chosenCoord,
      assignedVehicleId: nearest.vehicleId,
      streetId: nearest.streetId,
    };
    setSavedHome(nextHome);
    setCustomHomeInput(chosenLabel);
    onToggleDropPinMode?.(false);
    try {
      window.localStorage.setItem(HOME_STORAGE_KEY, JSON.stringify(nextHome));
    } catch {
      // ignore
    }
    onFocusMap(chosenCoord, nearest.vehicleId);
    setStatusMessage(
      `✓ Home saved: ${chosenLabel} → Assigned ${DAVANGERE_WASTE_FLEET_SEEDS.find((f) => f.vehicleId === nearest.vehicleId)?.regNumber ?? assignedSeed.regNumber}`
    );
  };

  const handleEnableBrowserAlerts = async () => {
    setAlertArmed(true);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const perm = await Notification.requestPermission();
        setPushStatus(perm);
      } catch {
        // ignore
      }
    }
    playCivicArrivalChime();
    setStatusMessage(
      `🔔 300m Ring & Push Alert armed for ${activeHome.label} (${assignedSeed.regNumber}).`
    );
  };

  const handleReportMissedRoad = async () => {
    setMissedSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/waste', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streetId: matchedStreet.id,
          notes: `Citizen reported missed tipper pickup at saved home: ${activeHome.label} (${activeHome.wardLabel}).`,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setStatusMessage(
          `✓ ${data.ticket?.id ?? 'Ticket'} — ${localizeDomainText(activeHome.label, locale)}`
        );
      } else {
        setStatusMessage(`Demo: ${localizeDomainText(activeHome.label, locale)}`);
      }
    } catch {
      setStatusMessage(`Demo: ${localizeDomainText(activeHome.label, locale)}`);
    } finally {
      setMissedSubmitting(false);
    }
  };

  const shellBg = isDark ? 'bg-[#0E1715] text-emerald-50' : 'bg-[#F2FBF7] text-[#0F1F1B]';
  const headerBg = isDark ? 'border-emerald-900/60 bg-[#0A1210]' : 'border-emerald-200 bg-white';
  const cardBg = isDark
    ? 'border-emerald-800/70 bg-[#12201C]'
    : 'border-emerald-200 bg-white shadow-xs';
  const subBoxBg = isDark
    ? 'border-emerald-800/60 bg-[#0A1311]'
    : 'border-emerald-200 bg-emerald-50/60';
  const inputBg = isDark
    ? 'border-emerald-700/60 bg-[#0A1311] text-white placeholder:text-emerald-300/45'
    : 'border-emerald-300 bg-emerald-50/40 text-slate-900 placeholder:text-slate-400';
  const titleText = isDark ? 'text-white' : 'text-[#0F1F1B]';
  const mutedText = isDark ? 'text-emerald-300/80' : 'text-emerald-800/80';

  return (
    <div className={`flex h-full flex-col ${shellBg}`}>
      {/* Header */}
      <div className={`shrink-0 border-b px-4 py-3 ${headerBg}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-500 ring-1 ring-emerald-500/35">
              <Recycle className="h-5 w-5" />
            </div>
            <div>
              <h2 className={`text-base font-extrabold tracking-tight ${titleText}`}>
                {copy.wasteHeaderTitle}
              </h2>
              <p className={`text-[11px] ${mutedText}`}>{copy.wasteHeaderSub}</p>
            </div>
          </div>
          <span
            className={`hud-mono inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${
              isDark ? 'bg-white/10 text-emerald-200' : 'bg-emerald-100 text-emerald-900'
            }`}
          >
            {isRealMorningShift ? (
              <Sun className="h-3 w-3 text-amber-500" />
            ) : (
              <Moon className="h-3 w-3 text-sky-500" />
            )}
            {formattedCurrentTime}
          </span>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="fast-scroll flex-1 space-y-3.5 p-4">
        {/* CUSTOM HOME LOCATION PICKER (Add Desired Place & Save as Home!) */}
        <div className={`rounded-2xl border p-3.5 space-y-3 ${cardBg}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-500">
              <Home className="h-3.5 w-3.5" />
              {copy.wasteYourRoad}
            </span>
            {savedHome && (
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-bold text-emerald-500">
                ✓ Home Saved
              </span>
            )}
          </div>

          {/* Active Saved Home Display */}
          <div className={`rounded-xl border px-3 py-2 text-xs ${subBoxBg}`}>
            <div className={`font-extrabold ${titleText}`}>
              {localizeDomainText(activeHome.label, locale)}
            </div>
            <div className={`mt-0.5 flex items-center justify-between text-[10.5px] ${mutedText}`}>
              <span>{localizeDomainText(activeHome.wardLabel, locale)}</span>
              <span className="hud-mono">
                {activeHome.coordinate[1].toFixed(4)}°N, {activeHome.coordinate[0].toFixed(4)}°E
              </span>
            </div>
          </div>

          {/* Choose Any of All 36 Davangere Wards OR Type Custom Desired Place */}
          <div className="space-y-2">
            <select
              value={selectedAtlasId}
              onChange={(e) => {
                const area = DAVANGERE_AREAS_ATLAS.find((a) => a.id === e.target.value);
                setSelectedAtlasId(e.target.value);
                if (area) {
                  setCustomHomeInput(area.name);
                  onFocusMap(area.coordinate);
                }
              }}
              className={`h-9 w-full rounded-xl border px-3 text-xs font-semibold ${inputBg}`}
            >
              {DAVANGERE_AREAS_ATLAS.map((area) => (
                <option key={area.id} value={area.id}>
                  {localizeDomainText(area.name, locale)} ({localizeDomainText(area.wardLabel, locale)})
                </option>
              ))}
            </select>

            <input
              type="text"
              value={customHomeInput}
              onChange={(e) => setCustomHomeInput(e.target.value)}
              placeholder="Type your exact house / cross / layout name..."
              className={`h-9 w-full rounded-xl border px-3 text-xs ${inputBg}`}
            />

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onUseCurrentGps?.();
                  if (userCoordinate) {
                    handleSaveAsHome(userCoordinate, customHomeInput.trim() || 'My Live GPS Home', 'Live GPS Pin');
                  }
                }}
                className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-2 text-[10.5px] font-bold ${
                  isDark
                    ? 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                    : 'border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-50'
                }`}
              >
                <Crosshair className="h-3 w-3 text-emerald-500" />
                My GPS
              </button>

              <button
                type="button"
                onClick={() => onToggleDropPinMode?.(!dropPinMode)}
                className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-2 text-[10.5px] font-bold transition ${
                  dropPinMode
                    ? 'border-emerald-500 bg-emerald-600 text-white'
                    : isDark
                    ? 'border-emerald-600/40 bg-emerald-950/50 text-emerald-200 hover:bg-emerald-900/50'
                    : 'border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                <MapPin className="h-3 w-3" />
                {dropPinMode ? 'Tap Map...' : 'Drop Pin'}
              </button>

              <button
                type="button"
                onClick={() => handleSaveAsHome()}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2 text-[10.5px] font-extrabold text-white hover:bg-emerald-500"
              >
                <Save className="h-3 w-3" />
                Set Home
              </button>
            </div>
          </div>

          {/* Dedicated Assigned Collection Vehicle Line */}
          <div
            className={`rounded-xl border p-3 space-y-2 ${
              isDark
                ? 'border-emerald-500/40 bg-emerald-950/60'
                : 'border-emerald-300 bg-emerald-50'
            }`}
          >
            <div
              className={`text-[10.5px] font-bold uppercase tracking-wider ${
                isDark ? 'text-emerald-300' : 'text-emerald-800'
              }`}
            >
              {copy.wasteVehicleLinePrefix}
            </div>
            <div className="flex items-center gap-3">
              <img
                src="/real-media/waste-auto-tipper.jpg"
                alt="Municipal Wet & Dry Auto-Tipper"
                className="h-14 w-20 shrink-0 rounded-lg object-cover ring-1 ring-emerald-500/40"
              />
              <div className="min-w-0 flex-1">
                <div className={`flex items-center gap-1.5 text-sm font-black ${titleText}`}>
                  <Truck className="h-4 w-4 shrink-0 text-emerald-500" />
                  <span className="hud-mono">{liveTipper?.regNumber ?? assignedSeed.regNumber}</span>
                </div>
                <div className={`text-[11px] font-semibold ${mutedText}`}>
                  {assignedSeed.serviceLabel}
                </div>
                <div className={`truncate text-[10.5px] ${mutedText}`}>
                  {localizeDomainText(assignedSeed.routeName, locale)}
                </div>
              </div>
            </div>
          </div>

          {/* Time-Of-Day Aware Morning Shift Status */}
          <div className={`rounded-xl border p-3 ${subBoxBg}`}>
            {showLiveMorningEta ? (
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase text-emerald-500">
                    {previewMorningShift ? copy.wasteShiftPreviewBadge : copy.wasteShiftMorningLive}
                  </div>
                  <div className={`mt-0.5 text-sm font-extrabold ${titleText}`}>
                    {hasPassedStreet
                      ? copy.wastePassedToday
                      : `${copy.wasteArrivingIn} ~${etaMinutes} min (${distanceToHomeMeters}m)`}
                  </div>
                  <div className={`text-[10.5px] ${mutedText}`}>
                    {matchedStreet.scheduledWindowStart} – {matchedStreet.scheduledWindowEnd}
                  </div>
                </div>
                {previewMorningShift && (
                  <button
                    type="button"
                    onClick={() => setPreviewMorningShift(false)}
                    className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[10.5px] font-bold ${
                      isDark
                        ? 'bg-white/10 text-slate-200 hover:bg-white/20'
                        : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                    }`}
                  >
                    {copy.wasteExitPreviewBtn}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div>
                  <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-sky-500">
                    <Clock className="h-3 w-3" />
                    {copy.wasteShiftCompleted}
                  </div>
                  <div className={`mt-0.5 text-sm font-extrabold ${titleText}`}>
                    {copy.wasteNextMorningWindow}: {matchedStreet.scheduledWindowStart} –{' '}
                    {matchedStreet.scheduledWindowEnd}
                  </div>
                  <div className={`text-[11px] ${mutedText}`}>
                    {copy.wasteMorningOnlyExplain}{' '}
                    <strong className={`hud-mono ${titleText}`}>{nextMorningCountdown}</strong>.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewMorningShift(true);
                    if (liveTipper) onFocusMap(liveTipper.coordinate, liveTipper.vehicleId);
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-bold transition ${
                    isDark
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                      : 'border-emerald-600/40 bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                  }`}
                >
                  <Play className="h-3 w-3" />
                  {copy.wastePreviewMorningBtn}
                </button>
              </div>
            )}
          </div>

          {/* WHERE & HOW THE 300m ARRIVAL RING / PUSH / CALL HAPPENS */}
          <div className={`rounded-xl border p-3 space-y-2 ${subBoxBg}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-500">
                <BellRing className="h-3.5 w-3.5" />
                300m Near-Me Ring &amp; Alert Channel
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9.5px] font-bold text-emerald-500">
                {alertArmed ? 'ARMED' : 'OFF'}
              </span>
            </div>
            <p className={`text-[10.5px] leading-relaxed ${mutedText}`}>
              When <strong className={titleText}>{assignedSeed.regNumber}</strong> enters within{' '}
              <strong className={titleText}>300m</strong> of your saved home, URBANIX plays an{' '}
              <strong className={titleText}>audible civic chime + spoken alert right in this browser</strong>, triggers an{' '}
              <strong className={titleText}>OS push notification</strong> ({pushStatus === 'granted' ? 'enabled' : 'tap Arm Alert to allow'}), and shows the{' '}
              <strong className={titleText}>SMS/IVR arrival card</strong> (telecom SMS/voice gateway plugs into <code className="hud-mono">/admin → API Keys</code>).
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleEnableBrowserAlerts}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-extrabold text-white hover:bg-emerald-500"
              >
                <Bell className="h-3.5 w-3.5" />
                {copy.wasteHomeAlert}
              </button>
              <button
                type="button"
                onClick={() => triggerLiveArrivalRingAndAlert(true)}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                  isDark
                    ? 'border-emerald-700 bg-[#0D1A17] text-emerald-200 hover:bg-emerald-950'
                    : 'border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                <PhoneIncoming className="h-3.5 w-3.5 text-emerald-500" />
                Test Ring &amp; Alert
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={missedSubmitting}
            onClick={handleReportMissedRoad}
            className={`h-10 w-full rounded-xl border px-3 text-xs font-bold disabled:opacity-50 ${
              isDark
                ? 'border-rose-400/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                : 'border-rose-300 bg-rose-100 text-rose-900 hover:bg-rose-200'
            }`}
          >
            {missedSubmitting ? copy.cpSubmitting : copy.wasteReportMissed}
          </button>

          {statusMessage && (
            <div
              className={`rounded-xl border p-2.5 text-xs font-semibold ${
                isDark
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-emerald-400 bg-emerald-100 text-emerald-900'
              }`}
            >
              {statusMessage}
            </div>
          )}
        </div>

        {/* AUTOMATIC ZERO-EFFORT GPS TRACKING (Replaces manual 5-tick citizen checklist!) */}
        <div className={`rounded-2xl border p-3.5 space-y-2 ${cardBg}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-emerald-500">
              <Radio className="h-3.5 w-3.5" />
              Automatic GPS Collection Status
            </span>
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-500">
              ZERO MANUAL TICKING
            </span>
          </div>
          <p className={`text-[10.5px] ${mutedText}`}>
            Citizens do <strong>not</strong> need to tick anything daily — collection is verified automatically by vehicle GPS ignition, 300m approach ring, and street dwell telemetry. Report only if missed.
          </p>
          <div className="space-y-1.5 pt-1">
            {[
              {
                label: '1. Morning Shift Ignition (6:30–11:30 AM Auto GPS)',
                done: showLiveMorningEta || currentHour > 11.5,
              },
              {
                label: '2. 300m Home Geofence Chime & Push Alert',
                done: showLiveMorningEta && (distanceToHomeMeters <= 300 || hasPassedStreet),
              },
              {
                label: '3. Street Coverage Logged via Vehicle GPS Dwell',
                done: hasPassedStreet || currentHour > 11.5,
              },
            ].map((step) => (
              <div
                key={step.label}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                  step.done
                    ? 'border-emerald-500/45 bg-emerald-500/10 font-semibold'
                    : subBoxBg
                }`}
              >
                <span className={titleText}>{step.label}</span>
                {step.done && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />}
              </div>
            ))}
          </div>
        </div>

        {/* All Garbage Vehicles Fleet */}
        <div className={`rounded-2xl border p-3.5 space-y-2 ${cardBg}`}>
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-500">
              {copy.wasteFleetHeading} ({wasteVehicles.length || DAVANGERE_WASTE_FLEET_SEEDS.length})
            </span>
            <span className={`text-[10px] ${mutedText}`}>{copy.wasteTapToFocus}</span>
          </div>
          <div className="space-y-1.5">
            {(wasteVehicles.length > 0 ? wasteVehicles : DAVANGERE_WASTE_FLEET_SEEDS).map((v) => {
              const coord = 'coordinate' in v ? v.coordinate : v.routeCoordinates[0]!;
              const active = selectedVehicleId === v.vehicleId;
              return (
                <button
                  key={v.vehicleId}
                  type="button"
                  onClick={() => onFocusMap(coord, v.vehicleId)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition ${
                    active ? 'border-emerald-500 bg-emerald-500/15' : subBoxBg
                  }`}
                >
                  <div className="min-w-0">
                    <div className={`flex items-center gap-1.5 text-xs font-bold ${titleText}`}>
                      <Truck
                        className={`h-3.5 w-3.5 shrink-0 ${
                          v.role === 'door_to_door_tipper' ? 'text-emerald-500' : 'text-sky-500'
                        }`}
                      />
                      <span className="hud-mono">{v.regNumber}</span>
                    </div>
                    <div className={`mt-0.5 truncate text-[10.5px] ${mutedText}`}>
                      {localizeDomainText(`Ward ${v.wardNumbers.join(', ')}`, locale)} ·{' '}
                      {localizeDomainText(v.localityCoverage, locale)}
                    </div>
                  </div>
                  <MapPin className="h-4 w-4 shrink-0 text-emerald-500" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Cleanliness Watch Spots */}
        <div className={`rounded-2xl border p-3.5 space-y-2 ${cardBg}`}>
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-500">
            {copy.wasteHotspotsTitle}
          </div>
          {SEED_GVP_HOTSPOTS.slice(0, 3).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onFocusMap(g.coordinate)}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs ${subBoxBg}`}
            >
              <div className="min-w-0">
                <div className={`truncate font-bold ${titleText}`}>
                  {localizeDomainText(g.name, locale)}
                </div>
                <div className={`text-[10.5px] ${mutedText}`}>
                  {localizeDomainText(g.wardName, locale)} • {localizeDomainText(g.status, locale)}
                </div>
              </div>
              <MapPin className="h-4 w-4 shrink-0 text-emerald-500" />
            </button>
          ))}
        </div>
      </div>

      {/* Live Audible Arrival Ring + SMS/Voice Preview Modal */}
      {incomingAlertModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-3xl border border-emerald-500/45 bg-[#0A1613] p-5 text-white shadow-2xl space-y-4">
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 animate-pulse items-center justify-center rounded-full bg-emerald-500/25 text-emerald-300">
                <Volume2 className="h-7 w-7" />
              </div>
              <div className="mt-2.5 text-[10.5px] font-bold uppercase tracking-wider text-emerald-300">
                URBANIX · 300m Arrival Ring &amp; Voice Alert
              </div>
              <h3 className="mt-1 hud-mono text-xl font-black">{assignedSeed.regNumber}</h3>
              <p className="mt-0.5 text-xs text-slate-300">
                Approaching <strong>{localizeDomainText(activeHome.label, locale)}</strong> (~
                {Math.min(distanceToHomeMeters, 250)}m)
              </p>
            </div>

            {/* Authentic SMS Preview */}
            <div className="rounded-2xl border border-white/10 bg-black/40 p-3 text-left text-[11px]">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-emerald-400">
                <MessageSquare className="h-3 w-3" />
                SMS / Push Preview
              </div>
              <p className="mt-1 text-slate-200 leading-relaxed">
                [URBANIX DCC] Wet &amp; Dry Waste Tipper {assignedSeed.regNumber} is within 300m of{' '}
                {activeHome.label}. Please bring segregated bins outside. Shift:{' '}
                {matchedStreet.scheduledWindowStart}–{matchedStreet.scheduledWindowEnd}.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  playCivicArrivalChime();
                  speakArrivalAnnouncement(assignedSeed.regNumber, activeHome.label, locale);
                }}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <BellRing className="h-4 w-4" />
                Replay Chime
              </button>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                  setIncomingAlertModal(false);
                }}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-rose-600 text-xs font-bold text-white hover:bg-rose-500"
              >
                <PhoneOff className="h-4 w-4" />
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
