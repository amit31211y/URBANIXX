'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Baby,
  Bell,
  Brain,
  Building2,
  Flame,
  HeartPulse,
  MapPin,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  Search,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Wind,
  XCircle,
  Zap,
} from 'lucide-react';
import { DAVANGERE_LANDMARKS, DEMO_AMBULANCE_FLEET, type DemoAmbulanceUnit } from '@/data/davangereGeo';
import { getRealAmbulancePhotoForUnit } from '@/data/realFleetMedia';
import { haversineMeters } from '@/domain/busProvider';
import {
  evaluateEmergencyVoiceInput,
  type VoiceGuardResult,
} from '@/domain/emergencyVoiceGuard';
import type { LngLat, Locale } from '@/domain/types';
import { useTheme } from '@/i18n/ThemeContext';
import { getUrbanixCopy, localizeDomainText } from '@/i18n/urbanixUiCopy';

interface Emergency108AppProps {
  locale: Locale;
  userCoordinate: LngLat;
  greenWaveActive: boolean;
  onToggleGreenWave: () => void;
  onFocusMap: (coord?: LngLat, ambulanceId?: string) => void;
  onTriggerNearbyToast: (ambulanceId: string) => void;
}

type EmergencyPresetId = 'sos_nearest' | 'cardiac' | 'trauma' | 'breathing' | 'maternity' | 'neuro' | 'poison_burn';

function sanitizeTelHref(raw: string): string {
  return `tel:${raw.replace(/[^\d+]/g, '')}`;
}

function rankAmbulancesForEmergency(
  fleet: DemoAmbulanceUnit[],
  userCoord: LngLat,
  preset: EmergencyPresetId | null,
  query: string
): DemoAmbulanceUnit {
  const q = query.trim().toLowerCase();
  const needsCardiac =
    preset === 'cardiac' ||
    preset === 'neuro' ||
    /(chest|heart|cardiac|bp|stroke|unconscious|ಎದೆ|ಹೃದಯ|सीने|हृदय|दिल)/.test(q);
  const needsBreathing =
    preset === 'breathing' || /(breath|oxygen|asthma|icu|ventilator|chok|ಉಸಿರಾಟ|ಆಕ್ಸಿಜನ್|सांस|ऑक्सीजन)/.test(q);
  const needsTrauma =
    preset === 'trauma' ||
    preset === 'poison_burn' ||
    /(accident|bleed|fracture|trauma|burn|crash|fall|snake|ಅಪಘಾತ|ರಕ್ತ|दुर्घटना|खून)/.test(q);
  const needsMaternity =
    preset === 'maternity' || /(pregnan|matern|deliver|labor|ಗರ್ಭಿಣಿ|ಹೆರಿಗೆ|गर्भावस्था|प्रसव)/.test(q);

  const ranked = [...fleet].sort((a, b) => {
    const score = (u: DemoAmbulanceUnit) => {
      const distKm = haversineMeters(userCoord, u.coordinate) / 1000;
      let s = Math.max(0, 20 - distKm * 3);
      if (u.demoStatus === 'empty') s += preset === 'sos_nearest' ? 90 : 30;
      const eq = `${u.serviceClass} ${u.equipment.join(' ')}`.toLowerCase();
      if (needsCardiac) {
        if (eq.includes('cardiac') || eq.includes('defib')) s += 70;
        else if (eq.includes('ecg')) s += 35;
      }
      if (needsBreathing && (eq.includes('ventilator') || eq.includes('oxygen') || eq.includes('icu'))) {
        s += 70;
      }
      if (needsTrauma && (eq.includes('trauma') || eq.includes('spine') || eq.includes('als'))) {
        s += 70;
      }
      if (needsMaternity && (eq.includes('oxygen') || eq.includes('als') || eq.includes('paramedic'))) {
        s += 55;
      }
      return s;
    };
    return score(b) - score(a);
  });
  return ranked[0] ?? fleet[0]!;
}

/**
 * Theme #3 — Clinical Pearl-Slate (Light) & Emergency Obsidian-Navy (Dark).
 * Zero-typing 1-Tap Visual Emergency Triage, Voice SOS, Direct Private Crew Contact Numbers & Green-Wave!
 */
export const Emergency108App = React.memo(function Emergency108App({
  locale,
  userCoordinate,
  greenWaveActive,
  onToggleGreenWave,
  onFocusMap,
  onTriggerNearbyToast,
}: Emergency108AppProps) {
  const copy = getUrbanixCopy(locale);
  const { isDark } = useTheme();
  const [selectedAmbId, setSelectedAmbId] = useState(DEMO_AMBULANCE_FLEET[1]?.id ?? 'amb-108-2');
  const [photoClickOffset, setPhotoClickOffset] = useState(0);
  const [activePreset, setActivePreset] = useState<EmergencyPresetId | null>(null);
  const [symptomQuery, setSymptomQuery] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [voiceAttemptsMs, setVoiceAttemptsMs] = useState<number[]>([]);
  const [voiceGuardResult, setVoiceGuardResult] = useState<{
    transcript: string;
    guard: VoiceGuardResult;
  } | null>(null);

  const hospitals = useMemo(
    () => DAVANGERE_LANDMARKS.filter((l) => l.category === 'health'),
    []
  );

  const selectedAmb = useMemo(
    () => DEMO_AMBULANCE_FLEET.find((a) => a.id === selectedAmbId) ?? DEMO_AMBULANCE_FLEET[0]!,
    [selectedAmbId]
  );

  const ambPhoto = useMemo(
    () => getRealAmbulancePhotoForUnit(`${selectedAmb.id}-${photoClickOffset}`),
    [photoClickOffset, selectedAmb.id]
  );

  const matchedAmbulance = useMemo(() => {
    if (!activePreset && !symptomQuery.trim()) return null;
    return rankAmbulancesForEmergency(
      DEMO_AMBULANCE_FLEET,
      userCoordinate,
      activePreset,
      symptomQuery
    );
  }, [activePreset, symptomQuery, userCoordinate]);

  const handleSelectSituation = (preset: EmergencyPresetId) => {
    setActivePreset(preset);
    const best = rankAmbulancesForEmergency(DEMO_AMBULANCE_FLEET, userCoordinate, preset, '');
    setSelectedAmbId(best.id);
    onFocusMap(best.coordinate, best.id);
    if (preset === 'sos_nearest' && !greenWaveActive) {
      onToggleGreenWave();
    }
  };

  const processSpokenEmergency = (spoken: string, confidence?: number) => {
    const now = Date.now();
    const guard = evaluateEmergencyVoiceInput({
      transcript: spoken,
      confidence,
      coordinate: userCoordinate,
      recentAttemptTimestampsMs: voiceAttemptsMs,
      nowMs: now,
    });
    setVoiceAttemptsMs((prev) => [...prev.filter((ts) => now - ts < 60_000), now]);
    setVoiceGuardResult({ transcript: spoken, guard });
    setVoiceNote(null);
  };

  const handleConfirmVerifiedVoiceEmergency = () => {
    if (!voiceGuardResult) return;
    const { transcript, guard } = voiceGuardResult;
    const preset: EmergencyPresetId =
      guard.detectedClass && guard.detectedClass !== 'general_urgent'
        ? guard.detectedClass
        : 'sos_nearest';
    setSymptomQuery(transcript);
    setActivePreset(preset);
    const best = rankAmbulancesForEmergency(DEMO_AMBULANCE_FLEET, userCoordinate, preset, transcript);
    setSelectedAmbId(best.id);
    onFocusMap(best.coordinate, best.id);
    setVoiceGuardResult(null);
    setVoiceNote(`✓ Verified emergency confirmed: ${transcript} → ${best.regNumber}`);
  };

  const handleVoiceSos = () => {
    setVoiceNote(null);
    if (typeof window === 'undefined') return;
    interface BrowserSpeechEvent {
      results?: ArrayLike<ArrayLike<{ transcript?: string; confidence?: number }>>;
    }
    interface BrowserSpeechRecognition {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: BrowserSpeechEvent) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setVoiceNote(
        locale === 'kn'
          ? 'ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಲಭ್ಯವಿಲ್ಲ — ಮೇಲಿನ 1-ಟ್ಯಾಪ್ ತುರ್ತು ಬಟನ್ ಒತ್ತಿರಿ.'
          : locale === 'hi'
          ? 'वॉइस सपोर्ट उपलब्ध नहीं — कृपया ऊपर का 1-टैप बटन दबाएं।'
          : 'Browser voice recognition unavailable — tap any 1-tap situation button above.'
      );
      return;
    }
    try {
      const rec = new SR();
      rec.lang = locale === 'kn' ? 'kn-IN' : locale === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setListening(true);
      rec.onresult = (ev) => {
        const spoken = ev.results?.[0]?.[0]?.transcript ?? '';
        const conf = ev.results?.[0]?.[0]?.confidence;
        processSpokenEmergency(spoken, conf);
        setListening(false);
      };
      rec.onerror = () => {
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const situations: Array<{ id: EmergencyPresetId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'cardiac', label: copy.ambSitCardiac, icon: HeartPulse },
    { id: 'trauma', label: copy.ambSitTrauma, icon: ShieldAlert },
    { id: 'breathing', label: copy.ambSitBreathing, icon: Wind },
    { id: 'maternity', label: copy.ambSitMaternity, icon: Baby },
    { id: 'neuro', label: copy.ambSitNeuro, icon: Brain },
    { id: 'poison_burn', label: copy.ambSitPoisonBurn, icon: Flame },
  ];

  const shellBg = isDark ? 'bg-[#0C111B] text-slate-100' : 'bg-[#F8FAFC] text-[#0F172A]';
  const headerBg = isDark ? 'border-white/10 bg-[#111827]' : 'border-slate-200 bg-white';
  const cardBg = isDark ? 'border-white/10 bg-[#141C2B]' : 'border-slate-200 bg-white';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const titleText = isDark ? 'text-white' : 'text-slate-900';

  return (
    <div className={`flex h-full flex-col ${shellBg}`}>
      {/* Header */}
      <div className={`shrink-0 border-b px-4 py-3 ${headerBg}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-[#E11D48] ring-1 ring-rose-500/30">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h2 className={`text-base font-extrabold tracking-tight ${titleText}`}>
                {copy.ambHeaderTitle}
              </h2>
              <p className={`text-[11px] ${mutedText}`}>{copy.ambHeaderSub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleGreenWave}
            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold transition ${
              greenWaveActive
                ? 'bg-emerald-600 text-white'
                : isDark
                ? 'bg-white/10 text-white hover:bg-white/20'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>{greenWaveActive ? copy.ambGreenWaveOn : copy.ambGreenWaveOff}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Workspace */}
      <div className="fast-scroll flex-1 space-y-3.5 p-4">
        {/* MANDATORY SAFETY DEMO BANNER */}
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-extrabold text-amber-800 dark:text-amber-200"
        >
          <span>Demo only. Call 108 directly in an emergency.</span>
          <a
            href="tel:108"
            className="shrink-0 rounded-lg bg-[#be123c] px-2.5 py-1 text-[11px] font-black text-white"
          >
            Dial 108
          </a>
        </div>

        {/* 1-TAP PANIC SOS CARD (ZERO TYPING NEEDED!) */}
        <div className="rounded-2xl border border-rose-500/45 bg-gradient-to-br from-[#BE123C] to-[#881337] p-3.5 text-white shadow-md space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-rose-200" />
            <div>
              <div className="text-xs font-extrabold">{copy.ambSosBannerTitle}</div>
              <p className="mt-0.5 text-[11px] text-rose-100/90">{copy.ambSosBannerSub}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleSelectSituation('sos_nearest')}
              className="inline-flex min-h-10 min-w-[200px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-center text-xs font-black text-[#9F1239] shadow hover:bg-rose-50"
            >
              <Siren className="h-4 w-4 shrink-0" />
              <span>{copy.ambSosBtn}</span>
            </button>
            <button
              type="button"
              onClick={handleVoiceSos}
              className={`inline-flex min-h-10 min-w-[190px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/30 px-3 py-2 text-center text-xs font-bold text-white transition ${
                listening ? 'animate-pulse bg-emerald-600' : 'bg-black/25 hover:bg-black/35'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4 shrink-0" /> : <Mic className="h-4 w-4 shrink-0" />}
              <span>{listening ? copy.ambVoiceListening : copy.ambVoiceBtn}</span>
            </button>
          </div>
          {voiceNote && (
            <div className="rounded-lg bg-black/25 px-2.5 py-1.5 text-[11px] text-rose-100">
              {voiceNote}
            </div>
          )}

          {/* 4-Layer Voice Anti-Prank Verification Gate (NEVER auto-dispatches blindly!) */}
          {voiceGuardResult && (
            <div className="rounded-xl border border-white/25 bg-black/45 p-3 text-xs space-y-2">
              <div className="flex items-start justify-between gap-2 font-extrabold">
                <span className="flex items-center gap-1.5">
                  {voiceGuardResult.guard.verdict === 'valid_pending_confirm' ? (
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-amber-300" />
                  )}
                  <span>{voiceGuardResult.guard.headline}</span>
                </span>
              </div>
              <p className="text-[11px] text-rose-100/90 leading-snug">
                {voiceGuardResult.guard.explanation}
              </p>
              {voiceGuardResult.guard.verdict === 'valid_pending_confirm' ? (
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handleConfirmVerifiedVoiceEmergency}
                    className="h-8 rounded-lg bg-emerald-500 px-2.5 text-[11px] font-black text-slate-950 hover:bg-emerald-400"
                  >
                    Confirm Real Emergency
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoiceGuardResult(null)}
                    className="h-8 rounded-lg border border-white/30 bg-white/10 px-2.5 text-[11px] font-bold text-white hover:bg-white/20"
                  >
                    Cancel / Mistake
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setVoiceGuardResult(null)}
                  className="h-7 rounded-lg border border-white/25 bg-white/10 px-2.5 text-[10.5px] font-bold text-white hover:bg-white/20"
                >
                  Dismiss Notice
                </button>
              )}
              <div className="text-[9.5px] text-rose-200/80 leading-snug">
                {voiceGuardResult.guard.legalWarning}
              </div>
            </div>
          )}

          {/* Compact Anti-Prank Safeguard Bar */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg bg-black/20 px-2.5 py-1.5 text-[10px] text-rose-100/90">
            <span className="flex items-center gap-1 font-semibold">
              <ShieldCheck className="h-3 w-3 text-emerald-300" />
              4-Layer Anti-Prank Guard Active (Medical Intent + Confirm + Rate-Limit + 108 Callback)
            </span>
            <button
              type="button"
              onClick={() => processSpokenEmergency('haha prank testing order pizza')}
              className="rounded bg-white/15 px-1.5 py-0.5 text-[9.5px] font-bold text-white hover:bg-white/25"
            >
              Test Prank Block
            </button>
          </div>
        </div>

        {/* 6 BIG 1-TAP VISUAL EMERGENCY SITUATION TILES (NO TYPING!) */}
        <div className={`rounded-2xl border p-3.5 space-y-2.5 ${cardBg}`}>
          <div>
            <div className={`text-xs font-extrabold ${titleText}`}>{copy.ambQuickTriageTitle}</div>
            <div className={`text-[10.5px] ${mutedText}`}>{copy.ambQuickTriageSub}</div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {situations.map((sit) => {
              const Icon = sit.icon;
              const active = activePreset === sit.id;
              return (
                <button
                  key={sit.id}
                  type="button"
                  onClick={() => handleSelectSituation(sit.id)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                    active
                      ? 'border-[#BE123C] bg-[#BE123C] text-white shadow-sm'
                      : isDark
                      ? 'border-white/10 bg-white/[0.04] text-slate-100 hover:border-rose-400/50'
                      : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-rose-400 hover:bg-rose-50/50'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-[#E11D48]'}`} />
                  <span className="leading-tight">{sit.label}</span>
                </button>
              );
            })}
          </div>

          {/* Optional small fallback text input */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={symptomQuery}
              onChange={(e) => {
                setSymptomQuery(e.target.value);
                setActivePreset(null);
              }}
              placeholder={copy.ambSearchPlaceholder}
              className={`h-9 w-full rounded-xl border pl-9 pr-3 text-xs focus:border-[#BE123C] focus-visible:outline-2 focus-visible:outline-[#0d7480] ${
                isDark
                  ? 'border-white/10 bg-[#0B1019] text-white placeholder:text-slate-500'
                  : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
              }`}
            />
          </div>
        </div>

        {/* INSTANT MATCHED EQUIPPED AMBULANCE + DIRECT CREW NUMBER */}
        {matchedAmbulance && (
          <div
            className={`rounded-2xl border p-3.5 text-xs space-y-2.5 ${
              isDark
                ? 'border-emerald-500/45 bg-emerald-950/45 text-emerald-100'
                : 'border-emerald-300 bg-emerald-50 text-emerald-950'
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-extrabold">
              <span>
                {copy.ambNearestMatch}: <span className="hud-mono">{matchedAmbulance.regNumber}</span>
              </span>
              <span className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                {matchedAmbulance.demoStatus === 'empty'
                  ? copy.ambStatusEmpty
                  : copy.ambStatusEngaged}
              </span>
            </div>
            <div className="text-[11px] opacity-90">
              {localizeDomainText(matchedAmbulance.driverLabel, locale)} •{' '}
              {matchedAmbulance.equipment.map((e) => localizeDomainText(e, locale)).join(' • ')}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={sanitizeTelHref(matchedAmbulance.directDemoNumber)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-extrabold text-white hover:bg-emerald-500"
              >
                <Phone className="h-3.5 w-3.5" />
                <span className="truncate">{matchedAmbulance.directDemoNumber}</span>
              </a>
              <a
                href="tel:108"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#BE123C] px-3 text-xs font-extrabold text-white hover:bg-rose-700"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>{copy.ambCall108}</span>
              </a>
            </div>
          </div>
        )}

        {/* SELECTED AMBULANCE DIRECT CONTACT CARD + EQUIPMENT */}
        <div className={`overflow-hidden rounded-2xl border shadow-xs ${cardBg}`}>
          <div className="relative h-36 w-full bg-slate-900">
            <img src={ambPhoto.url} alt={ambPhoto.caption} className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-black/25" />
            <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[#BE123C] px-2.5 py-0.5 text-[10px] font-bold text-white">
              <Siren className="h-3 w-3" />
              {selectedAmb.regNumber} • DEMO
            </span>
            <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between text-white">
              <div>
                <div className="text-xs font-bold">
                  {selectedAmb.unitCode} • {selectedAmb.serviceClass}
                </div>
                <div className="text-[10.5px] text-slate-300">
                  {localizeDomainText(selectedAmb.baseHospital, locale)}
                </div>
              </div>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                  selectedAmb.demoStatus === 'empty' ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500 text-white'
                }`}
              >
                {selectedAmb.demoStatus === 'empty' ? copy.ambStatusEmpty : copy.ambStatusEngaged}
              </span>
            </div>
          </div>

          <div className="p-3.5 space-y-3">
            {/* VERIFIED 24x7 HOSPITAL EMERGENCY DESK NUMBER */}
            <div
              className={`rounded-xl border p-2.5 ${
                isDark
                  ? 'border-emerald-500/35 bg-emerald-950/30'
                  : 'border-emerald-200 bg-emerald-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                <span>{copy.ambDirectCrewLabel}</span>
                <span className="rounded bg-emerald-600/15 px-1.5 py-0.5 text-[9px] font-bold">
                  VERIFIED DESK
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className={`hud-mono text-sm font-black ${titleText}`}>
                    {selectedAmb.directDemoNumber}
                  </div>
                  <div className={`truncate text-[10.5px] ${mutedText}`}>
                    {localizeDomainText(selectedAmb.driverLabel, locale)}
                  </div>
                </div>
                <a
                  href={sanitizeTelHref(selectedAmb.directDemoNumber)}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-extrabold text-white hover:bg-emerald-500"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>{copy.ambCallCrewDirect}</span>
                </a>
              </div>
            </div>

            {/* Equipment Badges */}
            <div>
              <div className={`text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                {copy.ambOnboardEquipment}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {selectedAmb.equipment.map((eq) => (
                  <span
                    key={eq}
                    className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${
                      isDark ? 'bg-white/10 text-slate-200' : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    ✓ {localizeDomainText(eq, locale)}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onTriggerNearbyToast(selectedAmb.id)}
                className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold ${
                  isDark
                    ? 'bg-white/10 text-white hover:bg-white/20'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                <Bell className="h-3.5 w-3.5" />
                <span>{copy.ambTestAlert}</span>
              </button>
              <a
                href="tel:108"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#BE123C] px-3.5 text-xs font-bold text-white hover:bg-rose-800"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>{copy.ambCall108}</span>
              </a>
            </div>
          </div>
        </div>

        {/* ALL 8 UNITS WITH DIRECT NUMBERS */}
        <div className="space-y-2">
          <div className={`text-[10.5px] font-bold uppercase tracking-wider ${mutedText}`}>
            {copy.ambFleetTitle}
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {DEMO_AMBULANCE_FLEET.map((u) => {
              const active = u.id === selectedAmb.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setSelectedAmbId(u.id);
                    setPhotoClickOffset((c) => c + 1);
                    onFocusMap(u.coordinate, u.id);
                  }}
                  className={`rounded-xl border p-2.5 text-left text-[11px] transition ${
                    active
                      ? 'border-[#BE123C] bg-rose-500/15'
                      : isDark
                      ? 'border-white/10 bg-[#141C2B] hover:border-white/25'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className={`hud-mono ${titleText}`}>{u.regNumber}</span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        u.demoStatus === 'engaged' ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                    />
                  </div>
                  <div className="hud-mono mt-0.5 text-[10.5px] font-bold text-emerald-500">
                    {u.directDemoNumber}
                  </div>
                  <div className={`truncate text-[10px] ${mutedText}`}>{u.serviceClass}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Verified Davangere Hospitals */}
        <div className="space-y-2">
          <div className={`text-[10.5px] font-bold uppercase tracking-wider ${mutedText}`}>
            {copy.ambHospitalsTitle}
          </div>
          {hospitals.map((h) => {
            const deskPhone =
              h.id === 'fly-chigateri'
                ? '08192-259050'
                : h.id === 'fly-bapuji'
                ? '08192-253850'
                : h.id === 'fly-ssims'
                ? '08192-266000'
                : '108';
            return (
              <div
                key={h.id}
                className={`flex items-center gap-3 rounded-xl border p-2.5 ${cardBg}`}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1">
                  {h.emblem?.url ? (
                    <img
                      src={h.emblem.url}
                      alt={h.emblem.label}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <Building2 className="h-5 w-5 text-[#BE123C]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className={`truncate text-xs font-bold ${titleText}`}>
                    {localizeDomainText(h.name, locale)}
                  </div>
                  <div className={`truncate text-[10.5px] ${mutedText}`}>
                    {localizeDomainText(h.address, locale)}
                  </div>
                  <a
                    href={sanitizeTelHref(deskPhone)}
                    className="hud-mono mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:underline dark:text-emerald-400"
                  >
                    <Phone className="h-3 w-3" />
                    {deskPhone}
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => onFocusMap(h.coordinate)}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    isDark
                      ? 'bg-white/10 text-slate-200 hover:bg-white/20'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                  title={copy.ambFocusOnMap}
                >
                  <MapPin className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
