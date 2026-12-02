'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  BadgeCheck,
  BookOpenCheck,
  Bus,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Crosshair,
  ExternalLink,
  Home,
  LayoutGrid,
  Map as MapIcon,
  MapPin,
  Moon,
  Phone,
  RefreshCw,
  Route,
  Search,
  ShieldCheck,
  Siren,
  Sun,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { CityPulseIssueRadarMap } from '@/components/CityPulseIssueRadarMap';
import { CityPulseRoadsApp } from '@/components/CityPulseRoadsApp';
import { Emergency108App } from '@/components/Emergency108App';
import {
  GeoSatelliteStreetModal,
  type GeoInspectionTarget,
} from '@/components/GeoSatelliteStreetModal';
import type {
  HomeToVehicleConnector,
  PortalMapMarker,
  PortalMapRouteLine,
} from '@/components/PortalSatelliteMap';
import { SmartBusApp } from '@/components/SmartBusApp';
import { UrbanixLogo } from '@/components/UrbanixLogo';
import { WasteTipperApp } from '@/components/WasteTipperApp';
import {
  BUS_ROUTES,
  BUS_STOP_PASSPORTS,
  DAVANGERE_CENTER,
  DAVANGERE_LANDMARKS,
  DEMO_AMBULANCE_FLEET,
  DEMO_VEHICLE_SEEDS,
  EMERGENCY_GREENWAVE_ROUTE,
} from '@/data/davangereGeo';
import { OFFICIAL_DAVANGERE_RECORDS, type OfficialRecordCategory } from '@/data/davangereOfficialRecords';
import { DAVANGERE_WASTE_FLEET_SEEDS, DAVANGERE_WASTE_STREETS } from '@/data/davangereWasteData';
import { DemoBusSimulationProvider, haversineMeters } from '@/domain/busProvider';
import {
  buildRtiPaperworkRequestText,
  PUBLIC_DAVANGERE_CONTRACTORS,
  type PublicDavangereContractor,
} from '@/domain/davangereContractorsRegistry';
import { DEMO_ROAD_SECTIONS } from '@/domain/roadtraceEngine';
import { DemoWasteSimulationProvider } from '@/domain/wasteProvider';
import type { BusVehicleState, CivicReport, LngLat, Locale } from '@/domain/types';
import type { WasteVehicleState } from '@/domain/wasteTypes';
import { useLocale } from '@/i18n/LocaleContext';
import { useTheme } from '@/i18n/ThemeContext';
import { localizeDomainText } from '@/i18n/urbanixUiCopy';

const PortalSatelliteMap = dynamic(
  () => import('@/components/PortalSatelliteMap').then((m) => m.PortalSatelliteMap),
  { ssr: false }
);

export type MobilePlatformOS = 'ios' | 'android';
export type MobileTabId = 'home' | 'roads' | 'bus' | 'sos' | 'more';
export type MobileMoreSubTab = 'waste' | 'leaderboard' | 'records';

export interface MobileTabCommand {
  tab: MobileTabId;
  roadsTab?: 'roadtrace' | 'report' | 'leaderboard' | 'track';
  moreTab?: MobileMoreSubTab;
  seq: number;
}

export interface UrbanixMobileAppProps {
  platform?: MobilePlatformOS;
  /** When embedded inside desktop preview studio, pass true to fit parent container height cleanly */
  embeddedInFrame?: boolean;
  /** External controlled command to jump directly to any mobile tab/subtab */
  tabCommand?: MobileTabCommand | null;
  /** Optional shared state from parent platform so reports & telemetry sync live */
  initialReports?: CivicReport[];
  reportsExternal?: CivicReport[];
  onReportCreatedExternal?: (report: CivicReport) => void;
  onReportUpdatedExternal?: (report: CivicReport) => void;
  vehiclesExternal?: BusVehicleState[];
  wasteVehiclesExternal?: WasteVehicleState[];
  userLocationExternal?: { coordinate: LngLat; label: string };
  onRequestGpsExternal?: () => void;
  onActiveTabChange?: (tab: MobileTabId, moreTab: MobileMoreSubTab) => void;
}

function toTelHref(raw: string): string {
  return `tel:${raw.replace(/[^\d+]/g, '')}`;
}

function sampleMobilePolyline(coords: LngLat[], tRaw: number): LngLat {
  if (coords.length === 0) return DAVANGERE_CENTER;
  if (coords.length === 1) return coords[0]!;
  const t = Math.max(0, Math.min(1, tRaw));
  const scaled = t * (coords.length - 1);
  const idx = Math.min(coords.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = coords[idx]!;
  const b = coords[idx + 1]!;
  return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
}

export function UrbanixMobileApp({
  platform = 'ios',
  embeddedInFrame = false,
  tabCommand = null,
  initialReports = [],
  reportsExternal,
  onReportCreatedExternal,
  onReportUpdatedExternal,
  vehiclesExternal,
  wasteVehiclesExternal,
  userLocationExternal,
  onRequestGpsExternal,
  onActiveTabChange,
}: UrbanixMobileAppProps) {
  const { isDark, toggleTheme } = useTheme();
  const { locale, setLocale } = useLocale();

  const [activeTab, setActiveTab] = useState<MobileTabId>('home');
  const [moreTab, setMoreTab] = useState<MobileMoreSubTab>('waste');
  const [roadsTabReq, setRoadsTabReq] = useState<{
    tab: 'roadtrace' | 'report' | 'leaderboard' | 'track';
    seq: number;
  } | null>(null);

  // Local fallback state when rendered standalone on /mobile
  const [localReports, setLocalReports] = useState<CivicReport[]>(initialReports);
  const [localVehicles, setLocalVehicles] = useState<BusVehicleState[]>([]);
  const [localWasteVehicles, setLocalWasteVehicles] = useState<WasteVehicleState[]>([]);
  const [localUserLocation, setLocalUserLocation] = useState<{ coordinate: LngLat; label: string }>(
    {
      coordinate: [75.9154, 14.4581],
      label: 'AVK Road · PJ Extension',
    }
  );

  const reports = reportsExternal ?? localReports;
  const vehicles = vehiclesExternal ?? localVehicles;
  const wasteVehicles = wasteVehiclesExternal ?? localWasteVehicles;
  const userLocation = userLocationExternal ?? localUserLocation;

  const [dropPinMode, setDropPinMode] = useState(false);
  const [droppedPin, setDroppedPin] = useState<{ coordinate: LngLat; label: string } | null>(null);
  const [watchPlace, setWatchPlace] = useState<{
    coordinate: LngLat;
    label: string;
    radiusMeters: number;
  } | null>(null);
  const [greenWaveActive, setGreenWaveActive] = useState(false);
  const [appliedBusRouteIds, setAppliedBusRouteIds] = useState<string[] | null>(null);
  const [syncingReports, setSyncingReports] = useState(false);
  const [mobileAmbulances, setMobileAmbulances] = useState(() =>
    DEMO_AMBULANCE_FLEET.map((a) => ({
      id: a.id,
      regNumber: a.regNumber,
      currentArea: a.currentArea,
      coordinate: a.coordinate,
    }))
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Slide-up in-phone Interactive 2D Map Sheet & 360° Street View Modal
  const [mapSheetOpen, setMapSheetOpen] = useState(false);
  const [mapFocus, setMapFocus] = useState<{ coord: LngLat; zoom?: number; seq: number } | null>(
    null
  );
  const [streetModalTarget, setStreetModalTarget] = useState<GeoInspectionTarget | null>(null);

  // Mobile Leaderboard & Records filters + Contractor Dossier sheet
  const [contractorAuthFilter, setContractorAuthFilter] = useState<
    'ALL' | 'DSCL' | 'NHAI' | 'DCC' | 'PWD'
  >('ALL');
  const [selectedContractor, setSelectedContractor] = useState<PublicDavangereContractor | null>(
    null
  );
  const [copiedRtiId, setCopiedRtiId] = useState<string | null>(null);
  const [recordCatFilter, setRecordCatFilter] = useState<'all' | OfficialRecordCategory>('all');
  const [recordSearch, setRecordSearch] = useState('');

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  // Sync external studio jump commands
  useEffect(() => {
    if (!tabCommand) return;
    setActiveTab(tabCommand.tab);
    if (tabCommand.moreTab) setMoreTab(tabCommand.moreTab);
    if (tabCommand.roadsTab) {
      setRoadsTabReq({ tab: tabCommand.roadsTab, seq: tabCommand.seq });
    }
    setMapSheetOpen(false);
    setSelectedContractor(null);
  }, [tabCommand]);

  useEffect(() => {
    onActiveTabChange?.(activeTab, moreTab);
  }, [activeTab, moreTab, onActiveTabChange]);

  // Run live bus, 108 ambulance & waste simulation smoothly (1.8s tick -> 60fps interpolated inside 2D map)
  useEffect(() => {
    const busProvider = !vehiclesExternal
      ? new DemoBusSimulationProvider(BUS_ROUTES, BUS_STOP_PASSPORTS, DEMO_VEHICLE_SEEDS)
      : null;
    const wasteProvider = !wasteVehiclesExternal
      ? new DemoWasteSimulationProvider(DAVANGERE_WASTE_FLEET_SEEDS, DAVANGERE_WASTE_STREETS)
      : null;

    let tick = 10;
    const sync = () => {
      if (document.hidden) return;
      if (busProvider) setLocalVehicles(busProvider.getVehicles(tick));
      if (wasteProvider) setLocalWasteVehicles(wasteProvider.getVehicles(tick, Date.now()));
      setMobileAmbulances(
        DEMO_AMBULANCE_FLEET.map((unit, idx) => {
          const pathCoords =
            unit.routeIndex === -1
              ? EMERGENCY_GREENWAVE_ROUTE
              : BUS_ROUTES[unit.routeIndex]?.coordinates ?? EMERGENCY_GREENWAVE_ROUTE;
          const speed = unit.demoStatus === 'engaged' ? 0.022 : 0.013;
          const rawCycle = (unit.initialT + tick * speed + idx * 0.07) % 2;
          const pingPongT = rawCycle <= 1 ? rawCycle : 2 - rawCycle;
          return {
            id: unit.id,
            regNumber: unit.regNumber,
            currentArea: unit.currentArea,
            coordinate: sampleMobilePolyline(pathCoords, pingPongT),
          };
        })
      );
      tick += 1;
    };
    sync();
    const timer = window.setInterval(sync, 1800);

    return () => {
      window.clearInterval(timer);
    };
  }, [vehiclesExternal, wasteVehiclesExternal]);

  const handleSyncLatestReports = useCallback(async () => {
    setSyncingReports(true);
    try {
      const res = await fetch('/api/reports', { cache: 'no-store' });
      if (res.ok) {
        const d = (await res.json()) as { reports?: CivicReport[] };
        if (Array.isArray(d.reports)) {
          if (!reportsExternal) setLocalReports(d.reports);
          else d.reports.slice(0, 5).forEach((r) => onReportUpdatedExternal?.(r));
          showToast(`Synced ${d.reports.length} live Davangere reports`);
        }
      }
    } catch {
      showToast('Offline cache active');
    } finally {
      setSyncingReports(false);
    }
  }, [onReportUpdatedExternal, reportsExternal, showToast]);

  // Support URL deep-link shortcuts from PWA manifest (/mobile?tab=report|sos|bus|waste)
  useEffect(() => {
    if (embeddedInFrame || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const t = params.get('tab');
    if (t === 'report') {
      setActiveTab('roads');
      setRoadsTabReq({ tab: 'report', seq: Date.now() });
    } else if (t === 'roads') {
      setActiveTab('roads');
    } else if (t === 'bus') {
      setActiveTab('bus');
    } else if (t === 'sos') {
      setActiveTab('sos');
    } else if (t === 'waste') {
      setActiveTab('more');
      setMoreTab('waste');
    } else if (t === 'leaderboard') {
      setActiveTab('more');
      setMoreTab('leaderboard');
    } else if (t === 'records') {
      setActiveTab('more');
      setMoreTab('records');
    }
  }, [embeddedInFrame]);

  const handleRequestGps = useCallback(() => {
    if (onRequestGpsExternal) {
      onRequestGpsExternal();
      showToast('GPS updated to your Davangere location');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('Using pinned Davangere GPS (AVK Road)');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coord: LngLat = [pos.coords.longitude, pos.coords.latitude];
        setLocalUserLocation({ coordinate: coord, label: 'Live Device GPS' });
        showToast(`GPS locked: ${coord[1].toFixed(4)}°N, ${coord[0].toFixed(4)}°E`);
      },
      () => {
        showToast('Using pinned Davangere GPS (AVK Road)');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  }, [onRequestGpsExternal, showToast]);

  const handleReportCreated = useCallback(
    (rep: CivicReport) => {
      if (onReportCreatedExternal) {
        onReportCreatedExternal(rep);
      } else {
        setLocalReports((prev) => [rep, ...prev]);
      }
      setDroppedPin(null);
      showToast(`Filed ${rep.id} on CityPulse`);
    },
    [onReportCreatedExternal, showToast]
  );

  const handleReportUpdated = useCallback(
    (rep: CivicReport) => {
      if (onReportUpdatedExternal) {
        onReportUpdatedExternal(rep);
      } else {
        setLocalReports((prev) => prev.map((r) => (r.id === rep.id ? rep : r)));
      }
    },
    [onReportUpdatedExternal]
  );

  const openInteractiveMapAt = useCallback((coord?: LngLat) => {
    setMapFocus({ coord: coord ?? DAVANGERE_CENTER, zoom: 15.6, seq: Date.now() });
    setMapSheetOpen(true);
  }, []);

  const cycleLocale = () => {
    const order: Locale[] = ['en', 'kn', 'hi'];
    const next = order[(order.indexOf(locale) + 1) % order.length] ?? 'en';
    setLocale(next);
  };

  // Context-aware moving markers for the in-phone interactive Esri 2D Map sheet
  const mapMarkers = useMemo<PortalMapMarker[]>(() => {
    const homeCoord = watchPlace?.coordinate ?? userLocation.coordinate;
    const homeLabel = watchPlace?.label ?? userLocation.label;
    const you: PortalMapMarker = {
      id: 'mobile-user',
      label: homeLabel,
      subtitle: 'My Home / GPS',
      coordinate: homeCoord,
      color: '#16A34A',
      badge: 'HOME',
      active: true,
    };

    if (activeTab === 'bus') {
      const busPool =
        appliedBusRouteIds && appliedBusRouteIds.length > 0
          ? vehicles.filter((v) => appliedBusRouteIds.includes(v.routeId))
          : vehicles.slice(0, 10);
      const busPins: PortalMapMarker[] = busPool.map((v) => ({
        id: v.vehicleId,
        label: `${v.routeNumber} · ${v.busNumber}`,
        subtitle: `${Math.round(v.speedKmh ?? 24)} km/h`,
        coordinate: v.coordinate,
        color: '#0d7480',
        badge: v.routeNumber,
        moving: true,
      }));
      const stopPins: PortalMapMarker[] = BUS_STOP_PASSPORTS.slice(0, 10).map((s) => ({
        id: s.id,
        label: localizeDomainText(s.name, locale),
        subtitle: localizeDomainText(s.corridor, locale),
        coordinate: s.coordinate,
        color: '#0369a1',
        badge: 'STOP',
      }));
      return [you, ...busPins, ...stopPins];
    }

    if (activeTab === 'sos') {
      const hosps: PortalMapMarker[] = DAVANGERE_LANDMARKS.filter(
        (l) => l.category === 'health'
      ).map((h) => ({
        id: h.id,
        label: h.name,
        subtitle: h.address,
        coordinate: h.coordinate,
        color: '#be123c',
        badge: 'HOSP',
        iconType: 'health',
      }));
      const ambs: PortalMapMarker[] = mobileAmbulances.map((a) => ({
        id: a.id,
        label: `108 ${a.regNumber}`,
        subtitle: a.currentArea,
        coordinate: a.coordinate,
        color: '#e11d48',
        badge: '108',
        iconType: 'health',
        moving: true,
      }));
      return [you, ...hosps, ...ambs];
    }

    if (activeTab === 'more' && moreTab === 'waste') {
      const tippers: PortalMapMarker[] = wasteVehicles.map((w) => ({
        id: w.vehicleId,
        label: w.regNumber,
        subtitle: w.serviceLabel,
        coordinate: w.coordinate,
        color: '#059669',
        badge: 'TIPPER',
        iconType: 'nature',
        moving: true,
      }));
      return [you, ...tippers];
    }

    const roadPins: PortalMapMarker[] = DEMO_ROAD_SECTIONS.map((s) => ({
      id: s.id,
      label: s.name,
      subtitle: `Ward ${s.wardNumber} · ${s.authority}`,
      coordinate: s.coordinate,
      color: s.recurringDefectsCount >= 2 ? '#e11d48' : '#0d7480',
      badge: s.id.replace('RS-DVG-', 'R'),
      iconType: 'civic',
    }));
    const repPins: PortalMapMarker[] = reports.slice(0, 10).map((r) => ({
      id: r.id,
      label: r.title,
      subtitle: r.corridor,
      coordinate: r.coordinate,
      color: r.status === 'resolved' ? '#10b981' : '#e11d48',
      badge: r.status === 'resolved' ? 'FIXED' : 'ISSUE',
      iconType: 'civic',
    }));
    return [you, ...roadPins, ...repPins];
  }, [
    activeTab,
    appliedBusRouteIds,
    locale,
    mobileAmbulances,
    moreTab,
    reports,
    userLocation,
    vehicles,
    wasteVehicles,
    watchPlace,
  ]);

  const mobileGreenConnector = useMemo<HomeToVehicleConnector | null>(() => {
    const homeCoord = watchPlace?.coordinate ?? userLocation.coordinate;
    const homeLabel = watchPlace?.label ?? 'My Home';

    if (activeTab === 'bus') {
      const pool =
        appliedBusRouteIds && appliedBusRouteIds.length > 0
          ? vehicles.filter((v) => appliedBusRouteIds.includes(v.routeId))
          : vehicles;
      const target = pool
        .slice()
        .sort(
          (a, b) =>
            haversineMeters(homeCoord, a.coordinate) - haversineMeters(homeCoord, b.coordinate)
        )[0];
      if (!target) return null;
      return {
        from: homeCoord,
        to: target.coordinate,
        targetMarkerId: target.vehicleId,
        fromLabel: homeLabel,
        toLabel: `Bus ${target.routeNumber}`,
      };
    }

    if (activeTab === 'sos') {
      const target = mobileAmbulances
        .slice()
        .sort(
          (a, b) =>
            haversineMeters(homeCoord, a.coordinate) - haversineMeters(homeCoord, b.coordinate)
        )[0];
      if (!target) return null;
      return {
        from: homeCoord,
        to: target.coordinate,
        targetMarkerId: target.id,
        fromLabel: homeLabel,
        toLabel: `108 ${target.regNumber}`,
      };
    }

    const nearestWaste = wasteVehicles
      .slice()
      .sort(
        (a, b) =>
          haversineMeters(homeCoord, a.coordinate) - haversineMeters(homeCoord, b.coordinate)
      )[0];
    if (!nearestWaste) return null;
    return {
      from: homeCoord,
      to: nearestWaste.coordinate,
      targetMarkerId: nearestWaste.vehicleId,
      fromLabel: homeLabel,
      toLabel: `Tipper ${nearestWaste.regNumber}`,
    };
  }, [activeTab, appliedBusRouteIds, mobileAmbulances, userLocation.coordinate, vehicles, wasteVehicles, watchPlace]);

  const mapRoutes = useMemo<PortalMapRouteLine[]>(() => {
    if (activeTab === 'bus') {
      const targets =
        appliedBusRouteIds && appliedBusRouteIds.length > 0
          ? BUS_ROUTES.filter((r) => appliedBusRouteIds.includes(r.id))
          : BUS_ROUTES.slice(0, 1);
      return targets.map((r) => ({
        id: r.id,
        color: '#0d7480',
        coordinates: r.coordinates,
        width: 4.5,
      }));
    }
    if (activeTab === 'more' && moreTab === 'waste') {
      return DAVANGERE_WASTE_FLEET_SEEDS.slice(0, 4).map((w) => ({
        id: w.routeId,
        color: '#059669',
        coordinates: w.routeCoordinates,
        width: 3.5,
      }));
    }
    return [];
  }, [activeTab, appliedBusRouteIds, moreTab]);

  const filteredContractors = useMemo(
    () =>
      PUBLIC_DAVANGERE_CONTRACTORS.filter(
        (c) => contractorAuthFilter === 'ALL' || c.authority === contractorAuthFilter
      ),
    [contractorAuthFilter]
  );

  const filteredRecords = useMemo(() => {
    const q = recordSearch.trim().toLowerCase();
    return OFFICIAL_DAVANGERE_RECORDS.filter((rec) => {
      if (recordCatFilter !== 'all' && rec.category !== recordCatFilter) return false;
      if (!q) return true;
      return (
        rec.name.toLowerCase().includes(q) ||
        rec.primaryPhone.toLowerCase().includes(q) ||
        rec.roleOrService.toLowerCase().includes(q) ||
        rec.recordCode.toLowerCase().includes(q)
      );
    });
  }, [recordCatFilter, recordSearch]);

  const handleCopyRti = async (pub: PublicDavangereContractor) => {
    try {
      await navigator.clipboard?.writeText(buildRtiPaperworkRequestText(pub));
      setCopiedRtiId(pub.id);
      window.setTimeout(() => setCopiedRtiId((prev) => (prev === pub.id ? null : prev)), 2200);
    } catch {
      showToast('RTI paperwork text ready on KPPP');
    }
  };

  const openReportsCount = useMemo(
    () => reports.filter((r) => r.status !== 'resolved').length,
    [reports]
  );

  const shellBg = isDark ? 'bg-[#0b1116] text-[#eef3f5]' : 'bg-[#f4f7f8] text-[#1f3038]';
  const barBg = isDark
    ? 'border-white/10 bg-[#0e171e]/95 text-[#eef3f5]'
    : 'border-[#1f3038]/12 bg-white/95 text-[#1f3038]';
  const cardBg = isDark
    ? 'border-white/10 bg-[#121d26] text-[#eef3f5]'
    : 'border-[#1f3038]/12 bg-white text-[#1f3038] shadow-xs';
  const subtleBg = isDark
    ? 'border-white/10 bg-[#0d151c] text-slate-300'
    : 'border-[#1f3038]/10 bg-[#f1f5f7] text-[#3b4d55]';

  const navItems: Array<{
    id: MobileTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    accent?: 'rose';
  }> = [
    { id: 'home', label: locale === 'kn' ? 'ಮುಖಪುಟ' : locale === 'hi' ? 'होम' : 'Home', icon: Home },
    {
      id: 'roads',
      label: locale === 'kn' ? 'ರಸ್ತೆ' : locale === 'hi' ? 'सड़कें' : 'Roads',
      icon: Route,
    },
    { id: 'bus', label: locale === 'kn' ? 'ಬಸ್' : locale === 'hi' ? 'बस' : 'Bus', icon: Bus },
    { id: 'sos', label: '108 SOS', icon: Siren, accent: 'rose' },
    {
      id: 'more',
      label: locale === 'kn' ? 'ಇನ್ನಷ್ಟು' : locale === 'hi' ? 'अधिक' : 'More',
      icon: LayoutGrid,
    },
  ];

  const langBadge = locale === 'kn' ? 'ಕನ್ನಡ' : locale === 'hi' ? 'हिं' : 'EN';

  return (
    <div
      data-mobile-os={platform}
      className={`relative flex w-full flex-col overflow-hidden ${
        embeddedInFrame ? 'h-full' : 'mx-auto h-[100dvh] max-w-md shadow-2xl'
      } ${shellBg}`}
    >
      {/* COMPACT NATIVE TOP APP BAR */}
      <header
        className={`flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3 backdrop-blur-md ${barBg}`}
      >
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="flex min-w-0 items-center gap-2 text-left"
        >
          <UrbanixLogo size={26} />
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5 text-xs font-extrabold tracking-tight">
              <span>URBANIX</span>
              <span className="rounded bg-[#0d7480]/15 px-1.5 py-0.5 text-[8.5px] font-black uppercase text-[#0d7480] dark:bg-[#14b8a6]/20 dark:text-[#5eead4]">
                {platform === 'ios' ? 'iOS' : 'Android'}
              </span>
            </div>
            <div className="truncate text-[9.5px] opacity-70">{userLocation.label}</div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleSyncLatestReports}
            disabled={syncingReports}
            title="Sync Live Reports"
            aria-label="Sync Live Reports"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition active:scale-95 ${subtleBg}`}
          >
            <RefreshCw className={`h-3 w-3 text-[#0d7480] dark:text-[#14b8a6] ${syncingReports ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => openInteractiveMapAt(watchPlace?.coordinate ?? userLocation.coordinate)}
            title="Interactive 2D Map"
            className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-bold transition active:scale-95 ${subtleBg}`}
          >
            <MapIcon className="h-3 w-3 text-[#0d7480] dark:text-[#14b8a6]" />
            <span>Map</span>
          </button>
          <button
            type="button"
            onClick={cycleLocale}
            title="Switch Language (EN / ಕನ್ನಡ / हिंदी)"
            className={`inline-flex h-7 items-center justify-center rounded-lg border px-2 text-[10px] font-bold ${subtleBg}`}
          >
            {langBadge}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle Light/Dark theme"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border ${subtleBg}`}
          >
            {isDark ? (
              <Sun className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-[#0d7480]" />
            )}
          </button>
        </div>
      </header>

      {/* TOAST NOTIFICATION */}
      {toastMsg && (
        <div className="pointer-events-none absolute left-3 right-3 top-14 z-40 flex justify-center">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/90 px-3.5 py-1.5 text-[11px] font-bold text-white shadow-lg ring-1 ring-teal-400/40">
            <Check className="h-3.5 w-3.5 text-teal-400" />
            <span className="truncate">{toastMsg}</span>
          </div>
        </div>
      )}

      {/* MAIN SCROLLABLE APP SCREEN */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {/* TAB 1: MOBILE CITIZEN HOME */}
        {activeTab === 'home' && (
          <div className="fast-scroll h-full space-y-3.5 px-3.5 py-3.5 pb-20">
            {/* Hero Instant Geo-Tag Report Card */}
            <div
              className={`rounded-2xl border p-3.5 ${
                isDark
                  ? 'border-teal-500/35 bg-gradient-to-br from-[#0f242c] via-[#122029] to-[#0b1318]'
                  : 'border-[#0d7480]/25 bg-gradient-to-br from-white via-[#eaf6f7] to-white shadow-xs'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9.5px] font-extrabold text-emerald-700 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    DAVANGERE LIVE · 36 WARDS
                  </span>
                  <h1 className="mt-1.5 text-base font-extrabold leading-tight tracking-tight">
                    Spot a road defect? Snap &amp; geo-tag in 5 seconds.
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={handleRequestGps}
                  aria-label="Refresh GPS"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0d7480]/15 text-[#0d7480] dark:bg-[#14b8a6]/20 dark:text-[#5eead4]"
                >
                  <Crosshair className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-1 text-[11px] leading-relaxed opacity-80">
                Auto-stamps exact GPS coordinates, checks contractor DLP warranty, and builds an
                official DCC / KPPP evidence dossier.
              </p>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('roads');
                  setRoadsTabReq({ tab: 'report', seq: Date.now() });
                }}
                className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0d7480] text-xs font-extrabold text-white shadow-sm transition active:scale-[0.99] hover:opacity-95 dark:bg-[#14b8a6] dark:text-[#061314]"
              >
                <Camera className="h-4 w-4" />
                <span>Open Live Geo-Tag Camera</span>
                <span className="rounded bg-black/20 px-1.5 py-0.5 text-[9px] font-black">
                  AUTO GPS
                </span>
              </button>
            </div>

            {/* 2x2 Tactile Core Service Tiles */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('roads');
                  setRoadsTabReq({ tab: 'roadtrace', seq: Date.now() });
                }}
                className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition active:scale-[0.98] hover:border-[#0d7480] ${cardBg}`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-500/15 text-[#0d7480] dark:text-[#14b8a6]">
                    <Route className="h-4 w-4" />
                  </span>
                  <span className="hud-mono text-[10px] font-bold text-[#0d7480] dark:text-[#5eead4]">
                    8 ROADS
                  </span>
                </div>
                <div className="mt-2.5">
                  <div className="text-xs font-extrabold">CityPulse Roads</div>
                  <div className="text-[10px] opacity-75">DLP warranty &amp; B/A proof</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('bus')}
                className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition active:scale-[0.98] hover:border-[#0d7480] ${cardBg}`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
                    <Bus className="h-4 w-4" />
                  </span>
                  <span className="hud-mono text-[10px] font-bold text-sky-600 dark:text-sky-400">
                    36 WARDS
                  </span>
                </div>
                <div className="mt-2.5">
                  <div className="text-xs font-extrabold">Smart City Bus</div>
                  <div className="text-[10px] opacity-75">Live stops, fares &amp; 360°</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('sos')}
                className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition active:scale-[0.98] hover:border-rose-500 ${cardBg}`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-rose-500">
                    <Siren className="h-4 w-4" />
                  </span>
                  <span className="hud-mono rounded bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] font-extrabold text-rose-500">
                    1-TAP
                  </span>
                </div>
                <div className="mt-2.5">
                  <div className="text-xs font-extrabold">108 Emergency</div>
                  <div className="text-[10px] opacity-75">Zero-typing SOS &amp; Voice</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('more');
                  setMoreTab('waste');
                }}
                className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition active:scale-[0.98] hover:border-emerald-500 ${cardBg}`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <Trash2 className="h-4 w-4" />
                  </span>
                  <span className="hud-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    300m RING
                  </span>
                </div>
                <div className="mt-2.5">
                  <div className="text-xs font-extrabold">Waste Radar</div>
                  <div className="text-[10px] opacity-75">Tipper chime &amp; Home pin</div>
                </div>
              </button>
            </div>

            {/* Embedded Realistic Esri 2D Davangere Issue Radar Map */}
            <CityPulseIssueRadarMap
              reports={reports}
              sections={DEMO_ROAD_SECTIONS}
              locale={locale}
              onFocusMap={(coord) => openInteractiveMapAt(coord)}
              onOpenFull2DMap={(coord) => openInteractiveMapAt(coord)}
            />

            {/* Quick Accountability Shortcut Cards with Real Logos & Seals */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('more');
                  setMoreTab('leaderboard');
                }}
                className={`flex w-full items-center justify-between gap-2.5 rounded-2xl border p-3 text-left transition hover:border-[#0d7480] ${cardBg}`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex -space-x-1.5">
                    <img
                      src="/real-media/logos/pnc-infratech-logo.png"
                      alt="PNC"
                      className="h-8 w-8 rounded-lg bg-white object-contain p-1 ring-1 ring-black/15"
                    />
                    <img
                      src="/real-media/logos/uipl-logo.png"
                      alt="UIPL"
                      className="h-8 w-8 rounded-lg bg-white object-contain p-1 ring-1 ring-black/15"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold">
                      <Trophy className="h-3.5 w-3.5 text-amber-500" />
                      <span>Contractor Leaderboard</span>
                    </div>
                    <div className="truncate text-[10px] opacity-75">
                      9 authentic firms · Real logos · Active DLP
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 opacity-55" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('more');
                  setMoreTab('records');
                }}
                className={`flex w-full items-center justify-between gap-2.5 rounded-2xl border p-3 text-left transition hover:border-[#0d7480] ${cardBg}`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex -space-x-1.5">
                    <img
                      src="/real-media/logos/karnataka-govt-seal.png"
                      alt="Karnataka Govt"
                      className="h-8 w-8 rounded-lg bg-white object-contain p-1 ring-1 ring-black/15"
                    />
                    <img
                      src="/real-media/logos/dscl-logo.png"
                      alt="DSCL"
                      className="h-8 w-8 rounded-lg bg-white object-contain p-1 ring-1 ring-black/15"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold">
                      <BookOpenCheck className="h-3.5 w-3.5 text-[#0d7480] dark:text-[#14b8a6]" />
                      <span>Official Davangere Records</span>
                    </div>
                    <div className="truncate text-[10px] opacity-75">
                      15 verified helplines · Hospitals · KPPP ({openReportsCount} active reports)
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 opacity-55" />
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: CITYPULSE ROADS (COMPLETE MOBILE ROADTRACE + GEO-TAG REPORT) */}
        {activeTab === 'roads' && (
          <div className="h-full overflow-hidden">
            <CityPulseRoadsApp
              reports={reports}
              locale={locale}
              dropPinMode={dropPinMode}
              droppedPin={droppedPin}
              onToggleDropPinMode={(active) => {
                setDropPinMode(active);
                if (active) openInteractiveMapAt(droppedPin?.coordinate ?? userLocation.coordinate);
              }}
              onUseCurrentGpsForReport={() => {
                handleRequestGps();
                setDroppedPin({
                  coordinate: userLocation.coordinate,
                  label: userLocation.label,
                });
              }}
              onSetDroppedPin={(pin) => setDroppedPin(pin)}
              onFocusMap={(coord) => openInteractiveMapAt(coord)}
              onOpenFull2DIssueMap={(coord) => openInteractiveMapAt(coord)}
              onOpenFullLeaderboard={() => {
                setActiveTab('more');
                setMoreTab('leaderboard');
              }}
              onReportCreated={handleReportCreated}
              onReportUpdated={handleReportUpdated}
              tabRequest={roadsTabReq}
            />
          </div>
        )}

        {/* TAB 3: SMART CITY BUS (ALL 36 WARDS + DYNAMIC ROUTE + 360° STREET VIEW) */}
        {activeTab === 'bus' && (
          <div className="h-full overflow-hidden">
            <SmartBusApp
              vehicles={vehicles}
              reports={reports}
              locale={locale}
              userCoordinate={userLocation.coordinate}
              watchPlace={watchPlace}
              onSetWatchPlace={setWatchPlace}
              onFocusMap={(coord) => openInteractiveMapAt(coord)}
              onAppliedRoutesChange={(ids) => setAppliedBusRouteIds(ids)}
              onOpenStreetView={(coord, label) =>
                setStreetModalTarget({ coordinate: [...coord], label, initialMode: 'sv' })
              }
            />
          </div>
        )}

        {/* TAB 4: 108 EMERGENCY SOS (ZERO-TYPING + VOICE GUARD + REAL HOSPITALS) */}
        {activeTab === 'sos' && (
          <div className="h-full overflow-hidden">
            <Emergency108App
              locale={locale}
              userCoordinate={userLocation.coordinate}
              greenWaveActive={greenWaveActive}
              onToggleGreenWave={() => setGreenWaveActive((v) => !v)}
              onFocusMap={(coord) => openInteractiveMapAt(coord ?? userLocation.coordinate)}
              onTriggerNearbyToast={(ambId) =>
                showToast(`108 Unit ${ambId} highlighted — dial 108 / 112 for real emergency`)
              }
            />
          </div>
        )}

        {/* TAB 5: MORE (WASTE RADAR | CONTRACTOR LEADERBOARD | OFFICIAL RECORDS) */}
        {activeTab === 'more' && (
          <div className="flex h-full flex-col overflow-hidden">
            {/* Segmented Sub-Tab Bar */}
            <div
              className={`shrink-0 border-b px-3 py-2 ${
                isDark ? 'border-white/10 bg-[#0d161d]' : 'border-[#1f3038]/10 bg-[#ecf1f4]'
              }`}
            >
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/10 p-0.5 dark:bg-white/[0.05]">
                {(
                  [
                    { id: 'waste', label: 'Waste Radar' },
                    { id: 'leaderboard', label: 'Contractors' },
                    { id: 'records', label: 'Records' },
                  ] as Array<{ id: MobileMoreSubTab; label: string }>
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setMoreTab(sub.id)}
                    className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
                      moreTab === sub.id
                        ? 'bg-[#0d7480] text-white shadow-xs dark:bg-[#14b8a6] dark:text-[#061314]'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            </div>

            {/* SUB-TAB A: WASTE RADAR */}
            {moreTab === 'waste' && (
              <div className="min-h-0 flex-1 overflow-hidden">
                <WasteTipperApp
                  wasteVehicles={wasteVehicles}
                  locale={locale}
                  userCoordinate={userLocation.coordinate}
                  onUseCurrentGps={handleRequestGps}
                  onFocusMap={(coord) => openInteractiveMapAt(coord)}
                  onHomeChanged={(home) =>
                    setWatchPlace((prev) =>
                      prev &&
                      prev.label === home.label &&
                      prev.coordinate[0] === home.coordinate[0] &&
                      prev.coordinate[1] === home.coordinate[1]
                        ? prev
                        : { coordinate: home.coordinate, label: home.label, radiusMeters: 1200 }
                    )
                  }
                />
              </div>
            )}

            {/* SUB-TAB B: MOBILE AUTHENTIC CONTRACTOR LEADERBOARD (9 FIRMS WITH REAL LOGOS) */}
            {moreTab === 'leaderboard' && (
              <div className="fast-scroll min-h-0 flex-1 space-y-3 px-3.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold">Authentic Contractors (9)</h2>
                    <p className="text-[10.5px] opacity-75">
                      Real logos, DLP warranties &amp; KPPP paperwork
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-extrabold text-amber-600 dark:text-amber-300">
                    VERIFIED
                  </span>
                </div>

                {/* Authority Filter Chips */}
                <div className="flex flex-wrap gap-1">
                  {(['ALL', 'NHAI', 'DSCL', 'DCC', 'PWD'] as const).map((auth) => (
                    <button
                      key={auth}
                      type="button"
                      onClick={() => setContractorAuthFilter(auth)}
                      className={`rounded-lg px-2.5 py-1 text-[10.5px] font-bold transition ${
                        contractorAuthFilter === auth
                          ? 'bg-[#0d7480] text-white dark:bg-[#14b8a6] dark:text-[#061314]'
                          : subtleBg
                      }`}
                    >
                      {auth}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5">
                  {filteredContractors.map((pub, idx) => (
                    <button
                      key={pub.id}
                      type="button"
                      onClick={() => setSelectedContractor(pub)}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition active:scale-[0.99] hover:border-[#0d7480] ${cardBg}`}
                    >
                      <div className="hud-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0d7480]/15 text-[11px] font-black text-[#0d7480] dark:bg-[#14b8a6]/20 dark:text-[#5eead4]">
                        #{idx + 1}
                      </div>
                      {pub.logoUrl ? (
                        <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs ring-1 ring-black/15">
                          <img
                            src={pub.logoUrl}
                            alt={pub.shortName}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="flex h-10 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-amber-500/40 bg-[#0f242c] text-white">
                          <img
                            src={pub.authorityLogoUrl}
                            alt={pub.authority}
                            className="h-3.5 w-3.5 object-contain"
                          />
                          <span className="hud-mono text-[9px] font-black text-amber-300">
                            {pub.monogram}
                          </span>
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-extrabold">{pub.contractorName}</div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px]">
                          <span className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[9px] font-extrabold text-slate-900 ring-1 ring-black/10">
                            <img
                              src={pub.authorityLogoUrl}
                              alt={pub.authority}
                              className="h-2.5 w-2.5 object-contain"
                            />
                            {pub.authority}
                          </span>
                          <span className="truncate font-semibold text-emerald-600 dark:text-emerald-400">
                            {pub.typicalDlpMonths >= 120
                              ? `${Math.round(pub.typicalDlpMonths / 12)}-Yr HAM O&M`
                              : `${pub.typicalDlpMonths} Mo DLP`}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[10px] opacity-70">
                          {pub.corridorsWorked[0]}
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 opacity-45" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* SUB-TAB C: MOBILE AUTHENTICATED OFFICIAL RECORDS (15 REAL EMBLEMS) */}
            {moreTab === 'records' && (
              <div className="fast-scroll min-h-0 flex-1 space-y-3 px-3.5 py-3">
                <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                  <div className="flex shrink-0 -space-x-1">
                    <img
                      src="/real-media/logos/karnataka-govt-seal.png"
                      alt="Karnataka Govt"
                      className="h-9 w-9 rounded-lg bg-white object-contain p-1 ring-1 ring-black/15"
                    />
                    <img
                      src="/real-media/logos/dscl-logo.png"
                      alt="DSCL"
                      className="h-9 w-9 rounded-lg bg-white object-contain p-1 ring-1 ring-black/15"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      <span>VERIFIED .GOV.IN &amp; HOSPITALS</span>
                    </div>
                    <div className="text-[10.5px] opacity-80">
                      15 real Davangere contacts — zero fake numbers
                    </div>
                  </div>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 opacity-50" />
                  <input
                    value={recordSearch}
                    onChange={(e) => setRecordSearch(e.target.value)}
                    placeholder="Search DCC, Bapuji, BESCOM, 108, NHAI..."
                    className={`h-8 w-full rounded-xl border pl-8 pr-3 text-[11px] focus:border-[#0d7480] focus:outline-none ${subtleBg}`}
                  />
                </div>

                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'all', label: 'All (15)' },
                      { id: 'municipal', label: 'DCC/DSCL' },
                      { id: 'hospitals', label: 'Hospitals' },
                      { id: 'emergency', label: '108/112' },
                      { id: 'transit_utilities', label: 'Utilities' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setRecordCatFilter(cat.id)}
                      className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                        recordCatFilter === cat.id
                          ? 'bg-[#0d7480] text-white dark:bg-[#14b8a6] dark:text-[#061314]'
                          : subtleBg
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5">
                  {filteredRecords.map((rec) => (
                    <div
                      key={rec.id}
                      className={`overflow-hidden rounded-2xl border ${cardBg}`}
                    >
                      <div
                        className={`flex items-center justify-between gap-2 border-b px-3 py-1.5 text-[9px] font-extrabold ${
                          isDark
                            ? 'border-white/10 bg-[#0d1820] text-teal-300'
                            : 'border-[#1f3038]/10 bg-[#f0f6f7] text-[#0d7480]'
                        }`}
                      >
                        <span className="truncate">{rec.authorityHeader}</span>
                        <span className="hud-mono shrink-0">{rec.recordCode}</span>
                      </div>
                      <div className="space-y-2 p-3">
                        <div className="flex items-start gap-2.5">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs ring-1 ring-black/15">
                            <img
                              src={rec.logoUrl}
                              alt={rec.name}
                              className="max-h-full max-w-full object-contain"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="inline-flex items-center gap-1 text-[9px] font-extrabold text-emerald-600 dark:text-emerald-400">
                              <ShieldCheck className="h-3 w-3" />
                              AUTHENTICATED RECORD
                            </div>
                            <div className="text-xs font-extrabold leading-snug">{rec.name}</div>
                            <div className="text-[10px] opacity-75">{rec.hours}</div>
                          </div>
                        </div>

                        <div className="flex gap-1.5">
                          <a
                            href={toTelHref(rec.primaryPhone)}
                            className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl bg-[#0d7480] px-2.5 text-[11px] font-bold text-white dark:bg-[#14b8a6] dark:text-[#061314]"
                          >
                            <Phone className="h-3 w-3" />
                            <span className="hud-mono">Call {rec.primaryPhone}</span>
                          </a>
                          {rec.officialUrl && (
                            <a
                              href={rec.officialUrl}
                              target="_blank"
                              rel="noreferrer"
                              className={`inline-flex h-8 items-center justify-center gap-1 rounded-xl border px-2.5 text-[10.5px] font-bold ${subtleBg}`}
                            >
                              <span>Portal</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ANDROID MATERIAL YOU FLOATING ACTION BUTTON ON HOME */}
      {platform === 'android' && activeTab === 'home' && !mapSheetOpen && !selectedContractor && (
        <button
          type="button"
          onClick={() => {
            setActiveTab('roads');
            setRoadsTabReq({ tab: 'report', seq: Date.now() });
          }}
          aria-label="Quick Geo-Tag Camera Report"
          className="absolute bottom-[74px] right-3.5 z-20 inline-flex h-12 items-center gap-2 rounded-2xl bg-[#0d7480] px-4 text-xs font-extrabold text-white shadow-xl ring-1 ring-white/20 transition active:scale-95 dark:bg-[#14b8a6] dark:text-[#061314]"
        >
          <Camera className="h-4 w-4" />
          <span>Snap</span>
        </button>
      )}

      {/* NATIVE PLATFORM BOTTOM TAB BAR (iOS Cupertino Glass vs Android Material You Pills) */}
      <nav
        aria-label="Mobile app navigation"
        className={`shrink-0 border-t px-1.5 pt-1.5 ${
          platform === 'ios'
            ? `pb-1.5 backdrop-blur-xl ${barBg}`
            : `pb-2 ${isDark ? 'border-white/10 bg-[#101a22]' : 'border-[#1f3038]/12 bg-white'}`
        }`}
      >
        <div className="grid grid-cols-5 gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const isRose = item.accent === 'rose';

            if (platform === 'android') {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className="flex flex-col items-center justify-center gap-0.5 py-0.5"
                >
                  <span
                    className={`flex h-7 w-12 items-center justify-center rounded-full transition ${
                      active
                        ? isRose
                          ? 'bg-rose-500/20 text-rose-500'
                          : 'bg-[#0d7480]/20 text-[#0d7480] dark:bg-[#14b8a6]/25 dark:text-[#5eead4]'
                        : 'opacity-65'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span
                    className={`text-[9.5px] font-bold ${
                      active
                        ? isRose
                          ? 'text-rose-500'
                          : 'text-[#0d7480] dark:text-[#5eead4]'
                        : 'opacity-65'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            }

            // iOS Cupertino Tab Bar Item
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 transition ${
                  active
                    ? isRose
                      ? 'text-rose-500'
                      : 'text-[#0d7480] dark:text-[#14b8a6]'
                    : 'opacity-60 hover:opacity-90'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span className="text-[9.5px] font-bold">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Native Gesture Home Indicator Pill */}
        <div className="mt-1.5 flex justify-center">
          <div
            className={`rounded-full ${
              platform === 'ios'
                ? 'h-1 w-28 bg-current opacity-25'
                : 'h-1 w-20 bg-current opacity-20'
            }`}
          />
        </div>
      </nav>

      {/* NATIVE SLIDE-UP INTERACTIVE 2D DAVANGERE MAP SHEET */}
      {mapSheetOpen && (
        <div className="absolute inset-0 z-40 flex flex-col bg-black/55 backdrop-blur-xs">
          <button
            type="button"
            aria-label="Close map backdrop"
            className="h-10 w-full shrink-0"
            onClick={() => setMapSheetOpen(false)}
          />
          <div
            className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-3xl border-t shadow-2xl ${cardBg}`}
          >
            <div className="flex shrink-0 flex-col items-center border-b border-current/10 px-4 pb-2.5 pt-2">
              <div className="mb-2 h-1 w-10 rounded-full bg-current opacity-25" />
              <div className="flex w-full items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold">
                  <MapPin className="h-4 w-4 text-[#0d7480] dark:text-[#14b8a6]" />
                  <span>Davangere Live 2D Map</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMapSheetOpen(false)}
                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-current/10 px-2.5 text-[11px] font-bold"
                >
                  <X className="h-3.5 w-3.5" />
                  Close
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1">
              <PortalSatelliteMap
                title="Davangere 2D Map"
                markers={mapMarkers}
                routeLines={mapRoutes}
                greenConnector={mobileGreenConnector}
                focusCoord={mapFocus}
                heightClass="h-full"
                onOpenStreetView={(coord, label, mode) =>
                  setStreetModalTarget({
                    coordinate: [...coord],
                    label,
                    initialMode: mode ?? 'sv',
                  })
                }
              />
            </div>
          </div>
        </div>
      )}

      {/* NATIVE SLIDE-UP CONTRACTOR DOSSIER SHEET */}
      {selectedContractor && (
        <div className="absolute inset-0 z-40 flex flex-col justify-end bg-black/60 backdrop-blur-xs">
          <div
            className={`fast-scroll max-h-[82%] space-y-3 rounded-t-3xl border-t p-4 shadow-2xl ${cardBg}`}
          >
            <div className="flex justify-center">
              <div className="h-1 w-10 rounded-full bg-current opacity-25" />
            </div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                {selectedContractor.logoUrl ? (
                  <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs ring-1 ring-black/15">
                    <img
                      src={selectedContractor.logoUrl}
                      alt={selectedContractor.shortName}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="flex h-11 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-amber-500/40 bg-[#0f242c] text-white">
                    <img
                      src={selectedContractor.authorityLogoUrl}
                      alt={selectedContractor.authority}
                      className="h-3.5 w-3.5 object-contain"
                    />
                    <span className="hud-mono text-[10px] font-black text-amber-300">
                      {selectedContractor.monogram}
                    </span>
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-extrabold leading-snug">
                    {selectedContractor.contractorName}
                  </div>
                  <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    {selectedContractor.registrationClass}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedContractor(null)}
                aria-label="Close contractor details"
                className="rounded-lg p-1 opacity-70 hover:bg-current/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className={`rounded-xl border p-3 text-[11px] space-y-1 ${subtleBg}`}>
              <div className="font-bold text-[#0d7480] dark:text-[#5eead4]">
                {selectedContractor.disclosedValue}
              </div>
              <p className="leading-relaxed">{selectedContractor.workScope}</p>
              <div className="pt-1 font-semibold text-emerald-600 dark:text-emerald-400">
                {selectedContractor.standardDlpRule}
              </div>
            </div>

            {/* Matched Before & After Corridor Photos */}
            {DEMO_ROAD_SECTIONS.filter((s) =>
              selectedContractor.linkedRoadSectionIds.includes(s.id)
            ).map((sec) => (
              <div key={sec.id} className="space-y-1.5">
                <div className="text-[10.5px] font-bold opacity-80">
                  {sec.id} · {sec.name}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className={`overflow-hidden rounded-xl border ${subtleBg}`}>
                    <img
                      src={sec.beforePhotoUrl ?? '/real-media/roadtrace/avk-road-before.jpg'}
                      alt={`${sec.name} before`}
                      className="h-24 w-full object-cover"
                    />
                    <div className="px-2 py-1 text-[9.5px] font-bold text-rose-500">
                      BEFORE · {sec.beforePhotoDate}
                    </div>
                  </div>
                  <div className={`overflow-hidden rounded-xl border ${subtleBg}`}>
                    <img
                      src={sec.afterPhotoUrl ?? '/real-media/roadtrace/avk-road-after.jpg'}
                      alt={`${sec.name} after`}
                      className="h-24 w-full object-cover"
                    />
                    <div className="px-2 py-1 text-[9.5px] font-bold text-emerald-500">
                      AFTER · {sec.afterPhotoDate}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleCopyRti(selectedContractor)}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0d7480] text-[11px] font-bold text-white dark:bg-[#14b8a6] dark:text-[#061314]"
              >
                {copiedRtiId === selectedContractor.id ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied RTI</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy RTI Request</span>
                  </>
                )}
              </button>
              <a
                href={selectedContractor.verifyPortalUrl}
                target="_blank"
                rel="noreferrer"
                className={`inline-flex h-9 items-center justify-center gap-1 rounded-xl border px-3 text-[11px] font-bold ${subtleBg}`}
              >
                <span>KPPP</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 360° STREET VIEW MODAL (FROM BUS DROP-OFF OR 2D MAP) */}
      <GeoSatelliteStreetModal
        target={streetModalTarget}
        onClose={() => setStreetModalTarget(null)}
      />
    </div>
  );
}
