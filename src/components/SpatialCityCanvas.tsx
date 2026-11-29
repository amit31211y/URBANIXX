'use client';

import React, { useEffect, useRef, useState } from 'react';
import maplibregl, {
  type GeoJSONSource,
  type Map as MapLibreMap,
  type StyleSpecification,
} from 'maplibre-gl';
import {
  buildDavangereAtlasGeoJson,
} from '@/data/davangereAtlas';
import {
  BUS_ROUTES,
  BUS_STOP_PASSPORTS,
  DAVANGERE_INITIAL_CAMERA,
  DAVANGERE_LANDMARKS,
  DEMO_AMBULANCE_FLEET,
  DEMO_VEHICLE_SEEDS,
  EMERGENCY_CONTACTS,
  EMERGENCY_GREENWAVE_ROUTE,
  ILLUSTRATIVE_LANDMARKS,
  INCIDENT_SCENARIOS,
  ROAD_SEGMENTS,
  SMART_SIGNAL_NODES,
  type IncidentScenarioId,
} from '@/data/davangereGeo';
import {
  cumulativeDistances,
  DemoBusSimulationProvider,
  interpolateAlongLine,
} from '@/domain/busProvider';
import type { RouteResult } from '@/domain/routing';
import {
  DavangereTrafficEngine,
  type LiveSimTelemetry,
} from '@/domain/trafficSimulator';
import type { TransitItinerary } from '@/domain/transitPlanner';
import {
  build3DAmbulanceGeoJson,
  build3DBusesGeoJson,
  buildBusHeadlightsGeoJson,
  buildGoogleMapsTrafficGeoJson,
} from '@/domain/vehicle3DGeometry';
import type {
  BusStopPassport,
  BusVehicleState,
  CityAiMode,
  CivicReport,
  LngLat,
  MapVisualMode,
  QualityTier,
  RoadSegment,
} from '@/domain/types';
import type { MapLayerVisibility, WasteVehicleState } from '@/domain/wasteTypes';

export interface CameraTarget {
  center: LngLat;
  zoom: number;
  pitch: number;
  bearing: number;
  seq: number;
}

export interface SpatialCityCanvasProps {
  visualMode: MapVisualMode;
  aiMode: CityAiMode;
  quality: QualityTier;
  busDataMode: 'live' | 'demo';
  incidentId: IncidentScenarioId;
  isPlaying: boolean;
  speedMultiplier: number;
  replaySeq: number;
  selectedBusId: string | null;
  followBusId: string | null;
  chaseCam: boolean;
  greenWaveActive: boolean;
  showWalkability: boolean;
  showIssues: boolean;
  dropPinMode: boolean;
  reports: CivicReport[];
  wasteVehicles?: WasteVehicleState[];
  highlightedOutageCoord?: LngLat | null;
  highlightedOutageType?: 'bescom_power' | 'internet_fiber' | null;
  layerVisibility?: MapLayerVisibility;
  activeRouteResult: RouteResult | null;
  activeItinerary: TransitItinerary | null;
  cameraTarget: CameraTarget | null;
  commuterPin: { coordinate: LngLat; label: string } | null;
  googleApiKey?: string;
  resetNorthSeq?: number;
  onCameraTelemetry?: (telemetry: { coordinate: LngLat; bearingDeg: number; altitudeMeters: number }) => void;
  onTelemetryTick: (
    vehicles: BusVehicleState[],
    ambulanceProgress: number,
    liveTelemetry: LiveSimTelemetry
  ) => void;
  onSelectBus: (busId: string) => void;
  onSelectAmbulance?: (ambulanceId: string) => void;
  onSelectWasteVehicle?: (vehicleId: string) => void;
  onSelectStop: (stop: BusStopPassport) => void;
  onSelectLandmark?: (landmarkId: string) => void;
  onSelectSegment: (segment: RoadSegment) => void;
  onSelectReport: (report: CivicReport) => void;
  onMapClickCoordinate: (coord: LngLat) => void;
}

/**
 * Crisp, Zero-Key Daylight Street Map powered by OpenStreetMap Standard Tiles
 * (replaces CARTO tiles which can appear blank white on restricted networks!).
 */
function buildCleanRealStreetMapStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      'osm-standard': {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© OpenStreetMap contributors',
      },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#CBD5E1' } },
      { id: 'osm-tiles', type: 'raster', source: 'osm-standard' },
    ],
  };
}

function getStyleForMode(mode: MapVisualMode): string | StyleSpecification {
  if (mode === 'satellite') {
    return {
      version: 8,
      glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sources: {
        'esri-satellite': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
        },
        'esri-roads': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: '© Esri Roads & Lanes',
        },
        'esri-labels': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: '© Esri Reference Labels',
        },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#102027' } },
        { id: 'sat-imagery', type: 'raster', source: 'esri-satellite' },
        { id: 'sat-roads', type: 'raster', source: 'esri-roads', paint: { 'raster-opacity': 0.94 } },
        { id: 'sat-labels', type: 'raster', source: 'esri-labels', paint: { 'raster-opacity': 0.94 } },
      ],
    };
  }
  return buildCleanRealStreetMapStyle();
}

function buildLandmarkPinsGeoJson() {
  return {
    type: 'FeatureCollection' as const,
    features: DAVANGERE_LANDMARKS.map((lm) => ({
      type: 'Feature' as const,
      properties: { id: lm.id, name: lm.name, category: lm.category },
      geometry: { type: 'Point' as const, coordinates: lm.coordinate },
    })),
  };
}

function buildLandmarksGeoJson() {
  return {
    type: 'FeatureCollection' as const,
    features: ILLUSTRATIVE_LANDMARKS.map((lm) => ({
      type: 'Feature' as const,
      properties: { id: lm.id, name: lm.name, height: lm.heightMeters, color: lm.color },
      geometry: { type: 'Polygon' as const, coordinates: [lm.polygon] },
    })),
  };
}

function buildStopsGeoJson() {
  return {
    type: 'FeatureCollection' as const,
    features: BUS_STOP_PASSPORTS.map((s) => ({
      type: 'Feature' as const,
      properties: { id: s.id, name: s.name },
      geometry: { type: 'Point' as const, coordinates: s.coordinate },
    })),
  };
}

function buildHospitalsGeoJson() {
  return {
    type: 'FeatureCollection' as const,
    features: EMERGENCY_CONTACTS.filter((c) => c.type === 'hospital').map((h) => ({
      type: 'Feature' as const,
      properties: { id: h.id, name: h.name },
      geometry: { type: 'Point' as const, coordinates: h.coordinate },
    })),
  };
}

function buildWalkabilityGeoJson() {
  return {
    type: 'FeatureCollection' as const,
    features: ROAD_SEGMENTS.map((seg) => ({
      type: 'Feature' as const,
      properties: {
        id: seg.id,
        category: !seg.surveyed
          ? 'unknown'
          : seg.hasFootpath === false || seg.hasSafeCrossing === false || seg.hasObstruction
          ? 'barrier'
          : 'surveyed_clear',
      },
      geometry: { type: 'LineString' as const, coordinates: seg.coordinates },
    })),
  };
}

function buildReportsGeoJson(reports: CivicReport[]) {
  return {
    type: 'FeatureCollection' as const,
    features: reports.map((r) => ({
      type: 'Feature' as const,
      properties: { id: r.id, status: r.status },
      geometry: { type: 'Point' as const, coordinates: r.coordinate },
    })),
  };
}

function buildActiveRouteGeoJson(routeResult: RouteResult | null) {
  if (!routeResult || !routeResult.available) {
    return { type: 'FeatureCollection' as const, features: [] };
  }
  return {
    type: 'FeatureCollection' as const,
    features: routeResult.segments.map((seg) => ({
      type: 'Feature' as const,
      properties: { id: seg.id, surveyed: seg.surveyed ? 'yes' : 'no' },
      geometry: { type: 'LineString' as const, coordinates: seg.coordinates },
    })),
  };
}

function buildItineraryGeoJson(itinerary: TransitItinerary | null) {
  if (!itinerary) return { type: 'FeatureCollection' as const, features: [] };
  return {
    type: 'FeatureCollection' as const,
    features: itinerary.legs.map((leg, idx) => ({
      type: 'Feature' as const,
      properties: {
        id: `leg-${idx}`,
        legType: leg.type,
        color: leg.type === 'bus' ? leg.routeColor : '#38BDF8',
      },
      geometry: { type: 'LineString' as const, coordinates: leg.coordinates },
    })),
  };
}

function buildIncidentGeoJson(incidentId: IncidentScenarioId) {
  const inc = INCIDENT_SCENARIOS.find((i) => i.id === incidentId);
  if (!inc || inc.id === 'none') return { type: 'FeatureCollection' as const, features: [] };
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: { id: inc.id, label: inc.label },
        geometry: { type: 'Point' as const, coordinates: inc.coordinate },
      },
    ],
  };
}

export function SpatialCityCanvas(props: SpatialCityCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const stopMarkersRef = useRef<maplibregl.Marker[]>([]);
  const ambMarkersRef = useRef<maplibregl.Marker[]>([]);
  const wasteMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const [mapEngine, setMapEngine] = useState<'interactive' | 'google_map' | 'google_sat'>('interactive');
  const styleLoadedRef = useRef(false);
  const simTimeRef = useRef(0);
  const clockSecRef = useRef(0);
  const ambDistRef = useRef(0);
  const ambDirRef = useRef<1 | -1>(1);
  const lastEmitRef = useRef(0);
  const lastTrafficUpdateRef = useRef(0);

  const propsRef = useRef(props);
  propsRef.current = props;

  const demoProviderRef = useRef<DemoBusSimulationProvider | null>(null);
  if (!demoProviderRef.current) {
    demoProviderRef.current = new DemoBusSimulationProvider(
      BUS_ROUTES,
      BUS_STOP_PASSPORTS,
      DEMO_VEHICLE_SEEDS
    );
  }

  const trafficEngineRef = useRef<DavangereTrafficEngine | null>(null);
  if (!trafficEngineRef.current) {
    trafficEngineRef.current = new DavangereTrafficEngine(BUS_ROUTES, SMART_SIGNAL_NODES, 56);
  }

  const ambCumDistRef = useRef<number[]>(cumulativeDistances(EMERGENCY_GREENWAVE_ROUTE));

  useEffect(() => {
    simTimeRef.current = 0;
    ambDistRef.current = 0;
    trafficEngineRef.current?.reset();
  }, [props.replaySeq]);

  const attachOverlayLayers = (map: MapLibreMap) => {
    const p = propsRef.current;

    if (typeof map.setSky === 'function') {
      map.setSky({
        'sky-color': p.visualMode === 'satellite' ? '#1E3A5F' : '#CFE2F3',
        'horizon-color': p.visualMode === 'satellite' ? '#334155' : '#EEF2F6',
        'fog-color': p.visualMode === 'satellite' ? '#1E293B' : '#EEF2F6',
        'horizon-fog-blend': 0.25,
        'fog-ground-blend': 0.2,
      });
    }

    // 1. Google Maps-Style Live Traffic Roads (RED = High Traffic, AMBER = Slow, GREEN = Clear!)
    if (!map.getSource('dvg-traffic-roads')) {
      map.addSource('dvg-traffic-roads', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'dvg-traffic-roads-glow',
        type: 'line',
        source: 'dvg-traffic-roads',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['case', ['==', ['get', 'level'], 'heavy'], 14, 8],
          'line-blur': 6,
          'line-opacity': p.quality === 'performance' ? 0.14 : 0.42,
        },
      });
      map.addLayer({
        id: 'dvg-traffic-roads-core',
        type: 'line',
        source: 'dvg-traffic-roads',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['case', ['==', ['get', 'level'], 'heavy'], 5.2, 3.2],
          'line-opacity': 0.94,
        },
      });
    }

    // 2. Highlighted Google Maps Boarding -> Destination Trip Overlay
    if (!map.getSource('dvg-itinerary')) {
      map.addSource('dvg-itinerary', {
        type: 'geojson',
        data: buildItineraryGeoJson(p.activeItinerary),
      });
      map.addLayer({
        id: 'dvg-itinerary-walk',
        type: 'line',
        source: 'dvg-itinerary',
        filter: ['==', ['get', 'legType'], 'walk'],
        paint: { 'line-color': '#38BDF8', 'line-width': 5.5, 'line-dasharray': [1.5, 1.5] },
      });
      map.addLayer({
        id: 'dvg-itinerary-bus-casing',
        type: 'line',
        source: 'dvg-itinerary',
        filter: ['==', ['get', 'legType'], 'bus'],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#FFFFFF', 'line-width': 10, 'line-opacity': 0.85 },
      });
      map.addLayer({
        id: 'dvg-itinerary-bus',
        type: 'line',
        source: 'dvg-itinerary',
        filter: ['==', ['get', 'legType'], 'bus'],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#06B6D4', 'line-width': 5.5 },
      });
    }

    // 3. Walkability & Active Walk Route
    if (!map.getSource('dvg-walkability')) {
      map.addSource('dvg-walkability', { type: 'geojson', data: buildWalkabilityGeoJson() });
      map.addLayer({
        id: 'dvg-walkability-clear',
        type: 'line',
        source: 'dvg-walkability',
        filter: ['==', ['get', 'category'], 'surveyed_clear'],
        layout: { visibility: p.showWalkability ? 'visible' : 'none' },
        paint: { 'line-color': '#10B981', 'line-width': 4 },
      });
      map.addLayer({
        id: 'dvg-walkability-barrier',
        type: 'line',
        source: 'dvg-walkability',
        filter: ['==', ['get', 'category'], 'barrier'],
        layout: { visibility: p.showWalkability ? 'visible' : 'none' },
        paint: { 'line-color': '#F59E0B', 'line-width': 4.5 },
      });
      map.addLayer({
        id: 'dvg-walkability-unknown',
        type: 'line',
        source: 'dvg-walkability',
        filter: ['==', ['get', 'category'], 'unknown'],
        layout: { visibility: p.showWalkability ? 'visible' : 'none' },
        paint: { 'line-color': '#94A3B8', 'line-width': 4, 'line-dasharray': [2, 2] },
      });
    }

    if (!map.getSource('dvg-active-route')) {
      map.addSource('dvg-active-route', {
        type: 'geojson',
        data: buildActiveRouteGeoJson(p.activeRouteResult),
      });
      map.addLayer({
        id: 'dvg-active-route-surveyed',
        type: 'line',
        source: 'dvg-active-route',
        filter: ['==', ['get', 'surveyed'], 'yes'],
        paint: { 'line-color': '#FFFFFF', 'line-width': 6 },
      });
      map.addLayer({
        id: 'dvg-active-route-unknown',
        type: 'line',
        source: 'dvg-active-route',
        filter: ['==', ['get', 'surveyed'], 'no'],
        paint: { 'line-color': '#F59E0B', 'line-width': 6, 'line-dasharray': [2, 2] },
      });
    }

    // 4. Natural Translucent Landmark Footprints (NO ugly opaque neon green/red cubes hiding real roofs!)
    if (!map.getSource('dvg-landmarks')) {
      map.addSource('dvg-landmarks', { type: 'geojson', data: buildLandmarksGeoJson() });
      map.addLayer({
        id: 'dvg-landmarks-3d',
        type: 'fill',
        source: 'dvg-landmarks',
        paint: {
          'fill-color': [
            'match',
            ['get', 'id'],
            'lm-kundavada',
            '#0EA5E9',
            '#E2E8F0',
          ],
          'fill-opacity': [
            'match',
            ['get', 'id'],
            'lm-kundavada',
            0.22,
            0.1,
          ],
        },
      });
      map.addLayer({
        id: 'dvg-landmarks-outline',
        type: 'line',
        source: 'dvg-landmarks',
        paint: {
          'line-color': 'rgba(242, 244, 246, 0.45)',
          'line-width': 1.5,
          'line-dasharray': [3, 2],
        },
      });
    }

    // 5. Incident Hazard Zone
    if (!map.getSource('dvg-incident')) {
      map.addSource('dvg-incident', { type: 'geojson', data: buildIncidentGeoJson(p.incidentId) });
      map.addLayer({
        id: 'dvg-incident-ring',
        type: 'circle',
        source: 'dvg-incident',
        paint: {
          'circle-radius': 48,
          'circle-color': 'rgba(239, 68, 68, 0.24)',
          'circle-stroke-color': '#EF4444',
          'circle-stroke-width': 2.5,
        },
      });
    }

    // 6. 108 Green-Wave Corridor
    if (!map.getSource('dvg-greenwave')) {
      map.addSource('dvg-greenwave', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: EMERGENCY_GREENWAVE_ROUTE },
            },
          ],
        },
      });
      map.addLayer({
        id: 'dvg-greenwave-glow',
        type: 'line',
        source: 'dvg-greenwave',
        layout: { visibility: p.greenWaveActive ? 'visible' : 'none', 'line-cap': 'round' },
        paint: { 'line-color': '#EF4444', 'line-width': 18, 'line-blur': 9, 'line-opacity': 0.55 },
      });
      map.addLayer({
        id: 'dvg-greenwave-core',
        type: 'line',
        source: 'dvg-greenwave',
        layout: { visibility: p.greenWaveActive ? 'visible' : 'none', 'line-cap': 'round' },
        paint: { 'line-color': '#FFFFFF', 'line-width': 4.5 },
      });
    }

    // 7. Live Smart Traffic Signals
    if (!map.getSource('dvg-signals')) {
      map.addSource('dvg-signals', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'dvg-signals-halo',
        type: 'circle',
        source: 'dvg-signals',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'aspect'], 'ai_green_wave'], 18, 12],
          'circle-color': [
            'match',
            ['get', 'aspect'],
            'red',
            '#EF4444',
            'amber',
            '#F59E0B',
            'ai_green_wave',
            '#10B981',
            '#22C55E',
          ],
          'circle-opacity': 0.36,
        },
      });
      map.addLayer({
        id: 'dvg-signals-core',
        type: 'circle',
        source: 'dvg-signals',
        paint: {
          'circle-radius': 5.5,
          'circle-color': [
            'match',
            ['get', 'aspect'],
            'red',
            '#EF4444',
            'amber',
            '#F59E0B',
            'ai_green_wave',
            '#10B981',
            '#22C55E',
          ],
          'circle-stroke-color': '#090D16',
          'circle-stroke-width': 1.8,
        },
      });
    }

    // 8. Prominent Exact Bus Stops (Tap any stop for Satellite & Street View!) + Landmark Pins
    if (!map.getSource('dvg-stops')) {
      map.addSource('dvg-stops', { type: 'geojson', data: buildStopsGeoJson() });
      map.addLayer({
        id: 'dvg-stops-halo',
        type: 'circle',
        source: 'dvg-stops',
        paint: {
          'circle-radius': 13,
          'circle-color': 'rgba(14, 165, 233, 0.25)',
          'circle-stroke-color': '#38BDF8',
          'circle-stroke-width': 1.5,
        },
      });
      map.addLayer({
        id: 'dvg-stops-core',
        type: 'circle',
        source: 'dvg-stops',
        paint: {
          'circle-radius': 7,
          'circle-color': '#0284C7',
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2.5,
        },
      });
      map.addLayer({
        id: 'dvg-stops-label',
        type: 'symbol',
        source: 'dvg-stops',
        minzoom: 12.6,
        layout: {
          'text-field': ['concat', '🚌 ', ['get', 'name']],
          'text-font': ['Noto Sans Bold'],
          'text-size': 11,
          'text-offset': [0, 1.35],
          'text-anchor': 'top',
        },
        paint: {
          'text-color': '#FFFFFF',
          'text-halo-color': '#0F172A',
          'text-halo-width': 2.2,
        },
      });
    }

    if (!map.getSource('dvg-landmark-pins')) {
      map.addSource('dvg-landmark-pins', { type: 'geojson', data: buildLandmarkPinsGeoJson() });
      map.addLayer({
        id: 'dvg-landmark-pins-core',
        type: 'circle',
        source: 'dvg-landmark-pins',
        paint: {
          'circle-radius': 6.5,
          'circle-color': '#F59E0B',
          'circle-stroke-color': '#0F172A',
          'circle-stroke-width': 2.2,
        },
      });
      map.addLayer({
        id: 'dvg-landmark-pins-label',
        type: 'symbol',
        source: 'dvg-landmark-pins',
        minzoom: 13.0,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 10.5,
          'text-offset': [0, -1.35],
          'text-anchor': 'bottom',
        },
        paint: {
          'text-color': '#FEF08A',
          'text-halo-color': '#0F172A',
          'text-halo-width': 2.0,
        },
      });
    }

    if (!map.getSource('dvg-hospitals')) {
      map.addSource('dvg-hospitals', { type: 'geojson', data: buildHospitalsGeoJson() });
      map.addLayer({
        id: 'dvg-hospitals-core',
        type: 'circle',
        source: 'dvg-hospitals',
        paint: { 'circle-radius': 8, 'circle-color': '#EF4444', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2.2 },
      });
    }

    if (!map.getSource('dvg-issues')) {
      map.addSource('dvg-issues', { type: 'geojson', data: buildReportsGeoJson(p.reports) });
      map.addLayer({
        id: 'dvg-issues-core',
        type: 'circle',
        source: 'dvg-issues',
        layout: { visibility: p.showIssues ? 'visible' : 'none' },
        paint: {
          'circle-radius': 8,
          'circle-color': ['match', ['get', 'status'], 'resolved', '#10B981', 'in_progress', '#F59E0B', '#EF4444'],
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2,
        },
      });
    }

    // 9. Headlight Cones on Road (Night 3D GTA Vibe!)
    if (!map.getSource('dvg-headlights')) {
      map.addSource('dvg-headlights', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'dvg-headlights-fill',
        type: 'fill',
        source: 'dvg-headlights',
        paint: {
          'fill-color': '#FEF08A',
          'fill-opacity': p.visualMode === 'night3d' ? 0.22 : 0.06,
        },
      });
    }

    // 10. ACTUAL 3D EXTRUDED AMBIENT CITY CARS (56 3D vehicles!)
    if (!map.getSource('dvg-cars-3d')) {
      map.addSource('dvg-cars-3d', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'dvg-cars-3d-ext',
        type: 'fill-extrusion',
        source: 'dvg-cars-3d',
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-opacity': 0.95,
        },
      });
    }

    // 11. ACTUAL 3D VOLUMETRIC BUSES (3-tier 3D Coach: Chassis + Glass Cabin + Roof AC Pod!)
    if (!map.getSource('dvg-buses-3d')) {
      map.addSource('dvg-buses-3d', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'dvg-buses-3d-ext',
        type: 'fill-extrusion',
        source: 'dvg-buses-3d',
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-opacity': 0.98,
        },
      });
    }

    // 12. Floating VEHICLE REGISTRATION + ROUTE PLATE hovering directly above each 3D Bus!
    if (!map.getSource('dvg-bus-labels')) {
      map.addSource('dvg-bus-labels', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'dvg-bus-labels-text',
        type: 'symbol',
        source: 'dvg-bus-labels',
        layout: {
          'text-field': ['get', 'regLabel'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12.5, 9, 15.5, 12],
          'text-offset': [0, -1.7],
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: {
          'text-color': ['case', ['==', ['get', 'selected'], true], '#FDE047', '#FFFFFF'],
          'text-halo-color': '#090D16',
          'text-halo-width': 2.2,
        },
      });
    }

    // 13. ACTUAL 3D 108 AMBULANCE + Label
    if (!map.getSource('dvg-amb-3d')) {
      map.addSource('dvg-amb-3d', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'dvg-amb-3d-ext',
        type: 'fill-extrusion',
        source: 'dvg-amb-3d',
        layout: { visibility: p.greenWaveActive ? 'visible' : 'none' },
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-opacity': 0.98,
        },
      });
    }

    // 14. Commuter "YOU ARE HERE" Pin
    if (!map.getSource('dvg-commuter-pin')) {
      map.addSource('dvg-commuter-pin', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'dvg-commuter-ring',
        type: 'circle',
        source: 'dvg-commuter-pin',
        paint: {
          'circle-radius': 22,
          'circle-color': 'rgba(56, 189, 248, 0.28)',
          'circle-stroke-color': '#38BDF8',
          'circle-stroke-width': 2.2,
        },
      });
      map.addLayer({
        id: 'dvg-commuter-dot',
        type: 'circle',
        source: 'dvg-commuter-pin',
        paint: {
          'circle-radius': 7.5,
          'circle-color': '#38BDF8',
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2.5,
        },
      });
    }

    // 15. Highlighted BESCOM Power / Internet Maintenance Outage Zone
    if (!map.getSource('dvg-outage-zone')) {
      map.addSource('dvg-outage-zone', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'dvg-outage-zone-ring',
        type: 'circle',
        source: 'dvg-outage-zone',
        paint: {
          'circle-radius': 42,
          'circle-color': [
            'case',
            ['==', ['get', 'serviceType'], 'internet_fiber'],
            'rgba(168, 85, 247, 0.25)',
            'rgba(245, 158, 11, 0.25)',
          ],
          'circle-stroke-color': [
            'case',
            ['==', ['get', 'serviceType'], 'internet_fiber'],
            '#A855F7',
            '#F59E0B',
          ],
          'circle-stroke-width': 3,
        },
      });
    }

    // 16. Complete Davangere 36-Area & Layout Labels Layer (So zero DVG localities are missed!)
    if (!map.getSource('dvg-atlas-areas')) {
      map.addSource('dvg-atlas-areas', {
        type: 'geojson',
        data: buildDavangereAtlasGeoJson(),
      });
      map.addLayer({
        id: 'dvg-atlas-area-labels',
        type: 'symbol',
        source: 'dvg-atlas-areas',
        layout: {
          'text-field': ['get', 'shortLabel'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 9, 15.5, 12],
          'text-letter-spacing': 0.06,
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': '#6EE7B7',
          'text-halo-color': '#08100D',
          'text-halo-width': 2.2,
          'text-opacity': 0.92,
        },
      });
    }

    styleLoadedRef.current = true;
    lastTrafficUpdateRef.current = 0; // Force immediate traffic road paint
  };

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getStyleForMode(propsRef.current.visualMode),
      center: DAVANGERE_INITIAL_CAMERA.center,
      zoom: 13.9,
      pitch: propsRef.current.visualMode === 'satellite' ? 28 : 22,
      bearing: 0,
      canvasContextAttributes: { antialias: true },
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

    // Never wipe a working raster Satellite/Real Map on a single font or tile error!
    map.on('style.load', () => attachOverlayLayers(map));
    map.on('error', () => {
      // Ignore transient remote glyph/tile warnings so the raster map stays crystal clear
    });

    // Apple-Maps-Grade Architectural Transit & Landmark Badges (Natural, Unmistakable, Zero Neon Blocks!)
    const domMarkers: maplibregl.Marker[] = [];
    const localStopMarkers: maplibregl.Marker[] = [];
    const localAmbMarkers: maplibregl.Marker[] = [];
    for (const stop of BUS_STOP_PASSPORTS) {
      const el = document.createElement('button');
      el.type = 'button';
      el.title = `Bus Stop: ${stop.name} (Tap for Satellite & Street View)`;
      el.style.cssText =
        'display:flex;align-items:center;gap:5px;padding:3px 8px;border-radius:9999px;background:rgba(13,15,18,0.88);color:#F2F4F6;border:1px solid rgba(255,255,255,0.18);font:600 10px -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,0.52);cursor:pointer;white-space:nowrap;backdrop-filter:blur(8px);transition:transform 160ms ease;';
      el.innerHTML = `<span style="width:7px;height:7px;border-radius:9999px;background:#38BDF8;display:inline-block;flex-shrink:0;"></span><span>${stop.name
        .split('(')[0]!
        .trim()
        .slice(0, 18)}</span>`;
      el.addEventListener('mouseenter', () => {
        el.style.transform = 'scale(1.06)';
      });
      el.addEventListener('mouseleave', () => {
        el.style.transform = 'scale(1)';
      });
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        propsRef.current.onSelectStop(stop);
      });
      const mk = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat(stop.coordinate)
        .addTo(map);
      domMarkers.push(mk);
      localStopMarkers.push(mk);
    }

    // Crisp category-coded SVG Landmark Badges so Railway Station, Hospitals, Glass House, Colleges & Clock Tower are effortless to spot!
    const LANDMARK_BADGE_STYLE: Record<
      string,
      { accent: string; svg: string; showLabelAlways?: boolean }
    > = {
      transit: {
        accent: '#22C58B',
        showLabelAlways: true,
        svg: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="16" rx="2"/><path d="M4 11h16"/><path d="M12 3v8"/><path d="m8 19-2 3"/><path d="m18 22-2-3"/><circle cx="8.5" cy="15.5" r="1"/><circle cx="15.5" cy="15.5" r="1"/></svg>',
      },
      health: {
        accent: '#E5484D',
        showLabelAlways: true,
        svg: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
      },
      nature: {
        accent: '#22C58B',
        showLabelAlways: true,
        svg: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
      },
      heritage: {
        accent: '#E5A93B',
        showLabelAlways: true,
        svg: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
      },
      education: {
        accent: '#60A5FA',
        svg: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
      },
      food: {
        accent: '#F59E0B',
        svg: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>',
      },
      temple: {
        accent: '#F59E0B',
        svg: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L4 9h16L12 2z"/><path d="M6 9v11h12V9"/><path d="M10 20v-5h4v5"/></svg>',
      },
      civic: {
        accent: '#C4CCD6',
        svg: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M12 2 2 7h20Z"/></svg>',
      },
      shopping: {
        accent: '#E5A93B',
        svg: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
      },
    };

    for (const lm of DAVANGERE_LANDMARKS) {
      const spec = LANDMARK_BADGE_STYLE[lm.category] ?? LANDMARK_BADGE_STYLE.civic!;
      const shortName = lm.name.split('(')[0]!.split('&')[0]!.trim().slice(0, 22);
      const isMajor =
        spec.showLabelAlways ||
        lm.id === 'fly-railway' ||
        lm.id === 'fly-ksrtc' ||
        lm.id === 'fly-biet' ||
        lm.id === 'fly-jayadeva' ||
        lm.id === 'fly-bennedosa';

      const el = document.createElement('button');
      el.type = 'button';
      el.title = `${lm.name} (${lm.established}) — Click for 3D, Satellite & 360° Street View`;
      if (isMajor) {
        el.style.cssText =
          'display:flex;align-items:center;gap:6px;padding:4px 9px 4px 5px;border-radius:9999px;background:rgba(13,15,18,0.92);color:#F2F4F6;border:1px solid rgba(255,255,255,0.22);font:600 10.5px -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 8px 22px rgba(0,0,0,0.58);cursor:pointer;white-space:nowrap;backdrop-filter:blur(10px);transition:transform 160ms ease;';
        el.innerHTML = `<span style="display:flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:9999px;background:${spec.accent};color:#090A0B;flex-shrink:0;">${spec.svg}</span><span>${shortName}</span>`;
      } else {
        el.style.cssText =
          'display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9999px;background:rgba(13,15,18,0.92);color:#F2F4F6;border:1.5px solid rgba(255,255,255,0.26);box-shadow:0 6px 16px rgba(0,0,0,0.55);cursor:pointer;transition:transform 160ms ease;';
        el.innerHTML = `<span style="color:${spec.accent};display:flex;">${spec.svg}</span>`;
      }
      el.addEventListener('mouseenter', () => {
        el.style.transform = 'scale(1.08)';
      });
      el.addEventListener('mouseleave', () => {
        el.style.transform = 'scale(1)';
      });
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        propsRef.current.onSelectLandmark?.(lm.id);
      });
      const mk = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat(lm.coordinate)
        .addTo(map);
      domMarkers.push(mk);
    }

    // Show ALL 8 Ambulances directly on Real Map & Satellite with clickable status badges!
    for (const amb of DEMO_AMBULANCE_FLEET) {
      const el = document.createElement('button');
      el.type = 'button';
      const isEng = amb.demoStatus === 'engaged';
      el.title = `Ambulance ${amb.regNumber} (${isEng ? 'ENGAGED' : 'AVAILABLE'}) — ${amb.currentArea}`;
      el.style.cssText = `display:flex;align-items:center;gap:4px;padding:3px 7px;border-radius:9999px;background:${
        isEng ? '#DC2626' : '#059669'
      };color:#FFFFFF;border:2px solid #FFFFFF;font:800 10px system-ui,sans-serif;box-shadow:0 3px 10px rgba(0,0,0,0.55);cursor:pointer;white-space:nowrap;`;
      el.textContent = `🚑 ${amb.regNumber.slice(-4)} · ${isEng ? 'ENGAGED' : 'EMPTY'}`;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        propsRef.current.onSelectAmbulance?.(amb.id);
      });
      const mk = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat(amb.coordinate)
        .addTo(map);
      domMarkers.push(mk);
      localAmbMarkers.push(mk);
    }
    stopMarkersRef.current = localStopMarkers;
    ambMarkersRef.current = localAmbMarkers;

    map.on('click', (e) => {
      if (propsRef.current.dropPinMode) {
        propsRef.current.onMapClickCoordinate([e.lngLat.lng, e.lngLat.lat]);
      }
    });

    const emitMapCamera = () => {
      const cb = propsRef.current.onCameraTelemetry;
      if (!cb) return;
      const center = map.getCenter();
      const zoom = map.getZoom();
      const bearing = ((map.getBearing() % 360) + 360) % 360;
      // Ground meters visible from Web Mercator zoom at 14.46°N
      const altitudeMeters = Math.max(40, Math.round(78271 * Math.cos((14.46 * Math.PI) / 180) / Math.pow(2, zoom - 3)));
      cb({
        coordinate: [center.lng, center.lat],
        bearingDeg: bearing,
        altitudeMeters,
      });
    };
    map.on('move', emitMapCamera);
    map.on('load', emitMapCamera);

    // Click any 3D Bus OR its Registration Plate to open "Where Is My Bus"!
    for (const busLayer of ['dvg-buses-3d-ext', 'dvg-bus-labels-text']) {
      map.on('click', busLayer, (e) => {
        const busId = e.features?.[0]?.properties?.id as string | undefined;
        if (busId) propsRef.current.onSelectBus(busId);
      });
      map.on('mouseenter', busLayer, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', busLayer, () => {
        map.getCanvas().style.cursor = propsRef.current.dropPinMode ? 'crosshair' : '';
      });
    }

    for (const stopLayer of ['dvg-stops-core', 'dvg-stops-halo', 'dvg-stops-label']) {
      map.on('click', stopLayer, (e) => {
        const stopId = e.features?.[0]?.properties?.id as string | undefined;
        const stop = BUS_STOP_PASSPORTS.find((s) => s.id === stopId);
        if (stop) propsRef.current.onSelectStop(stop);
      });
      map.on('mouseenter', stopLayer, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', stopLayer, () => {
        map.getCanvas().style.cursor = propsRef.current.dropPinMode ? 'crosshair' : '';
      });
    }
    for (const lmLayer of ['dvg-landmark-pins-core', 'dvg-landmark-pins-label']) {
      map.on('click', lmLayer, (e) => {
        const lmId = e.features?.[0]?.properties?.id as string | undefined;
        if (lmId) propsRef.current.onSelectLandmark?.(lmId);
      });
      map.on('mouseenter', lmLayer, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', lmLayer, () => {
        map.getCanvas().style.cursor = propsRef.current.dropPinMode ? 'crosshair' : '';
      });
    }
    map.on('click', 'dvg-issues-core', (e) => {
      const repId = e.features?.[0]?.properties?.id as string | undefined;
      const rep = propsRef.current.reports.find((r) => r.id === repId);
      if (rep) propsRef.current.onSelectReport(rep);
    });
    for (const segLayer of ['dvg-walkability-clear', 'dvg-walkability-barrier', 'dvg-walkability-unknown']) {
      map.on('click', segLayer, (e) => {
        const segId = e.features?.[0]?.properties?.id as string | undefined;
        const seg = ROAD_SEGMENTS.find((s) => s.id === segId);
        if (seg) propsRef.current.onSelectSegment(seg);
      });
    }

    mapRef.current = map;

    // 60 FPS GPU True-3D Vehicle & Live Traffic Loop
    let rafId = 0;
    let lastMs = performance.now();

    const tick = (nowMs: number) => {
      rafId = requestAnimationFrame(tick);
      const p = propsRef.current;

      const minInterval = p.quality === 'performance' ? 66 : p.quality === 'balanced' ? 33 : 16;
      const dtMs = nowMs - lastMs;
      if (dtMs < minInterval) return;
      lastMs = nowMs;

      if (!styleLoadedRef.current) return;

      const dtSec = Math.min(0.1, dtMs / 1000);
      const inc = INCIDENT_SCENARIOS.find((i) => i.id === p.incidentId) ?? INCIDENT_SCENARIOS[0]!;
      const incidentDrag = inc.id === 'none' ? 1 : p.aiMode === 'smart_ai' ? 0.9 : 0.42;
      const aiBusSpeedFactor = (p.aiMode === 'smart_ai' ? 1.35 : 0.55) * incidentDrag;

      if (p.isPlaying) {
        clockSecRef.current += dtSec * p.speedMultiplier;
        if (p.busDataMode === 'demo') {
          simTimeRef.current += dtSec * p.speedMultiplier * 3.0 * aiBusSpeedFactor;
        }
      }

      const buses =
        p.busDataMode === 'live' ? [] : demoProviderRef.current!.getVehicles(simTimeRef.current);

      const ambTotal = Math.max(1, ambCumDistRef.current[ambCumDistRef.current.length - 1] ?? 1);
      const ambPose = interpolateAlongLine(
        EMERGENCY_GREENWAVE_ROUTE,
        ambCumDistRef.current,
        ambDistRef.current
      );

      const { signals, ambientVehicles, telemetry } = trafficEngineRef.current!.step({
        dtSec: p.isPlaying ? dtSec * p.speedMultiplier * 2.4 : 0,
        clockSec: clockSecRef.current,
        aiMode: p.aiMode,
        incident: inc,
        buses,
        ambulanceCoord: p.greenWaveActive ? ambPose.coordinate : null,
        greenWaveActive: p.greenWaveActive,
      });

      if (p.greenWaveActive && p.isPlaying) {
        const ambAtRed =
          p.aiMode === 'normal' &&
          signals.some(
            (s) =>
              s.aspect === 'red' &&
              Math.hypot(s.coordinate[0] - ambPose.coordinate[0], s.coordinate[1] - ambPose.coordinate[1]) < 0.0014
          );
        const ambSpeedMps = ambAtRed ? 1.5 : p.aiMode === 'smart_ai' ? 32 : 16;
        ambDistRef.current += ambDirRef.current * ambSpeedMps * dtSec * p.speedMultiplier;
        if (ambDistRef.current >= ambTotal) {
          ambDistRef.current = ambTotal;
          ambDirRef.current = -1;
        } else if (ambDistRef.current <= 0) {
          ambDistRef.current = 0;
          ambDirRef.current = 1;
        }
      }

      const ambProgress = ambDistRef.current / ambTotal;

      // 1. Update TRUE 3D Buses + Headlights + Registration Plates
      (map.getSource('dvg-buses-3d') as GeoJSONSource | undefined)?.setData(
        build3DBusesGeoJson(buses, p.selectedBusId, p.aiMode)
      );
      (map.getSource('dvg-headlights') as GeoJSONSource | undefined)?.setData(
        buildBusHeadlightsGeoJson(buses)
      );
      (map.getSource('dvg-bus-labels') as GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: buses.map((b) => ({
          type: 'Feature',
          properties: {
            id: b.vehicleId,
            selected: b.vehicleId === p.selectedBusId,
            regLabel: `${b.busNumber} · ${b.routeNumber}`,
          },
          geometry: { type: 'Point', coordinates: b.coordinate },
        })),
      });

      // Keep Real Map & Satellite clean (buses + ambulance only, zero grey ambient clutter boxes!)
      void ambientVehicles;
      (map.getSource('dvg-cars-3d') as GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: [],
      });

      // 3. Update Traffic Signals
      (map.getSource('dvg-signals') as GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: signals.map((s) => ({
          type: 'Feature',
          properties: { id: s.id, aspect: s.aspect },
          geometry: { type: 'Point', coordinates: s.coordinate },
        })),
      });

      // 4. Update Google Maps RED / AMBER / GREEN Live Traffic Roads (~1.2 Hz for silky 60fps!)
      if (nowMs - lastTrafficUpdateRef.current > 800) {
        lastTrafficUpdateRef.current = nowMs;
        (map.getSource('dvg-traffic-roads') as GeoJSONSource | undefined)?.setData(
          buildGoogleMapsTrafficGeoJson({
            routes: BUS_ROUTES,
            aiMode: p.aiMode,
            incident: inc,
            signals,
          })
        );
      }

      // 5. Update TRUE 3D 108 Ambulance
      if (p.greenWaveActive) {
        (map.getSource('dvg-amb-3d') as GeoJSONSource | undefined)?.setData(
          build3DAmbulanceGeoJson(ambPose.coordinate, ambPose.headingDeg)
        );
      }

      // 6. GTA-Style 3D Chase Cam (74° low dramatic behind-the-bus perspective!)
      if (p.followBusId) {
        const target = buses.find((b) => b.vehicleId === p.followBusId);
        if (target) {
          if (p.chaseCam) {
            map.jumpTo({
              center: target.coordinate,
              zoom: 17.5,
              pitch: 74,
              bearing: target.headingDeg,
            });
          } else {
            map.jumpTo({ center: target.coordinate });
          }
        }
      }

      if (nowMs - lastEmitRef.current > 450) {
        lastEmitRef.current = nowMs;
        p.onTelemetryTick(buses, ambProgress, telemetry);
      }
    };

    rafId = requestAnimationFrame(tick);

    const wasteMarkers = wasteMarkersRef.current;

    return () => {
      cancelAnimationFrame(rafId);
      for (const mk of domMarkers) mk.remove();
      for (const mk of wasteMarkers.values()) mk.remove();
      wasteMarkers.clear();
      stopMarkersRef.current = [];
      ambMarkersRef.current = [];
      styleLoadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = props.dropPinMode ? 'crosshair' : '';
  }, [props.dropPinMode]);

  // Force immediate red/green traffic road repaint whenever aiMode or incident changes!
  useEffect(() => {
    lastTrafficUpdateRef.current = 0;
  }, [props.aiMode, props.incidentId]);

  const prevModeRef = useRef<MapVisualMode>(props.visualMode);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (props.visualMode === 'flat2d') {
      map.easeTo({ pitch: 0, bearing: 0, duration: 700 });
    } else if (prevModeRef.current === 'flat2d') {
      map.easeTo({ pitch: 62, bearing: -24, duration: 800 });
    }
    const needsSwap =
      (prevModeRef.current === 'satellite') !== (props.visualMode === 'satellite') ||
      (prevModeRef.current === 'daylight3d') !== (props.visualMode === 'daylight3d');
    prevModeRef.current = props.visualMode;
    if (needsSwap) {
      styleLoadedRef.current = false;
      map.setStyle(getStyleForMode(props.visualMode));
    }
  }, [props.visualMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    (map.getSource('dvg-incident') as GeoJSONSource | undefined)?.setData(
      buildIncidentGeoJson(props.incidentId)
    );
  }, [props.incidentId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    const lv = props.layerVisibility;
    const showBuses = lv ? lv.buses : true;
    const showAmb = lv ? lv.ambulances : true;
    const showStops = lv ? lv.busStops : true;
    const showHosp = lv ? lv.hospitals : true;
    const showIssuesFinal = (lv ? lv.civicIssues : true) && props.showIssues;

    const setVis = (id: string, visible: boolean) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    };
    setVis('dvg-buses-3d-ext', showBuses);
    setVis('dvg-bus-labels-text', showBuses);
    setVis('dvg-headlights-fill', showBuses);
    setVis('dvg-stops-halo', showStops);
    setVis('dvg-stops-core', showStops);
    setVis('dvg-stops-label', showStops);
    setVis('dvg-hospitals-core', showHosp);
    setVis('dvg-greenwave-glow', props.greenWaveActive && showAmb);
    setVis('dvg-greenwave-core', props.greenWaveActive && showAmb);
    setVis('dvg-amb-3d-ext', props.greenWaveActive && showAmb);
    setVis('dvg-walkability-clear', props.showWalkability);
    setVis('dvg-walkability-barrier', props.showWalkability);
    setVis('dvg-walkability-unknown', props.showWalkability);
    setVis('dvg-issues-core', showIssuesFinal);
    setVis('dvg-landmarks-3d', props.quality !== 'performance');

    for (const mk of stopMarkersRef.current) {
      mk.getElement().style.display = showStops ? 'flex' : 'none';
    }
    for (const mk of ambMarkersRef.current) {
      mk.getElement().style.display = showAmb ? 'flex' : 'none';
    }
  }, [props.greenWaveActive, props.showWalkability, props.showIssues, props.quality, props.layerVisibility]);

  // Sync Distinct Clickable Municipal Waste Vehicle Markers (Lime-Green Tippers vs Orange Compactors)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const showWaste = props.layerVisibility ? props.layerVisibility.wasteVehicles : true;
    const activeIds = new Set<string>();
    const list = showWaste ? props.wasteVehicles ?? [] : [];

    for (const wv of list) {
      activeIds.add(wv.vehicleId);
      const existing = wasteMarkersRef.current.get(wv.vehicleId);
      if (existing) {
        existing.setLngLat(wv.coordinate);
      } else {
        const el = document.createElement('button');
        el.type = 'button';
        const isTipper = wv.role === 'door_to_door_tipper';
        el.title = `${isTipper ? 'Door-to-Door Auto-Tipper' : 'Secondary Compactor'}: ${wv.regNumber} (${wv.routeName})`;
        el.style.cssText = `display:flex;align-items:center;gap:4px;padding:3px 7px;border-radius:9999px;background:${
          isTipper ? '#16A34A' : '#EA580C'
        };color:#FFFFFF;border:2px solid #DCFCE7;font:800 10px system-ui,sans-serif;box-shadow:0 3px 10px rgba(0,0,0,0.55);cursor:pointer;white-space:nowrap;`;
        el.textContent = `${isTipper ? '♻️' : '🚛'} ${wv.regNumber.slice(-4)}`;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          propsRef.current.onSelectWasteVehicle?.(wv.vehicleId);
        });
        const mk = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat(wv.coordinate)
          .addTo(map);
        wasteMarkersRef.current.set(wv.vehicleId, mk);
      }
    }

    for (const [id, mk] of wasteMarkersRef.current.entries()) {
      if (!activeIds.has(id)) {
        mk.remove();
        wasteMarkersRef.current.delete(id);
      }
    }
  }, [props.wasteVehicles, props.layerVisibility]);

  // Sync Highlighted BESCOM Power / Internet Maintenance Outage Zone
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    const src = map.getSource('dvg-outage-zone') as GeoJSONSource | undefined;
    if (!src) return;
    if (!props.highlightedOutageCoord) {
      src.setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    src.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { serviceType: props.highlightedOutageType ?? 'bescom_power' },
          geometry: { type: 'Point', coordinates: props.highlightedOutageCoord },
        },
      ],
    });
  }, [props.highlightedOutageCoord, props.highlightedOutageType]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    (map.getSource('dvg-issues') as GeoJSONSource | undefined)?.setData(buildReportsGeoJson(props.reports));
  }, [props.reports]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    (map.getSource('dvg-active-route') as GeoJSONSource | undefined)?.setData(
      buildActiveRouteGeoJson(props.activeRouteResult)
    );
  }, [props.activeRouteResult]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    (map.getSource('dvg-itinerary') as GeoJSONSource | undefined)?.setData(
      buildItineraryGeoJson(props.activeItinerary)
    );
    if (props.activeItinerary) {
      const bounds = new maplibregl.LngLatBounds();
      for (const leg of props.activeItinerary.legs) {
        for (const pt of leg.coordinates) bounds.extend(pt);
      }
      map.fitBounds(bounds, {
        padding: { top: 90, bottom: 110, left: 410, right: 80 },
        duration: 1200,
        pitch: 56,
      });
    }
  }, [props.activeItinerary]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    const src = map.getSource('dvg-commuter-pin') as GeoJSONSource | undefined;
    if (!src) return;
    if (!props.commuterPin) {
      src.setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    src.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { label: props.commuterPin.label },
          geometry: { type: 'Point', coordinates: props.commuterPin.coordinate },
        },
      ],
    });
  }, [props.commuterPin]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !props.cameraTarget) return;
    map.flyTo({
      center: props.cameraTarget.center,
      zoom: props.cameraTarget.zoom,
      pitch: props.visualMode === 'flat2d' ? 0 : props.cameraTarget.pitch,
      bearing: props.visualMode === 'flat2d' ? 0 : props.cameraTarget.bearing,
      duration: 1500,
      essential: true,
    });
  }, [props.cameraTarget, props.visualMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !props.resetNorthSeq) return;
    map.easeTo({ bearing: 0, duration: 550 });
  }, [props.resetNorthSeq]);

  const gCenter = props.cameraTarget?.center ?? DAVANGERE_INITIAL_CAMERA.center;
  const gLat = gCenter[1];
  const gLng = gCenter[0];
  const gKey = (props.googleApiKey ?? '').trim();
  const googleFullSrc =
    mapEngine === 'google_sat'
      ? gKey
        ? `https://www.google.com/maps/embed/v1/view?key=${encodeURIComponent(gKey)}&center=${gLat},${gLng}&zoom=16&maptype=satellite`
        : `https://maps.google.com/maps?q=${gLat},${gLng}&t=k&z=16&ie=UTF8&iwloc=&output=embed`
      : gKey
      ? `https://www.google.com/maps/embed/v1/view?key=${encodeURIComponent(gKey)}&center=${gLat},${gLng}&zoom=15&maptype=roadmap`
      : `https://maps.google.com/maps?q=${gLat},${gLng}&t=m&z=15&ie=UTF8&iwloc=&output=embed`;

  return (
    <div className="fixed inset-0 h-screen w-screen bg-[#0F172A]">
      <div
        ref={containerRef}
        className={`h-full w-full ${mapEngine === 'interactive' ? 'block' : 'hidden'}`}
        aria-label="DAVANGERE ONE Live Interactive City Map"
      />

      {mapEngine !== 'interactive' && (
        <iframe
          key={googleFullSrc}
          title="Google Maps Full Davangere View"
          src={googleFullSrc}
          className="h-full w-full border-0"
          loading="lazy"
          allowFullScreen
          referrerPolicy="no-referrer-when-downgrade"
        />
      )}

      {/* Zero-Key Map Engine Pill (Interactive Live OSM/Esri + 1-Tap Full Google Maps / Google Satellite!) */}
      <div className="studio-pill fixed right-3 bottom-28 z-20 flex items-center gap-1 rounded-[12px] p-1 text-[11px] font-medium text-[#E6E9EC] sm:bottom-32">
        <button
          type="button"
          onClick={() => setMapEngine('interactive')}
          className={`rounded-xl px-2.5 py-1.5 transition-colors ${
            mapEngine === 'interactive'
              ? 'bg-cyan-400 text-slate-950'
              : 'text-slate-200 hover:bg-white/10'
          }`}
        >
          {props.visualMode === 'satellite' ? 'Esri Live' : 'OSM Live'}
        </button>
        <button
          type="button"
          onClick={() => setMapEngine('google_map')}
          className={`rounded-xl px-2.5 py-1.5 transition-colors ${
            mapEngine === 'google_map'
              ? 'bg-emerald-400 text-slate-950'
              : 'text-slate-200 hover:bg-white/10'
          }`}
        >
          Google Map
        </button>
        <button
          type="button"
          onClick={() => setMapEngine('google_sat')}
          className={`rounded-xl px-2.5 py-1.5 transition-colors ${
            mapEngine === 'google_sat'
              ? 'bg-amber-400 text-slate-950'
              : 'text-slate-200 hover:bg-white/10'
          }`}
        >
          Google Sat
        </button>
      </div>
    </div>
  );
}
