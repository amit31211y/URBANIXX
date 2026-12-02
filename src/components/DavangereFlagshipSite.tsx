'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Globe,
  Layers,
  MapPin,
  PhoneCall,
  Recycle,
  Satellite,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import { DAVANGERE_AREAS_ATLAS } from '@/data/davangereAtlas';
import {
  BUS_ROUTES,
  BUS_STOP_PASSPORTS,
  DAVANGERE_LANDMARKS,
  DEMO_AMBULANCE_FLEET,
  DEMO_VEHICLE_SEEDS,
  ROAD_SEGMENTS,
} from '@/data/davangereGeo';
import { DAVANGERE_WASTE_STREETS } from '@/data/davangereWasteData';
import { DemoBusSimulationProvider } from '@/domain/busProvider';
import { computeCityPulseOutcomes } from '@/domain/cityPulseOutcomes';
import type { CivicReport, GarbageVulnerablePoint, LngLat, Locale } from '@/domain/types';
import type {
  MissedCollectionTicket,
  UtilityOutageNotice,
  WasteOpsOverrideState,
} from '@/domain/wasteTypes';
import { useLocale } from '@/i18n/LocaleContext';
import { CommandSpotlight } from './CommandSpotlight';
import { DavangereHero3DScene, type DioramaMode } from './DavangereHero3DScene';
import { GeoSatelliteStreetModal } from './GeoSatelliteStreetModal';
import { PortalSatelliteMap, type PortalMapMarker } from './PortalSatelliteMap';
import { TiltStudioCard } from './TiltStudioCard';

interface DavangereFlagshipSiteProps {
  initialReports: CivicReport[];
  initialMissedTickets: MissedCollectionTicket[];
  initialOpsState: WasteOpsOverrideState;
  initialGvpHotspots: GarbageVulnerablePoint[];
  initialUtilityNotices: UtilityOutageNotice[];
  initialNowEpochMs: number;
}

interface HealthTelemetry {
  latencyMs: number;
  coverage: {
    areasAndLayouts: number;
    mappedRoadsAndLanes: number;
    landmarks3d: number;
    busRoutes: number;
    ambulanceUnits: number;
  };
}

const LOCALES: Array<{ code: Locale; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'हिंदी' },
];

const FEATURED_SPOTS: Array<{
  id: string;
  label: string;
  subtitle: string;
  coord: LngLat;
  zoom: number;
  icon: 'rail' | 'health' | 'nature' | 'heritage' | 'civic' | 'edu';
  color: string;
}> = [
  {
    id: 'spot-railway',
    label: 'Davangere Railway Station',
    subtitle: 'PB Road · Hubballi–Bengaluru Mainline',
    coord: [75.9235, 14.4663],
    zoom: 16.4,
    icon: 'rail',
    color: '#0F766E',
  },
  {
    id: 'spot-jayadeva',
    label: 'Jayadeva Circle',
    subtitle: 'Central Transit & Smart Shelter Crossroads',
    coord: [75.9212, 14.4633],
    zoom: 16.4,
    icon: 'civic',
    color: '#C2572D',
  },
  {
    id: 'spot-glasshouse',
    label: 'Glass House & Kundavada Lake',
    subtitle: 'Iconic Botanical Pavilion & Waterfront',
    coord: [75.894, 14.4495],
    zoom: 15.8,
    icon: 'nature',
    color: '#0F766E',
  },
  {
    id: 'spot-mcc-cag',
    label: 'MCC A Block (CAG Site)',
    subtitle: 'Ward 18 · Footpath Audit Benchmark',
    coord: [75.9144, 14.4552],
    zoom: 16.8,
    icon: 'civic',
    color: '#C2572D',
  },
  {
    id: 'spot-hospitals',
    label: 'CG & Bapuji Hospitals',
    subtitle: '108 Green-Wave Medical Corridor',
    coord: [75.9167, 14.457],
    zoom: 16.4,
    icon: 'health',
    color: '#C83E3B',
  },
  {
    id: 'spot-vidyanagara',
    label: 'BIET & Vidyanagara',
    subtitle: 'University Corridor & AM Waste Hub',
    coord: [75.9158, 14.4365],
    zoom: 15.8,
    icon: 'edu',
    color: '#2563EB',
  },
  {
    id: 'spot-clocktower',
    label: 'Clock Tower & Benne Dosa',
    subtitle: 'Heritage Old Town & Mandipet',
    coord: [75.9039, 14.4602],
    zoom: 16.4,
    icon: 'heritage',
    color: '#B45309',
  },
];

export function DavangereFlagshipSite({
  initialReports,
  initialMissedTickets,
  initialOpsState,
  initialGvpHotspots,
  initialUtilityNotices,
  initialNowEpochMs,
}: DavangereFlagshipSiteProps) {
  const { locale, setLocale } = useLocale();
  const [dioramaMode, setDioramaMode] = useState<DioramaMode>('transit');
  const [sliderPct, setSliderPct] = useState<number>(52);
  const [spotlightOpen, setSpotlightOpen] = useState<boolean>(false);
  const [health, setHealth] = useState<HealthTelemetry | null>(null);
  const [focusSpot, setFocusSpot] = useState<{ coord: LngLat; zoom?: number; seq: number } | null>(
    null
  );
  const [activeSpotId, setActiveSpotId] = useState<string>('spot-railway');
  const [streetModal, setStreetModal] = useState<{
    coord: LngLat;
    label: string;
    mode: 'sv' | 'k' | 'm';
  } | null>(null);

  const totalMappedLanes = useMemo(
    () =>
      DAVANGERE_AREAS_ATLAS.reduce(
        (acc, a) => acc + a.mainRoads.length + a.crossesAndLanes.length,
        0
      ),
    []
  );

  const previewVehicles = useMemo(() => {
    const provider = new DemoBusSimulationProvider(
      BUS_ROUTES,
      BUS_STOP_PASSPORTS,
      DEMO_VEHICLE_SEEDS
    );
    return provider.getVehicles(18);
  }, []);

  const outcome = useMemo(
    () =>
      computeCityPulseOutcomes({
        segments: ROAD_SEGMENTS,
        reports: initialReports,
        wasteStreets: DAVANGERE_WASTE_STREETS,
        missedTickets: initialMissedTickets,
        opsState: initialOpsState,
        gvpHotspots: initialGvpHotspots,
        utilityNotices: initialUtilityNotices,
        nowEpochMs: initialNowEpochMs,
      }),
    [
      initialReports,
      initialMissedTickets,
      initialOpsState,
      initialGvpHotspots,
      initialUtilityNotices,
      initialNowEpochMs,
    ]
  );

  const civicScore = Math.round(
    (outcome.roadAccessibility.scorePct +
      outcome.wasteReliability.scorePct +
      outcome.civicResolution.scorePct) /
      3
  );

  const mapMarkers = useMemo<PortalMapMarker[]>(
    () =>
      FEATURED_SPOTS.map((spot) => ({
        id: spot.id,
        label: spot.label,
        subtitle: spot.subtitle,
        coordinate: spot.coord,
        color: spot.color,
        iconType: spot.icon,
        active: spot.id === activeSpotId,
      })),
    [activeSpotId]
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HealthTelemetry | null) => {
        if (!cancelled && data?.coverage) setHealth(data);
      })
      .catch(() => {
        // graceful fallback
      });

    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSpotlightOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const heroTitle =
    locale === 'kn'
      ? { top: 'ದಾವಣಗೆರೆ,', accent: 'ನೈಜ 3D ನಲ್ಲಿ ಜೀವಂತ.' }
      : locale === 'hi'
      ? { top: 'दावणगेरे,', accent: 'जीवंत 3D में.' }
      : { top: 'Davangere,', accent: 'alive in living 3D.' };

  return (
    <div className="min-h-screen w-full bg-[#F6F4EF] text-[#111316] selection:bg-[#0F766E]/20 selection:text-[#111316]">
      {/* ==================== STICKY ARCHITECTURAL STUDIO NAVIGATION ==================== */}
      <header className="sticky top-0 z-40 border-b border-[#111316]/[0.08] bg-[#F6F4EF]/88 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-[#111316] text-xs font-extrabold tracking-tight text-[#F6F4EF]">
              D1
            </span>
            <div className="leading-none">
              <div className="text-[13.5px] font-bold tracking-[-0.02em] text-[#111316]">
                DAVANGERE ONE
              </div>
              <div className="hud-mono mt-1 text-[9.5px] tracking-wider text-[#6E757E]">
                SPATIAL CIVIC OS · KARNATAKA
              </div>
            </div>
          </Link>

          <nav
            aria-label="Primary Civic Modules"
            className="hidden items-center gap-1 lg:flex"
          >
            {(
              [
                ['/map', '3D City Twin'],
                ['/waste', 'Waste-AI (AM)'],
                ['/citypulse', 'CityPulse CAG'],
                ['/ambulance', '108 Fleet'],
                ['/pitch', 'Stage Pitch'],
              ] as Array<[string, string]>
            ).map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className="rounded-full px-3.5 py-2 text-[13px] font-medium text-[#4B525B] transition-colors hover:bg-[#111316]/[0.06] hover:text-[#111316]"
              >
                {label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSpotlightOpen(true)}
              className="hidden h-9 items-center gap-2 rounded-full border border-[#111316]/[0.12] bg-white/80 px-3.5 text-xs font-medium text-[#4B525B] hover:border-[#111316]/25 hover:text-[#111316] sm:inline-flex"
            >
              <Search className="h-3.5 w-3.5 text-[#78808A]" />
              <span>Search city</span>
              <kbd className="hud-mono rounded bg-[#EFECE5] px-1.5 py-0.5 text-[9.5px] text-[#4B525B]">
                ⌘K
              </kbd>
            </button>

            <div className="hidden items-center rounded-full border border-[#111316]/[0.1] bg-white/75 p-0.5 md:flex">
              {LOCALES.map((loc) => (
                <button
                  key={loc.code}
                  type="button"
                  onClick={() => setLocale(loc.code)}
                  className={`h-7 rounded-full px-2.5 text-[11px] font-medium transition-colors ${
                    locale === loc.code
                      ? 'bg-[#111316] text-[#F6F4EF]'
                      : 'text-[#6E757E] hover:text-[#111316]'
                  }`}
                >
                  {loc.label}
                </button>
              ))}
            </div>

            <Link
              href="/map"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#111316] px-4 text-xs font-semibold text-[#F6F4EF] shadow-sm hover:bg-[#23272D]"
            >
              <span>Open Full Map</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#22C58B]" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-5 sm:px-8">
        {/* ==================== SECTION 1: EDITORIAL HERO + LIVE 3D ARCHITECTURAL DIORAMA ==================== */}
        <section className="grid items-center gap-10 pb-14 pt-10 lg:grid-cols-12 lg:gap-12 lg:pb-20 lg:pt-14">
          <div className="space-y-6 lg:col-span-5">
            <div className="studio-reveal inline-flex items-center gap-2 rounded-full border border-[#111316]/[0.12] bg-white/85 px-3.5 py-1.5 text-[11px] font-medium text-[#4B525B] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <span className="h-2 w-2 rounded-full bg-[#0F766E]" />
              <span className="hud-mono tracking-wide">
                {health
                  ? `API ${health.latencyMs}ms · ${health.coverage.areasAndLayouts} LAYOUTS · ${health.coverage.mappedRoadsAndLanes}+ LANES`
                  : `LIVE DIGITAL TWIN · ${DAVANGERE_AREAS_ATLAS.length} LAYOUTS · ${totalMappedLanes}+ LANES`}
              </span>
            </div>

            <h1 className="font-editorial studio-reveal-delay-1 text-[54px] leading-[0.98] tracking-[-0.025em] text-[#111316] sm:text-[68px] xl:text-[76px]">
              {heroTitle.top}
              <br />
              <span className="italic text-[#0F766E]">{heroTitle.accent}</span>
            </h1>

            <p className="studio-reveal-delay-2 max-w-lg text-[15.5px] leading-[1.65] text-[#4B525B]">
              A spatial civic operating system crafted for Davangere — uniting an interactive 3D
              city twin, natural HD Satellite lane mapping, 360° Street View, AI morning waste
              arrival prediction, 108 emergency Green-Wave telemetry, and open-data{' '}
              <strong className="font-semibold text-[#111316]">CAG Report No. 11 of 2025</strong>{' '}
              audit proof.
            </p>

            <div className="studio-reveal-delay-2 flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/map"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[#111316] px-6 text-[13.5px] font-semibold text-[#F6F4EF] shadow-[0_14px_34px_-12px_rgba(17,19,22,0.55)] hover:bg-[#23272D]"
              >
                <Compass className="h-4 w-4 text-[#22C58B]" />
                <span>Launch Interactive 3D &amp; Satellite Map</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <a
                href="#live-atlas"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-[#111316]/[0.15] bg-white px-5 text-[13.5px] font-semibold text-[#111316] hover:border-[#111316]/35 hover:bg-[#FAF8F4]"
              >
                <Satellite className="h-4 w-4 text-[#0F766E]" />
                <span>Inspect Live Map Below</span>
              </a>
            </div>

            <div className="studio-reveal-delay-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#111316]/[0.09] pt-5 text-[12px] text-[#6E757E]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" />
                Zero fabricated government APIs
              </span>
              <Link
                href="/pitch"
                className="inline-flex items-center gap-1 font-semibold text-[#C2572D] hover:underline"
              >
                <span>5-Min Hackathon Judge Deck</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="studio-reveal-delay-2 lg:col-span-7">
            <DavangereHero3DScene mode={dioramaMode} onChangeMode={setDioramaMode} />
          </div>
        </section>

        {/* ==================== ARCHITECTURAL METRICS LEDGER ==================== */}
        <section className="grid grid-cols-2 gap-px overflow-hidden rounded-[22px] border border-[#111316]/[0.09] bg-[#111316]/[0.09] sm:grid-cols-4">
          {[
            {
              num: `${DAVANGERE_AREAS_ATLAS.length}`,
              label: 'Davangere Layouts & Wards',
              sub: 'Vidyanagara to KTJ Nagar & Shamanur',
            },
            {
              num: `${totalMappedLanes}+`,
              label: 'Mapped Roads & Interior Lanes',
              sub: 'Searchable with 1-tap 360° Street View',
            },
            {
              num: `${DAVANGERE_LANDMARKS.length}`,
              label: '3D Landmarks & SVG POI Badges',
              sub: 'Natural outlines · zero opaque blocks',
            },
            {
              num: `${BUS_ROUTES.length} · ${DEMO_AMBULANCE_FLEET.length}`,
              label: 'Bus Routes & 108 Ambulances',
              sub: 'Morning Waste-AI isolated on /waste',
            },
          ].map((stat) => (
            <div key={stat.label} className="bg-white px-5 py-5 sm:px-6 sm:py-6">
              <div className="font-editorial text-4xl leading-none text-[#111316] sm:text-[42px]">
                {stat.num}
              </div>
              <div className="mt-2.5 text-[12.5px] font-semibold text-[#111316]">{stat.label}</div>
              <div className="mt-0.5 text-[11px] text-[#6E757E]">{stat.sub}</div>
            </div>
          ))}
        </section>

        {/* ==================== SECTION 2: LIVE NATURAL SATELLITE, LANES & 360° STREET VIEW THEATER ==================== */}
        <section id="live-atlas" className="scroll-mt-20 py-16 lg:py-22">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
            <div>
              <div className="hud-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#0F766E]">
                LIVE GEOSPATIAL EXPLORER · NATURAL SATELLITE &amp; SVG LANDMARKS
              </div>
              <h2 className="font-editorial mt-2 text-4xl leading-[1.04] text-[#111316] sm:text-5xl">
                Every lane, landmark, and{' '}
                <span className="italic text-[#C2572D]">360° street view.</span>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const current =
                    FEATURED_SPOTS.find((s) => s.id === activeSpotId) ?? FEATURED_SPOTS[0]!;
                  setStreetModal({
                    coord: current.coord,
                    label: current.label,
                    mode: 'sv',
                  });
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#111316]/[0.14] bg-white px-4 text-xs font-semibold text-[#111316] hover:bg-[#FAF8F4]"
              >
                <Globe className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>360° Street View + API Key</span>
              </button>
              <Link
                href="/map"
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#111316] px-4 text-xs font-semibold text-[#F6F4EF] hover:bg-[#23272D]"
              >
                <span>Expand Full 3D Simulator</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#22C58B]" />
              </Link>
            </div>
          </div>

          {/* Crisp Landmark Quick-Fly Strip */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {FEATURED_SPOTS.map((spot) => {
              const active = activeSpotId === spot.id;
              return (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => {
                    setActiveSpotId(spot.id);
                    setFocusSpot({ coord: [...spot.coord], zoom: spot.zoom, seq: Date.now() });
                  }}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-all ${
                    active
                      ? 'bg-[#111316] text-[#F6F4EF] shadow-sm'
                      : 'border border-[#111316]/[0.1] bg-white text-[#4B525B] hover:border-[#111316]/25 hover:text-[#111316]'
                  }`}
                >
                  <MapPin
                    className={`h-3.5 w-3.5 ${active ? 'text-[#22C58B]' : 'text-[#78808A]'}`}
                  />
                  <span>{spot.label}</span>
                </button>
              );
            })}
          </div>

          {/* Architectural Rounded Map Theater Frame */}
          <div className="overflow-hidden rounded-[26px] border border-[#111316]/[0.12] bg-[#0D1014] shadow-[0_28px_70px_-24px_rgba(17,19,22,0.34)]">
            <PortalSatelliteMap
              title="Davangere HD Satellite · 37 Layouts · Natural SVG Landmarks"
              markers={mapMarkers}
              focusCoord={focusSpot}
              heightClass="h-[480px] sm:h-[540px]"
              onSelectMarker={(mk) => {
                setActiveSpotId(mk.id);
                setFocusSpot({ coord: [...mk.coordinate], zoom: 16.5, seq: Date.now() });
              }}
              onOpenStreetView={(coord, label, mode = 'sv') =>
                setStreetModal({ coord, label, mode })
              }
            />
          </div>
        </section>

        {/* ==================== SECTION 3: 4 DEDICATED SMART CITY MODULES (ARCHITECTURAL BENTO) ==================== */}
        <section className="border-t border-[#111316]/[0.09] py-16 lg:py-22">
          <div className="max-w-2xl pb-10">
            <div className="hud-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#C2572D]">
              DEDICATED MISSION PORTALS · ZERO CROWDED MENUS
            </div>
            <h2 className="font-editorial mt-2 text-4xl leading-[1.04] text-[#111316] sm:text-5xl">
              Four focused systems,{' '}
              <span className="italic text-[#0F766E]">one coherent city.</span>
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[#4B525B]">
              Morning municipal waste vehicles stay strictly separated on their dedicated Karnataka
              6:30–11:00 AM radar — never mixed into 24×7 city buses or 108 emergency traffic.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {/* 01 Waste-AI */}
            <Link href="/waste" className="group block">
              <TiltStudioCard className="h-full rounded-[24px] border border-[#111316]/[0.1] bg-white p-7 shadow-[0_10px_30px_-15px_rgba(17,19,22,0.08)] hover:border-[#0F766E]/40">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#0F766E]/10 text-[#0F766E]">
                      <Recycle className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="hud-mono text-[10px] font-semibold uppercase tracking-widest text-[#0F766E]">
                        01 · KARNATAKA AM SHIFT (06:30–11:00)
                      </div>
                      <h3 className="mt-0.5 text-xl font-bold tracking-[-0.02em] text-[#111316]">
                        Waste-AI Collection Radar
                      </h3>
                    </div>
                  </div>
                  <ArrowUpRight className="h-5 w-5 text-[#78808A] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#0F766E]" />
                </div>
                <p className="mt-4 text-[14px] leading-relaxed text-[#4B525B]">
                  Track door-to-door auto-tippers in 3D, HD Satellite, and 360° Street View. Pin
                  your current GPS, Home, or any Desired Lane and let Waste-AI predict the exact
                  arrival window and when to bring bins out.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {['3D & Satellite Map', 'Doorstep AI Coach', '360° Tipper View', 'GVP Hotspots'].map(
                    (tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-[#F6F4EF] px-3 py-1 text-[11px] font-medium text-[#4B525B]"
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>
              </TiltStudioCard>
            </Link>

            {/* 02 CityPulse CAG Audit */}
            <Link href="/citypulse" className="group block">
              <TiltStudioCard className="h-full rounded-[24px] border border-[#111316]/[0.1] bg-white p-7 shadow-[0_10px_30px_-15px_rgba(17,19,22,0.08)] hover:border-[#C2572D]/40">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#C2572D]/10 text-[#C2572D]">
                      <Activity className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="hud-mono text-[10px] font-semibold uppercase tracking-widest text-[#C2572D]">
                        02 · CAG REPORT NO. 11 OF 2025
                      </div>
                      <h3 className="mt-0.5 text-xl font-bold tracking-[-0.02em] text-[#111316]">
                        CityPulse Open-Data Audit
                      </h3>
                    </div>
                  </div>
                  <ArrowUpRight className="h-5 w-5 text-[#78808A] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#C2572D]" />
                </div>
                <p className="mt-4 text-[14px] leading-relaxed text-[#4B525B]">
                  Closed-loop civic accountability for MCC A Block footpaths, department SLAs,
                  Kundavada drain flood sentinels, and 1-click Open CSV / JSON downloads directly
                  from live local stores.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {[
                    `Index ${civicScore}/100`,
                    'Department SLAs',
                    '1-Click Open CSV',
                    'Satellite + 360°',
                  ].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-[#F6F4EF] px-3 py-1 text-[11px] font-medium text-[#4B525B]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </TiltStudioCard>
            </Link>

            {/* 03 108 Ambulance Fleet */}
            <Link href="/ambulance" className="group block">
              <TiltStudioCard className="h-full rounded-[24px] border border-[#111316]/[0.1] bg-white p-7 shadow-[0_10px_30px_-15px_rgba(17,19,22,0.08)] hover:border-[#C83E3B]/40">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#C83E3B]/10 text-[#C83E3B]">
                      <PhoneCall className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="hud-mono text-[10px] font-semibold uppercase tracking-widest text-[#C83E3B]">
                        03 · 24×7 EMERGENCY RESPONSE
                      </div>
                      <h3 className="mt-0.5 text-xl font-bold tracking-[-0.02em] text-[#111316]">
                        108 Ambulance Command Fleet
                      </h3>
                    </div>
                  </div>
                  <ArrowUpRight className="h-5 w-5 text-[#78808A] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#C83E3B]" />
                </div>
                <p className="mt-4 text-[14px] leading-relaxed text-[#4B525B]">
                  Real-time telemetry across 8 Davangere ambulances (Engaged vs. Standby), editable
                  direct unit test lines, official 108/112 dispatch links, and hospital Green-Wave
                  corridors to CG, Bapuji &amp; SSIMS.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {['8 Active Units', 'Green-Wave AI', 'Direct Unit Call', 'Hospital Corridors'].map(
                    (tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-[#F6F4EF] px-3 py-1 text-[11px] font-medium text-[#4B525B]"
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>
              </TiltStudioCard>
            </Link>

            {/* 04 3D Twin & 37-Area Atlas */}
            <Link href="/map" className="group block">
              <TiltStudioCard className="h-full rounded-[24px] border border-[#111316]/[0.1] bg-[#111316] p-7 text-[#F6F4EF] shadow-[0_18px_40px_-18px_rgba(17,19,22,0.55)] hover:border-[#22C58B]/50">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#22C58B]/15 text-[#22C58B]">
                      <Layers className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="hud-mono text-[10px] font-semibold uppercase tracking-widest text-[#22C58B]">
                        04 · FULL-SCREEN SPATIAL WORKSPACE
                      </div>
                      <h3 className="mt-0.5 text-xl font-bold tracking-[-0.02em] text-white">
                        3D Digital Twin &amp; 37-Area Atlas
                      </h3>
                    </div>
                  </div>
                  <ArrowUpRight className="h-5 w-5 text-[#9DA4AE] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#22C58B]" />
                </div>
                <p className="mt-4 text-[14px] leading-relaxed text-[#B8C0CA]">
                  Step into the full interactive 3D Davangere simulator with 14 bus routes, 24
                  buses, “We are inside the bus” boarding guide, BESCOM 1912 power outage hub,
                  Walk-Safe Indian Road AI, and every layout &amp; lane.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {['3D City Simulator', '14 Bus Routes', 'BESCOM 1912 Hub', '⌘K Command'].map(
                    (tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-white/[0.12] bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-[#D6DCE2]"
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>
              </TiltStudioCard>
            </Link>
          </div>
        </section>

        {/* ==================== SECTION 4: CLOSED-LOOP CAG FOOTPATH EVIDENCE GALLERY ==================== */}
        <section className="border-t border-[#111316]/[0.09] py-16 lg:py-22">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              <div className="hud-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#C2572D]">
                VERIFIABLE CIVIC IMPACT · CLOSED-LOOP PROOF
              </div>
              <h2 className="font-editorial text-4xl leading-[1.04] text-[#111316] sm:text-5xl">
                From CAG footpath audit to{' '}
                <span className="italic text-[#0F766E]">citizen-verified fix.</span>
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[#4B525B]">
                Explicitly grounded in <strong className="text-[#111316]">CAG Report No. 11 of 2025</strong>{' '}
                (tabled 29 Jan 2026) documenting post-construction utility encroachments on the MCC
                A Block water tank footpath. Citizens report defects with EXIF/AI verification,
                track SLA resolution, and confirm clearance on-site.
              </p>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="rounded-2xl border border-[#111316]/[0.09] bg-white p-4">
                  <div className="hud-mono text-2xl font-bold text-[#111316]">
                    {civicScore}
                    <span className="text-sm font-normal text-[#78808A]">/100</span>
                  </div>
                  <div className="mt-1 text-xs font-medium text-[#4B525B]">
                    Live CityPulse Index
                  </div>
                </div>
                <div className="rounded-2xl border border-[#111316]/[0.09] bg-white p-4">
                  <div className="hud-mono text-2xl font-bold text-[#0F766E]">
                    ≥ 1.5m
                  </div>
                  <div className="mt-1 text-xs font-medium text-[#4B525B]">
                    IRC-103 Pedestrian Target
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/map?focus=cag"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[#111316] px-5 text-xs font-semibold text-[#F6F4EF] hover:bg-[#23272D]"
                >
                  <span>Inspect MCC A Block in 3D</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#22C58B]" />
                </Link>
                <Link
                  href="/pitch"
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-[#111316]/[0.14] bg-white px-5 text-xs font-semibold text-[#111316] hover:bg-[#FAF8F4]"
                >
                  <Trophy className="h-3.5 w-3.5 text-[#C2572D]" />
                  <span>Open 1st-Place Stage Deck</span>
                </Link>
              </div>
            </div>

            {/* Interactive Before / After Photographic Evidence Frame */}
            <div className="rounded-[26px] border border-[#111316]/[0.1] bg-white p-4 shadow-[0_24px_60px_-28px_rgba(17,19,22,0.2)] sm:p-5 lg:col-span-7">
              <div className="mb-3 flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#111316]">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#0F766E]" />
                  Interactive Before / After Evidence Slider
                </span>
                <span className="hud-mono text-[10px] text-[#78808A]">
                  WARD 18 · MCC A BLOCK · DRAG TO COMPARE
                </span>
              </div>

              <div className="relative h-[280px] w-full overflow-hidden rounded-[18px] bg-[#111316] sm:h-[340px]">
                <img
                  src="/real-media/roadtrace/mcc-footpath-before.jpg"
                  alt="Before: MCC A Block footpath obstruction"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
                >
                  <img
                    src="/real-media/roadtrace/mcc-footpath-after.jpg"
                    alt="After: Cleared IRC-103 compliant footpath corridor"
                    className="h-full w-full object-cover"
                  />
                </div>

                {/* Vertical Divider Handle */}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_16px_rgba(0,0,0,0.65)]"
                  style={{ left: `${sliderPct}%` }}
                >
                  <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-[#111316]/90 text-xs font-bold text-white shadow-lg">
                    ⇄
                  </div>
                </div>

                <span className="hud-mono absolute left-3 top-3 rounded-full bg-[#0F766E] px-2.5 py-1 text-[10px] font-bold text-white shadow">
                  AFTER · IRC-103 CLEAR
                </span>
                <span className="hud-mono absolute right-3 top-3 rounded-full bg-[#C83E3B] px-2.5 py-1 text-[10px] font-bold text-white shadow">
                  BEFORE · CAG AUDIT
                </span>
              </div>

              <div className="mt-3 flex items-center gap-3">
                <span className="hud-mono text-[10px] font-semibold text-[#C83E3B]">BEFORE</span>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={sliderPct}
                  onChange={(e) => setSliderPct(Number(e.target.value))}
                  aria-label="Compare before and after footpath remediation"
                  className="h-1.5 flex-1 cursor-pointer accent-[#0F766E]"
                />
                <span className="hud-mono text-[10px] font-semibold text-[#0F766E]">AFTER</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ==================== ARCHITECTURAL FOOTER ==================== */}
      <footer className="border-t border-[#111316]/[0.09] bg-[#EFECE5]/65">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-xs text-[#6E757E] sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#111316] text-[10px] font-bold text-[#F6F4EF]">
              D1
            </span>
            <span>
              <strong className="text-[#111316]">DAVANGERE ONE</strong> · Spatial Civic Intelligence
              for Davangere, Karnataka
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/map" className="hover:text-[#111316]">
              3D City Map
            </Link>
            <Link href="/waste" className="hover:text-[#111316]">
              Waste-AI (AM)
            </Link>
            <Link href="/citypulse" className="hover:text-[#111316]">
              CityPulse
            </Link>
            <Link href="/ambulance" className="hover:text-[#111316]">
              108 Fleet
            </Link>
            <Link href="/pitch" className="hover:text-[#111316]">
              Stage Pitch
            </Link>
            <span className="hud-mono rounded-full border border-[#111316]/[0.1] bg-white px-2.5 py-0.5 text-[10px] text-[#4B525B]">
              DEMO SIM + LIVE LOCAL STORE
            </span>
          </div>
        </div>
      </footer>

      {/* Shared 360° Google Street View, HD Satellite & Optional Google API Key Modal */}
      <GeoSatelliteStreetModal
        target={
          streetModal
            ? {
                coordinate: streetModal.coord,
                label: streetModal.label,
                initialMode: streetModal.mode,
              }
            : null
        }
        onClose={() => setStreetModal(null)}
      />

      {/* Global Ctrl+K / ⌘K Universal Spotlight Search */}
      <CommandSpotlight
        open={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        vehicles={previewVehicles}
        onFlyTo={(coord, zoom) => {
          setFocusSpot({ coord: [...coord], zoom: zoom ?? 16.2, seq: Date.now() });
          document.getElementById('live-atlas')?.scrollIntoView({ behavior: 'smooth' });
        }}
        onOpenSatelliteAt={(coord, zoom) => {
          setFocusSpot({ coord: [...coord], zoom: zoom ?? 16.4, seq: Date.now() });
          document.getElementById('live-atlas')?.scrollIntoView({ behavior: 'smooth' });
        }}
        onOpenStreetView={(coord, label) => {
          setStreetModal({ coord, label, mode: 'sv' });
        }}
        onInspectLandmark={(lmId) => {
          const lm = DAVANGERE_LANDMARKS.find((l) => l.id === lmId);
          if (lm) {
            setFocusSpot({ coord: [...lm.coordinate], zoom: 16.5, seq: Date.now() });
            document.getElementById('live-atlas')?.scrollIntoView({ behavior: 'smooth' });
          }
        }}
        onSelectBus={() => {
          window.location.assign('/map?tab=insideBus');
        }}
        onOpenAtlas={() => {
          window.location.assign('/map?tab=atlas');
        }}
      />
    </div>
  );
}
