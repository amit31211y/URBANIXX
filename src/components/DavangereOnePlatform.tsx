'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Ambulance,
  Bell,
  BookOpenCheck,
  Bus,
  ChevronRight,
  Compass,
  Crosshair,
  Globe,
  Home,
  Layers,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Pause,
  Phone,
  Play,
  Plus,
  Route,
  Satellite,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Truck,
  Video,
  X,
} from 'lucide-react';
import { DAVANGERE_AREAS_ATLAS } from '@/data/davangereAtlas';
import {
  DAVANGERE_CCTV_NODES,
  type CctvNodeAlertState,
  type DavangereCctvNode,
} from '@/data/davangereCctvNodes';
import {
  BUS_ROUTES,
  BUS_STOP_PASSPORTS,
  DAVANGERE_CENTER,
  DAVANGERE_LANDMARKS,
  DEMO_AMBULANCE_FLEET,
  DEMO_VEHICLE_SEEDS,
  EMERGENCY_GREENWAVE_ROUTE,
} from '@/data/davangereGeo';
import {
  DAVANGERE_WASTE_FLEET_SEEDS,
  DAVANGERE_WASTE_STREETS,
} from '@/data/davangereWasteData';
import {
  getRealAmbulancePhotoForUnit,
  getRealBusPhotoForVehicle,
} from '@/data/realFleetMedia';
import { DemoBusSimulationProvider, haversineMeters } from '@/domain/busProvider';
import { calculatePriorityScore } from '@/domain/priorityScore';
import { DEMO_ROAD_SECTIONS, computeRoadReliabilityIndex } from '@/domain/roadtraceEngine';
import { DemoWasteSimulationProvider } from '@/domain/wasteProvider';
import type { BusVehicleState, CivicReport, LngLat, Locale } from '@/domain/types';
import type { MapLayerVisibility, WasteVehicleState } from '@/domain/wasteTypes';
import { useLocale } from '@/i18n/LocaleContext';
import { useTheme } from '@/i18n/ThemeContext';
import { getUrbanixCopy, localizeDomainText } from '@/i18n/urbanixUiCopy';
import { CityPulseRoadsApp } from './CityPulseRoadsApp';
import type {
  ThreeCameraTelemetry,
  ThreeSkyMood,
  ThreeWorldFocusTarget,
  UserStreetLocation,
} from './DavangereThreeGameWorld';
import type { TacticalOpticalMode } from '@/domain/godsEyeIntel';
import { GodsEyeCompactStrip, useGodsEyeLiveIntel } from './GodsEyeIntelHud';
import { Emergency108App } from './Emergency108App';
import { GeoSatelliteStreetModal, type GeoInspectionTarget } from './GeoSatelliteStreetModal';
import { MobilePhonePreviewStudio } from './MobilePhonePreviewStudio';
import { OfficialRecordsPortal } from './OfficialRecordsPortal';
import type {
  HomeToVehicleConnector,
  PortalMapMarker,
  PortalMapRouteLine,
} from './PortalSatelliteMap';
import { SmartBusApp } from './SmartBusApp';
import { UrbanixLogo } from './UrbanixLogo';
import { WasteTipperApp } from './WasteTipperApp';

const DavangereThreeGameWorld = dynamic(
  () => import('./DavangereThreeGameWorld').then((mod) => mod.DavangereThreeGameWorld),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#0d1821] text-sm font-medium text-slate-200">
        Loading Davangere 3D Simulator...
      </div>
    ),
  }
);

const PortalSatelliteMap = dynamic(
  () => import('./PortalSatelliteMap').then((mod) => mod.PortalSatelliteMap),
  { ssr: false }
);

const CctvEdgeConsoleModal = dynamic(
  () => import('./CctvEdgeConsoleModal').then((mod) => mod.CctvEdgeConsoleModal),
  { ssr: false }
);

const LiveAiCctvStream = dynamic(
  () => import('./LiveAiCctvStream').then((mod) => mod.LiveAiCctvStream),
  { ssr: false }
);

export type ActiveWorkspace = 'home' | 'roads' | 'bus' | 'ambulance' | 'waste';
type TopView = 'control' | 'records' | 'mobile';
type MapDisplayMode = '3d' | '2d';

interface DavangereOnePlatformProps {
  initialReports: CivicReport[];
}

type BottomSheetSelection =
  | { kind: 'bus'; busId: string; clickSeq: number }
  | { kind: 'bus_stop'; stopId: string }
  | { kind: 'ambulance'; ambulanceId: string; clickSeq: number }
  | { kind: 'waste'; vehicleId: string }
  | { kind: 'landmark'; landmarkId: string }
  | null;

const INITIAL_USER_LOC: UserStreetLocation = {
  coordinate: [75.9154, 14.4581],
  label: 'PJ Extension · Davangere',
  isRealGps: false,
  seq: 1,
};

function computeRouteFareRange(stopCount: number): string {
  const minFare = 10;
  const maxFare = Math.min(35, Math.max(15, 10 + Math.round(stopCount * 2.5)));
  return `₹${minFare}–₹${maxFare}`;
}

function samplePolylineAtT(coords: LngLat[], tRaw: number): LngLat {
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

function findNearestAtlasLabel(coord: LngLat): string {
  let nearest = DAVANGERE_AREAS_ATLAS[0]!;
  let best = Infinity;
  for (const area of DAVANGERE_AREAS_ATLAS) {
    const d = Math.hypot(area.coordinate[0] - coord[0], area.coordinate[1] - coord[1]);
    if (d < best) {
      best = d;
      nearest = area;
    }
  }
  return `${nearest.name} (${nearest.wardLabel})`;
}

export function DavangereOnePlatform({ initialReports }: DavangereOnePlatformProps) {
  const { locale, setLocale } = useLocale();
  const { isDark, toggleTheme } = useTheme();
  const copy = useMemo(() => getUrbanixCopy(locale), [locale]);

  const [topView, setTopView] = useState<TopView>('control');
  // CityPulse (roads) is the primary Home Page; Bus, 108 & Waste live under "More services (demo)"
  const [workspace, setWorkspace] = useState<ActiveWorkspace>('roads');
  const [fullScreenSim, setFullScreenSim] = useState(false);
  const [simPlaying, setSimPlaying] = useState(true);
  // 2D-first lightweight default for fast initial loading; 3D City Twin lazy-mounts on first open!
  const [mapMode, setMapMode] = useState<MapDisplayMode>('2d');
  const [hasMounted3D, setHasMounted3D] = useState(false);
  const [showCctvLayer, setShowCctvLayer] = useState(true);
  const [dockedCctvNode, setDockedCctvNode] = useState<DavangereCctvNode | null>(null);
  const [cctvDockStatus, setCctvDockStatus] = useState<string | null>(null);
  const [activeCctvModalNode, setActiveCctvModalNode] = useState<DavangereCctvNode | null>(null);
  const [cctvAlertStates, setCctvAlertStates] = useState<Record<string, CctvNodeAlertState>>({});
  const [opticalMode, setOpticalMode] = useState<TacticalOpticalMode>('std');
  const [showAirspace, setShowAirspace] = useState(true);
  const [cinematicOrbit3D, setCinematicOrbit3D] = useState(false);
  const [topDownViewSeq, setTopDownViewSeq] = useState(0);
  const [cameraHud, setCameraHud] = useState<{
    lat: number;
    lon: number;
    altM: number;
    bearing: number;
    fps: number;
  }>({ lat: DAVANGERE_CENTER[1], lon: DAVANGERE_CENTER[0], altM: 740, bearing: 0, fps: 60 });
  const { intel: liveIntel } = useGodsEyeLiveIntel(60_000);
  const [reports, setReports] = useState<CivicReport[]>(initialReports);

  const openMapMode = useCallback((next: MapDisplayMode) => {
    if (next === '3d') setHasMounted3D(true);
    setMapMode(next);
  }, []);
  const [skyMood, setSkyMood] = useState<ThreeSkyMood>('day');
  const [greenWaveActive, setGreenWaveActive] = useState(false);

  const [selectedBusRouteId, setSelectedBusRouteId] = useState<string>(
    BUS_ROUTES[0]?.id ?? 'route-101'
  );
  const [appliedBusRouteIds, setAppliedBusRouteIds] = useState<string[] | null>(null);
  const [appliedBusTripLabel, setAppliedBusTripLabel] = useState<string | null>(null);
  const [selectedWasteVehicleId, setSelectedWasteVehicleId] = useState<string | null>(
    DAVANGERE_WASTE_FLEET_SEEDS[0]?.vehicleId ?? null
  );
  const [dropPinMode, setDropPinMode] = useState(false);
  const [droppedPin, setDroppedPin] = useState<{ coordinate: LngLat; label: string } | null>(null);

  const [userLocation, setUserLocation] = useState<UserStreetLocation>(INITIAL_USER_LOC);
  const [gpsStatusCode, setGpsStatusCode] = useState<'detecting' | 'live' | 'ready' | 'demo'>(
    'ready'
  );
  const [gpsAccuracyM, setGpsAccuracyM] = useState<number>(0);
  const [watchPlace, setWatchPlace] = useState<{
    coordinate: LngLat;
    label: string;
    radiusMeters: number;
  } | null>({
    coordinate: [75.9154, 14.4581],
    label: 'My Home · PJ Extension',
    radiusMeters: 1200,
  });

  const cameraCoordRef = useRef<LngLat>(DAVANGERE_CENTER);
  const compassIconRef = useRef<SVGSVGElement | null>(null);

  const [focusTarget, setFocusTarget] = useState<ThreeWorldFocusTarget | null>(null);
  const [map2DFocus, setMap2DFocus] = useState<{
    coord: LngLat;
    zoom?: number;
    seq: number;
  } | null>(null);
  const [resetNorthSeq, setResetNorthSeq] = useState(0);
  const [zoomInSeq, setZoomInSeq] = useState(0);
  const [zoomOutSeq, setZoomOutSeq] = useState(0);

  const [layersMenuOpen, setLayersMenuOpen] = useState(false);
  const [layerToggles, setLayerToggles] = useState({
    buses: true,
    busStops: true,
    ambulances: true,
    hospitals: true,
    waste: true,
    roadDefects: true,
  });

  const [sheetSelection, setSheetSelection] = useState<BottomSheetSelection>(null);
  const [geoModalTarget, setGeoModalTarget] = useState<GeoInspectionTarget | null>(null);
  const [clickCounter, setClickCounter] = useState(0);

  const [nearbyToast, setNearbyToast] = useState<{
    kind: 'ambulance' | 'bus';
    km: string;
    photoUrl: string;
    targetId: string;
    coordinate: LngLat;
  }>({
    kind: 'ambulance',
    km: '1.2',
    photoUrl: getRealAmbulancePhotoForUnit('amb-108-1').url,
    targetId: DEMO_AMBULANCE_FLEET[0]?.id ?? 'amb-108-1',
    coordinate: [75.9167, 14.457],
  });

  const navLabels = useMemo(() => {
    if (locale === 'kn') {
      return {
        control: 'ನಿಯಂತ್ರಣ ಕೇಂದ್ರ',
        leaderboard: 'ಲೀಡರ್‌ಬೋರ್ಡ್',
        records: 'ಅಧಿಕೃತ ದಾಖಲೆಗಳು',
        mobile: 'Android / iOS',
        fullMap: 'ಪೂರ್ಣ 360°',
        splitView: 'ವಿಭಜಿತ ನೋಟ',
        wards: 'ದಾವಣಗೆರೆ · 36 ವಾರ್ಡ್‌ಗಳು',
      };
    }
    if (locale === 'hi') {
      return {
        control: 'कंट्रोल सेंटर',
        leaderboard: 'लीडरबोर्ड',
        records: 'आधिकारिक रिकॉर्ड',
        mobile: 'Android / iOS',
        fullMap: 'पूर्ण 360°',
        splitView: 'स्प्लिट व्यू',
        wards: 'दावणगेरे · 36 वार्ड',
      };
    }
    return {
      control: 'Control Centre',
      leaderboard: 'Leaderboard',
      records: 'Records',
      mobile: 'Android / iOS',
      fullMap: 'Full 360°',
      splitView: 'Split View',
      wards: 'Davangere · 36 Wards',
    };
  }, [locale]);

  useEffect(() => {
    if (!fullScreenSim) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullScreenSim(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullScreenSim]);

  // Simulated Bus, 108 Ambulance & Waste Providers (1.6s tick, 60fps interpolated inside 2D Map!)
  const busProviderRef = useRef<DemoBusSimulationProvider | null>(null);
  const wasteProviderRef = useRef<DemoWasteSimulationProvider | null>(null);
  const [vehicles, setVehicles] = useState<BusVehicleState[]>([]);
  const [wasteVehicles, setWasteVehicles] = useState<WasteVehicleState[]>([]);
  const [liveAmbulances, setLiveAmbulances] = useState<
    Array<{
      id: string;
      regNumber: string;
      directDemoNumber: string;
      demoStatus: 'empty' | 'engaged';
      coordinate: LngLat;
    }>
  >(() =>
    DEMO_AMBULANCE_FLEET.map((a) => ({
      id: a.id,
      regNumber: a.regNumber,
      directDemoNumber: a.directDemoNumber,
      demoStatus: a.demoStatus,
      coordinate: a.coordinate,
    }))
  );

  // Initialize providers once; only run periodic React state ticks when an active list view needs them!
  // (2D Map & 3D Simulator animate ALL vehicles natively at 60 FPS along real road polylines!)
  const needsFleetReactTick =
    topView === 'mobile' ||
    workspace === 'bus' ||
    workspace === 'ambulance' ||
    workspace === 'waste' ||
    workspace === 'home';

  useEffect(() => {
    if (!busProviderRef.current) {
      busProviderRef.current = new DemoBusSimulationProvider(
        BUS_ROUTES,
        BUS_STOP_PASSPORTS,
        DEMO_VEHICLE_SEEDS
      );
    }
    if (!wasteProviderRef.current) {
      wasteProviderRef.current = new DemoWasteSimulationProvider(
        DAVANGERE_WASTE_FLEET_SEEDS,
        DAVANGERE_WASTE_STREETS
      );
    }
    let tick = 10;
    const sync = () => {
      if (document.hidden) return;
      if (busProviderRef.current) setVehicles(busProviderRef.current.getVehicles(tick));
      if (wasteProviderRef.current) {
        setWasteVehicles(wasteProviderRef.current.getVehicles(tick, Date.now()));
      }
      setLiveAmbulances(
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
            directDemoNumber: unit.directDemoNumber,
            demoStatus: unit.demoStatus,
            coordinate: samplePolylineAtT(pathCoords, pingPongT),
          };
        })
      );
      tick += 1;
    };
    // Initial populate once so switching modules is instantaneous
    if (vehicles.length === 0 || wasteVehicles.length === 0) {
      sync();
    }
    if (!needsFleetReactTick) return;
    const id = window.setInterval(sync, 3000);
    return () => window.clearInterval(id);
  }, [needsFleetReactTick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (workspace === 'waste') {
      const firstWaste = wasteVehicles[0];
      const targetCoord =
        firstWaste?.coordinate ??
        DAVANGERE_WASTE_FLEET_SEEDS[0]?.routeCoordinates[0] ??
        DAVANGERE_CENTER;
      const vid = firstWaste?.vehicleId ?? DAVANGERE_WASTE_FLEET_SEEDS[0]?.vehicleId;
      if (vid) setSelectedWasteVehicleId(vid);
      setFocusTarget((prev) => ({
        coordinate: targetCoord,
        wasteVehicleId: vid,
        dist: 42,
        seq: (prev?.seq ?? 0) + 1,
      }));
      setMap2DFocus((prev) => ({
        coord: targetCoord,
        zoom: 14.8,
        seq: (prev?.seq ?? 0) + 1,
      }));
    }
  }, [workspace]); // eslint-disable-line react-hooks/exhaustive-deps

  const requestUserGps = useCallback((silent = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatusCode('demo');
      return;
    }
    if (!silent) setGpsStatusCode('detecting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coord: LngLat = [pos.coords.longitude, pos.coords.latitude];
        const acc = Math.round(pos.coords.accuracy || 0);
        const inDvg =
          coord[0] >= 75.85 && coord[0] <= 75.99 && coord[1] >= 14.39 && coord[1] <= 14.51;
        const safeCoord: LngLat = inDvg ? coord : [75.9154, 14.4581];
        setGpsAccuracyM(acc);
        setGpsStatusCode(inDvg ? 'live' : 'ready');
        setUserLocation((prev) => ({
          coordinate: safeCoord,
          label: inDvg ? `Live GPS (±${acc}m)` : 'PJ Extension · Davangere',
          isRealGps: inDvg,
          seq: prev.seq + 1,
        }));
        setWatchPlace({
          coordinate: safeCoord,
          label: inDvg ? 'My Live GPS' : 'My Home · PJ Extension',
          radiusMeters: 1200,
        });
        if (!silent) {
          setFocusTarget((prev) => ({
            coordinate: safeCoord,
            dist: 34,
            seq: (prev?.seq ?? 0) + 1,
          }));
          setMap2DFocus((prev) => ({
            coord: safeCoord,
            zoom: 15.2,
            seq: (prev?.seq ?? 0) + 1,
          }));
        }
      },
      () => {
        setGpsStatusCode('demo');
        if (!silent) setUserLocation((prev) => ({ ...prev, seq: prev.seq + 1 }));
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60_000 }
    );
  }, []);

  const gpsChipLabel =
    gpsStatusCode === 'live'
      ? `${copy.gpsLive} (±${gpsAccuracyM}m)`
      : gpsStatusCode === 'ready'
      ? copy.gpsReady
      : gpsStatusCode === 'detecting'
      ? copy.gpsDetecting
      : copy.gpsDemoPin;

  const handlePinDroppedFromMap = useCallback((coord: LngLat, label?: string) => {
    const resolvedLabel = label || findNearestAtlasLabel(coord);
    setDroppedPin({ coordinate: coord, label: resolvedLabel });
    setDropPinMode(false);
  }, []);

  const handleCameraTelemetry = useCallback((t: ThreeCameraTelemetry) => {
    cameraCoordRef.current = t.coordinate;
    if (compassIconRef.current) {
      compassIconRef.current.style.transform = `rotate(${-t.bearingDeg}deg)`;
    }
    setCameraHud({
      lat: t.coordinate[1],
      lon: t.coordinate[0],
      altM: t.altitudeMeters,
      bearing: Math.round(t.bearingDeg),
      fps: t.fps,
    });
  }, []);

  const effectiveLayers: MapLayerVisibility = useMemo(() => {
    if (workspace === 'roads') {
      return {
        buses: false,
        busStops: false,
        ambulances: false,
        hospitals: false,
        wasteVehicles: false,
        wasteHotspots: false,
        civicIssues: true,
        utilityOutages: false,
      };
    }
    if (workspace === 'bus') {
      return {
        buses: true,
        busStops: true,
        ambulances: false,
        hospitals: false,
        wasteVehicles: false,
        wasteHotspots: false,
        civicIssues: false,
        utilityOutages: false,
      };
    }
    if (workspace === 'ambulance') {
      return {
        buses: false,
        busStops: false,
        ambulances: true,
        hospitals: true,
        wasteVehicles: false,
        wasteHotspots: false,
        civicIssues: false,
        utilityOutages: false,
      };
    }
    if (workspace === 'waste') {
      return {
        buses: false,
        busStops: false,
        ambulances: false,
        hospitals: false,
        wasteVehicles: true,
        wasteHotspots: true,
        civicIssues: false,
        utilityOutages: false,
      };
    }
    return {
      buses: layerToggles.buses,
      busStops: layerToggles.busStops,
      ambulances: layerToggles.ambulances,
      hospitals: layerToggles.hospitals,
      wasteVehicles: layerToggles.waste,
      wasteHotspots: layerToggles.waste,
      civicIssues: layerToggles.roadDefects,
      utilityOutages: false,
    };
  }, [layerToggles, workspace]);

  const showBusStops3D =
    workspace === 'bus'
      ? true
      : workspace === 'roads' || workspace === 'ambulance' || workspace === 'waste'
      ? false
      : layerToggles.busStops;

  const showRoadDefects3D =
    workspace === 'roads' || (workspace === 'home' && layerToggles.roadDefects);

  const roadDefectPins = useMemo(() => {
    const fromReports = reports
      .filter((r) => r.status !== 'resolved' && r.status !== 'rejected')
      .map((r) => ({
        id: r.id,
        title: r.title,
        coordinate: r.coordinate,
        isCritical:
          (r.overrideScore ?? calculatePriorityScore(r.priorityInputs).effectiveScore) >= 75,
      }));
    const fromRoadtrace = DEMO_ROAD_SECTIONS.map((s) => {
      const rri = computeRoadReliabilityIndex(s);
      return {
        id: s.id,
        title: `${s.id} · ${s.name} (${rri.score !== null ? `RRI ${rri.score}` : 'Unranked'})`,
        coordinate: s.coordinate,
        isCritical: s.recurringDefectsCount >= 2 || (rri.score !== null && rri.score < 55),
      };
    });
    return [...fromRoadtrace, ...fromReports];
  }, [reports]);

  const map2DRouteLines = useMemo<PortalMapRouteLine[]>(() => {
    if (workspace === 'bus') {
      const targetIds =
        appliedBusRouteIds && appliedBusRouteIds.length > 0
          ? appliedBusRouteIds
          : [selectedBusRouteId];
      const matchingRoutes = BUS_ROUTES.filter((r) => targetIds.includes(r.id));
      const list = matchingRoutes.length > 0 ? matchingRoutes : BUS_ROUTES.slice(0, 1);
      return list.map((active, idx) => {
        const coords =
          active.coordinates.length >= 2
            ? active.coordinates
            : active.stopIds
                .map((id) => BUS_STOP_PASSPORTS.find((s) => s.id === id)?.coordinate)
                .filter((c): c is LngLat => Boolean(c));
        return {
          id: active.id,
          color: idx === 0 ? '#0d7480' : '#0284c7',
          coordinates: coords,
          width: idx === 0 ? 5.5 : 4,
        };
      });
    }
    if (workspace === 'waste') {
      return DAVANGERE_WASTE_FLEET_SEEDS.map((s) => ({
        id: s.routeId,
        color: s.role === 'door_to_door_tipper' ? '#059669' : '#0d7480',
        coordinates: s.routeCoordinates,
        width: s.vehicleId === selectedWasteVehicleId ? 5.5 : 3.5,
      }));
    }
    if (workspace === 'ambulance') {
      return [
        {
          id: 'greenwave',
          color: greenWaveActive ? '#059669' : '#be123c',
          coordinates: EMERGENCY_GREENWAVE_ROUTE,
          width: 4.5,
        },
      ];
    }
    return [];
  }, [appliedBusRouteIds, greenWaveActive, selectedBusRouteId, selectedWasteVehicleId, workspace]);

  const map2DMarkers = useMemo<PortalMapMarker[]>(() => {
    const homeCoord = watchPlace?.coordinate ?? userLocation.coordinate;
    const homeLabel = watchPlace?.label ?? userLocation.label;
    const userPin: PortalMapMarker = {
      id: 'user-home-pin',
      label: homeLabel,
      subtitle: 'Pinned Home / GPS',
      coordinate: homeCoord,
      color: '#16A34A',
      badge: 'HOME',
      active: true,
    };

    if (workspace === 'roads') {
      const roadtracePins: PortalMapMarker[] = DEMO_ROAD_SECTIONS.map((s) => {
        const rri = computeRoadReliabilityIndex(s);
        const color =
          rri.score === null
            ? '#64748b'
            : rri.score >= 70
            ? '#0d7480'
            : rri.score >= 50
            ? '#ca8a04'
            : '#be123c';
        return {
          id: s.id,
          label: localizeDomainText(s.name, locale),
          subtitle: rri.score !== null ? `RRI ${rri.score}/100` : copy.cpInsufficientData,
          coordinate: s.coordinate,
          color,
          badge: rri.score !== null ? `RRI ${rri.score}` : 'N/A',
          iconType: 'civic',
        };
      });
      const reportPins: PortalMapMarker[] = reports.map((r) => ({
        id: r.id,
        label: r.title,
        subtitle: localizeDomainText(r.corridor, locale),
        coordinate: r.coordinate,
        color: r.status === 'resolved' ? '#059669' : '#e11d48',
        badge: r.status === 'resolved' ? 'FIXED' : 'ISSUE',
        iconType: 'civic',
      }));
      return [userPin, ...roadtracePins, ...reportPins];
    }

    if (workspace === 'bus') {
      const filteredBuses =
        appliedBusRouteIds && appliedBusRouteIds.length > 0
          ? vehicles.filter((v) => appliedBusRouteIds.includes(v.routeId))
          : vehicles.slice(0, 14);
      const busPins: PortalMapMarker[] = filteredBuses.map((v) => {
        const rt = BUS_ROUTES.find((r) => r.id === v.routeId);
        return {
          id: v.vehicleId,
          label: `${v.routeNumber} · ${v.busNumber}`,
          subtitle: `${Math.round(v.speedKmh ?? 24)} km/h`,
          coordinate: v.coordinate,
          color: v.routeId === selectedBusRouteId ? '#0d7480' : '#0369a1',
          badge: v.routeNumber,
          active: v.routeId === selectedBusRouteId,
          moving: true,
          routeCoordinates: rt?.coordinates,
          initialDistanceRatio: v.progressRatio,
          speedKmh: v.speedKmh ?? 25,
          direction: v.direction === 'inbound' ? -1 : 1,
        };
      });
      const activeRoutes = BUS_ROUTES.filter((r) =>
        appliedBusRouteIds && appliedBusRouteIds.length > 0
          ? appliedBusRouteIds.includes(r.id)
          : r.id === selectedBusRouteId
      );
      const activeStopIds = new Set(activeRoutes.flatMap((r) => r.stopIds));
      const stopPool =
        activeStopIds.size > 0
          ? BUS_STOP_PASSPORTS.filter((s) => activeStopIds.has(s.id))
          : BUS_STOP_PASSPORTS.slice(0, 12);
      const stopPins: PortalMapMarker[] = stopPool.map((s) => ({
        id: s.id,
        label: localizeDomainText(s.name, locale),
        subtitle: localizeDomainText(s.corridor, locale),
        coordinate: s.coordinate,
        color: '#0369a1',
        badge: 'STOP',
      }));
      return [userPin, ...busPins, ...stopPins];
    }

    if (workspace === 'ambulance') {
      const hospPins: PortalMapMarker[] = DAVANGERE_LANDMARKS.filter(
        (l) => l.category === 'health'
      ).map((h) => ({
        id: h.id,
        label: localizeDomainText(h.name, locale),
        subtitle: localizeDomainText(h.address, locale),
        coordinate: h.coordinate,
        color: '#be123c',
        badge: 'HOSP',
        iconType: 'health',
      }));
      const ambPins: PortalMapMarker[] = liveAmbulances.map((a, idx) => {
        const unitSeed = DEMO_AMBULANCE_FLEET.find((u) => u.id === a.id);
        const ambPath =
          unitSeed && unitSeed.routeIndex >= 0
            ? BUS_ROUTES[unitSeed.routeIndex]?.coordinates ?? EMERGENCY_GREENWAVE_ROUTE
            : EMERGENCY_GREENWAVE_ROUTE;
        return {
          id: a.id,
          label: `108 ${a.regNumber}`,
          subtitle: a.directDemoNumber,
          coordinate: a.coordinate,
          color: '#e11d48',
          badge: '108',
          iconType: 'health',
          active: sheetSelection?.kind === 'ambulance' && sheetSelection.ambulanceId === a.id,
          moving: true,
          routeCoordinates: ambPath,
          initialDistanceRatio: ((unitSeed?.initialT ?? 0.2) + idx * 0.08) % 0.9,
          speedKmh: a.demoStatus === 'engaged' ? 38 : 26,
          direction: idx % 2 === 0 ? 1 : -1,
        };
      });
      return [userPin, ...hospPins, ...ambPins];
    }

    if (workspace === 'waste') {
      const tipperPins: PortalMapMarker[] = wasteVehicles.map((w, idx) => {
        const seed = DAVANGERE_WASTE_FLEET_SEEDS.find((s) => s.vehicleId === w.vehicleId);
        return {
          id: w.vehicleId,
          label: w.regNumber,
          subtitle: w.serviceLabel,
          coordinate: w.coordinate,
          color: w.role === 'door_to_door_tipper' ? '#059669' : '#0d7480',
          badge: w.role === 'door_to_door_tipper' ? 'TIPPER' : 'COMP',
          iconType: 'nature',
          active: w.vehicleId === selectedWasteVehicleId,
          moving: true,
          routeCoordinates: seed?.routeCoordinates,
          initialDistanceRatio: ((idx * 0.19) % 0.85) + 0.05,
          speedKmh: w.role === 'door_to_door_tipper' ? 18 : 22,
          direction: 1,
        };
      });
      return [userPin, ...tipperPins];
    }

    const hospPins: PortalMapMarker[] = DAVANGERE_LANDMARKS.filter(
      (l) => l.category === 'health'
    )
      .slice(0, 3)
      .map((h) => ({
        id: h.id,
        label: localizeDomainText(h.name, locale),
        coordinate: h.coordinate,
        color: '#be123c',
        badge: 'HOSP',
        iconType: 'health',
      }));
    const busPins: PortalMapMarker[] = vehicles.slice(0, 6).map((v) => {
      const rt = BUS_ROUTES.find((r) => r.id === v.routeId);
      return {
        id: v.vehicleId,
        label: `${v.routeNumber} · ${v.busNumber}`,
        coordinate: v.coordinate,
        color: '#0369a1',
        badge: 'BUS',
        moving: true,
        routeCoordinates: rt?.coordinates,
        initialDistanceRatio: v.progressRatio,
        speedKmh: v.speedKmh ?? 25,
        direction: v.direction === 'inbound' ? -1 : 1,
      };
    });
    const ambPins: PortalMapMarker[] = liveAmbulances.slice(0, 4).map((a, idx) => {
      const unitSeed = DEMO_AMBULANCE_FLEET.find((u) => u.id === a.id);
      const ambPath =
        unitSeed && unitSeed.routeIndex >= 0
          ? BUS_ROUTES[unitSeed.routeIndex]?.coordinates ?? EMERGENCY_GREENWAVE_ROUTE
          : EMERGENCY_GREENWAVE_ROUTE;
      return {
        id: a.id,
        label: `108 ${a.regNumber}`,
        coordinate: a.coordinate,
        color: '#e11d48',
        badge: '108',
        iconType: 'health',
        moving: true,
        routeCoordinates: ambPath,
        initialDistanceRatio: ((unitSeed?.initialT ?? 0.2) + idx * 0.12) % 0.9,
        speedKmh: a.demoStatus === 'engaged' ? 36 : 26,
        direction: idx % 2 === 0 ? 1 : -1,
      };
    });
    const wastePins: PortalMapMarker[] = wasteVehicles.slice(0, 4).map((w, idx) => {
      const seed = DAVANGERE_WASTE_FLEET_SEEDS.find((s) => s.vehicleId === w.vehicleId);
      return {
        id: w.vehicleId,
        label: w.regNumber,
        coordinate: w.coordinate,
        color: '#059669',
        badge: 'SWM',
        iconType: 'nature',
        moving: true,
        routeCoordinates: seed?.routeCoordinates,
        initialDistanceRatio: ((idx * 0.22) % 0.82) + 0.05,
        speedKmh: 18,
        direction: 1,
      };
    });
    return [userPin, ...hospPins, ...busPins, ...ambPins, ...wastePins];
  }, [
    appliedBusRouteIds,
    copy.cpInsufficientData,
    liveAmbulances,
    locale,
    reports,
    selectedBusRouteId,
    selectedWasteVehicleId,
    sheetSelection,
    userLocation,
    vehicles,
    wasteVehicles,
    watchPlace,
    workspace,
  ]);

  // Glowing Green Connector Line from Home Pin -> Tracked Moving Vehicle in 2D Map
  const map2DGreenConnector = useMemo<HomeToVehicleConnector | null>(() => {
    const homeCoord = watchPlace?.coordinate ?? userLocation.coordinate;
    const homeLabel = watchPlace?.label ?? 'My Home';

    if (workspace === 'waste') {
      const target =
        wasteVehicles.find((w) => w.vehicleId === selectedWasteVehicleId) ??
        wasteVehicles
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
        toLabel: `Waste Tipper ${target.regNumber}`,
      };
    }

    if (workspace === 'bus') {
      const pool =
        appliedBusRouteIds && appliedBusRouteIds.length > 0
          ? vehicles.filter((v) => appliedBusRouteIds.includes(v.routeId))
          : vehicles;
      const target =
        (sheetSelection?.kind === 'bus'
          ? pool.find((v) => v.vehicleId === sheetSelection.busId)
          : undefined) ??
        pool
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
        toLabel: `Bus ${target.routeNumber} (${target.busNumber})`,
      };
    }

    if (workspace === 'ambulance') {
      const target =
        (sheetSelection?.kind === 'ambulance'
          ? liveAmbulances.find((a) => a.id === sheetSelection.ambulanceId)
          : undefined) ??
        liveAmbulances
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
        toLabel: `108 Ambulance ${target.regNumber}`,
      };
    }

    if (workspace === 'home') {
      if (sheetSelection?.kind === 'bus') {
        const b = vehicles.find((v) => v.vehicleId === sheetSelection.busId);
        if (b) {
          return {
            from: homeCoord,
            to: b.coordinate,
            targetMarkerId: b.vehicleId,
            fromLabel: homeLabel,
            toLabel: `Bus ${b.routeNumber}`,
          };
        }
      }
      if (sheetSelection?.kind === 'ambulance') {
        const a = liveAmbulances.find((x) => x.id === sheetSelection.ambulanceId);
        if (a) {
          return {
            from: homeCoord,
            to: a.coordinate,
            targetMarkerId: a.id,
            fromLabel: homeLabel,
            toLabel: `108 ${a.regNumber}`,
          };
        }
      }
      const nearestTipper = wasteVehicles
        .slice()
        .sort(
          (a, b) =>
            haversineMeters(homeCoord, a.coordinate) - haversineMeters(homeCoord, b.coordinate)
        )[0];
      if (nearestTipper) {
        return {
          from: homeCoord,
          to: nearestTipper.coordinate,
          targetMarkerId: nearestTipper.vehicleId,
          fromLabel: homeLabel,
          toLabel: `Nearest SWM ${nearestTipper.regNumber}`,
        };
      }
    }

    return null;
  }, [
    appliedBusRouteIds,
    liveAmbulances,
    selectedWasteVehicleId,
    sheetSelection,
    userLocation.coordinate,
    vehicles,
    wasteVehicles,
    watchPlace,
    workspace,
  ]);

  const handleAmbPositions = useCallback(
    (positions: Record<string, LngLat>) => {
      if (!watchPlace) return;
      let nearestId: string | null = null;
      let nearestDist = Infinity;
      let nearestCoord: LngLat = DAVANGERE_CENTER;
      for (const [id, coord] of Object.entries(positions)) {
        const d = haversineMeters(watchPlace.coordinate, coord);
        if (d < nearestDist) {
          nearestDist = d;
          nearestId = id;
          nearestCoord = coord;
        }
      }
      if (nearestId && nearestDist <= watchPlace.radiusMeters + 800) {
        const km = Math.max(0.2, nearestDist / 1000).toFixed(1);
        setNearbyToast((prev) =>
          prev.targetId === nearestId && prev.km === km
            ? prev
            : {
                kind: 'ambulance',
                km,
                photoUrl: getRealAmbulancePhotoForUnit(nearestId).url,
                targetId: nearestId,
                coordinate: nearestCoord,
              }
        );
      }
    },
    [watchPlace]
  );

  const flyTo = useCallback(
    (
      coord: LngLat,
      opts?: {
        busId?: string;
        ambulanceId?: string;
        wasteVehicleId?: string;
        landmarkId?: string;
        dist?: number;
      }
    ) => {
      setFocusTarget((prev) => ({
        coordinate: coord,
        busId: opts?.busId,
        ambulanceId: opts?.ambulanceId,
        wasteVehicleId: opts?.wasteVehicleId,
        landmarkId: opts?.landmarkId,
        dist: opts?.dist ?? 36,
        seq: (prev?.seq ?? 0) + 1,
      }));
      setMap2DFocus((prev) => ({
        coord,
        zoom: 15.4,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    []
  );

  const handleAppliedBusRoutesChange = useCallback(
    (routeIds: string[] | null, tripLabel?: string | null) => {
      setAppliedBusRouteIds(routeIds);
      setAppliedBusTripLabel(tripLabel ?? null);
    },
    []
  );

  const handleWasteHomeChanged = useCallback(
    (home: { coordinate: LngLat; label: string; assignedVehicleId: string }) => {
      setWatchPlace((prev) =>
        prev &&
        prev.label === home.label &&
        prev.coordinate[0] === home.coordinate[0] &&
        prev.coordinate[1] === home.coordinate[1]
          ? prev
          : { coordinate: home.coordinate, label: home.label, radiusMeters: 1200 }
      );
      setSelectedWasteVehicleId(home.assignedVehicleId);
    },
    []
  );

  const handleNoopTelemetry = useCallback(() => {}, []);

  const openStreetViewAtCurrentFocus = () => {
    const coord = focusTarget?.coordinate ?? cameraCoordRef.current ?? userLocation.coordinate;
    setGeoModalTarget({
      coordinate: coord,
      label: 'Davangere Live Street View',
      subtitle: `${coord[1].toFixed(5)}°N, ${coord[0].toFixed(5)}°E`,
      initialMode: 'sv',
    });
  };

  // Surface palettes synced cleanly across Light & Dark modes
  const headerCls = isDark
    ? 'border-white/10 bg-[#0b1116] text-[#eef3f5]'
    : 'border-[#1f3038]/12 bg-white text-[#1f3038]';
  const paneBg = isDark ? 'bg-[#0e161c] text-[#eef3f5]' : 'bg-[#f7f9fa] text-[#1f3038]';
  const paneSurface = isDark
    ? 'border-white/10 bg-[#131e26] text-[#eef3f5]'
    : 'border-[#1f3038]/12 bg-white text-[#1f3038]';
  const mapControlPillCls = isDark
    ? 'border-white/15 bg-[#0b1116]/95 text-[#eef3f5] shadow-lg'
    : 'border-[#1f3038]/15 bg-white/95 text-[#1f3038] shadow-md';
  const sheetCls = isDark
    ? 'border-white/15 bg-[#0e161c]/95 text-[#eef3f5]'
    : 'border-[#1f3038]/15 bg-white/95 text-[#1f3038]';

  const renderMapBottomSheet = () => {
    if (!sheetSelection) return null;

    if (sheetSelection.kind === 'bus') {
      const bus = vehicles.find((v) => v.vehicleId === sheetSelection.busId) ?? vehicles[0];
      const route = BUS_ROUTES.find((r) => r.id === bus?.routeId) ?? BUS_ROUTES[0]!;
      const photo = getRealBusPhotoForVehicle(sheetSelection.busId, sheetSelection.clickSeq);
      const stops = route.stopIds
        .map((id) => BUS_STOP_PASSPORTS.find((s) => s.id === id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s));
      const fareRange = computeRouteFareRange(route.stopIds.length);

      return (
        <div
          className={`absolute bottom-3 left-3 right-14 z-30 mx-auto max-w-lg overflow-hidden rounded-xl border shadow-xl ${sheetCls}`}
        >
          <div className="flex items-start gap-3 p-3.5">
            <img
              src={photo.url}
              alt={photo.caption}
              className="h-24 w-32 shrink-0 rounded-lg object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="hud-mono rounded-md bg-[#0d7480] px-2 py-0.5 text-xs font-semibold text-white">
                  {route.routeNumber}
                </span>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {fareRange}
                </span>
                <button
                  type="button"
                  onClick={() => setSheetSelection(null)}
                  className="ml-auto rounded-full p-1 text-slate-400 hover:bg-slate-500/15"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-1 truncate text-sm font-semibold">
                {localizeDomainText(route.name, locale)}
              </div>
              <p className="text-xs opacity-80">
                <span className="hud-mono">{bus?.busNumber ?? 'KA-17-F-101'}</span> ·{' '}
                {Math.round(bus?.speedKmh ?? 24)} km/h →{' '}
                <strong>{localizeDomainText(route.destination, locale)}</strong>
              </p>
              <div className="mt-2 flex flex-wrap gap-1">
                {stops.slice(0, 4).map((s, idx) => (
                  <span
                    key={s.id}
                    className={`rounded-md px-2 py-0.5 text-[10.5px] ${
                      isDark ? 'bg-white/10 text-slate-200' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {localizeDomainText(s.name, locale)} (₹{10 + idx * 5})
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div
            className={`flex items-center justify-between border-t px-3.5 py-2 text-xs ${
              isDark ? 'border-white/10 bg-white/5' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                setSheetSelection({
                  kind: 'bus',
                  busId: sheetSelection.busId,
                  clickSeq: sheetSelection.clickSeq + 1,
                })
              }
              className="font-semibold text-[#0d7480] hover:underline dark:text-[#14b8a6]"
            >
              {copy.busNextPhoto} →
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedBusRouteId(route.id);
                setSheetSelection(null);
                setFullScreenSim(false);
                setWorkspace('bus');
              }}
              className="rounded-lg bg-[#0d7480] px-3 py-1 font-semibold text-white hover:opacity-90"
            >
              {copy.busTrackStopByStop}
            </button>
          </div>
        </div>
      );
    }

    if (sheetSelection.kind === 'bus_stop') {
      const stop = BUS_STOP_PASSPORTS.find((s) => s.id === sheetSelection.stopId);
      if (!stop) return null;
      const servingRoutes = BUS_ROUTES.filter((r) => r.stopIds.includes(stop.id));
      const list = servingRoutes.length > 0 ? servingRoutes : BUS_ROUTES.slice(0, 4);

      return (
        <div
          className={`absolute bottom-3 left-3 right-14 z-30 mx-auto max-w-lg rounded-xl border p-4 shadow-xl ${sheetCls}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-[#0d7480] px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                  {copy.busShelterTitle}
                </span>
                <span className="text-[11px] opacity-70">
                  {localizeDomainText(stop.corridor, locale)}
                </span>
              </div>
              <div className="mt-1 text-base font-semibold">
                {localizeDomainText(stop.name, locale)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSheetSelection(null)}
              className="rounded-full p-1 text-slate-400 hover:bg-slate-500/15"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1 text-[11px] opacity-75">{copy.busShelterTapHint}</p>
          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {list.map((r, i) => {
              const nearestBus = vehicles.find((v) => v.routeId === r.id);
              const distM = nearestBus
                ? haversineMeters(stop.coordinate, nearestBus.coordinate)
                : 700 + i * 480;
              const etaMin = Math.max(1, Math.min(28, Math.round(distM / 250)));
              const fareRange = computeRouteFareRange(r.stopIds.length);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setSelectedBusRouteId(r.id);
                    setSheetSelection(null);
                    setFullScreenSim(false);
                    setWorkspace('bus');
                  }}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#0d7480]/30 bg-[#0d7480]/10 px-3 py-2 text-left hover:bg-[#0d7480]/20"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">
                      {r.routeNumber} → {localizeDomainText(r.destination, locale)}
                    </div>
                    <div className="text-[10.5px] text-emerald-600 dark:text-emerald-400">
                      {fareRange}
                    </div>
                  </div>
                  <span className="hud-mono shrink-0 rounded-md bg-[#0d7480] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                    ~{etaMin}m
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setWatchPlace({
                  coordinate: stop.coordinate,
                  label: stop.name,
                  radiusMeters: 900,
                })
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0d7480] px-3 text-xs font-semibold text-white"
            >
              <Bell className="h-3.5 w-3.5" />
              {copy.busAlertNearStop}
            </button>
            <Link
              href={`/stop/${stop.id}`}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold ${
                isDark ? 'bg-white/10 text-white' : 'bg-slate-200 text-slate-900'
              }`}
            >
              {copy.busQrBoard} →
            </Link>
          </div>
        </div>
      );
    }

    if (sheetSelection.kind === 'waste') {
      const wv =
        wasteVehicles.find((w) => w.vehicleId === sheetSelection.vehicleId) ?? wasteVehicles[0];
      const seed =
        DAVANGERE_WASTE_FLEET_SEEDS.find((s) => s.vehicleId === sheetSelection.vehicleId) ??
        DAVANGERE_WASTE_FLEET_SEEDS[0]!;
      return (
        <div
          className={`absolute bottom-3 left-3 right-14 z-30 mx-auto max-w-lg overflow-hidden rounded-xl border shadow-xl ${sheetCls}`}
        >
          <div className="flex items-start gap-3 p-3.5">
            <img
              src="/real-media/waste-auto-tipper.jpg"
              alt="Municipal Auto-Tipper"
              className="h-24 w-32 shrink-0 rounded-lg object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="hud-mono inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2 py-0.5 text-xs font-semibold text-white">
                  <Truck className="h-3 w-3" />
                  {wv?.regNumber ?? seed.regNumber}
                </span>
                <button
                  type="button"
                  onClick={() => setSheetSelection(null)}
                  className="ml-auto rounded-full p-1 text-slate-400 hover:bg-slate-500/15"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-1 truncate text-sm font-semibold">{seed.serviceLabel}</div>
              <p className="text-xs opacity-80">
                {localizeDomainText(`Ward ${seed.wardNumbers.join(', ')}`, locale)} ·{' '}
                {localizeDomainText(seed.localityCoverage, locale)}
              </p>
              <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                6:30–11:30 AM · {localizeDomainText(seed.routeName, locale)}
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (sheetSelection.kind === 'ambulance') {
      const amb =
        DEMO_AMBULANCE_FLEET.find((a) => a.id === sheetSelection.ambulanceId) ??
        DEMO_AMBULANCE_FLEET[0]!;
      const photo = getRealAmbulancePhotoForUnit(
        `${sheetSelection.ambulanceId}-${sheetSelection.clickSeq}`
      );
      return (
        <div
          className={`absolute bottom-3 left-3 right-14 z-30 mx-auto max-w-lg overflow-hidden rounded-xl border shadow-xl ${sheetCls}`}
        >
          <div className="flex items-start gap-3 p-3.5">
            <img
              src={photo.url}
              alt={photo.caption}
              className="h-24 w-32 shrink-0 rounded-lg object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="hud-mono rounded-md bg-[#be123c] px-2 py-0.5 text-xs font-semibold text-white">
                  108 · {amb.regNumber}
                </span>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {amb.demoStatus === 'empty' ? copy.ambStatusEmpty : copy.ambStatusEngaged}
                </span>
                <button
                  type="button"
                  onClick={() => setSheetSelection(null)}
                  className="ml-auto rounded-full p-1 text-slate-400 hover:bg-slate-500/15"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-1 truncate text-sm font-semibold">
                {amb.unitCode} · {amb.serviceClass}
              </div>
              <p className="text-xs opacity-80">{localizeDomainText(amb.baseHospital, locale)}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <a
                  href={`tel:${amb.directDemoNumber.replace(/[^\d+]/g, '')}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0d7480] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Phone className="h-3 w-3" />
                  {amb.directDemoNumber}
                </a>
                <a
                  href="tel:108"
                  className="rounded-lg bg-[#be123c] px-2.5 py-1 text-xs font-semibold text-white"
                >
                  {copy.ambCall108}
                </a>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (sheetSelection.kind === 'landmark') {
      const lm = DAVANGERE_LANDMARKS.find((l) => l.id === sheetSelection.landmarkId);
      if (!lm) return null;
      return (
        <div
          className={`absolute bottom-3 left-3 right-14 z-30 mx-auto max-w-lg rounded-xl border p-4 shadow-xl ${sheetCls}`}
        >
          <div className="flex items-start gap-3">
            {lm.emblem?.url && (
              <img
                src={lm.emblem.url}
                alt={lm.emblem.label}
                className="h-12 w-12 shrink-0 rounded-lg bg-white object-contain p-1.5"
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="truncate text-base font-semibold">
                  {localizeDomainText(lm.name, locale)}
                </div>
                <button
                  type="button"
                  onClick={() => setSheetSelection(null)}
                  className="rounded-full p-1 text-slate-400 hover:bg-slate-500/15"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs opacity-80">{localizeDomainText(lm.address, locale)}</p>
              <div className="mt-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setGeoModalTarget({
                      coordinate: lm.coordinate,
                      label: lm.name,
                      subtitle: lm.address,
                      initialMode: 'sv',
                    })
                  }
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0d7480] px-3 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Satellite className="h-3.5 w-3.5" />
                  {copy.mapStreetView}
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div
      className={`urbanix-app flex h-screen w-screen flex-col overflow-hidden ${
        isDark ? 'bg-[#0b1116] text-[#eef3f5]' : 'bg-[#f7f9fa] text-[#1f3038]'
      }`}
    >
      {/* SINGLE CLEAN EDGE-TO-EDGE HEADER (ZERO DUPLICATE NAV, ZERO CLIPPING, ZERO SIDE GAPS) */}
      <header
        className={`relative z-30 flex h-14 w-full shrink-0 items-center justify-between gap-2 border-b px-3 sm:px-4 ${headerCls}`}
      >
        {/* Brand: Exact 1st Uploaded Geometric Logo */}
        <button
          type="button"
          onClick={() => {
            setTopView('control');
            setWorkspace('home');
            setFullScreenSim(false);
          }}
          className="flex shrink-0 items-center gap-2.5 text-left"
        >
          <UrbanixLogo size={32} />
          <div className="leading-tight">
            <div className="text-sm font-extrabold tracking-tight sm:text-base">URBANIX</div>
            <div className="hidden text-[10px] font-medium opacity-65 sm:block">
              {navLabels.wards}
            </div>
          </div>
        </button>

        {/* Center Primary View Switcher: CityPulse | 3D City Twin | Records | Android / iOS | Status */}
        <nav
          aria-label="Primary sections"
          className={`flex items-center gap-1 rounded-xl border p-1 ${
            isDark ? 'border-white/10 bg-white/[0.04]' : 'border-[#1f3038]/10 bg-[#eef2f4]'
          }`}
        >
          {(
            [
              { id: 'control', label: 'CityPulse', icon: Route },
              { id: 'records', label: navLabels.records, icon: BookOpenCheck },
              { id: 'mobile', label: navLabels.mobile, icon: Smartphone },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = topView === item.id && !(item.id === 'control' && mapMode === '3d');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTopView(item.id);
                  if (item.id === 'control') {
                    setWorkspace('roads');
                    openMapMode('2d');
                  }
                  if (item.id !== 'control') setFullScreenSim(false);
                }}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition sm:px-3.5 ${
                  active
                    ? 'bg-[#0d7480] text-white shadow-xs dark:bg-[#14b8a6] dark:text-[#071314]'
                    : isDark
                    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                    : 'text-[#1f3038]/75 hover:bg-white hover:text-[#1f3038]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
          {/* Dedicated 1-Click 3D City Twin + 3D CCTV Showcase Tab */}
          <button
            type="button"
            onClick={() => {
              setTopView('control');
              openMapMode('3d');
            }}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition sm:px-3 ${
              topView === 'control' && mapMode === '3d'
                ? 'bg-[#0d7480] text-white shadow-xs dark:bg-[#14b8a6] dark:text-[#071314]'
                : isDark
                ? 'text-cyan-300 hover:bg-white/10 hover:text-white'
                : 'text-[#0d7480] hover:bg-white'
            }`}
          >
            <Globe className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">3D Model</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveCctvModalNode(DAVANGERE_CCTV_NODES[0] ?? null)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition sm:px-3 ${
              isDark
                ? 'text-emerald-300 hover:bg-white/10 hover:text-white'
                : 'text-emerald-700 hover:bg-white'
            }`}
          >
            <Video className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden md:inline">CCTV AI</span>
          </button>
          <Link
            href="/status"
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition sm:px-3 ${
              isDark
                ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                : 'text-[#1f3038]/75 hover:bg-white hover:text-[#1f3038]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            <span className="hidden lg:inline">Status</span>
          </Link>
        </nav>

        {/* Right Controls: GPS · Theme · Language · Full 360° */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {topView === 'control' && (
            <button
              type="button"
              onClick={() => requestUserGps(false)}
              title="Center on live GPS"
              className={`hidden h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition md:inline-flex ${paneSurface} hover:border-[#0d7480]`}
            >
              <Crosshair className="h-3.5 w-3.5 text-[#0d7480] dark:text-[#14b8a6]" />
              <span className="max-w-[120px] truncate">{gpsChipLabel}</span>
            </button>
          )}

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? copy.themeLight : copy.themeDark}
            title={isDark ? copy.themeLight : copy.themeDark}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${paneSurface} hover:border-[#0d7480]`}
          >
            {isDark ? (
              <Sun className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-[#0d7480]" />
            )}
            <span className="hidden xl:inline">{isDark ? copy.themeLight : copy.themeDark}</span>
          </button>

          {/* Language Switcher (EN / ಕನ್ನಡ / हिंदी) */}
          <div
            role="group"
            aria-label="Language"
            className={`inline-flex items-center gap-0.5 rounded-lg border p-0.5 ${
              isDark ? 'border-white/10 bg-white/[0.04]' : 'border-[#1f3038]/12 bg-[#eef2f4]'
            }`}
          >
            {(
              [
                { code: 'en', label: 'EN' },
                { code: 'kn', label: 'ಕನ್ನಡ' },
                { code: 'hi', label: 'हिं' },
              ] as Array<{ code: Locale; label: string }>
            ).map((item) => (
              <button
                key={item.code}
                type="button"
                aria-pressed={locale === item.code}
                onClick={() => setLocale(item.code)}
                className={`h-7 rounded-md px-2 text-[11px] font-bold transition ${
                  locale === item.code
                    ? isDark
                      ? 'bg-[#14b8a6] text-[#071314]'
                      : 'bg-white text-[#1f3038] shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-[#1f3038]/65 hover:text-[#1f3038]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Full 360° Expand / Split Toggle */}
          {topView === 'control' && (
            <button
              type="button"
              onClick={() => setFullScreenSim((v) => !v)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0d7480] px-2.5 text-xs font-bold text-white transition hover:opacity-90 dark:bg-[#14b8a6] dark:text-[#071314]"
              title={fullScreenSim ? navLabels.splitView : navLabels.fullMap}
            >
              {fullScreenSim ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              <span className="hidden lg:inline">
                {fullScreenSim ? navLabels.splitView : navLabels.fullMap}
              </span>
            </button>
          )}
        </div>
      </header>

      {/* MAIN EDGE-TO-EDGE BODY (ZERO SIDE GAPS, ZERO PAGE BLEED OVER MAP!) */}
      <main className="relative flex min-h-0 w-full flex-1 overflow-hidden">
        {/* VIEW 1: LIVE CONTROL CENTRE (PERSISTENT SPLIT WORKSPACE + 3D/2D SIMULATOR) */}
        <div
          className={
            topView === 'control'
              ? 'flex h-full w-full flex-col-reverse lg:flex-row'
              : 'hidden'
          }
        >
          {/* LEFT WORKSPACE PANE (Collapses cleanly in Full 360° Mode) */}
          {!fullScreenSim && (
            <aside
              className={`flex min-h-0 w-full flex-1 flex-col overflow-hidden border-t lg:h-full lg:w-[460px] lg:flex-none lg:border-r lg:border-t-0 xl:w-[500px] ${
                isDark ? 'border-white/10' : 'border-[#1f3038]/12'
              } ${paneBg}`}
            >
              {/* Compact Workspace Sub-Header: CityPulse Core + More Services (Demo) */}
              {workspace !== 'home' ? (
                <div
                  className={`flex shrink-0 items-center gap-1 border-b px-2.5 py-2 ${
                    isDark ? 'border-white/10 bg-[#0b1116]' : 'border-[#1f3038]/10 bg-[#eff3f5]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setWorkspace('roads')}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                      workspace === 'roads'
                        ? 'bg-[#0d7480] text-white dark:bg-[#14b8a6] dark:text-[#071314]'
                        : isDark
                        ? 'text-slate-300 hover:bg-white/10'
                        : 'text-[#1f3038]/80 hover:bg-white'
                    }`}
                  >
                    <Route className="h-3.5 w-3.5 shrink-0" />
                    <span>CityPulse Roads</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkspace('home')}
                    className={`ml-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${paneSurface} hover:border-[#0d7480]`}
                  >
                    <Home className="h-3.5 w-3.5 shrink-0 text-[#0d7480] dark:text-[#14b8a6]" />
                    <span>More services (demo)</span>
                  </button>
                </div>
              ) : (
                <div
                  className={`flex shrink-0 items-center justify-between border-b px-4 py-2.5 ${
                    isDark ? 'border-white/10 bg-[#0b1116]' : 'border-[#1f3038]/10 bg-[#eff3f5]'
                  }`}
                >
                  <span className="text-xs font-bold tracking-tight">
                    More services (demo) · {copy.cityBadge}
                  </span>
                  <button
                    type="button"
                    onClick={() => setWorkspace('roads')}
                    className="rounded-lg bg-[#0d7480] px-2.5 py-1 text-[10.5px] font-bold text-white"
                  >
                    ← Back to CityPulse
                  </button>
                </div>
              )}

              {/* MORE SERVICES (DEMO) LAUNCHER */}
              {workspace === 'home' && (
                <div className="fast-scroll flex-1 space-y-2.5 p-3.5">
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    CityPulse Road Reporting &amp; Verification is our primary product. Transit, 108, and Waste below are interactive demo modules.
                  </div>

                  <button
                    type="button"
                    onClick={() => setWorkspace('roads')}
                    className={`group flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition hover:border-[#0d7480] hover:shadow-xs ${paneSurface}`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0d7480] text-white">
                      <Route className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">{copy.roadsTitle}</span>
                        <span className="rounded bg-[#1f3038] px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-[#14b8a6] dark:text-[#071314]">
                          PRIMARY
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs opacity-75">{copy.roadsDesc}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 opacity-50 transition group-hover:translate-x-0.5" />
                  </button>

                  <div className="pt-1 text-[10.5px] font-extrabold uppercase tracking-wider opacity-60">
                    More services (demo)
                  </div>

                  <button
                    type="button"
                    onClick={() => setWorkspace('bus')}
                    className={`group flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition hover:border-[#0369a1] hover:shadow-xs ${paneSurface}`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0369a1] text-white">
                      <Bus className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">{copy.busTitle}</span>
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-600 dark:text-amber-300">
                          DEMO
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs opacity-75">{copy.busDesc}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 opacity-50 transition group-hover:translate-x-0.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setWorkspace('ambulance')}
                    className={`group flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition hover:border-[#be123c] hover:shadow-xs ${paneSurface}`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#be123c] text-white">
                      <Ambulance className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">{copy.ambTitle}</span>
                        <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-500">
                          DEMO ONLY · CALL 108
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs opacity-75">{copy.ambDesc}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 opacity-50 transition group-hover:translate-x-0.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setWorkspace('waste')}
                    className={`group flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition hover:border-emerald-600 hover:shadow-xs ${paneSurface}`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white">
                      <Trash2 className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">{copy.wasteTitle}</span>
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-600 dark:text-amber-300">
                          DEMO
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs opacity-75">{copy.wasteDesc}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 opacity-50 transition group-hover:translate-x-0.5" />
                  </button>

                  {/* Quick Jumps to Honest Status & Official Records */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Link
                      href="/status"
                      className={`flex items-center gap-2 rounded-xl border p-3 text-left text-xs font-bold transition hover:border-emerald-500 ${paneSurface}`}
                    >
                      <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span className="leading-tight">
                        Status &amp; Pilot
                        <span className="block text-[10px] font-medium opacity-70">
                          Built / Demo / Cost
                        </span>
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setTopView('records')}
                      className={`flex items-center gap-2 rounded-xl border p-3 text-left text-xs font-bold transition hover:border-[#0d7480] ${paneSurface}`}
                    >
                      <BookOpenCheck className="h-4 w-4 shrink-0 text-[#0d7480] dark:text-[#14b8a6]" />
                      <span className="leading-tight">
                        {navLabels.records}
                        <span className="block text-[10px] font-medium opacity-70">
                          Verified Helplines
                        </span>
                      </span>
                    </button>
                  </div>

                  {/* Direct Mobile Phone App Studio Shortcut */}
                  <button
                    type="button"
                    onClick={() => setTopView('mobile')}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left text-xs font-bold transition hover:border-[#0d7480] ${paneSurface}`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0d7480]/15 text-[#0d7480] dark:bg-[#14b8a6]/20 dark:text-[#5eead4]">
                        <Smartphone className="h-4 w-4" />
                      </span>
                      <span className="leading-tight">
                        Android / iOS Mobile Phone App
                        <span className="block text-[10px] font-medium opacity-70">
                          Live interactive iPhone &amp; Android simulator + PWA
                        </span>
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 opacity-60" />
                  </button>

                  <div
                    className={`flex items-start gap-2 rounded-xl border p-3 text-[11px] leading-relaxed opacity-80 ${
                      isDark
                        ? 'border-white/10 bg-white/[0.03]'
                        : 'border-[#1f3038]/10 bg-[#ecf0f2]/70'
                    }`}
                  >
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0d7480] dark:text-[#14b8a6]" />
                    <span>{copy.transparencyNote}</span>
                  </div>
                </div>
              )}

              {/* ACTIVE MODULE WORKSPACES */}
              {workspace === 'roads' && (
                <div className="min-h-0 flex-1 overflow-hidden">
                  <CityPulseRoadsApp
                    reports={reports}
                    locale={locale}
                    dropPinMode={dropPinMode}
                    droppedPin={droppedPin}
                    onToggleDropPinMode={setDropPinMode}
                    onUseCurrentGpsForReport={() => {
                      requestUserGps(false);
                      setDroppedPin({
                        coordinate: userLocation.coordinate,
                        label: userLocation.label,
                      });
                    }}
                    onSetDroppedPin={(pin) => setDroppedPin(pin)}
                    onFocusMap={(coord) => flyTo(coord, { dist: 34 })}
                    onOpenFull2DIssueMap={(coord) => {
                      setMapMode('2d');
                      if (coord) flyTo(coord, { dist: 34 });
                    }}
                    onReportCreated={(rep) => {
                      setReports((prev) => [rep, ...prev]);
                      setDroppedPin(null);
                    }}
                    onReportUpdated={(rep) =>
                      setReports((prev) => prev.map((r) => (r.id === rep.id ? rep : r)))
                    }
                  />
                </div>
              )}

              {workspace === 'bus' && (
                <div className="min-h-0 flex-1 overflow-hidden">
                  <SmartBusApp
                    vehicles={vehicles}
                    reports={reports}
                    locale={locale}
                    userCoordinate={userLocation.coordinate}
                    selectedRouteIdExternal={selectedBusRouteId}
                    watchPlace={watchPlace}
                    onSetWatchPlace={setWatchPlace}
                    onFocusMap={(coord, busId, routeId) => {
                      if (routeId) setSelectedBusRouteId(routeId);
                      flyTo(coord, { busId, dist: 34 });
                      if (busId) {
                        setClickCounter((c) => c + 1);
                        setSheetSelection({ kind: 'bus', busId, clickSeq: clickCounter + 1 });
                      }
                    }}
                    onAppliedRoutesChange={handleAppliedBusRoutesChange}
                    onOpenStreetView={(coord, label) => {
                      flyTo(coord, { dist: 28 });
                      setGeoModalTarget({
                        coordinate: coord,
                        label,
                        subtitle: `${coord[1].toFixed(5)}°N, ${coord[0].toFixed(5)}°E · Bus Drop-Off Street View`,
                        initialMode: 'sv',
                      });
                    }}
                  />
                </div>
              )}

              {workspace === 'ambulance' && (
                <div className="min-h-0 flex-1 overflow-hidden">
                  <Emergency108App
                    locale={locale}
                    userCoordinate={userLocation.coordinate}
                    greenWaveActive={greenWaveActive}
                    onToggleGreenWave={() => setGreenWaveActive((g) => !g)}
                    onFocusMap={(coord, ambulanceId) => {
                      const amb = DEMO_AMBULANCE_FLEET.find((a) => a.id === ambulanceId);
                      flyTo(coord ?? amb?.coordinate ?? DAVANGERE_CENTER, {
                        ambulanceId,
                        dist: 34,
                      });
                      if (ambulanceId) {
                        setClickCounter((c) => c + 1);
                        setSheetSelection({
                          kind: 'ambulance',
                          ambulanceId,
                          clickSeq: clickCounter + 1,
                        });
                      }
                    }}
                    onTriggerNearbyToast={(ambulanceId) => {
                      const amb =
                        DEMO_AMBULANCE_FLEET.find((a) => a.id === ambulanceId) ??
                        DEMO_AMBULANCE_FLEET[0]!;
                      setNearbyToast({
                        kind: 'ambulance',
                        km: '1.2',
                        photoUrl: getRealAmbulancePhotoForUnit(amb.id).url,
                        targetId: amb.id,
                        coordinate: amb.coordinate,
                      });
                    }}
                  />
                </div>
              )}

              {workspace === 'waste' && (
                <div className="min-h-0 flex-1 overflow-hidden">
                  <WasteTipperApp
                    wasteVehicles={wasteVehicles}
                    locale={locale}
                    selectedVehicleId={selectedWasteVehicleId}
                    userCoordinate={userLocation.coordinate}
                    dropPinMode={dropPinMode}
                    droppedPin={droppedPin}
                    onToggleDropPinMode={setDropPinMode}
                    onUseCurrentGps={() => requestUserGps(false)}
                    onFocusMap={(coord, vehicleId) => {
                      if (vehicleId) {
                        setSelectedWasteVehicleId(vehicleId);
                        setSheetSelection({ kind: 'waste', vehicleId });
                      }
                      flyTo(coord, { wasteVehicleId: vehicleId, dist: 36 });
                    }}
                    onHomeChanged={handleWasteHomeChanged}
                  />
                </div>
              )}
            </aside>
          )}

          {/* RIGHT PANE: FULL EDGE-TO-EDGE 3D SIMULATOR (LAZY-MOUNTED!) / 2D MAPLIBRE / STREET VIEW */}
          <div className="relative h-[40vh] min-h-[260px] w-full shrink-0 overflow-hidden bg-[#090C12] lg:h-full lg:min-h-0 lg:flex-1">
            {hasMounted3D && (
              <div className={mapMode === '3d' ? 'h-full w-full' : 'hidden'}>
                <DavangereThreeGameWorld
                  aiMode={greenWaveActive ? 'smart_ai' : 'normal'}
                  skyMood={skyMood}
                  viewMode="aerial"
                  incidentId="none"
                  isPlaying={simPlaying && topView === 'control' && mapMode === '3d'}
                  speedMultiplier={1}
                  greenWaveActive={greenWaveActive}
                  selectedBusId={sheetSelection?.kind === 'bus' ? sheetSelection.busId : null}
                  filteredBusRouteIds={workspace === 'bus' ? appliedBusRouteIds : null}
                  selectedAmbulanceId={
                    sheetSelection?.kind === 'ambulance' ? sheetSelection.ambulanceId : null
                  }
                  selectedWasteVehicleId={selectedWasteVehicleId}
                  userLocation={userLocation}
                  vehicles={vehicles}
                  wasteVehicles={wasteVehicles}
                  layerVisibility={effectiveLayers}
                  cinematicOrbit={cinematicOrbit3D}
                  topDownViewSeq={topDownViewSeq}
                  resetNorthSeq={resetNorthSeq}
                  opticalMode={opticalMode}
                  liveAircraft={liveIntel?.airspace.aircraft ?? []}
                  showAirspace={showAirspace}
                  selectedLandmarkId={
                    sheetSelection?.kind === 'landmark' ? sheetSelection.landmarkId : null
                  }
                  watchPlace={watchPlace}
                  focusTarget={focusTarget}
                  minimalHud={true}
                  embedded={true}
                  allowWheelZoom={true}
                  dropPinMode={dropPinMode}
                  droppedPinCoord={droppedPin?.coordinate ?? null}
                  onMapClickCoordinate={(coord) => handlePinDroppedFromMap(coord)}
                  showBusStops={showBusStops3D}
                  selectedBusStopId={
                    sheetSelection?.kind === 'bus_stop' ? sheetSelection.stopId : null
                  }
                  showRoadDefects={showRoadDefects3D}
                  roadDefectPins={roadDefectPins}
                  cctvNodes={DAVANGERE_CCTV_NODES}
                  cctvAlertStates={cctvAlertStates}
                  showCctvPoles={showCctvLayer}
                  onSelectCctvNode={(nodeId) => {
                    const found = DAVANGERE_CCTV_NODES.find((n) => n.id === nodeId);
                    if (found) {
                      setDockedCctvNode(found);
                      setCctvDockStatus(null);
                    }
                  }}
                  zoomInSeq={zoomInSeq}
                  zoomOutSeq={zoomOutSeq}
                  onSelectBus={(busId) => {
                    setClickCounter((c) => c + 1);
                    setSheetSelection({ kind: 'bus', busId, clickSeq: clickCounter + 1 });
                  }}
                  onSelectBusStop={(stopId) => {
                    setSheetSelection({ kind: 'bus_stop', stopId });
                  }}
                  onSelectAmbulance={(ambulanceId) => {
                    setClickCounter((c) => c + 1);
                    setSheetSelection({
                      kind: 'ambulance',
                      ambulanceId,
                      clickSeq: clickCounter + 1,
                    });
                  }}
                  onSelectWasteVehicle={(vehicleId) => {
                    setSelectedWasteVehicleId(vehicleId);
                    setSheetSelection({ kind: 'waste', vehicleId });
                  }}
                  onSelectLandmark={(landmarkId) => {
                    setSheetSelection({ kind: 'landmark', landmarkId });
                  }}
                  onChangeViewMode={() => {}}
                  onRequestLocateMe={() => requestUserGps(false)}
                  onFrontBusUpdate={() => {}}
                  onTelemetryUpdate={handleNoopTelemetry}
                  onAmbulancePositionsUpdate={handleAmbPositions}
                  onCameraTelemetry={handleCameraTelemetry}
                />
              </div>
            )}

            {mapMode === '2d' && (
              <div className="h-full w-full p-2 pt-14">
                <PortalSatelliteMap
                  title={`URBANIX 2D · ${workspace.toUpperCase()}`}
                  markers={map2DMarkers}
                  routeLines={map2DRouteLines}
                  greenConnector={map2DGreenConnector}
                  cctvNodes={DAVANGERE_CCTV_NODES}
                  cctvAlertStates={cctvAlertStates}
                  showCctvLayer={showCctvLayer}
                  opticalMode={opticalMode}
                  onToggleCctvLayer={() => setShowCctvLayer((v) => !v)}
                  onSelectCctvNode={(node) => {
                    setDockedCctvNode(node);
                    setCctvDockStatus(null);
                    flyTo(node.coordinate, { dist: 32 });
                  }}
                  focusCoord={map2DFocus}
                  dropPinMode={dropPinMode}
                  droppedPinCoord={droppedPin?.coordinate ?? null}
                  onPickCoordinate={(coord, label) => handlePinDroppedFromMap(coord, label)}
                  onSelectMarker={(mk) => {
                    if (vehicles.some((v) => v.vehicleId === mk.id)) {
                      setClickCounter((c) => c + 1);
                      setSheetSelection({ kind: 'bus', busId: mk.id, clickSeq: clickCounter + 1 });
                    } else if (liveAmbulances.some((a) => a.id === mk.id)) {
                      setClickCounter((c) => c + 1);
                      setSheetSelection({
                        kind: 'ambulance',
                        ambulanceId: mk.id,
                        clickSeq: clickCounter + 1,
                      });
                    } else if (wasteVehicles.some((w) => w.vehicleId === mk.id)) {
                      setSelectedWasteVehicleId(mk.id);
                      setSheetSelection({ kind: 'waste', vehicleId: mk.id });
                    }
                  }}
                  onOpenStreetView={(coord, label, mode) =>
                    setGeoModalTarget({
                      coordinate: coord,
                      label,
                      subtitle: 'Davangere Live Verification',
                      initialMode: mode ?? 'sv',
                    })
                  }
                />
              </div>
            )}

            {workspace === 'bus' && appliedBusRouteIds && appliedBusRouteIds.length > 0 && (
              <div className="pointer-events-auto absolute left-3 top-14 z-20 flex items-center gap-2 rounded-xl border border-sky-400/45 bg-[#091a24]/92 px-3 py-1.5 text-[11px] font-bold text-sky-200 shadow-lg backdrop-blur-md">
                <Bus className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span className="truncate max-w-[260px] sm:max-w-sm">
                  Route Filter: {appliedBusTripLabel ?? 'Selected Trip'} (
                  {vehicles.filter((v) => appliedBusRouteIds.includes(v.routeId)).length} active bus
                  {vehicles.filter((v) => appliedBusRouteIds.includes(v.routeId)).length === 1
                    ? ''
                    : 'es'}
                  )
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedBusRouteIds(null);
                    setAppliedBusTripLabel(null);
                  }}
                  className="rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-white/25"
                >
                  Show All
                </button>
              </div>
            )}

            {dropPinMode && (
              <div className="pointer-events-auto absolute left-3 right-3 top-14 z-30 mx-auto flex max-w-xl items-center justify-between gap-2 rounded-lg border border-teal-400/50 bg-[#0d7480] px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
                <span className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0" />
                  <span>{copy.dropPinActiveBanner}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDropPinMode(false)}
                  className="shrink-0 rounded bg-white/20 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/30"
                >
                  {copy.cancelPinDrop}
                </button>
              </div>
            )}

            {/* TOP-LEFT MAP MODE & SKY LIGHTING CONTROLS */}
            <div className="pointer-events-auto absolute left-3 top-3 z-20 flex flex-wrap items-center gap-1.5">
              <div
                role="tablist"
                aria-label="Map display mode"
                className={`flex items-center gap-1 rounded-lg border p-1 ${mapControlPillCls}`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mapMode === '3d'}
                  onClick={() => openMapMode('3d')}
                  className={`inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    mapMode === '3d' ? 'app-tab-active' : 'bg-transparent opacity-80 hover:opacity-100'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>{copy.map3D} Twin</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mapMode === '2d'}
                  onClick={() => openMapMode('2d')}
                  className={`inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    mapMode === '2d' ? 'app-tab-active' : 'bg-transparent opacity-80 hover:opacity-100'
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  <span>{copy.map2D}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (dockedCctvNode) {
                      setDockedCctvNode(null);
                    } else {
                      const first = DAVANGERE_CCTV_NODES[0] ?? null;
                      setDockedCctvNode(first);
                      setCctvDockStatus(null);
                    }
                  }}
                  title="Toggle Live Real-Time Neural AI Camera directly inside 2D & 3D Maps"
                  className={`inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    dockedCctvNode
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-cyan-500/15 text-cyan-500 hover:bg-cyan-500 hover:text-slate-950'
                  }`}
                >
                  <Video className="h-3.5 w-3.5" />
                  <span>Live AI Cam ({DAVANGERE_CCTV_NODES.length})</span>
                </button>
                <button
                  type="button"
                  onClick={openStreetViewAtCurrentFocus}
                  aria-label={copy.mapStreetView}
                  title={copy.mapStreetView}
                  className="inline-flex items-center justify-center gap-1 rounded-md bg-transparent px-2.5 py-1 text-[11px] font-bold text-[#0d7480] hover:bg-[#0d7480]/10 dark:text-[#14b8a6]"
                >
                  <Satellite className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{copy.mapStreetView}</span>
                </button>
              </div>

              {mapMode === '3d' && (
                <div
                  role="tablist"
                  aria-label="Sky lighting"
                  className={`hidden items-center rounded-lg border p-1 text-[11px] font-bold sm:flex ${mapControlPillCls}`}
                >
                  {(
                    [
                      { id: 'day', label: copy.skyDay },
                      { id: 'golden', label: copy.skyGolden },
                      { id: 'night', label: copy.skyNight },
                    ] as Array<{ id: ThreeSkyMood; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={skyMood === m.id}
                      onClick={() => setSkyMood(m.id)}
                      className={`rounded-md px-2 py-1 transition ${
                        skyMood === m.id
                          ? 'app-tab-active'
                          : 'bg-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}

              {/* GOD'S-EYE-VIEW TACTICAL OPTICAL MODES (STD / OPS / NVG / FLIR) */}
              <div
                role="tablist"
                aria-label="God's Eye tactical optics"
                className={`hidden items-center rounded-lg border p-1 text-[10.5px] font-extrabold md:flex ${mapControlPillCls}`}
              >
                {(
                  [
                    { id: 'std', label: 'STD' },
                    { id: 'ops', label: 'OPS' },
                    { id: 'nvg', label: 'NVG' },
                    { id: 'flir', label: 'FLIR' },
                  ] as Array<{ id: TacticalOpticalMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={opticalMode === opt.id}
                    onClick={() => setOpticalMode(opt.id)}
                    className={`hud-mono rounded-md px-2 py-1 transition ${
                      opticalMode === opt.id
                        ? opt.id === 'nvg'
                          ? 'bg-emerald-500 text-slate-950'
                          : opt.id === 'flir'
                          ? 'bg-amber-500 text-slate-950'
                          : 'app-tab-active'
                        : 'bg-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* TOP-RIGHT COMPASS, ZOOM & LAYERS (3D Simulator only — 2D Map has its own controls) */}
            {mapMode === '3d' && (
              <div className="pointer-events-auto absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setResetNorthSeq((n) => n + 1)}
                  aria-label="Reset map north"
                  title="Reset North"
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border ${mapControlPillCls}`}
                >
                  <Compass ref={compassIconRef} className="h-4 w-4" />
                </button>
              </div>

              <div className={`flex flex-col overflow-hidden rounded-lg border ${mapControlPillCls}`}>
                <button
                  type="button"
                  onClick={() => setZoomInSeq((n) => n + 1)}
                  aria-label="Zoom in"
                  className="flex h-8 w-9 items-center justify-center border-b border-current/10 hover:bg-[#0d7480]/10"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomOutSeq((n) => n + 1)}
                  aria-label="Zoom out"
                  className="flex h-8 w-9 items-center justify-center border-b border-current/10 hover:bg-[#0d7480]/10"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLayersMenuOpen((o) => !o)}
                  aria-label={copy.layersTitle}
                  className="flex h-8 w-9 items-center justify-center hover:bg-[#0d7480]/10"
                >
                  <Layers className="h-4 w-4" />
                </button>
              </div>

              {layersMenuOpen && (
                <div className={`w-48 rounded-lg border p-2.5 text-xs ${mapControlPillCls}`}>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-bold">{copy.layersTitle}</span>
                    <button
                      type="button"
                      onClick={() => setLayersMenuOpen(false)}
                      aria-label="Close layers"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {(
                    [
                      ['buses', copy.layerBuses],
                      ['busStops', copy.layerBusStops],
                      ['ambulances', copy.layerAmbulances],
                      ['hospitals', copy.layerHospitals],
                      ['roadDefects', copy.layerRoadDefects],
                      ['waste', copy.layerWaste],
                    ] as const
                  ).map(([k, lbl]) => (
                    <label
                      key={k}
                      className="flex cursor-pointer items-center justify-between py-1 text-[11px]"
                    >
                      <span>{lbl}</span>
                      <input
                        type="checkbox"
                        checked={layerToggles[k]}
                        onChange={(e) =>
                          setLayerToggles((prev) => ({ ...prev, [k]: e.target.checked }))
                        }
                      />
                    </label>
                  ))}
                  <label className="flex cursor-pointer items-center justify-between border-t border-current/10 pt-1.5 mt-1 text-[11px]">
                    <span>CCTV Poles (6)</span>
                    <input
                      type="checkbox"
                      checked={showCctvLayer}
                      onChange={(e) => setShowCctvLayer(e.target.checked)}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between py-1 text-[11px]">
                    <span>ADS-B Airspace</span>
                    <input
                      type="checkbox"
                      checked={showAirspace}
                      onChange={(e) => setShowAirspace(e.target.checked)}
                    />
                  </label>
                </div>
              )}
              </div>
            )}

            {/* BOTTOM-LEFT GOD'S EYE LIVE INTEL PILL + EXPANDABLE SPATIAL DRAWER */}
            {!sheetSelection && (
              <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-col items-start gap-2">
                {workspace !== 'roads' && workspace !== 'waste' && (
                  <button
                    type="button"
                    onClick={() => {
                      flyTo(nearbyToast.coordinate, { ambulanceId: nearbyToast.targetId, dist: 34 });
                      setClickCounter((c) => c + 1);
                      setSheetSelection({
                        kind: 'ambulance',
                        ambulanceId: nearbyToast.targetId,
                        clickSeq: clickCounter + 1,
                      });
                    }}
                    className={`pointer-events-auto flex items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left shadow-lg transition hover:border-[#be123c] ${sheetCls}`}
                  >
                    <img
                      src={nearbyToast.photoUrl}
                      alt="108 Ambulance"
                      className="h-8 w-11 rounded object-cover"
                    />
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-bold text-[#9f1239] dark:text-rose-300">
                        {copy.ambNearbyTitle}
                      </div>
                      <div className="text-[10.5px] opacity-85">
                        {nearbyToast.km} km · {watchPlace?.label ?? 'PJ Extension'}
                      </div>
                    </div>
                  </button>
                )}

                <GodsEyeCompactStrip
                  intel={liveIntel}
                  showAirspace={showAirspace}
                  onToggleAirspace={() => setShowAirspace((s) => !s)}
                />
              </div>
            )}

            {/* GOD'S EYE 3D TACTICAL CAMERA PRESETS & LIVE TELEMETRY (CLEAN SINGLE-LINE ROW BELOW TOP BAR — ZERO OVERLAP!) */}
            {mapMode === '3d' && !dropPinMode && (
              <div className="pointer-events-auto absolute left-3 top-14 z-20 hidden max-w-[calc(100%-76px)] items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-cyan-400/35 bg-[#07111a]/90 px-2 py-1 text-[10px] font-bold text-slate-200 shadow-xl backdrop-blur-md md:flex">
                {(
                  [
                    { label: 'Overview', coord: DAVANGERE_CENTER, dist: 92 },
                    { label: 'Jayadeva', coord: [75.9212, 14.4633] as LngLat, dist: 34 },
                    { label: 'Kundavada', coord: [75.8995, 14.4472] as LngLat, dist: 48 },
                    { label: 'BIET', coord: [75.9035, 14.4428] as LngLat, dist: 36 },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setCinematicOrbit3D(false);
                      flyTo(preset.coord, { dist: preset.dist });
                    }}
                    className="shrink-0 whitespace-nowrap rounded-md px-2 py-1 hover:bg-cyan-500/20 hover:text-cyan-300"
                  >
                    {preset.label}
                  </button>
                ))}
                <span className="h-3.5 w-px shrink-0 bg-white/15" />
                <button
                  type="button"
                  onClick={() => {
                    setCinematicOrbit3D(false);
                    setTopDownViewSeq((n) => n + 1);
                  }}
                  title="90° Nadir Satellite Alignment View"
                  className="hud-mono shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-cyan-300 hover:bg-cyan-500/20"
                >
                  90° SAT
                </button>
                <button
                  type="button"
                  onClick={() => setCinematicOrbit3D((o) => !o)}
                  title="Toggle 360° Autonomous Recon Orbit"
                  className={`hud-mono shrink-0 whitespace-nowrap rounded-md px-2 py-1 ${
                    cinematicOrbit3D
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-emerald-300 hover:bg-emerald-500/20'
                  }`}
                >
                  360° ORBIT
                </button>
                <span className="hidden h-3.5 w-px shrink-0 bg-white/15 xl:inline-block" />
                <span className="hud-mono hidden shrink-0 whitespace-nowrap px-1.5 text-[9.5px] text-slate-400 xl:inline">
                  {cameraHud.lat.toFixed(4)}°N {cameraHud.lon.toFixed(4)}°E · {cameraHud.altM}m ·{' '}
                  <strong className="text-emerald-400">{cameraHud.fps} FPS</strong>
                </span>
              </div>
            )}

            {/* BOTTOM-RIGHT 3D PAUSE/PLAY TOGGLE */}
            {mapMode === '3d' && (
              <button
                type="button"
                onClick={() => setSimPlaying((p) => !p)}
                aria-label={simPlaying ? 'Pause simulation' : 'Resume simulation'}
                aria-pressed={!simPlaying}
                className="pointer-events-auto absolute bottom-3 right-3 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[#1f3038] text-white shadow-md hover:bg-[#0d7480]"
              >
                {simPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
            )}

            {/* FLOATING REAL-TIME NEURAL AI CAMERA HUD DIRECTLY INSIDE 2D & 3D MAPS */}
            {dockedCctvNode && !activeCctvModalNode && (
              <div className="pointer-events-auto absolute bottom-14 right-3 z-30 flex flex-col items-end gap-1.5">
                {cctvDockStatus && (
                  <div className="max-w-[360px] rounded-lg border border-emerald-400/45 bg-[#071513]/95 px-2.5 py-1 text-[10.5px] font-bold text-emerald-200 shadow-lg backdrop-blur-md">
                    {cctvDockStatus}
                  </div>
                )}
                <LiveAiCctvStream
                  node={dockedCctvNode}
                  compact={true}
                  onChangeNode={(nextNode) => {
                    setDockedCctvNode(nextNode);
                    setCctvDockStatus(null);
                    flyTo(nextNode.coordinate, { dist: 32 });
                  }}
                  onExpandFull={() => {
                    setActiveCctvModalNode(dockedCctvNode);
                  }}
                  onClose={() => {
                    setDockedCctvNode(null);
                    setCctvDockStatus(null);
                  }}
                  onQuickDispatch={async (payload) => {
                    try {
                      const res = await fetch('/api/cctv/detect', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          cameraId: dockedCctvNode.id,
                          feedMode: payload.feedMode,
                          frames: payload.frames,
                          neuralSummary: payload.neuralSummary,
                          frameDataUrl: payload.frameDataUrl,
                          autoDispatchToAdmin: true,
                        }),
                      });
                      const data = (await res.json()) as {
                        ok?: boolean;
                        error?: string;
                        consensus?: { verdict?: string; suggestedDepartment?: string };
                        dispatchedReport?: CivicReport | null;
                      };
                      if (!res.ok) {
                        setCctvDockStatus(data.error ?? 'Blocked by Anti-Tamper Guard.');
                        return;
                      }
                      if (data.dispatchedReport) {
                        const v = data.consensus?.verdict;
                        setCctvAlertStates((prev) => ({
                          ...prev,
                          [dockedCctvNode.id]:
                            v === 'women_safety_distress'
                              ? 'women_safety_alert'
                              : v === 'camera_tamper_attempt'
                              ? 'tamper_alert'
                              : 'civic_defect',
                        }));
                        setReports((prev) => [
                          data.dispatchedReport!,
                          ...prev.filter((r) => r.id !== data.dispatchedReport!.id),
                        ]);
                        setCctvDockStatus(
                          `Verified & sent Ticket ${data.dispatchedReport.id} to Admin ICCC.`
                        );
                      } else {
                        setCctvDockStatus(
                          `Verified 3 live frames (${payload.neuralSummary.persons} ppl, ${payload.neuralSummary.vehicles} veh) — corridor normal.`
                        );
                      }
                    } catch {
                      setCctvDockStatus('Verification error — try again.');
                    }
                  }}
                />
              </div>
            )}

            {renderMapBottomSheet()}
          </div>
        </div>

        {/* VIEW 2: OFFICIAL DAVANGERE RECORDS & HELPLINES */}
        {topView === 'records' && (
          <OfficialRecordsPortal
            locale={locale}
            onOpenLeaderboard={() => {
              setTopView('control');
              setWorkspace('roads');
            }}
          />
        )}

        {/* VIEW 4: INTERACTIVE ANDROID / iOS LIVE MOBILE PHONE APP STUDIO */}
        {topView === 'mobile' && (
          <MobilePhonePreviewStudio
            locale={locale}
            reports={reports}
            vehicles={vehicles}
            wasteVehicles={wasteVehicles}
            userLocation={{
              coordinate: userLocation.coordinate,
              label: userLocation.label,
            }}
            onRequestGps={() => requestUserGps(false)}
            onReportCreated={(rep) => {
              setReports((prev) => [rep, ...prev]);
              setDroppedPin(null);
            }}
            onReportUpdated={(rep) =>
              setReports((prev) => prev.map((r) => (r.id === rep.id ? rep : r)))
            }
          />
        )}
      </main>

      {/* LIVE 360° STREET VIEW & SATELLITE VERIFICATION MODAL */}
      {geoModalTarget && (
        <GeoSatelliteStreetModal
          target={geoModalTarget}
          onClose={() => setGeoModalTarget(null)}
        />
      )}

      {/* LIVE ANTI-TAMPER SMART CCTV EDGE AI CONSOLE (2D & 3D POLES -> ADMIN ICCC SYNC) */}
      {activeCctvModalNode && (
        <CctvEdgeConsoleModal
          initialNode={activeCctvModalNode}
          isDark={isDark}
          onClose={() => setActiveCctvModalNode(null)}
          onAlertDispatched={(nodeId, alertState, report) => {
            setCctvAlertStates((prev) => ({ ...prev, [nodeId]: alertState }));
            if (report) {
              setReports((prev) => [report, ...prev.filter((r) => r.id !== report.id)]);
            }
          }}
        />
      )}
    </div>
  );
}
