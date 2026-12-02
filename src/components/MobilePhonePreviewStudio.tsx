'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import {
  BatteryCharging,
  BookOpenCheck,
  Bus,
  Camera,
  Check,
  Copy,
  ExternalLink,
  Home,
  Route,
  ShieldCheck,
  Signal,
  Siren,
  Smartphone,
  Trash2,
  Trophy,
  Wifi,
} from 'lucide-react';
import {
  UrbanixMobileApp,
  type MobileMoreSubTab,
  type MobilePlatformOS,
  type MobileTabCommand,
  type MobileTabId,
} from '@/components/UrbanixMobileApp';
import type { BusVehicleState, CivicReport, LngLat, Locale } from '@/domain/types';
import type { WasteVehicleState } from '@/domain/wasteTypes';
import { useTheme } from '@/i18n/ThemeContext';

interface MobilePhonePreviewStudioProps {
  locale: Locale;
  reports: CivicReport[];
  vehicles: BusVehicleState[];
  wasteVehicles: WasteVehicleState[];
  userLocation: { coordinate: LngLat; label: string };
  onRequestGps: () => void;
  onReportCreated: (report: CivicReport) => void;
  onReportUpdated: (report: CivicReport) => void;
}

interface QuickJumpItem {
  id: string;
  label: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  tab: MobileTabId;
  roadsTab?: 'roadtrace' | 'report' | 'leaderboard' | 'track';
  moreTab?: MobileMoreSubTab;
}

const QUICK_JUMPS: QuickJumpItem[] = [
  {
    id: 'home',
    label: 'Citizen Home',
    sub: '2D Radar & quick actions',
    icon: Home,
    tab: 'home',
  },
  {
    id: 'report',
    label: 'Geo-Tag Report',
    sub: 'Live camera + Auto GPS',
    icon: Camera,
    tab: 'roads',
    roadsTab: 'report',
  },
  {
    id: 'roads',
    label: 'Road Memory',
    sub: '8 corridors · 16 B/A photos',
    icon: Route,
    tab: 'roads',
    roadsTab: 'roadtrace',
  },
  {
    id: 'bus',
    label: 'Smart Bus (36W)',
    sub: 'Live stops, fares & 360°',
    icon: Bus,
    tab: 'bus',
  },
  {
    id: 'sos',
    label: '108 Emergency',
    sub: 'Zero-typing SOS & Voice',
    icon: Siren,
    tab: 'sos',
  },
  {
    id: 'waste',
    label: 'Waste Radar',
    sub: '300m chime & Home pin',
    icon: Trash2,
    tab: 'more',
    moreTab: 'waste',
  },
  {
    id: 'leaderboard',
    label: 'Contractors (9)',
    sub: 'Real company logos & DLP',
    icon: Trophy,
    tab: 'more',
    moreTab: 'leaderboard',
  },
  {
    id: 'records',
    label: 'Official Records',
    sub: '15 real govt & hospital seals',
    icon: BookOpenCheck,
    tab: 'more',
    moreTab: 'records',
  },
];

export function MobilePhonePreviewStudio({
  locale,
  reports,
  vehicles,
  wasteVehicles,
  userLocation,
  onRequestGps,
  onReportCreated,
  onReportUpdated,
}: MobilePhonePreviewStudioProps) {
  const { isDark } = useTheme();
  const [platform, setPlatform] = useState<MobilePlatformOS>('ios');
  const [tabCommand, setTabCommand] = useState<MobileTabCommand | null>(null);
  const [activeMobileTab, setActiveMobileTab] = useState<MobileTabId>('home');
  const [activeMoreTab, setActiveMoreTab] = useState<MobileMoreSubTab>('waste');
  const [copiedLink, setCopiedLink] = useState(false);

  const handleJump = useCallback((item: QuickJumpItem) => {
    setTabCommand({
      tab: item.tab,
      roadsTab: item.roadsTab,
      moreTab: item.moreTab,
      seq: Date.now(),
    });
  }, []);

  const handleCopyMobileUrl = async () => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/mobile`
        : 'http://localhost:3000/mobile';
    try {
      await navigator.clipboard?.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore clipboard refusal
    }
  };

  const pageBg = isDark
    ? 'bg-[#080d12] text-[#eef3f5]'
    : 'bg-[#edf2f5] text-[#1f3038]';
  const railBg = isDark
    ? 'border-white/10 bg-[#0e161d] text-[#eef3f5]'
    : 'border-[#1f3038]/12 bg-white text-[#1f3038]';
  const cardCls = isDark
    ? 'border-white/10 bg-[#121e27] text-[#eef3f5]'
    : 'border-[#1f3038]/12 bg-[#f7fafb] text-[#1f3038]';

  const heading =
    locale === 'kn'
      ? 'URBANIX ಮೊಬೈಲ್ ಆ್ಯಪ್ — Android & iOS ಲೈವ್ ಪ್ರಿವ್ಯೂ'
      : locale === 'hi'
      ? 'URBANIX मोबाइल ऐप — Android एवं iOS लाइव प्रीव्यू'
      : 'URBANIX Citizen Mobile App — Live Android & iOS Preview';

  return (
    <div
      className={`flex h-full w-full flex-col overflow-y-auto md:flex-row md:overflow-hidden ${pageBg}`}
    >
      {/* LEFT STUDIO CONTROL RAIL (Side-by-side from 768px+ so full phone fits cleanly!) */}
      <aside
        className={`fast-scroll w-full shrink-0 border-b p-4 md:h-full md:w-[320px] md:border-b-0 md:border-r lg:w-[370px] xl:w-[410px] ${railBg}`}
      >
        <div className="space-y-4">
          {/* Header */}
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0d7480]/15 px-2.5 py-0.5 text-[10.5px] font-extrabold tracking-wider text-[#0d7480] dark:bg-[#14b8a6]/15 dark:text-[#5eead4]">
              <Smartphone className="h-3.5 w-3.5" />
              <span>INTERACTIVE MOBILE APP · PWA READY</span>
            </div>
            <h1 className="text-lg font-extrabold leading-snug tracking-tight sm:text-xl">
              {heading}
            </h1>
            <p className="text-xs leading-relaxed opacity-75">
              Switch live between iOS and Android interfaces. Every tap inside the phone is 100%
              functional and synced in real time with the Davangere Control Centre.
            </p>
          </div>

          {/* LIVE ANDROID / iOS DEVICE SWITCHER */}
          <div className={`rounded-2xl border p-3 space-y-2.5 ${cardCls}`}>
            <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider opacity-75">
              <span>Select Phone Interface</span>
              <span className="hud-mono text-[#0d7480] dark:text-[#5eead4]">
                {platform === 'ios' ? '390 × 844 · iOS 18' : '412 × 915 · Android 15'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={platform === 'ios'}
                onClick={() => setPlatform('ios')}
                className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition ${
                  platform === 'ios'
                    ? 'border-[#0d7480] bg-[#0d7480] text-white shadow-sm dark:border-[#14b8a6] dark:bg-[#14b8a6] dark:text-[#061314]'
                    : isDark
                    ? 'border-white/10 bg-white/[0.04] hover:bg-white/10'
                    : 'border-[#1f3038]/12 bg-white hover:bg-[#eef4f6]'
                }`}
              >
                <span className="text-xs font-extrabold">iOS (iPhone)</span>
                <span className="text-[10px] opacity-80">Dynamic Island · Glass Bar</span>
              </button>
              <button
                type="button"
                aria-pressed={platform === 'android'}
                onClick={() => setPlatform('android')}
                className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition ${
                  platform === 'android'
                    ? 'border-[#0d7480] bg-[#0d7480] text-white shadow-sm dark:border-[#14b8a6] dark:bg-[#14b8a6] dark:text-[#061314]'
                    : isDark
                    ? 'border-white/10 bg-white/[0.04] hover:bg-white/10'
                    : 'border-[#1f3038]/12 bg-white hover:bg-[#eef4f6]'
                }`}
              >
                <span className="text-xs font-extrabold">Android (Pixel)</span>
                <span className="text-[10px] opacity-80">Material You · Quick FAB</span>
              </button>
            </div>
          </div>

          {/* 1-TAP FEATURE SHOWCASE JUMPS */}
          <div className="space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider opacity-70">
              Jump Live Phone Screen To
            </div>
            <div className="grid grid-cols-2 gap-2">
              {QUICK_JUMPS.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.tab === activeMobileTab &&
                  (item.tab !== 'more' || item.moreTab === activeMoreTab);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleJump(item)}
                    className={`flex items-start gap-2 rounded-xl border p-2.5 text-left transition hover:border-[#0d7480] ${
                      isActive
                        ? 'border-[#0d7480] bg-[#0d7480]/12 dark:border-[#14b8a6] dark:bg-[#14b8a6]/15'
                        : cardCls
                    }`}
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0d7480]/15 text-[#0d7480] dark:bg-[#14b8a6]/15 dark:text-[#5eead4]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[11.5px] font-extrabold">{item.label}</div>
                      <div className="truncate text-[9.5px] opacity-70">{item.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* OPEN STANDALONE /mobile APP ON REAL DEVICE */}
          <div className={`rounded-2xl border p-3.5 space-y-2.5 ${cardCls}`}>
            <div className="flex items-center gap-1.5 text-xs font-extrabold">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <span>Installable on Real Android &amp; iOS Phones</span>
            </div>
            <p className="text-[11px] leading-relaxed opacity-80">
              Open <span className="hud-mono font-bold">/mobile</span> directly on your phone and
              tap <strong>Add to Home Screen</strong> to launch URBANIX full-screen as a standalone
              app.
            </p>
            <div className="flex gap-2">
              <Link
                href="/mobile"
                target="_blank"
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0d7480] px-3 text-xs font-bold text-white hover:opacity-90 dark:bg-[#14b8a6] dark:text-[#061314]"
              >
                <span>Open /mobile Fullscreen</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={handleCopyMobileUrl}
                className={`inline-flex h-9 items-center justify-center gap-1 rounded-xl border px-3 text-xs font-bold hover:border-[#0d7480] ${railBg}`}
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Link</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* RIGHT CENTER STAGE: REALISTIC LIVE INTERACTIVE PHONE HARDWARE MOCKUP */}
      <section
        aria-label="Live interactive mobile phone simulator"
        className={`relative flex min-h-[760px] flex-1 items-center justify-center overflow-auto p-3 sm:p-4 md:min-h-0 ${
          isDark
            ? 'bg-[radial-gradient(circle_at_50%_35%,rgba(20,184,166,0.14),rgba(8,13,18,0.98)_65%)]'
            : 'bg-[radial-gradient(circle_at_50%_35%,rgba(13,116,128,0.12),rgba(237,242,245,1)_68%)]'
        }`}
      >
        {/* Physical Smartphone Bezel Container (fits cleanly without clipping on 1000px+, 1366x768, 1440x900) */}
        <div
          data-device-frame={platform}
          className={`relative flex w-[388px] max-w-full flex-col transition-all duration-300 ${
            platform === 'ios'
              ? 'h-[min(780px,calc(100vh-84px))] rounded-[50px] border-[3px] border-slate-500/55 bg-[#12161c] p-[10px] shadow-[0_28px_70px_-15px_rgba(0,0,0,0.65)]'
              : 'h-[min(780px,calc(100vh-84px))] rounded-[40px] border-[3px] border-zinc-600/60 bg-[#14171a] p-[10px] shadow-[0_28px_70px_-15px_rgba(0,0,0,0.65)]'
          }`}
        >
          {/* Decorative Side Hardware Buttons */}
          <div className="pointer-events-none absolute -left-[5px] top-28 h-10 w-[3px] rounded-l bg-slate-500/70" />
          <div className="pointer-events-none absolute -left-[5px] top-42 h-14 w-[3px] rounded-l bg-slate-500/70" />
          <div className="pointer-events-none absolute -right-[5px] top-36 h-16 w-[3px] rounded-r bg-slate-500/70" />

          {/* Inner Glass Screen */}
          <div
            className={`relative flex h-full w-full flex-col overflow-hidden ${
              platform === 'ios' ? 'rounded-[40px]' : 'rounded-[32px]'
            } ${isDark ? 'bg-[#0b1116]' : 'bg-[#f4f7f8]'}`}
          >
            {/* Native OS Status Bar (iOS Dynamic Island vs Android Punch-Hole) */}
            <div
              className={`relative flex h-9 shrink-0 items-center justify-between px-6 text-[11px] font-bold select-none ${
                isDark ? 'bg-[#0e171e] text-white' : 'bg-white text-[#1f3038]'
              }`}
            >
              <span className="hud-mono tracking-tight">9:41</span>

              {platform === 'ios' ? (
                /* iPhone Dynamic Island */
                <div
                  aria-hidden="true"
                  className="flex h-[22px] w-[96px] items-center justify-end rounded-full bg-black px-2.5 shadow-inner"
                >
                  <span className="h-2.5 w-2.5 rounded-full bg-[#131d29] ring-1 ring-slate-700/70" />
                </div>
              ) : (
                /* Android Center Punch-Hole Camera */
                <div
                  aria-hidden="true"
                  className="h-3.5 w-3.5 rounded-full bg-black ring-2 ring-slate-700/50"
                />
              )}

              <div className="flex items-center gap-1.5">
                <Signal className="h-3 w-3" />
                <Wifi className="h-3 w-3" />
                <BatteryCharging className="h-3.5 w-3.5 text-emerald-500" />
              </div>
            </div>

            {/* LIVE INTERACTIVE URBANIX MOBILE APP */}
            <div className="min-h-0 flex-1 overflow-hidden">
              <UrbanixMobileApp
                platform={platform}
                embeddedInFrame
                tabCommand={tabCommand}
                reportsExternal={reports}
                onReportCreatedExternal={onReportCreated}
                onReportUpdatedExternal={onReportUpdated}
                vehiclesExternal={vehicles}
                wasteVehiclesExternal={wasteVehicles}
                userLocationExternal={userLocation}
                onRequestGpsExternal={onRequestGps}
                onActiveTabChange={(tab, mTab) => {
                  setActiveMobileTab(tab);
                  setActiveMoreTab(mTab);
                }}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
