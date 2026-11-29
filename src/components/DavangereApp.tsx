'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bus,
  CheckCircle2,
  Compass,
  Footprints,
  Info,
  MapPin,
  PhoneCall,
  Users,
} from 'lucide-react';
import {
  BUS_ROUTES,
  BUS_STOP_PASSPORTS,
  DEMO_VEHICLE_SEEDS,
  ROAD_SEGMENTS,
  SEED_DEMO_REPORTS,
} from '@/data/davangereGeo';
import {
  DemoBusSimulationProvider,
  NullLiveBusProvider,
} from '@/domain/busProvider';
import type {
  BusStopPassport,
  CivicReport,
  LngLat,
  RoadSegment,
} from '@/domain/types';
import { useLocale } from '@/i18n/LocaleContext';
import { AppHeader, type AppView } from './AppHeader';
import { BusRadarPanel } from './BusRadarPanel';
import { CityPulseView } from './CityPulseView';
import { CommunityView } from './CommunityView';
import { Davangere3DMap } from './Davangere3DMap';
import { EmergencyView } from './EmergencyView';
import { PresentationTourBar } from './PresentationTourBar';
import { StreetToSeatView } from './StreetToSeatView';
import { DataStatusBadge, ReportStatusBadge } from './ui/StatusBadge';

export function DavangereApp({ initialReports }: { initialReports: CivicReport[] }) {
  const { setLocale, t } = useLocale();
  const [activeView, setActiveView] = useState<AppView>('home');
  const [reports, setReports] = useState<CivicReport[]>(
    initialReports.length > 0 ? initialReports : SEED_DEMO_REPORTS
  );

  // Bus Radar simulation state
  const [dataMode, setDataMode] = useState<'live' | 'demo'>('demo');
  const [simSeconds, setSimSeconds] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [selectedBusId, setSelectedBusId] = useState<string | null>('demo-bus-1');
  const [followBusId, setFollowBusId] = useState<string | null>(null);
  const [selectedStop, setSelectedStop] = useState<BusStopPassport | null>(null);
  const [selectedSegment, setSelectedSegment] = useState<RoadSegment | null>(null);
  const [focusCoord, setFocusCoord] = useState<LngLat | null>(null);

  // Presentation tour state
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);

  const liveProvider = useMemo(() => new NullLiveBusProvider(), []);
  const demoProvider = useMemo(
    () => new DemoBusSimulationProvider(BUS_ROUTES, BUS_STOP_PASSPORTS, DEMO_VEHICLE_SEEDS),
    []
  );

  // Smooth simulation tick (every 500ms so markers glide cleanly without heavy React renders)
  useEffect(() => {
    if (!isPlaying || dataMode !== 'demo') return;
    const interval = setInterval(() => {
      setSimSeconds((prev) => prev + 0.5 * speedMultiplier * 4);
    }, 500);
    return () => clearInterval(interval);
  }, [isPlaying, dataMode, speedMultiplier]);

  const vehicles = useMemo(() => {
    if (dataMode === 'live') return liveProvider.getVehicles();
    return demoProvider.getVehicles(simSeconds);
  }, [dataMode, liveProvider, demoProvider, simSeconds]);

  const handleReportCreated = (created: CivicReport) => {
    setReports((prev) => [created, ...prev]);
  };

  const handleReportUpdated = (updated: CivicReport) => {
    setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  const handleSelectBus = (busId: string) => {
    setSelectedBusId(busId);
    setSelectedStop(null);
    setSelectedSegment(null);
  };

  const handleToggleFollow = (busId: string) => {
    setFollowBusId((prev) => (prev === busId ? null : busId));
  };

  const handleLocateOnMap = (coord: LngLat) => {
    setActiveView('city3d');
    setFocusCoord([...coord]);
  };

  // Guided 10-step judge demo orchestration
  const applyTourStep = (index: number) => {
    setTourStep(index);
    setFollowBusId(null);
    switch (index) {
      case 0:
        setLocale('en');
        setActiveView('home');
        break;
      case 1:
        setActiveView('city3d');
        setSelectedStop(null);
        setSelectedSegment(null);
        break;
      case 2:
        setActiveView('city3d');
        setDataMode('demo');
        setIsPlaying(true);
        break;
      case 3:
        setActiveView('city3d');
        setDataMode('demo');
        setSelectedBusId('demo-bus-1');
        setFollowBusId('demo-bus-1');
        break;
      case 4: {
        setActiveView('city3d');
        const jayadeva = BUS_STOP_PASSPORTS.find((s) => s.id === 'stop-jayadeva') ?? null;
        setSelectedStop(jayadeva);
        if (jayadeva) setFocusCoord([...jayadeva.coordinate]);
        break;
      }
      case 5:
        setActiveView('streetToSeat');
        break;
      case 6:
        setActiveView('cityPulse');
        break;
      case 7:
        setActiveView('community');
        break;
      case 8:
        setActiveView('emergency');
        break;
      case 9:
        setActiveView('home');
        setLocale('kn');
        break;
      default:
        break;
    }
  };

  const surveyedCount = ROAD_SEGMENTS.filter((s) => s.surveyed).length;

  return (
    <div className="min-h-screen bg-[#F4F5F1] text-[#172B3A]">
      <AppHeader
        activeView={activeView}
        onSelectView={(v) => {
          setActiveView(v);
          setFollowBusId(null);
        }}
        presentationOpen={presentationOpen}
        onTogglePresentation={() => {
          const next = !presentationOpen;
          setPresentationOpen(next);
          if (next) applyTourStep(0);
        }}
      />

      <main className={presentationOpen ? 'pb-28' : 'pb-12'}>
        {/* ==================== HOMEPAGE ==================== */}
        {activeView === 'home' && (
          <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
            {/* Hero Map-Led Split */}
            <section className="grid items-stretch gap-6 lg:grid-cols-12">
              <div className="flex flex-col justify-between rounded-2xl border border-[#D5DBD6] bg-white p-6 shadow-sm lg:col-span-5 lg:p-8">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E3F1EE] px-3 py-1 text-xs font-semibold text-[#14705F]">
                      <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.hero.eyebrow}
                    </span>
                    <DataStatusBadge status="DEMO_SIMULATED" compact />
                  </div>

                  <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-[#172B3A] lg:text-5xl">
                    {t.hero.headline}
                  </h1>
                  <p className="mt-3 text-base leading-relaxed text-[#4A5B68]">
                    {t.hero.subheadline}
                  </p>

                  {/* Primary & Secondary Actions */}
                  <div className="mt-6 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveView('city3d')}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#14705F] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#0F594B]"
                    >
                      <span>{t.hero.primaryCta}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBusId('demo-bus-1');
                        setActiveView('city3d');
                      }}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-[#172B3A] bg-white px-5 py-3 text-sm font-bold text-[#172B3A] hover:bg-[#F4F5F1]"
                    >
                      <Bus className="h-4 w-4 text-[#14705F]" />
                      <span>{t.hero.secondaryCta}</span>
                    </button>
                  </div>
                </div>

                {/* Honest Corridor Telemetry (computed from actual records) */}
                <div className="mt-8 space-y-3 border-t border-[#D5DBD6] pt-5">
                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-xl bg-[#F4F5F1] p-2.5">
                      <div className="text-lg font-extrabold text-[#172B3A]">
                        {surveyedCount}/{ROAD_SEGMENTS.length}
                      </div>
                      <div className="text-[11px] font-medium text-[#4A5B68]">
                        Streets Audited
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F4F5F1] p-2.5">
                      <div className="text-lg font-extrabold text-[#172B3A]">
                        {BUS_STOP_PASSPORTS.length}
                      </div>
                      <div className="text-[11px] font-medium text-[#4A5B68]">
                        Stop Passports
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F4F5F1] p-2.5">
                      <div className="text-lg font-extrabold text-[#14705F]">
                        {vehicles.length}
                      </div>
                      <div className="text-[11px] font-medium text-[#4A5B68]">
                        Demo Buses
                      </div>
                    </div>
                  </div>

                  <p className="flex items-start gap-2 rounded-xl bg-[#FCF1DE] px-3 py-2 text-xs text-[#172B3A]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#172B3A]" />
                    <span>{t.hero.corridorNotice}</span>
                  </p>
                </div>
              </div>

              {/* Large Interactive 3D Davangere Map Preview */}
              <div className="lg:col-span-7">
                <Davangere3DMap
                  vehicles={vehicles}
                  reports={reports}
                  selectedBusId={selectedBusId}
                  followBusId={null}
                  selectedStopId={null}
                  selectedReportId={null}
                  compact
                  onSelectBus={(busId) => {
                    handleSelectBus(busId);
                    setActiveView('city3d');
                  }}
                  onSelectStop={(stop) => {
                    setSelectedStop(stop);
                    setFocusCoord([...stop.coordinate]);
                    setActiveView('city3d');
                  }}
                  onSelectReport={() => setActiveView('cityPulse')}
                />
              </div>
            </section>

            {/* Three Main Product Pillars */}
            <section className="mt-8">
              <h2 className="text-lg font-bold text-[#172B3A]">{t.features.sectionTitle}</h2>
              <div className="mt-4 grid gap-4 md:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setActiveView('city3d')}
                  className="group rounded-2xl border border-[#D5DBD6] bg-white p-5 text-left shadow-sm transition-colors hover:border-[#14705F]"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E3F1EE] text-[#14705F]">
                    <Bus className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-[#172B3A] group-hover:text-[#14705F]">
                    {t.features.f1Title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#4A5B68]">
                    {t.features.f1Desc}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveView('streetToSeat')}
                  className="group rounded-2xl border border-[#D5DBD6] bg-white p-5 text-left shadow-sm transition-colors hover:border-[#14705F]"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E3F1EE] text-[#14705F]">
                    <Footprints className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-[#172B3A] group-hover:text-[#14705F]">
                    {t.features.f2Title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#4A5B68]">
                    {t.features.f2Desc}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveView('cityPulse')}
                  className="group rounded-2xl border border-[#D5DBD6] bg-white p-5 text-left shadow-sm transition-colors hover:border-[#14705F]"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E3F1EE] text-[#14705F]">
                    <Activity className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-[#172B3A] group-hover:text-[#14705F]">
                    {t.features.f3Title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#4A5B68]">
                    {t.features.f3Desc}
                  </p>
                </button>
              </div>
            </section>

            {/* Community Activity Preview + Emergency Strip */}
            <section className="mt-8 grid gap-5 lg:grid-cols-12">
              <div className="rounded-2xl border border-[#D5DBD6] bg-white p-5 shadow-sm lg:col-span-8">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-2 text-base font-bold text-[#172B3A]">
                    <Users className="h-4 w-4 text-[#14705F]" /> {t.community.title}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveView('community')}
                    className="text-xs font-bold text-[#14705F] hover:underline"
                  >
                    Open Community →
                  </button>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {reports.slice(0, 2).map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-xl border border-[#D5DBD6] bg-[#F4F5F1] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <ReportStatusBadge status={rep.status} />
                        <DataStatusBadge status={rep.statusLabel} compact />
                      </div>
                      <h3 className="mt-2 text-sm font-bold text-[#172B3A]">{rep.title}</h3>
                      <p className="mt-1 flex items-center gap-1 text-xs text-[#4A5B68]">
                        <MapPin className="h-3.5 w-3.5 text-[#14705F]" /> {rep.locationLabel}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border-2 border-[#B42318]/40 bg-white p-5 shadow-sm lg:col-span-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#B42318]">
                    <PhoneCall className="h-4 w-4" /> {t.emergency.title}
                  </span>
                  <h2 className="mt-2 text-lg font-bold text-[#172B3A]">
                    108 Arogya Kavacha & Davangere Hospitals
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4A5B68]">
                    {t.emergency.honestyBanner}
                  </p>
                </div>
                <div className="mt-4 flex gap-2">
                  <a
                    href="tel:108"
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#B42318] px-4 py-2 text-sm font-bold text-white hover:bg-[#911C13]"
                  >
                    <PhoneCall className="h-4 w-4" /> 108
                  </a>
                  <button
                    type="button"
                    onClick={() => setActiveView('emergency')}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-[#D5DBD6] bg-[#F4F5F1] px-4 py-2 text-xs font-bold text-[#172B3A] hover:bg-[#E3F1EE]"
                  >
                    All Contacts →
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ==================== 3D CITY & BUS RADAR ==================== */}
        {activeView === 'city3d' && (
          <section className="mx-auto max-w-[1440px] px-4 py-5 lg:px-6">
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <Davangere3DMap
                  vehicles={vehicles}
                  reports={reports}
                  selectedBusId={selectedBusId}
                  followBusId={followBusId}
                  selectedStopId={selectedStop?.id ?? null}
                  selectedReportId={null}
                  focusCoordinate={focusCoord}
                  onSelectBus={handleSelectBus}
                  onSelectStop={(stop) => {
                    setSelectedStop(stop);
                    setSelectedSegment(null);
                    setFocusCoord([...stop.coordinate]);
                  }}
                  onSelectSegment={(seg) => {
                    setSelectedSegment(seg);
                    setSelectedStop(null);
                  }}
                  onSelectReport={() => setActiveView('cityPulse')}
                />
              </div>
              <div className="lg:col-span-4">
                <BusRadarPanel
                  dataMode={dataMode}
                  onChangeDataMode={(m) => {
                    setDataMode(m);
                    setFollowBusId(null);
                  }}
                  vehicles={vehicles}
                  selectedBusId={selectedBusId}
                  followBusId={followBusId}
                  selectedStop={selectedStop}
                  selectedSegment={selectedSegment}
                  isPlaying={isPlaying}
                  speedMultiplier={speedMultiplier}
                  onTogglePlay={() => setIsPlaying((p) => !p)}
                  onReplay={() => {
                    setSimSeconds(0);
                    setIsPlaying(true);
                  }}
                  onChangeSpeed={setSpeedMultiplier}
                  onSelectBus={handleSelectBus}
                  onToggleFollow={handleToggleFollow}
                  onClearSelection={() => {
                    setSelectedStop(null);
                    setSelectedSegment(null);
                  }}
                />
              </div>
            </div>
          </section>
        )}

        {/* ==================== STREET-TO-SEAT ==================== */}
        {activeView === 'streetToSeat' && (
          <StreetToSeatView vehicles={vehicles} reports={reports} />
        )}

        {/* ==================== CITYPULSE ==================== */}
        {activeView === 'cityPulse' && (
          <CityPulseView
            vehicles={vehicles}
            reports={reports}
            onReportUpdated={handleReportUpdated}
          />
        )}

        {/* ==================== COMMUNITY ==================== */}
        {activeView === 'community' && (
          <CommunityView
            reports={reports}
            onReportCreated={handleReportCreated}
            onReportUpdated={handleReportUpdated}
          />
        )}

        {/* ==================== EMERGENCY ==================== */}
        {activeView === 'emergency' && (
          <EmergencyView onLocateOnMap={handleLocateOnMap} />
        )}
      </main>

      {/* Honest Civic Footer */}
      <footer className="border-t border-[#D5DBD6] bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-[#4A5B68] lg:px-6">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#14705F]" />
            <span>
              <strong className="text-[#172B3A]">{t.brand.name}</strong> — {t.brand.tagline}
            </span>
          </div>
          <div>
            Independent civic prototype · Pilot corridor only · No live DSCL GPS feed claimed ·
            Map data © OpenStreetMap / OpenFreeMap
          </div>
        </div>
      </footer>

      {presentationOpen && (
        <PresentationTourBar
          currentStepIndex={tourStep}
          onSelectStep={applyTourStep}
          onClose={() => setPresentationOpen(false)}
        />
      )}
    </div>
  );
}
