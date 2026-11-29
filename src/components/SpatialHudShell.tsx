'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Bus,
  Crosshair,
  ExternalLink,
  Globe,
  Landmark,
  Map as MapIcon,
  MapPin,
  PanelLeftOpen,
  PhoneCall,
  Play,
  Presentation,
  Satellite,
  Search,
  Siren,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BUS_ROUTES,
  BUS_STOP_PASSPORTS,
  CORRIDOR_NODES,
  DAVANGERE_CENTER,
  DAVANGERE_LANDMARKS,
  DEMO_AMBULANCE_FLEET,
  DEMO_VEHICLE_SEEDS,
  ROAD_SEGMENTS,
  SEED_DEMO_REPORTS,
  SEED_LOST_FOUND,
  getLandmarkGeoAccuracy,
  type IncidentScenarioId,
} from '@/data/davangereGeo';
import {
  DAVANGERE_WASTE_FLEET_SEEDS,
  DAVANGERE_WASTE_STREETS,
  SEED_GVP_HOTSPOTS,
  SEED_MISSED_COLLECTIONS,
  SEED_UTILITY_NOTICES,
} from '@/data/davangereWasteData';
import {
  cumulativeDistances,
  DemoBusSimulationProvider,
  haversineMeters,
  interpolateAlongLine,
} from '@/domain/busProvider';
import { findCorridorRoute, type RoutingMode } from '@/domain/routing';
import type { LiveSimTelemetry } from '@/domain/trafficSimulator';
import { planTransitJourneys } from '@/domain/transitPlanner';
import type {
  BusStopPassport,
  BusVehicleState,
  CityAiMode,
  CivicReport,
  GarbageVulnerablePoint,
  LngLat,
  Locale,
  LostFoundItem,
  MapVisualMode,
  QualityTier,
} from '@/domain/types';
import { DemoWasteSimulationProvider } from '@/domain/wasteProvider';
import type {
  CollectionVerificationState,
  MapLayerVisibility,
  MissedCollectionTicket,
  UtilityOutageNotice,
  WasteDataMode,
  WasteOpsOverrideState,
  WasteVehicleState,
} from '@/domain/wasteTypes';
import { useLocale } from '@/i18n/LocaleContext';
import { CommandSpotlight } from './CommandSpotlight';
import {
  DavangereThreeGameWorld,
  type FrontBusSighting,
  type SimViewMode,
  type ThreeCameraTelemetry,
  type ThreeSkyMood,
  type ThreeWorldFocusTarget,
  type UserStreetLocation,
} from './DavangereThreeGameWorld';
import { GisCartographyOverlay } from './GisCartographyOverlay';
import { HudBottomBar } from './HudBottomBar';
import {
  HudTelemetryDrawer,
  type CivicSubTab,
  type SimpleTab,
} from './HudTelemetryDrawer';
import { SpatialCityCanvas, type CameraTarget } from './SpatialCityCanvas';
import { StudioCinemaHero } from './StudioCinemaHero';

const LOCALES: Array<{ code: Locale; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'kn', label: 'ಕ' },
  { code: 'hi', label: 'हि' },
];

const INITIAL_TELEMETRY: LiveSimTelemetry = {
  avgBusSpeedKmh: 16,
  avgTrafficSpeedKmh: 15,
  queuedVehicles: 14,
  activeGreenWaves: 0,
  estimatedBusWaitMin: 22,
  ambulanceEtaMin: 11.5,
  co2RateGramsPerMin: 451,
};

const WASTE_DEMO_PROGRESS_STEPS: Array<{
  progress: number;
  verification: CollectionVerificationState;
}> = [
  { progress: 0.14, verification: 'unverified' },
  { progress: 0.24, verification: 'unverified' },
  { progress: 0.36, verification: 'unverified' },
  { progress: 0.45, verification: 'unverified' },
  { progress: 0.5, verification: 'unverified' },
  { progress: 0.56, verification: 'stopped_at_street' },
  { progress: 0.58, verification: 'worker_confirmed' },
  { progress: 0.64, verification: 'household_confirmed' },
];

export function SpatialHudShell({
  initialReports,
  initialLostFound,
  initialWasteMissedTickets,
  initialWasteOpsState,
  initialGvpHotspots,
  initialUtilityNotices,
}: {
  initialReports: CivicReport[];
  initialLostFound: LostFoundItem[];
  initialWasteMissedTickets?: MissedCollectionTicket[];
  initialWasteOpsState?: WasteOpsOverrideState;
  initialGvpHotspots?: GarbageVulnerablePoint[];
  initialUtilityNotices?: UtilityOutageNotice[];
}) {
  const { locale, setLocale, t } = useLocale();

  const [visualMode, setVisualMode] = useState<MapVisualMode>('game3d');
  const [googleMapPreview, setGoogleMapPreview] = useState<{
    coordinate: LngLat;
    label: string;
    mapType: 'sv' | 'k' | 'm';
  } | null>(null);
  const [googleApiKey, setGoogleApiKey] = useState<string>(
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? ''
  );
  const [showApiKeyBox, setShowApiKeyBox] = useState<boolean>(false);
  const [apiKeyDraft, setApiKeyDraft] = useState<string>('');
  const [aiMode, setAiMode] = useState<CityAiMode>('normal');
  const [skyMood, setSkyMood] = useState<ThreeSkyMood>('day');
  const [simViewMode, setSimViewMode] = useState<SimViewMode>('aerial');
  const [quality] = useState<QualityTier>('high');
  const [incidentId, setIncidentId] = useState<IncidentScenarioId>('none');

  const [userLocation, setUserLocation] = useState<UserStreetLocation>({
    coordinate: [75.9212, 14.4633],
    label: 'Jayadeva Circle Smart Shelter',
    isRealGps: false,
    seq: 1,
  });
  const [frontBus, setFrontBus] = useState<FrontBusSighting | null>(null);

  // Open on 3D Sim tab so user immediately sees Drive Mode + Sky Mood + Landmarks + Normal vs AI!
  const [activeTab, setActiveTab] = useState<SimpleTab>('sim');
  const [civicSubTab, setCivicSubTab] = useState<CivicSubTab>('emergency');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [spotlightOpen, setSpotlightOpen] = useState<boolean>(false);
  const [cinemaOpen, setCinemaOpen] = useState<boolean>(false);
  const [activeSpot, setActiveSpot] = useState<{ coord: LngLat; label: string }>({
    coord: [75.9212, 14.4633],
    label: 'Jayadeva Circle · Davangere City Heart',
  });
  const [resetNorthSeq, setResetNorthSeq] = useState<number>(0);
  const [cameraTelemetry, setCameraTelemetry] = useState<{
    coordinate: LngLat;
    bearingDeg: number;
    altitudeMeters: number;
    fps?: number;
  }>({
    coordinate: DAVANGERE_CENTER,
    bearingDeg: 0,
    altitudeMeters: 740,
    fps: 60,
  });

  const handleThreeCameraTelemetry = useCallback((t: ThreeCameraTelemetry) => {
    setCameraTelemetry(t);
  }, []);

  const handleMapCameraTelemetry = useCallback(
    (t: { coordinate: LngLat; bearingDeg: number; altitudeMeters: number }) => {
      setCameraTelemetry({ ...t, fps: undefined });
    },
    []
  );

  const dismissCinema = useCallback(() => {
    setCinemaOpen(false);
    try {
      window.sessionStorage.setItem('dvg_studio_cinema_v2', '1');
    } catch {
      // ignore sessionStorage error
    }
  }, []);

  // Global Cmd+K / Ctrl+K Spotlight Command Palette shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSpotlightOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [tripOriginId, setTripOriginId] = useState<string>('stop-railway');
  const [tripDestId, setTripDestId] = useState<string>('stop-glasshouse');
  const [selectedItineraryId, setSelectedItineraryId] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [replaySeq, setReplaySeq] = useState<number>(0);
  const [vehicles, setVehicles] = useState<BusVehicleState[]>([]);
  const [selectedBusId, setSelectedBusId] = useState<string | null>('demo-bus-1');
  const [followBusId, setFollowBusId] = useState<string | null>(null);
  const [selectedStop, setSelectedStop] = useState<BusStopPassport | null>(null);

  const [greenWaveActive, setGreenWaveActive] = useState<boolean>(true);
  const [ambulanceProgress, setAmbulanceProgress] = useState<number>(0);
  const [selectedAmbulanceId, setSelectedAmbulanceId] = useState<string | null>('amb-108-1');
  const [liveAmbulanceCoords, setLiveAmbulanceCoords] = useState<Record<string, LngLat>>({});
  const [ambulancePopupOpen, setAmbulancePopupOpen] = useState<boolean>(false);
  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string | null>(null);
  const [customAmbulancePhones, setCustomAmbulancePhones] = useState<Record<string, string>>({});
  const [popupEditingPhone, setPopupEditingPhone] = useState<boolean>(false);
  const [popupPhoneDraft, setPopupPhoneDraft] = useState<string>('');
  const [liveTelemetry, setLiveTelemetry] = useState<LiveSimTelemetry>(INITIAL_TELEMETRY);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('dvg_custom_amb_phones');
      if (saved) setCustomAmbulancePhones(JSON.parse(saved) as Record<string, string>);
      const savedKey = window.localStorage.getItem('dvg_google_maps_api_key');
      if (savedKey && !process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) {
        setGoogleApiKey(savedKey);
      }
      const savedHome = window.localStorage.getItem('dvg_saved_home_street_id');
      if (savedHome && DAVANGERE_WASTE_STREETS.some((s) => s.id === savedHome)) {
        setSavedHomeStreetId(savedHome);
        setSelectedWasteStreetId(savedHome);
      }
      // Deep-link support from Flagship Overview (/), /citypulse, /ambulance & /emergency portals
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (
        tabParam === 'atlas' ||
        tabParam === 'trip' ||
        tabParam === 'insideBus' ||
        tabParam === 'sim' ||
        tabParam === 'waste' ||
        tabParam === 'utilities' ||
        tabParam === 'civic'
      ) {
        setActiveTab(tabParam);
        setDrawerOpen(true);
      }
      const subParam = params.get('sub');
      if (
        subParam === 'emergency' ||
        subParam === 'walkSafe' ||
        subParam === 'cityPulse' ||
        subParam === 'community'
      ) {
        setCivicSubTab(subParam);
      }
      if (params.get('focus') === 'cag') {
        setVisualMode('game3d');
        setSimViewMode('aerial');
        setActiveTab('civic');
        setCivicSubTab('cityPulse');
        setSelectedReportId('rep-cag-mcc-footpath');
        setDrawerOpen(true);
        setThreeFocusTarget({
          coordinate: [75.9144, 14.4552],
          dist: 52,
          seq: Date.now(),
        });
      }
      if (params.get('tour') === '1') {
        setTourOpen(true);
        setTourStepIndex(0);
        setVisualMode('game3d');
        setSimViewMode('aerial');
        setActiveTab('civic');
        setCivicSubTab('cityPulse');
        setSelectedReportId('rep-cag-mcc-footpath');
        setDrawerOpen(true);
        setThreeFocusTarget({
          coordinate: [75.9144, 14.4552],
          dist: 52,
          seq: Date.now() + 1,
        });
      }
      const ambParam = params.get('ambulance');
      if (ambParam) {
        const unit = DEMO_AMBULANCE_FLEET.find((a) => a.id === ambParam);
        if (unit) {
          setVisualMode('game3d');
          setSelectedAmbulanceId(unit.id);
          setAmbulancePopupOpen(true);
          setActiveTab('civic');
          setCivicSubTab('emergency');
          setThreeFocusTarget({
            coordinate: [...unit.coordinate],
            ambulanceId: unit.id,
            dist: 46,
            seq: Date.now(),
          });
        }
      }
      // Show cinematic live 3D orbital entrance once per browser session unless deep-linked
      const hasDeepLink = Boolean(
        tabParam || params.get('focus') || params.get('tour') || ambParam
      );
      if (!hasDeepLink && window.sessionStorage.getItem('dvg_studio_cinema_v2') !== '1') {
        setCinemaOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleUpdateAmbulancePhone = useCallback((ambulanceId: string, phone: string) => {
    setCustomAmbulancePhones((prev) => {
      const next = { ...prev, [ambulanceId]: phone };
      try {
        window.localStorage.setItem('dvg_custom_amb_phones', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const [fromNodeId, setFromNodeId] = useState<string>('node-ksrtc');
  const [toNodeId, setToNodeId] = useState<string>('node-chigateri');
  const [routingMode, setRoutingMode] = useState<RoutingMode>('easier_walking');

  const [reports, setReports] = useState<CivicReport[]>(
    initialReports.length > 0 ? initialReports : SEED_DEMO_REPORTS
  );
  const [selectedReportId, setSelectedReportId] = useState<string | null>(
    (initialReports[0] ?? SEED_DEMO_REPORTS[0])?.id ?? null
  );
  const [lostFoundItems, setLostFoundItems] = useState<LostFoundItem[]>(
    initialLostFound.length > 0 ? initialLostFound : SEED_LOST_FOUND
  );

  // Separate Core Tab #1: WASTE RADAR State (Municipal Solid Waste Collection)
  const [wasteDataMode, setWasteDataMode] = useState<WasteDataMode>('demo');
  const [simulateStaleGps, setSimulateStaleGps] = useState<boolean>(false);
  const [selectedWasteStreetId, setSelectedWasteStreetId] = useState<string>('st-vidya-4th');
  const [savedHomeStreetId, setSavedHomeStreetId] = useState<string | null>(null);
  const [showSecondaryTrucks, setShowSecondaryTrucks] = useState<boolean>(false);
  const [wasteMissedTickets, setWasteMissedTickets] = useState<MissedCollectionTicket[]>(
    initialWasteMissedTickets && initialWasteMissedTickets.length > 0
      ? initialWasteMissedTickets
      : SEED_MISSED_COLLECTIONS
  );
  const [wasteOpsState, setWasteOpsState] = useState<WasteOpsOverrideState>(
    initialWasteOpsState ?? {
      vehicleBreakdowns: {},
      workerConfirmations: {},
      householdConfirmations: {},
    }
  );
  const [gvpHotspots, setGvpHotspots] = useState<GarbageVulnerablePoint[]>(
    initialGvpHotspots && initialGvpHotspots.length > 0
      ? initialGvpHotspots
      : SEED_GVP_HOTSPOTS
  );
  const [wasteDemoStepIndex, setWasteDemoStepIndex] = useState<number | null>(null);
  const [wasteReplayProgress, setWasteReplayProgress] = useState<number | null>(null);
  const [wasteVehicles, setWasteVehicles] = useState<WasteVehicleState[]>([]);
  const [selectedWasteVehicleId, setSelectedWasteVehicleId] = useState<string | null>(null);

  // Separate Core Tab #2: BESCOM Power & Internet Maintenance Outage Hub State
  const [utilityNotices, setUtilityNotices] = useState<UtilityOutageNotice[]>(
    initialUtilityNotices && initialUtilityNotices.length > 0
      ? initialUtilityNotices
      : SEED_UTILITY_NOTICES
  );
  const [highlightedOutage, setHighlightedOutage] = useState<{
    coord: LngLat;
    type: 'bescom_power' | 'internet_fiber';
  } | null>(null);

  // 3D & 2D Map Layer Visibility Toggles (Municipal Waste vehicles strictly excluded from 24/7 Bus & Ambulance system!)
  const [layerVisibility, setLayerVisibility] = useState<MapLayerVisibility>({
    buses: true,
    wasteVehicles: false,
    ambulances: true,
    busStops: true,
    hospitals: true,
    civicIssues: true,
  });

  const handleToggleMapLayer = useCallback((key: keyof MapLayerVisibility) => {
    setLayerVisibility((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleSaveHomeStreet = useCallback((streetId: string | null) => {
    setSavedHomeStreetId(streetId);
    if (streetId) setSelectedWasteStreetId(streetId);
    try {
      if (streetId) window.localStorage.setItem('dvg_saved_home_street_id', streetId);
      else window.localStorage.removeItem('dvg_saved_home_street_id');
    } catch {
      // ignore storage errors
    }
  }, []);

  const [cameraTarget, setCameraTarget] = useState<CameraTarget | null>(null);
  const [threeFocusTarget, setThreeFocusTarget] = useState<ThreeWorldFocusTarget | null>(null);
  const [commuterPin, setCommuterPin] = useState<{ coordinate: LngLat; label: string } | null>(null);
  const [dropPinMode, setDropPinMode] = useState<boolean>(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [tourStepIndex, setTourStepIndex] = useState<number>(0);

  const sharedBusProvider = useMemo(
    () => new DemoBusSimulationProvider(BUS_ROUTES, BUS_STOP_PASSPORTS, DEMO_VEHICLE_SEEDS),
    []
  );

  const sharedWasteProvider = useMemo(
    () => new DemoWasteSimulationProvider(DAVANGERE_WASTE_FLEET_SEEDS, DAVANGERE_WASTE_STREETS),
    []
  );

  useEffect(() => {
    if (visualMode !== 'game3d') return;
    let sec = 0;
    setVehicles(sharedBusProvider.getVehicles(0));
    const timer = setInterval(() => {
      if (isPlaying) {
        sec += (aiMode === 'smart_ai' ? 3.8 : 1.9) * speedMultiplier;
      }
      setVehicles(sharedBusProvider.getVehicles(sec));
    }, 900);
    return () => clearInterval(timer);
  }, [visualMode, isPlaying, aiMode, speedMultiplier, sharedBusProvider]);

  // Separate Municipal Waste Radar Telemetry Loop (Door-to-Door Tippers + optional Secondary Compactors)
  useEffect(() => {
    let sec = 0;
    const computeFleet = (elapsed: number): WasteVehicleState[] => {
      if (wasteDataMode !== 'demo') return [];
      const nowMs = Date.now();
      const raw = sharedWasteProvider.getVehicles(
        elapsed,
        nowMs,
        wasteOpsState,
        simulateStaleGps
      );
      return raw.map((veh) => {
        // Apply controlled 8-Step Presentation Demo or Municipal Ops Historical Route Replay override
        let overrideProgress: number | null = null;
        let overrideVerif: CollectionVerificationState | null = null;
        if (wasteDemoStepIndex !== null && veh.vehicleId === 'swm-tipper-1') {
          const stepSpec = WASTE_DEMO_PROGRESS_STEPS[wasteDemoStepIndex];
          if (stepSpec) {
            overrideProgress = stepSpec.progress;
            overrideVerif = stepSpec.verification;
          }
        } else if (wasteReplayProgress !== null && veh.role === 'door_to_door_tipper') {
          overrideProgress = Math.max(0.02, Math.min(0.98, wasteReplayProgress));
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
      if (isPlaying && wasteDemoStepIndex === null && wasteReplayProgress === null) {
        sec += (aiMode === 'smart_ai' ? 2.8 : 1.6) * speedMultiplier;
      }
      setWasteVehicles(computeFleet(sec));
    }, 1200);
    return () => clearInterval(timer);
  }, [
    wasteDataMode,
    isPlaying,
    aiMode,
    speedMultiplier,
    wasteOpsState,
    simulateStaleGps,
    wasteDemoStepIndex,
    wasteReplayProgress,
    sharedWasteProvider,
  ]);

  // Municipal waste tippers run strictly on Karnataka Morning Shift (6:30–11:00 AM) inside the dedicated /waste portal —
  // NEVER mixed into the 24/7 Bus & Ambulance 3D simulator!
  const mapVisibleWasteVehicles = useMemo<WasteVehicleState[]>(() => [], []);

  const handleLocateWasteVehicle = useCallback((vehicleId: string, coord: LngLat) => {
    setSelectedWasteVehicleId(vehicleId);
    setAmbulancePopupOpen(false);
    setSelectedLandmarkId(null);
    setFollowBusId(null);
    setSimViewMode('aerial');
    setLayerVisibility((prev) => ({ ...prev, wasteVehicles: true }));
    setCameraTarget({
      center: [...coord],
      zoom: 16.3,
      pitch: 62,
      bearing: -18,
      seq: Date.now() + Math.random(),
    });
    setThreeFocusTarget({
      coordinate: [...coord],
      wasteVehicleId: vehicleId,
      dist: 44,
      seq: Date.now() + Math.random(),
    });
  }, []);

  const handleSelectWasteVehicleOnMap = useCallback(
    (vehicleId: string) => {
      setSelectedWasteVehicleId(vehicleId);
      const matchingStreet = DAVANGERE_WASTE_STREETS.find(
        (s) => s.assignedVehicleId === vehicleId
      );
      if (matchingStreet) setSelectedWasteStreetId(matchingStreet.id);
      setActiveTab('waste');
      setDrawerOpen(true);
      setAmbulancePopupOpen(false);
      setSelectedLandmarkId(null);
      setSelectedStop(null);
      const found = wasteVehicles.find((v) => v.vehicleId === vehicleId);
      if (found) {
        handleLocateWasteVehicle(vehicleId, found.coordinate);
      }
    },
    [wasteVehicles, handleLocateWasteVehicle]
  );

  const handleLocateOutage = useCallback((notice: UtilityOutageNotice) => {
    setHighlightedOutage({ coord: [...notice.coordinate], type: notice.serviceType });
    setAmbulancePopupOpen(false);
    setSelectedLandmarkId(null);
    setFollowBusId(null);
    setSimViewMode('aerial');
    setCameraTarget({
      center: [...notice.coordinate],
      zoom: 15.8,
      pitch: 58,
      bearing: -16,
      seq: Date.now() + Math.random(),
    });
    setThreeFocusTarget({
      coordinate: [...notice.coordinate],
      dist: 58,
      seq: Date.now() + Math.random(),
    });
  }, []);

  const itineraries = useMemo(() => {
    const originStop = BUS_STOP_PASSPORTS.find((s) => s.id === tripOriginId);
    const destStop = BUS_STOP_PASSPORTS.find((s) => s.id === tripDestId);
    if (!destStop) return [];
    const originCoord =
      tripOriginId === '__pin__' && commuterPin
        ? commuterPin.coordinate
        : originStop?.coordinate ?? DAVANGERE_CENTER;
    const originLabel =
      tripOriginId === '__pin__' && commuterPin
        ? commuterPin.label
        : originStop?.name ?? 'Davangere';
    return planTransitJourneys({
      originLabel,
      originCoord,
      destLabel: destStop.name,
      destCoord: destStop.coordinate,
      routes: BUS_ROUTES,
      stops: BUS_STOP_PASSPORTS,
      aiMode,
    });
  }, [tripOriginId, tripDestId, commuterPin, aiMode]);

  const activeItinerary = useMemo(() => {
    if (activeTab !== 'trip' || !selectedItineraryId) return null;
    return itineraries.find((it) => it.id === selectedItineraryId) ?? null;
  }, [activeTab, selectedItineraryId, itineraries]);

  const routeResult = useMemo(
    () => findCorridorRoute(CORRIDOR_NODES, ROAD_SEGMENTS, fromNodeId, toNodeId, routingMode),
    [fromNodeId, toNodeId, routingMode]
  );

  const nearestStopInfo = useMemo(() => {
    if (!commuterPin) return null;
    let bestStop = BUS_STOP_PASSPORTS[0]!;
    let bestDist = Infinity;
    for (const s of BUS_STOP_PASSPORTS) {
      const d = haversineMeters(commuterPin.coordinate, s.coordinate);
      if (d < bestDist) {
        bestDist = d;
        bestStop = s;
      }
    }
    return { name: bestStop.name, distanceMeters: Math.round(bestDist) };
  }, [commuterPin]);

  const flyTo = useCallback(
    (coord: LngLat, zoom = 15.8, pitch = 62, bearing = -20) => {
      setSimViewMode('aerial');
      setActiveSpot({ coord: [...coord], label: `Davangere (${coord[1].toFixed(4)}°N, ${coord[0].toFixed(4)}°E)` });
      setCameraTarget({
        center: [...coord],
        zoom,
        pitch,
        bearing,
        seq: Date.now() + Math.random(),
      });
      setThreeFocusTarget({
        coordinate: [...coord],
        dist: 68,
        seq: Date.now() + Math.random(),
      });
    },
    []
  );

  const handleOpenSatelliteAt = useCallback((coord: LngLat, zoom = 16.2) => {
    setVisualMode('satellite');
    setActiveSpot({ coord: [...coord], label: `HD Satellite (${coord[1].toFixed(4)}°N, ${coord[0].toFixed(4)}°E)` });
    setCameraTarget({
      center: [...coord],
      zoom,
      pitch: 24,
      bearing: 0,
      seq: Date.now() + Math.random(),
    });
  }, []);

  const handleLocateAmbulance = useCallback(
    (ambId: string) => {
      const unit = DEMO_AMBULANCE_FLEET.find((a) => a.id === ambId) ?? DEMO_AMBULANCE_FLEET[0]!;
      const liveCoord = liveAmbulanceCoords[unit.id] ?? unit.coordinate;
      setSelectedAmbulanceId(unit.id);
      setSelectedLandmarkId(null);
      setFollowBusId(null);
      setSimViewMode('aerial');
      setAmbulancePopupOpen(true);
      setCameraTarget({
        center: [...liveCoord],
        zoom: 16.4,
        pitch: 62,
        bearing: -18,
        seq: Date.now() + Math.random(),
      });
      setThreeFocusTarget({
        coordinate: [...liveCoord],
        ambulanceId: unit.id,
        dist: 44,
        seq: Date.now() + Math.random(),
      });
    },
    [liveAmbulanceCoords]
  );

  const handleInspectLandmark = useCallback((landmarkId: string, alsoFly = true) => {
    const lm = DAVANGERE_LANDMARKS.find((item) => item.id === landmarkId);
    if (!lm) return;
    setAmbulancePopupOpen(false);
    setSelectedLandmarkId(lm.id);
    if (alsoFly) {
      const target3d = lm.simCoordinate ?? lm.coordinate;
      setSimViewMode('aerial');
      setCameraTarget({
        center: [...lm.coordinate],
        zoom: lm.zoom,
        pitch: lm.pitch,
        bearing: lm.bearing,
        seq: Date.now() + Math.random(),
      });
      setThreeFocusTarget({
        coordinate: [...target3d],
        landmarkId: lm.id,
        dist: 54,
        seq: Date.now() + Math.random(),
      });
    }
  }, []);

  const handleLocateBus = useCallback((busId: string, coord: LngLat, headingDeg: number) => {
    setSimViewMode('aerial');
    setCameraTarget({
      center: [...coord],
      zoom: 16.5,
      pitch: 62,
      bearing: headingDeg,
      seq: Date.now() + Math.random(),
    });
    setThreeFocusTarget({
      coordinate: [...coord],
      busId,
      dist: 46,
      seq: Date.now() + Math.random(),
    });
  }, []);

  const handlePickStreetStop = useCallback((stopId: string) => {
    const stop = BUS_STOP_PASSPORTS.find((s) => s.id === stopId) ?? BUS_STOP_PASSPORTS[3]!;
    setVisualMode('game3d');
    setSimViewMode('street');
    setUserLocation({
      coordinate: [...stop.coordinate],
      label: stop.name,
      isRealGps: false,
      seq: Date.now() + Math.random(),
    });
    setCommuterPin({ coordinate: [...stop.coordinate], label: stop.name });
    setTripOriginId(stop.id);
    setGpsNotice(`Street View (IRL) at ${stop.name} — drag to look 360° around the stop.`);
  }, []);

  const handlePreviewStreetCoord = useCallback((coord: LngLat, label: string) => {
    setGoogleMapPreview({
      coordinate: [...coord],
      label,
      mapType: 'sv',
    });
  }, []);

  const activeAmbulance = useMemo(
    () => DEMO_AMBULANCE_FLEET.find((a) => a.id === selectedAmbulanceId) ?? DEMO_AMBULANCE_FLEET[0]!,
    [selectedAmbulanceId]
  );

  const selectedLandmark = useMemo(
    () => (selectedLandmarkId ? DAVANGERE_LANDMARKS.find((l) => l.id === selectedLandmarkId) ?? null : null),
    [selectedLandmarkId]
  );

  const handleMapTelemetry = useCallback(
    (nextVehicles: BusVehicleState[], nextAmbProgress: number, telemetry: LiveSimTelemetry) => {
      setVehicles(nextVehicles);
      setAmbulanceProgress(nextAmbProgress);
      setLiveTelemetry(telemetry);
    },
    []
  );

  const handleThreeTelemetry = useCallback((telemetry: LiveSimTelemetry, ambProgress: number) => {
    setLiveTelemetry(telemetry);
    setAmbulanceProgress(ambProgress);
  }, []);

  const handleRequestGps = useCallback(() => {
    setGpsNotice(null);
    const placeStreetStand = (coord: LngLat, label: string, isRealGps: boolean, msg: string) => {
      setVisualMode('game3d');
      setSimViewMode('street');
      setUserLocation({
        coordinate: [...coord],
        label,
        isRealGps,
        seq: Date.now() + Math.random(),
      });
      setCommuterPin({ coordinate: [...coord], label });
      setTripOriginId('__pin__');
      setGpsNotice(msg);
    };

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      placeStreetStand(
        [75.9212, 14.4633],
        'Jayadeva Circle Smart Shelter',
        false,
        'GPS unavailable — placed IRL Street View at Jayadeva Circle with approaching bus ahead!'
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const realCoord: LngLat = [pos.coords.longitude, pos.coords.latitude];
        const distKm = haversineMeters(realCoord, DAVANGERE_CENTER) / 1000;
        if (distKm > 25) {
          placeStreetStand(
            [75.9212, 14.4633],
            'Jayadeva Circle Smart Shelter',
            false,
            `Live GPS is ~${Math.round(distKm)} km outside Davangere. Placed Street View at Jayadeva Circle — or pick any Davangere stop below!`
          );
        } else {
          // Find nearest real Davangere stop name for clear street context
          let nearestName = 'Your Live Davangere Street';
          let bestD = Infinity;
          for (const s of BUS_STOP_PASSPORTS) {
            const d = haversineMeters(realCoord, s.coordinate);
            if (d < bestD) {
              bestD = d;
              nearestName = `Near ${s.name}`;
            }
          }
          placeStreetStand(
            realCoord,
            nearestName,
            true,
            `Live Davangere GPS locked (${Math.round(bestD)} m from ${nearestName}) — showing approaching bus right in front of you!`
          );
        }
      },
      () =>
        placeStreetStand(
          [75.9212, 14.4633],
          'Jayadeva Circle Smart Shelter',
          false,
          'GPS permission denied — standing IRL at Jayadeva Circle! Pick any Davangere stop below.'
        ),
      { enableHighAccuracy: true, timeout: 6500 }
    );
  }, []);

  const applyTourStep = useCallback(
    (idx: number) => {
      setTourStepIndex(idx);
      setDrawerOpen(true);
      switch (idx) {
        case 0:
          // Step 1: CAG Report No. 11 of 2025 — MCC A Block Water Tank Footpath Obstruction
          setVisualMode('game3d');
          setSimViewMode('aerial');
          setIncidentId('none');
          setActiveTab('civic');
          setCivicSubTab('cityPulse');
          setSelectedReportId('rep-cag-mcc-footpath');
          flyTo([75.9144, 14.4552], 16.4, 58, -15);
          break;
        case 1:
          // Step 2: Citizen Report + Indian Road AI + 120m Duplicate Guard
          setVisualMode('satellite');
          setActiveTab('civic');
          setCivicSubTab('community');
          flyTo([75.9144, 14.4552], 16.2, 48, -10);
          break;
        case 2:
          // Step 3: CityPulse Priority, SLA & Before/After Citizen Confirmation
          setVisualMode('game3d');
          setSimViewMode('aerial');
          setActiveTab('civic');
          setCivicSubTab('cityPulse');
          setSelectedReportId('rep-cag-mcc-footpath');
          flyTo([75.919, 14.4602], 16.0, 60, -18);
          break;
        case 3:
          // Step 4: Waste Intelligence — Door-to-Door Tipper ETA, QR Verification & GVP Hotspots
          setVisualMode('game3d');
          setSimViewMode('aerial');
          setActiveTab('waste');
          flyTo([75.9154, 14.4392], 16.0, 60, -18);
          break;
        case 4:
          // Step 5: Connected Bus Radar, Conveyance & 108 Ambulance Connect
          setVisualMode('game3d');
          setSimViewMode('aerial');
          setAiMode('smart_ai');
          setGreenWaveActive(true);
          setActiveTab('insideBus');
          setSelectedBusId('demo-bus-1');
          flyTo([75.9212, 14.4633], 16.0, 60, -18);
          break;
        case 5:
          // Step 6: BESCOM Power & Internet Outage Hub + /citypulse Open-Data Audit
          setVisualMode('game3d');
          setSimViewMode('aerial');
          setActiveTab('utilities');
          flyTo([75.9154, 14.4392], 15.8, 58, -16);
          break;
        default:
          break;
      }
    },
    [flyTo]
  );

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090D16] select-none">
      {/* EXTENDED 6.5km GPS-EXACT 3D DAVANGERE OPEN WORLD OR REAL SATELLITE / OSM MAP */}
      {visualMode === 'game3d' ? (
        <DavangereThreeGameWorld
          aiMode={aiMode}
          skyMood={skyMood}
          viewMode={simViewMode}
          incidentId={incidentId}
          isPlaying={isPlaying}
          speedMultiplier={speedMultiplier}
          greenWaveActive={greenWaveActive}
          selectedBusId={selectedBusId}
          followBusId={followBusId}
          selectedAmbulanceId={selectedAmbulanceId}
          userLocation={userLocation}
          vehicles={vehicles}
          wasteVehicles={mapVisibleWasteVehicles}
          selectedWasteVehicleId={selectedWasteVehicleId}
          highlightedOutageCoord={highlightedOutage?.coord ?? null}
          highlightedOutageType={highlightedOutage?.type ?? null}
          layerVisibility={layerVisibility}
          cinematicOrbit={cinemaOpen}
          resetNorthSeq={resetNorthSeq}
          focusTarget={threeFocusTarget}
          onSelectBus={(id) => {
            // Classic clean behavior: tapping a bus directly opens the left Conveyance panel (no floating top-right box!)
            setSelectedBusId(id);
            setActiveTab('insideBus');
            setDrawerOpen(true);
            setAmbulancePopupOpen(false);
            setSelectedLandmarkId(null);
            setSelectedStop(null);
          }}
          onSelectAmbulance={(ambId) => {
            handleLocateAmbulance(ambId);
            setActiveTab('civic');
            setCivicSubTab('emergency');
            setDrawerOpen(true);
          }}
          onSelectWasteVehicle={handleSelectWasteVehicleOnMap}
          onSelectLandmark={(lmId) => {
            setFollowBusId(null);
            handleInspectLandmark(lmId, true);
          }}
          onChangeViewMode={setSimViewMode}
          onRequestLocateMe={handleRequestGps}
          onFrontBusUpdate={setFrontBus}
          onTelemetryUpdate={handleThreeTelemetry}
          onAmbulancePositionsUpdate={setLiveAmbulanceCoords}
          onCameraTelemetry={handleThreeCameraTelemetry}
        />
      ) : (
        <SpatialCityCanvas
          visualMode={visualMode}
          aiMode={aiMode}
          quality={quality}
          busDataMode="demo"
          incidentId={incidentId}
          isPlaying={isPlaying}
          speedMultiplier={speedMultiplier}
          replaySeq={replaySeq}
          selectedBusId={selectedBusId}
          followBusId={followBusId}
          chaseCam={Boolean(followBusId)}
          greenWaveActive={greenWaveActive}
          showWalkability={activeTab === 'civic' && (civicSubTab === 'walkSafe' || civicSubTab === 'cityPulse')}
          showIssues={activeTab === 'civic' && (civicSubTab === 'cityPulse' || civicSubTab === 'community')}
          dropPinMode={dropPinMode}
          reports={reports}
          wasteVehicles={mapVisibleWasteVehicles}
          highlightedOutageCoord={highlightedOutage?.coord ?? null}
          highlightedOutageType={highlightedOutage?.type ?? null}
          layerVisibility={layerVisibility}
          activeRouteResult={activeTab === 'civic' && civicSubTab === 'walkSafe' ? routeResult : null}
          activeItinerary={activeItinerary}
          cameraTarget={cameraTarget}
          commuterPin={commuterPin}
          googleApiKey={googleApiKey}
          resetNorthSeq={resetNorthSeq}
          onCameraTelemetry={handleMapCameraTelemetry}
          onTelemetryTick={handleMapTelemetry}
          onSelectBus={(id) => {
            setSelectedBusId(id);
            setActiveTab('insideBus');
            setDrawerOpen(true);
            setAmbulancePopupOpen(false);
            setSelectedLandmarkId(null);
            setSelectedStop(null);
          }}
          onSelectAmbulance={(ambId) => {
            handleLocateAmbulance(ambId);
            setActiveTab('civic');
            setCivicSubTab('emergency');
            setDrawerOpen(true);
          }}
          onSelectWasteVehicle={handleSelectWasteVehicleOnMap}
          onSelectStop={(stop) => {
            setSelectedStop(stop);
            setSelectedLandmarkId(null);
            setAmbulancePopupOpen(false);
            flyTo(stop.coordinate, 16.4, 34, 0);
          }}
          onSelectLandmark={(lmId) => {
            setSelectedStop(null);
            handleInspectLandmark(lmId, false);
            const lm = DAVANGERE_LANDMARKS.find((l) => l.id === lmId);
            if (lm) flyTo(lm.coordinate, 16.4, 34, 0);
          }}
          onSelectSegment={() => {
            setActiveTab('civic');
            setCivicSubTab('walkSafe');
            setDrawerOpen(true);
          }}
          onSelectReport={(rep) => {
            setSelectedReportId(rep.id);
            setActiveTab('civic');
            setCivicSubTab('cityPulse');
            setDrawerOpen(true);
          }}
          onMapClickCoordinate={(coord) => {
            setCommuterPin({ coordinate: coord, label: 'Street Pin' });
            setTripOriginId('__pin__');
            setDropPinMode(false);
            setGpsNotice('Standing pin placed! Boarding routes updated.');
          }}
        />
      )}

      {!drawerOpen && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="studio-pill fixed left-3 top-3 z-30 inline-flex h-10 items-center gap-2 rounded-[14px] px-3.5 text-xs font-medium text-[#F2F4F6] hover:bg-[#171B1F]"
        >
          <PanelLeftOpen className="h-4 w-4 text-[#22C58B]" />
          <span>{t.hud.openPanelBtn}</span>
        </button>
      )}

      {/* UNIFIED STUDIO TOP-RIGHT TOOLBAR — Calm, Monochrome Precision + Single Jade Accent */}
      <div className="studio-pill fixed right-3 top-3 z-30 flex flex-wrap items-center gap-1.5 rounded-[15px] p-1.5">
        <button
          type="button"
          onClick={() => setSpotlightOpen(true)}
          title="Open Quick Jump Command Palette (Ctrl+K)"
          className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11px] font-medium text-[#9DA4AE] hover:bg-white/[0.08] hover:text-[#F2F4F6]"
        >
          <Search className="h-3.5 w-3.5 text-[#67707B]" />
          <span className="hidden lg:inline">Search</span>
          <kbd className="hud-mono hidden rounded bg-white/[0.06] px-1 text-[9px] text-[#9DA4AE] xl:inline">
            ⌘K
          </kbd>
        </button>

        <div className="flex items-center rounded-[10px] bg-black/45 p-0.5 ring-1 ring-white/[0.05]">
          <button
            type="button"
            onClick={() => setAiMode('normal')}
            className={`inline-flex h-7 items-center gap-1.5 rounded-[8px] px-2.5 text-[11px] font-medium ${
              aiMode === 'normal'
                ? 'bg-[#1D2228] text-[#F2F4F6] ring-1 ring-white/[0.08]'
                : 'text-[#8B949E] hover:text-[#F2F4F6]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                aiMode === 'normal' ? 'bg-[#E5484D]' : 'bg-[#4F5761]'
              }`}
            />
            <span>{t.hud.normalCity}</span>
          </button>
          <button
            type="button"
            onClick={() => setAiMode('smart_ai')}
            className={`inline-flex h-7 items-center gap-1.5 rounded-[8px] px-2.5 text-[11px] font-medium ${
              aiMode === 'smart_ai'
                ? 'bg-[#22C58B] font-semibold text-[#06120D]'
                : 'text-[#8B949E] hover:text-[#F2F4F6]'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            <span>{t.hud.smartAi}</span>
          </button>
        </div>

        <div className="flex items-center rounded-[10px] bg-black/45 p-0.5 ring-1 ring-white/[0.05]">
          {(
            [
              ['game3d', t.hud.view3d, <Box key="g" className="h-3.5 w-3.5" />],
              ['satellite', t.hud.viewSatellite, <Satellite key="s" className="h-3.5 w-3.5" />],
              ['night3d', t.hud.viewRealMap, <MapIcon key="m" className="h-3.5 w-3.5" />],
            ] as Array<[MapVisualMode, string, React.ReactNode]>
          ).map(([m, label, icon]) => (
            <button
              key={m}
              type="button"
              onClick={() => setVisualMode(m)}
              className={`inline-flex h-7 items-center gap-1 rounded-[8px] px-2.5 text-[11px] font-medium ${
                visualMode === m
                  ? 'bg-[#F2F4F6] font-semibold text-[#090A0B]'
                  : 'text-[#8B949E] hover:text-[#F2F4F6]'
              }`}
            >
              {icon}
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center rounded-[10px] bg-black/45 p-0.5 ring-1 ring-white/[0.05]">
          {LOCALES.map((loc) => (
            <button
              key={loc.code}
              type="button"
              onClick={() => setLocale(loc.code)}
              className={`h-7 rounded-[8px] px-2 text-[11px] font-medium ${
                locale === loc.code
                  ? 'bg-[#1D2228] font-semibold text-[#F2F4F6]'
                  : 'text-[#8B949E] hover:text-[#F2F4F6]'
              }`}
            >
              {loc.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => handlePreviewStreetCoord(activeSpot.coord, activeSpot.label)}
          title="Open 360° Google Street View for current Davangere spot"
          className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-white/[0.08] bg-white/[0.04] px-2.5 text-[11px] font-medium text-[#E6E9EC] hover:bg-white/[0.1]"
        >
          <Globe className="h-3.5 w-3.5 text-[#22C58B]" />
          <span className="hidden md:inline">360°</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setVisualMode('game3d');
            setSimViewMode('aerial');
            setFollowBusId(null);
            setCinemaOpen(true);
          }}
          title="Replay 3D Orbital Studio Intro"
          className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-white/[0.08] bg-white/[0.04] px-2.5 text-[11px] font-medium text-[#E6E9EC] hover:bg-white/[0.1]"
        >
          <Play className="h-3 w-3 text-[#22C58B]" />
          <span className="hidden lg:inline">Intro</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !tourOpen;
            setTourOpen(next);
            if (next) applyTourStep(0);
          }}
          className={`inline-flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-[11px] font-medium ${
            tourOpen
              ? 'bg-[#22C58B] font-semibold text-[#06120D]'
              : 'border border-white/[0.08] bg-white/[0.04] text-[#E6E9EC] hover:bg-white/[0.1]'
          }`}
        >
          <Presentation className="h-3.5 w-3.5" />
          <span>{t.hud.tourBtn}</span>
        </button>
      </div>

      {/* LEFT FLOATING GOOGLE-MAPS-STYLE CARD */}
      <HudTelemetryDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        civicSubTab={civicSubTab}
        onChangeCivicSubTab={setCivicSubTab}
        tripOriginId={tripOriginId}
        tripDestId={tripDestId}
        onChangeTripOrigin={(id) => {
          setTripOriginId(id);
          setSelectedItineraryId(null);
        }}
        onChangeTripDest={(id) => {
          setTripDestId(id);
          setSelectedItineraryId(null);
        }}
        onSwapTripEnds={() => {
          if (tripOriginId === '__pin__') return;
          setTripOriginId(tripDestId);
          setTripDestId(tripOriginId);
          setSelectedItineraryId(null);
        }}
        itineraries={itineraries}
        selectedItineraryId={activeItinerary?.id ?? null}
        onSelectItinerary={(id) => {
          setSelectedItineraryId(id);
          if (id && visualMode === 'game3d') setVisualMode('satellite');
        }}
        vehicles={vehicles}
        selectedBusId={selectedBusId}
        followBusId={followBusId}
        chaseCam={Boolean(followBusId)}
        selectedStop={selectedStop}
        onClearStop={() => setSelectedStop(null)}
        onSelectBus={(id) => {
          setSelectedBusId(id);
          if (followBusId && followBusId !== id) setFollowBusId(id);
        }}
        onToggleFollow={(id) => {
          setFollowBusId((prev) => (prev === id ? null : id));
          setAmbulancePopupOpen(false);
          setSelectedLandmarkId(null);
        }}
        aiMode={aiMode}
        onChangeAiMode={setAiMode}
        skyMood={skyMood}
        onChangeSkyMood={(m) => {
          setSkyMood(m);
          setVisualMode('game3d');
        }}
        simViewMode={simViewMode}
        onChangeSimViewMode={(m) => {
          setSimViewMode(m);
          setVisualMode('game3d');
        }}
        userLocation={userLocation}
        onPickStreetStop={handlePickStreetStop}
        onPreviewStreetCoord={handlePreviewStreetCoord}
        frontBus={frontBus}
        incidentId={incidentId}
        onChangeIncident={(id) => {
          setIncidentId(id);
          if (id === 'monsoon_flood') flyTo([75.9212, 14.4633]);
          if (id === 'college_rush') flyTo([75.9158, 14.4365]);
        }}
        isPlaying={isPlaying}
        speedMultiplier={speedMultiplier}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onReplay={() => setReplaySeq((s) => s + 1)}
        onChangeSpeed={setSpeedMultiplier}
        telemetry={liveTelemetry}
        greenWaveActive={greenWaveActive}
        onToggleGreenWave={() => setGreenWaveActive((g) => !g)}
        ambulanceProgress={ambulanceProgress}
        selectedAmbulanceId={selectedAmbulanceId}
        liveAmbulanceCoords={liveAmbulanceCoords}
        customAmbulancePhones={customAmbulancePhones}
        onUpdateAmbulancePhone={handleUpdateAmbulancePhone}
        onSelectAmbulance={(ambId) => {
          // Immediately show EXACT ambulance location in 3D simulator & Map whenever tapped!
          handleLocateAmbulance(ambId);
          setPopupEditingPhone(false);
        }}
        onInspectLandmark={(lmId) => handleInspectLandmark(lmId, true)}
        onLocateAmbulance={handleLocateAmbulance}
        onLocateBus={handleLocateBus}
        fromNodeId={fromNodeId}
        toNodeId={toNodeId}
        routingMode={routingMode}
        routeResult={routeResult}
        onChangeFromNode={setFromNodeId}
        onChangeToNode={setToNodeId}
        onChangeRoutingMode={setRoutingMode}
        reports={reports}
        selectedReportId={selectedReportId}
        onSelectReport={(r) => setSelectedReportId(r.id)}
        onReportCreated={(r) => setReports((prev) => [r, ...prev])}
        onReportUpdated={(r) =>
          setReports((prev) => prev.map((item) => (item.id === r.id ? r : item)))
        }
        onReplaceReports={setReports}
        lostFoundItems={lostFoundItems}
        onLostFoundCreated={(item, authorityNotice) => {
          setLostFoundItems((prev) => [item, ...prev]);
          if (authorityNotice) {
            setReports((prev) => [authorityNotice, ...prev]);
          }
        }}
        commuterPin={commuterPin}
        dropPinMode={dropPinMode}
        onToggleDropPin={() => {
          if (visualMode === 'game3d') setVisualMode('satellite');
          setDropPinMode((d) => !d);
        }}
        nearestStopInfo={nearestStopInfo}
        gpsNotice={gpsNotice}
        onRequestGps={handleRequestGps}
        onSetPresetPin={(stopId) => {
          const stop = BUS_STOP_PASSPORTS.find((s) => s.id === stopId);
          if (!stop) return;
          setCommuterPin({ coordinate: [...stop.coordinate], label: stop.name });
          setTripOriginId('__pin__');
          flyTo(stop.coordinate, 15.8, 60, -20);
        }}
        onFlyTo={flyTo}
        onOpenSatelliteAt={handleOpenSatelliteAt}
        onOpenCommandPalette={() => setSpotlightOpen(true)}
        wasteVehicles={wasteVehicles}
        wasteDataMode={wasteDataMode}
        onChangeWasteDataMode={setWasteDataMode}
        simulateStaleGps={simulateStaleGps}
        onToggleStaleGps={() => setSimulateStaleGps((s) => !s)}
        selectedWasteStreetId={selectedWasteStreetId}
        onSelectWasteStreetId={setSelectedWasteStreetId}
        savedHomeStreetId={savedHomeStreetId}
        onSaveHomeStreet={handleSaveHomeStreet}
        showSecondaryTrucks={showSecondaryTrucks}
        onToggleSecondaryTrucks={() => setShowSecondaryTrucks((s) => !s)}
        wasteMissedTickets={wasteMissedTickets}
        wasteOpsState={wasteOpsState}
        gvpHotspots={gvpHotspots}
        onWasteMissedTicketCreated={(ticket, linkedReport) => {
          setWasteMissedTickets((prev) => [ticket, ...prev]);
          setReports((prev) => [linkedReport, ...prev]);
        }}
        onWasteOpsStateUpdated={(tickets, ops, nextGvps) => {
          setWasteMissedTickets(tickets);
          setWasteOpsState(ops);
          if (nextGvps) setGvpHotspots(nextGvps);
        }}
        wasteDemoStepIndex={wasteDemoStepIndex}
        onSetWasteDemoStepIndex={setWasteDemoStepIndex}
        wasteReplayProgress={wasteReplayProgress}
        onSetWasteReplayProgress={setWasteReplayProgress}
        onLocateWasteVehicle={handleLocateWasteVehicle}
        utilityNotices={utilityNotices}
        onUtilityNoticeCreated={(notice) => setUtilityNotices((prev) => [notice, ...prev])}
        onUtilityNoticeUpdated={(notice) =>
          setUtilityNotices((prev) => prev.map((n) => (n.id === notice.id ? notice : n)))
        }
        onLocateOutage={handleLocateOutage}
        layerVisibility={layerVisibility}
        onToggleMapLayer={handleToggleMapLayer}
      />

      {/* FLOATING BUS STOP POPUP ON SATELLITE & REAL MAP (1-Tap Satellite View + 360° Google Street View!) */}
      {selectedStop && !ambulancePopupOpen && !selectedLandmark && (
        <div className="hud-glass fixed right-4 top-16 z-30 w-[335px] max-w-[calc(100vw-2rem)] rounded-2xl border border-sky-400/50 p-3.5 text-xs text-slate-100 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/25 text-sky-300">
                <Bus className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="hud-mono text-[9px] font-extrabold uppercase tracking-wider text-sky-300">
                  {t.busRadar.busStopPassport}
                </div>
                <div className="mt-0.5 text-sm font-extrabold leading-snug text-white">
                  {locale === 'kn'
                    ? selectedStop.knName
                    : locale === 'hi'
                    ? selectedStop.hiName
                    : selectedStop.name}
                </div>
                <div className="text-[10px] text-slate-300">{selectedStop.corridor}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedStop(null)}
              aria-label="Close bus stop details"
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2 flex flex-wrap gap-1">
            {selectedStop.routeIds.map((rid) => {
              const route = BUS_ROUTES.find((r) => r.id === rid);
              if (!route) return null;
              return (
                <span
                  key={rid}
                  className="hud-mono rounded px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950"
                  style={{ backgroundColor: route.color }}
                >
                  {route.routeNumber}
                </span>
              );
            })}
          </div>

          <div className="mt-2 grid grid-cols-2 gap-1 text-[10px]">
            {[
              ['Shelter', selectedStop.hasShelter],
              ['Lighting', selectedStop.hasLighting],
              ['Footpath', selectedStop.hasFootpathToStop],
              ['Kerb Ramp', selectedStop.hasRamp],
            ].map(([lbl, val]) => (
              <div key={String(lbl)} className="flex justify-between rounded-lg bg-white/5 px-2 py-1">
                <span className="text-slate-300">{lbl}</span>
                <span className={val ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}>
                  {val === true ? 'YES' : val === false ? 'NO' : 'UNK'}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                setGoogleMapPreview({
                  coordinate: [...selectedStop.coordinate],
                  label:
                    locale === 'kn'
                      ? selectedStop.knName
                      : locale === 'hi'
                      ? selectedStop.hiName
                      : selectedStop.name,
                  mapType: 'k',
                })
              }
              className="inline-flex h-8 items-center justify-center gap-1 rounded-xl bg-cyan-400 text-[11px] font-extrabold text-slate-950 hover:bg-cyan-300"
            >
              <Satellite className="h-3.5 w-3.5" />
              <span>{t.hud.googleSatelliteMode}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setGoogleMapPreview({
                  coordinate: [...selectedStop.coordinate],
                  label:
                    locale === 'kn'
                      ? selectedStop.knName
                      : locale === 'hi'
                      ? selectedStop.hiName
                      : selectedStop.name,
                  mapType: 'sv',
                })
              }
              className="inline-flex h-8 items-center justify-center gap-1 rounded-xl bg-emerald-500 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>360° {t.hud.googleMapBtn}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setTripOriginId(selectedStop.id);
              setSelectedItineraryId(null);
              setActiveTab('trip');
              setDrawerOpen(true);
            }}
            className="mt-1.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
          >
            <Bus className="h-3.5 w-3.5" />
            <span>{t.hud.boardPrefix}: {selectedStop.name}</span>
          </button>
        </div>
      )}

      {/* FLOATING 3D LANDMARK ARCHITECTURAL & CIVIC DETAIL CARD (Tap any 3D Landmark or Drawer Info!) */}
      {selectedLandmark && !ambulancePopupOpen && (
        <div className="hud-glass fixed right-4 top-16 z-30 w-[345px] max-w-[calc(100vw-2rem)] rounded-2xl border border-cyan-400/45 p-3.5 text-xs text-slate-100 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
                <Landmark className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="hud-mono rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-cyan-300">
                    {selectedLandmark.category}
                  </span>
                  <span className="hud-mono rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                    {selectedLandmark.established}
                  </span>
                </div>
                <div className="mt-1 text-sm font-extrabold leading-snug text-white">
                  {locale === 'kn'
                    ? selectedLandmark.knName
                    : locale === 'hi'
                    ? selectedLandmark.hiName
                    : selectedLandmark.name}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedLandmarkId(null)}
              aria-label="Close landmark details"
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2 rounded-xl border border-white/10 bg-black/30 px-2.5 py-2 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-cyan-200">
              <MapPin className="h-3 w-3 shrink-0" />
              <span>{selectedLandmark.address}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="hud-mono text-[10px] text-slate-300">
                WGS84: {selectedLandmark.coordinate[1].toFixed(5)}° N,{' '}
                {selectedLandmark.coordinate[0].toFixed(5)}° E
              </span>
              {(() => {
                const acc = getLandmarkGeoAccuracy(selectedLandmark);
                return (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold ${
                      acc === 'verified_osm'
                        ? 'bg-[#22C58B]/15 text-[#22C58B]'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {acc === 'verified_osm' ? 'Verified OSM' : 'Outer Showcase'}
                  </span>
                );
              })()}
            </div>
          </div>

          <p className="mt-2 text-[11px] leading-relaxed text-slate-200">
            {selectedLandmark.description}
          </p>

          <div className="mt-2 flex flex-wrap gap-1">
            {selectedLandmark.highlights.map((hl) => (
              <span
                key={hl}
                className="rounded-md border border-emerald-400/30 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200"
              >
                ✦ {hl}
              </span>
            ))}
          </div>

          {(() => {
            const nearStop = BUS_STOP_PASSPORTS.find(
              (s) => s.id === selectedLandmark.nearestStopId
            );
            if (!nearStop) return null;
            return (
              <div className="mt-2 flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-1.5 text-[10px]">
                <span className="text-slate-400">{t.hud.nearestBusStopLabel}:</span>
                <span className="font-bold text-white">{nearStop.name}</span>
              </div>
            );
          })()}

          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handleInspectLandmark(selectedLandmark.id, true)}
              className="inline-flex h-8 items-center justify-center gap-1 rounded-xl bg-cyan-400 text-[11px] font-extrabold text-slate-950 hover:bg-cyan-300"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>{t.hud.fly3dBtn}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handlePreviewStreetCoord(
                  selectedLandmark.coordinate,
                  locale === 'kn'
                    ? selectedLandmark.knName
                    : locale === 'hi'
                    ? selectedLandmark.hiName
                    : selectedLandmark.name
                )
              }
              className="inline-flex h-8 items-center justify-center gap-1 rounded-xl bg-emerald-500 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t.hud.realMapBtn}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setTripDestId(selectedLandmark.nearestStopId);
              setSelectedItineraryId(null);
              setActiveTab('trip');
              setDrawerOpen(true);
            }}
            className="mt-1.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
          >
            <Bus className="h-3.5 w-3.5" />
            <span>{t.hud.planTripHereBtn}</span>
          </button>
        </div>
      )}

      {/* FLOATING 3D AMBULANCE TAP-TO-INSPECT POPUP (Engaged vs Empty + 1-Tap Call 108!) */}
      {ambulancePopupOpen && activeAmbulance && (
        <div className="hud-glass fixed right-4 top-16 z-30 w-[325px] max-w-[calc(100vw-2rem)] rounded-2xl border border-rose-400/45 p-3.5 text-xs text-slate-100 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                  activeAmbulance.demoStatus === 'engaged'
                    ? 'bg-rose-600 text-white'
                    : 'bg-emerald-500 text-slate-950'
                }`}
              >
                <Siren className="h-4 w-4" />
              </span>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="hud-mono text-sm font-extrabold text-white">
                    {activeAmbulance.regNumber}
                  </span>
                  <span className="hud-mono rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                    DEMO SIM
                  </span>
                </div>
                <div className="text-[10px] text-cyan-300">{activeAmbulance.serviceClass}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAmbulancePopupOpen(false)}
              aria-label="Close ambulance details"
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            className={`mt-2.5 flex items-center justify-between rounded-xl px-2.5 py-2 font-extrabold ${
              activeAmbulance.demoStatus === 'engaged'
                ? 'border border-rose-400/50 bg-rose-600/25 text-rose-200'
                : 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
            }`}
          >
            <span className="flex items-center gap-1.5 text-[11px]">
              <span
                className={`h-2 w-2 rounded-full ${
                  activeAmbulance.demoStatus === 'engaged'
                    ? 'bg-rose-400 animate-ping'
                    : 'bg-emerald-400'
                }`}
              />
              {activeAmbulance.demoStatus === 'engaged'
                ? t.hud.engagedBadge
                : t.hud.emptyBadge}
            </span>
          </div>

          <div className="mt-2 overflow-hidden rounded-xl border border-white/10 bg-black/40">
            <img
              src="/real-media/portal-108-ambulance.jpg"
              alt="108 Emergency Ambulance (Wikimedia Commons)"
              className="h-24 w-full object-cover"
            />
          </div>

          <div className="mt-2 space-y-1 text-[11px] text-slate-200">
            <div className="font-semibold text-white">{activeAmbulance.provider}</div>
            <div className="text-[10px] text-cyan-300">{activeAmbulance.driverLabel}</div>
            <div className="text-[10px] text-slate-300">{activeAmbulance.statusSummary}</div>
            <div className="hud-mono text-[9px] text-emerald-300">
              Live GPS: {(liveAmbulanceCoords[activeAmbulance.id] ?? activeAmbulance.coordinate)[1].toFixed(5)}° N,{' '}
              {(liveAmbulanceCoords[activeAmbulance.id] ?? activeAmbulance.coordinate)[0].toFixed(5)}° E
            </div>
            <div className="text-[10px] text-slate-400">
              Base: <span className="text-slate-200">{activeAmbulance.baseHospital}</span>
            </div>
          </div>

          {(() => {
            const directNum =
              customAmbulancePhones[activeAmbulance.id] || activeAmbulance.directDemoNumber;
            const cleanTel = directNum.replace(/[^+\d]/g, '');
            const isCustom = Boolean(customAmbulancePhones[activeAmbulance.id]);
            return (
              <div className="mt-2.5 rounded-xl border border-emerald-400/40 bg-emerald-950/40 p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-300">
                    Exact Unit Direct Line ({activeAmbulance.unitCode})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPopupEditingPhone((e) => !e);
                      setPopupPhoneDraft(directNum);
                    }}
                    className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200 hover:bg-white/20"
                  >
                    {popupEditingPhone ? 'Cancel' : 'Edit #'}
                  </button>
                </div>

                {popupEditingPhone ? (
                  <div className="flex gap-1.5">
                    <input
                      type="tel"
                      value={popupPhoneDraft}
                      onChange={(e) => setPopupPhoneDraft(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="hud-mono h-8 flex-1 rounded-lg border border-cyan-400/50 bg-slate-950 px-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const cleaned = popupPhoneDraft.trim();
                        if (cleaned.length >= 3) {
                          handleUpdateAmbulancePhone(activeAmbulance.id, cleaned);
                        }
                        setPopupEditingPhone(false);
                      }}
                      className="h-8 rounded-lg bg-emerald-500 px-3 text-[11px] font-extrabold text-slate-950"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <span className="hud-mono text-sm font-extrabold text-white">{directNum}</span>
                    <span className="hud-mono rounded bg-amber-500/20 px-1.5 py-0.5 text-[8px] font-bold text-amber-300">
                      {isCustom ? 'CUSTOM #' : 'DEMO UNIT #'}
                    </span>
                  </div>
                )}

                <a
                  href={`tel:${cleanTel}`}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                >
                  <PhoneCall className="h-3.5 w-3.5" /> {t.hud.directCallBtn} · {activeAmbulance.regNumber}
                </a>
              </div>
            );
          })()}

          <div className="mt-2 flex flex-wrap gap-1">
            {activeAmbulance.equipment.map((eq) => (
              <span
                key={eq}
                className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-semibold text-slate-200"
              >
                {eq}
              </span>
            ))}
          </div>

          <div className="mt-2 text-[9px] text-amber-200/80">
            Direct unit line routes to this exact ambulance (tap Edit # for live demo testing). Dial 108 for real emergencies.
          </div>

          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <a
              href={`tel:${activeAmbulance.callNumber}`}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl bg-rose-600 text-[11px] font-extrabold text-white hover:bg-rose-500"
            >
              <PhoneCall className="h-3.5 w-3.5" /> {t.hud.official108Btn}
            </a>
            <button
              type="button"
              onClick={() => handleLocateAmbulance(activeAmbulance.id)}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25"
            >
              <Crosshair className="h-3.5 w-3.5" /> {t.hud.locate3dBtn}
            </button>
          </div>
          <button
            type="button"
            onClick={() =>
              handlePreviewStreetCoord(
                liveAmbulanceCoords[activeAmbulance.id] ?? activeAmbulance.coordinate,
                `Ambulance ${activeAmbulance.regNumber} · ${activeAmbulance.currentArea}`
              )
            }
            className="mt-1.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 text-[11px] font-extrabold text-emerald-200 hover:bg-emerald-500/25"
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>View Exact Area on Real Map</span>
          </button>
        </div>
      )}

      {/* LARGE FULL-VIEW REAL GOOGLE MAPS & 360° GOOGLE STREET VIEW MODAL */}
      {googleMapPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4 backdrop-blur-sm"
          onClick={() => setGoogleMapPreview(null)}
        >
          <div
            className="hud-glass w-[96vw] max-w-6xl overflow-hidden rounded-2xl border border-cyan-400/50 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
                  <MapPin className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="hud-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    {t.hud.realGoogleViewTitle}
                  </div>
                  <div className="truncate text-sm font-extrabold text-white">
                    {googleMapPreview.label}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGoogleMapPreview(null)}
                aria-label="Close Google Maps view"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/30 px-4 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setGoogleMapPreview((prev) => (prev ? { ...prev, mapType: 'sv' } : null))
                  }
                  className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-bold ${
                    googleMapPreview.mapType === 'sv'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-white/10 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>360° Street View</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setGoogleMapPreview((prev) => (prev ? { ...prev, mapType: 'k' } : null))
                  }
                  className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-bold ${
                    googleMapPreview.mapType === 'k'
                      ? 'bg-cyan-400 text-slate-950'
                      : 'bg-white/10 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  <Satellite className="h-3.5 w-3.5" />
                  <span>{t.hud.googleSatelliteMode}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setGoogleMapPreview((prev) => (prev ? { ...prev, mapType: 'm' } : null))
                  }
                  className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-bold ${
                    googleMapPreview.mapType === 'm'
                      ? 'bg-cyan-400 text-slate-950'
                      : 'bg-white/10 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  <span>{t.hud.googleStreetMapMode}</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setApiKeyDraft(googleApiKey);
                    setShowApiKeyBox((s) => !s);
                  }}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold ${
                    googleApiKey
                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  <span>{googleApiKey ? 'API Key Active' : 'Add Google API Key'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const c = googleMapPreview.coordinate;
                    setGoogleMapPreview(null);
                    setVisualMode('game3d');
                    flyTo(c, 16.3, 62, -20);
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <Box className="h-3.5 w-3.5" />
                  <span>{t.hud.fly3dBtn}</span>
                </button>
              </div>
            </div>

            {showApiKeyBox && (
              <div className="border-b border-white/10 bg-slate-900/95 px-4 py-2.5 space-y-1.5 text-[11px]">
                <div className="font-bold text-emerald-300">
                  Zero-Key Mode Already Active! (Optional Google Cloud Embed API Key)
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="password"
                    value={apiKeyDraft}
                    onChange={(e) => setApiKeyDraft(e.target.value)}
                    placeholder="Optional: Paste your own Google Maps Embed API key (AIza...)"
                    className="hud-mono h-8 flex-1 rounded-lg border border-cyan-400/40 bg-slate-950 px-2.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = apiKeyDraft.trim();
                      setGoogleApiKey(trimmed);
                      try {
                        if (trimmed) window.localStorage.setItem('dvg_google_maps_api_key', trimmed);
                        else window.localStorage.removeItem('dvg_google_maps_api_key');
                      } catch {
                        // ignore storage error
                      }
                      setShowApiKeyBox(false);
                    }}
                    className="h-8 rounded-lg bg-emerald-500 px-3 text-xs font-extrabold text-slate-950"
                  >
                    Save Key
                  </button>
                </div>
                <div className="text-[10px] text-slate-400">
                  360° Street View, Satellite & Google Map work without any key. To use your own Google Cloud quota, set{' '}
                  <code className="text-cyan-300">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> in{' '}
                  <code className="text-cyan-300">.env.local</code>.
                </div>
              </div>
            )}

            <div className="relative h-[72vh] min-h-[460px] max-h-[820px] w-full bg-slate-950">
              {(() => {
                const lat = googleMapPreview.coordinate[1];
                const lng = googleMapPreview.coordinate[0];
                const key = googleApiKey.trim();
                let iframeSrc = '';
                if (googleMapPreview.mapType === 'sv') {
                  iframeSrc = key
                    ? `https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(key)}&location=${lat},${lng}&heading=0&pitch=0&fov=85`
                    : `https://maps.google.com/maps?q=&layer=c&cbll=${lat},${lng}&cbp=11,0,0,0,0&ie=UTF8&output=svembed`;
                } else if (googleMapPreview.mapType === 'k') {
                  iframeSrc = key
                    ? `https://www.google.com/maps/embed/v1/view?key=${encodeURIComponent(key)}&center=${lat},${lng}&zoom=19&maptype=satellite`
                    : `https://maps.google.com/maps?q=${lat},${lng}&t=k&z=19&ie=UTF8&iwloc=&output=embed`;
                } else {
                  iframeSrc = key
                    ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${lat},${lng}&zoom=18`
                    : `https://maps.google.com/maps?q=${lat},${lng}&t=m&z=18&ie=UTF8&iwloc=&output=embed`;
                }
                return (
                  <iframe
                    key={iframeSrc}
                    title={`Google Maps - ${googleMapPreview.label}`}
                    src={iframeSrc}
                    className="h-full w-full border-0"
                    loading="lazy"
                    allowFullScreen
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                );
              })()}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-950/90 px-4 py-3">
              <div className="hud-mono text-[11px] text-slate-400">
                GPS: {googleMapPreview.coordinate[1].toFixed(5)}° N,{' '}
                {googleMapPreview.coordinate[0].toFixed(5)}° E · Davangere
              </div>
              <a
                href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${googleMapPreview.coordinate[1]},${googleMapPreview.coordinate[0]}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{t.hud.openGoogleStreetView}</span>
              </a>
            </div>
          </div>
        </div>
      )}

      <CommandSpotlight
        open={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        vehicles={vehicles}
        onFlyTo={flyTo}
        onOpenSatelliteAt={handleOpenSatelliteAt}
        onOpenStreetView={handlePreviewStreetCoord}
        onInspectLandmark={(lmId) => handleInspectLandmark(lmId, true)}
        onSelectBus={(busId) => {
          setSelectedBusId(busId);
          setActiveTab('insideBus');
          setDrawerOpen(true);
        }}
        onOpenAtlas={() => {
          setActiveTab('atlas');
          setDrawerOpen(true);
        }}
      />

      <StudioCinemaHero
        open={cinemaOpen}
        onEnter3D={() => {
          dismissCinema();
          setVisualMode('game3d');
        }}
        onEnterSatellite={() => {
          dismissCinema();
          setVisualMode('satellite');
        }}
        onEnterAtlas={() => {
          dismissCinema();
          setActiveTab('atlas');
          setDrawerOpen(true);
        }}
        onOpenStreetView={() => {
          dismissCinema();
          handlePreviewStreetCoord(activeSpot.coord, activeSpot.label);
        }}
      />

      <GisCartographyOverlay
        coordinate={cameraTelemetry.coordinate}
        bearingDeg={cameraTelemetry.bearingDeg}
        altitudeMeters={cameraTelemetry.altitudeMeters}
        modeLabel={
          visualMode === 'game3d'
            ? '3D Twin'
            : visualMode === 'satellite'
            ? 'Satellite GIS'
            : 'Vector Map'
        }
        fps={cameraTelemetry.fps}
        onResetNorth={() => setResetNorthSeq((n) => n + 1)}
      />

      <HudBottomBar
        aiMode={aiMode}
        telemetry={liveTelemetry}
        tourOpen={tourOpen}
        tourStepIndex={tourStepIndex}
        isPlaying={isPlaying}
        onSelectTourStep={applyTourStep}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onCloseTour={() => setTourOpen(false)}
        onQuickGps={() => {
          setActiveTab('trip');
          setDrawerOpen(true);
          handleRequestGps();
        }}
        onQuickEmergency={() => {
          setActiveTab('civic');
          setCivicSubTab('emergency');
          setDrawerOpen(true);
          setGreenWaveActive(true);
          flyTo([75.9182, 14.4570]);
        }}
      />
    </div>
  );
}
