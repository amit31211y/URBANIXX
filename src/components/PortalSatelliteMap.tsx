'use client';

import React, { useEffect, useRef, useState } from 'react';
import maplibregl, {
  type GeoJSONSource,
  type Map as MapLibreMap,
  type StyleSpecification,
} from 'maplibre-gl';
import { Globe, Map as MapIcon, MapPin, Navigation, Satellite, Video } from 'lucide-react';
import {
  buildDavangereAtlasGeoJson,
  DAVANGERE_AREAS_ATLAS,
} from '@/data/davangereAtlas';
import {
  buildCctvFovPolygon,
  type CctvNodeAlertState,
  type DavangereCctvNode,
} from '@/data/davangereCctvNodes';
import {
  BUS_ROUTES,
  DAVANGERE_CENTER,
  ILLUSTRATIVE_LANDMARKS,
} from '@/data/davangereGeo';
import {
  cumulativeDistances,
  haversineMeters,
  interpolateAlongLine,
} from '@/domain/busProvider';
import type { TacticalOpticalMode } from '@/domain/godsEyeIntel';
import type { LngLat } from '@/domain/types';

export interface PortalMapMarker {
  id: string;
  label: string;
  subtitle?: string;
  coordinate: LngLat;
  color: string;
  badge?: string;
  iconType?: 'rail' | 'health' | 'nature' | 'heritage' | 'civic' | 'edu' | 'cctv' | 'plane' | 'default';
  active?: boolean;
  /** When true, marker glides smoothly at 60fps along its real road polyline (zero jumping!) */
  moving?: boolean;
  /** Actual Davangere road polyline for realistic constant-speed driving along curves */
  routeCoordinates?: LngLat[];
  /** Starting progress (0..1) along routeCoordinates */
  initialDistanceRatio?: number;
  /** Real-world cruising speed in km/h (e.g., 26 for bus, 36 for 108 ambulance, 18 for waste tipper) */
  speedKmh?: number;
  /** Travel direction along routeCoordinates */
  direction?: 1 | -1;
  /** Optional linked CCTV node ID */
  cctvNodeId?: string;
}

export interface PortalMapRouteLine {
  id: string;
  color: string;
  coordinates: LngLat[];
  width?: number;
}

export interface HomeToVehicleConnector {
  from: LngLat;
  to: LngLat;
  targetMarkerId?: string;
  fromLabel: string;
  toLabel: string;
}

interface PortalSatelliteMapProps {
  title: string;
  markers: PortalMapMarker[];
  routeLines?: PortalMapRouteLine[];
  /** Glowing emerald-green live tracking line from user's Home pin to the specific moving vehicle */
  greenConnector?: HomeToVehicleConnector | null;
  /** Live Davangere Smart CCTV poles rendered with translucent FOV vision cones */
  cctvNodes?: DavangereCctvNode[];
  cctvAlertStates?: Record<string, CctvNodeAlertState>;
  showCctvLayer?: boolean;
  onToggleCctvLayer?: () => void;
  onSelectCctvNode?: (node: DavangereCctvNode) => void;
  /** God's-Eye-View Tactical Optical Mode (STD / OPS / NVG / FLIR) */
  opticalMode?: TacticalOpticalMode;
  focusCoord?: { coord: LngLat; zoom?: number; seq: number } | null;
  heightClass?: string;
  dropPinMode?: boolean;
  droppedPinCoord?: LngLat | null;
  onPickCoordinate?: (coord: LngLat, nearestLabel: string) => void;
  onSelectMarker?: (marker: PortalMapMarker) => void;
  onOpenStreetView: (coord: LngLat, label: string, mode?: 'sv' | 'k' | 'm') => void;
}

function buildPortalMapStyle(mode: 'osm_lanes' | 'sat_lanes'): StyleSpecification {
  if (mode === 'sat_lanes') {
    return {
      version: 8,
      sources: {
        'esri-sat': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: 'Imagery © Esri, Maxar',
        },
        'esri-roads': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 19,
        },
        'esri-places': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 19,
        },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#101826' } },
        { id: 'sat', type: 'raster', source: 'esri-sat', paint: { 'raster-fade-duration': 0 } },
        {
          id: 'roads',
          type: 'raster',
          source: 'esri-roads',
          paint: { 'raster-opacity': 0.9, 'raster-fade-duration': 0 },
        },
        {
          id: 'places',
          type: 'raster',
          source: 'esri-places',
          paint: { 'raster-opacity': 0.9, 'raster-fade-duration': 0 },
        },
      ],
    };
  }
  // Fast watermark-free Esri World Street Map (zero API key, crisp Davangere street labels, 0ms fade)
  return {
    version: 8,
    sources: {
      'esri-street': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Map © Esri, OpenStreetMap & GIS Community',
      },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#E8EEF2' } },
      {
        id: 'esri-street-tiles',
        type: 'raster',
        source: 'esri-street',
        paint: { 'raster-fade-duration': 0 },
      },
    ],
  };
}

function buildDavangereBaseRoadsGeoJson() {
  return {
    type: 'FeatureCollection' as const,
    features: BUS_ROUTES.filter((r) => r.coordinates.length >= 2).map((r) => ({
      type: 'Feature' as const,
      properties: { id: r.id, name: r.routeNumber },
      geometry: {
        type: 'LineString' as const,
        coordinates: r.coordinates,
      },
    })),
  };
}

function buildDavangereLandmarksGeoJson() {
  return {
    type: 'FeatureCollection' as const,
    features: ILLUSTRATIVE_LANDMARKS.filter((lm) => lm.polygon.length >= 3).map((lm) => ({
      type: 'Feature' as const,
      properties: { id: lm.id, category: lm.category, color: lm.color },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [lm.polygon],
      },
    })),
  };
}

function buildRoutesGeoJson(routeLines: PortalMapRouteLine[]) {
  return {
    type: 'FeatureCollection' as const,
    features: routeLines
      .filter((r) => r.coordinates.length >= 2)
      .map((r) => ({
        type: 'Feature' as const,
        properties: { id: r.id, color: r.color, width: r.width ?? 4 },
        geometry: {
          type: 'LineString' as const,
          coordinates: r.coordinates,
        },
      })),
  };
}

function buildCctvConesGeoJson(
  nodes: DavangereCctvNode[],
  alertStates: Record<string, CctvNodeAlertState>,
  visible: boolean
) {
  if (!visible || nodes.length === 0) {
    return { type: 'FeatureCollection' as const, features: [] };
  }
  return {
    type: 'FeatureCollection' as const,
    features: nodes.map((node) => {
      const state = alertStates[node.id] ?? 'monitoring';
      const fillColor =
        state === 'women_safety_alert' || state === 'tamper_alert'
          ? '#EF4444'
          : state === 'civic_defect'
          ? '#F59E0B'
          : '#06B6D4';
      return {
        type: 'Feature' as const,
        properties: {
          id: node.id,
          poleCode: node.poleCode,
          color: fillColor,
          state,
        },
        geometry: {
          type: 'Polygon' as const,
          coordinates: [
            buildCctvFovPolygon(node.coordinate, node.azimuthDeg, node.fovDeg, node.rangeMeters),
          ],
        },
      };
    }),
  };
}

function buildHomeConnectorGeoJson(from: LngLat | null, to: LngLat | null) {
  if (!from || !to) {
    return {
      type: 'FeatureCollection' as const,
      features: [],
    };
  }
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: { kind: 'home-to-vehicle' },
        geometry: {
          type: 'LineString' as const,
          coordinates: [from, to],
        },
      },
    ],
  };
}

const ICON_SVG: Record<string, string> = {
  rail: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="16" rx="2"/><path d="M4 11h16"/><path d="M12 3v8"/><path d="m8 19-2 3"/><path d="m18 22-2-3"/><circle cx="8.5" cy="15.5" r="1"/><circle cx="15.5" cy="15.5" r="1"/></svg>',
  health:
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  nature:
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
  heritage:
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  edu: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
  civic:
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M12 2 2 7h20Z"/></svg>',
  cctv: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg>',
  plane: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>',
  default:
    '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
};

const HEADING_ARROW_SVG =
  '<svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L20 21L12 17L4 21L12 2Z"/></svg>';

interface PolylineKinematics {
  coords: LngLat[];
  cumDist: number[];
  totalMeters: number;
  distMeters: number;
  dir: 1 | -1;
  speedMetersPerSec: number;
  dwellSec: number;
  headingDeg: number;
}

interface TrackedMarkerEntry {
  marker: maplibregl.Marker;
  el: HTMLButtonElement;
  labelSpan: HTMLSpanElement;
  arrowSpan: HTMLSpanElement | null;
  currentCoord: LngLat;
  targetCoord: LngLat;
  /** Linear smooth fallback for moving markers without road polylines */
  segmentStartCoord: LngLat;
  segmentElapsedSec: number;
  segmentDurationSec: number;
  kinematics: PolylineKinematics | null;
  item: PortalMapMarker;
}

function createPolylineKinematics(item: PortalMapMarker): PolylineKinematics | null {
  if (!item.moving || !item.routeCoordinates || item.routeCoordinates.length < 2) {
    return null;
  }
  const cumDist = cumulativeDistances(item.routeCoordinates);
  const totalMeters = cumDist[cumDist.length - 1] ?? 0;
  if (totalMeters < 20) return null;

  // Find initial distance along polyline from either initialDistanceRatio or nearest vertex
  let startMeters =
    typeof item.initialDistanceRatio === 'number'
      ? Math.max(0, Math.min(1, item.initialDistanceRatio)) * totalMeters
      : 0;
  if (typeof item.initialDistanceRatio !== 'number') {
    let bestD = Infinity;
    for (let i = 0; i < item.routeCoordinates.length; i += 1) {
      const d = haversineMeters(item.coordinate, item.routeCoordinates[i]!);
      if (d < bestD) {
        bestD = d;
        startMeters = cumDist[i] ?? 0;
      }
    }
  }

  const speedKmh = Math.max(10, Math.min(55, item.speedKmh ?? 24));
  const initialSample = interpolateAlongLine(item.routeCoordinates, cumDist, startMeters);
  return {
    coords: item.routeCoordinates,
    cumDist,
    totalMeters,
    distMeters: startMeters,
    dir: item.direction ?? 1,
    speedMetersPerSec: (speedKmh * 1000) / 3600,
    dwellSec: 0,
    headingDeg:
      item.direction === -1
        ? (initialSample.headingDeg + 180) % 360
        : initialSample.headingDeg,
  };
}

function shortestAngleLerp(currentDeg: number, targetDeg: number, factor: number): number {
  let diff = ((targetDeg - currentDeg + 540) % 360) - 180;
  if (Math.abs(diff) < 0.2) return targetDeg;
  diff *= factor;
  return (currentDeg + diff + 360) % 360;
}

/**
 * High-Speed 60 FPS 2D Davangere Civic Map with:
 * - Fast multi-sharded Carto Voyager street tiles + Esri Maxar Satellite mode
 * - Real-world road-polyline kinematic vehicle driving (constant speed along curves, zero jumping!)
 * - Interactive Smart CCTV Dome Cameras + translucent GeoJSON FOV scan cones
 * - Throttled 12 Hz glowing emerald-green Home -> Vehicle connector line
 */
export const PortalSatelliteMap = React.memo(function PortalSatelliteMap({
  title,
  markers,
  routeLines = [],
  greenConnector = null,
  cctvNodes = [],
  cctvAlertStates = {},
  showCctvLayer = true,
  onToggleCctvLayer,
  onSelectCctvNode,
  opticalMode = 'std',
  focusCoord,
  heightClass,
  dropPinMode = false,
  droppedPinCoord = null,
  onPickCoordinate,
  onSelectMarker,
  onOpenStreetView,
}: PortalSatelliteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRegistryRef = useRef<Map<string, TrackedMarkerEntry>>(new Map());
  const droppedPinMarkerRef = useRef<maplibregl.Marker | null>(null);
  const firstStyleEffectRef = useRef(true);
  const [mapMode, setMapMode] = useState<'osm_lanes' | 'sat_lanes'>('osm_lanes');
  const [pickedPoint, setPickedPoint] = useState<{ coord: LngLat; label: string } | null>(null);

  const onSelectMarkerRef = useRef(onSelectMarker);
  onSelectMarkerRef.current = onSelectMarker;
  const onSelectCctvNodeRef = useRef(onSelectCctvNode);
  onSelectCctvNodeRef.current = onSelectCctvNode;
  const onPickCoordinateRef = useRef(onPickCoordinate);
  onPickCoordinateRef.current = onPickCoordinate;
  const dropPinModeRef = useRef(dropPinMode);
  dropPinModeRef.current = dropPinMode;
  const routeLinesRef = useRef(routeLines);
  routeLinesRef.current = routeLines;
  const greenConnectorRef = useRef(greenConnector);
  greenConnectorRef.current = greenConnector;
  const cctvNodesRef = useRef(cctvNodes);
  cctvNodesRef.current = cctvNodes;
  const cctvAlertStatesRef = useRef(cctvAlertStates);
  cctvAlertStatesRef.current = cctvAlertStates;
  const showCctvLayerRef = useRef(showCctvLayer);
  showCctvLayerRef.current = showCctvLayer;

  const attachCustomLayers = (map: MapLibreMap) => {
    try {
      if (!map.getSource('dvg-base-landmarks')) {
        map.addSource('dvg-base-landmarks', {
          type: 'geojson',
          data: buildDavangereLandmarksGeoJson(),
        });
        map.addLayer({
          id: 'dvg-base-water',
          type: 'fill',
          source: 'dvg-base-landmarks',
          filter: ['==', ['get', 'category'], 'water'],
          paint: { 'fill-color': '#38BDF8', 'fill-opacity': 0.35 },
        });
        map.addLayer({
          id: 'dvg-base-campuses',
          type: 'fill',
          source: 'dvg-base-landmarks',
          filter: ['!=', ['get', 'category'], 'water'],
          paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.16 },
        });
      }
      if (!map.getSource('dvg-base-roads')) {
        map.addSource('dvg-base-roads', {
          type: 'geojson',
          data: buildDavangereBaseRoadsGeoJson(),
        });
        map.addLayer({
          id: 'dvg-base-roads-casing',
          type: 'line',
          source: 'dvg-base-roads',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#64748B', 'line-width': 3.5, 'line-opacity': 0.25 },
        });
      }
      if (!map.getSource('dvg-atlas-areas')) {
        map.addSource('dvg-atlas-areas', {
          type: 'geojson',
          data: buildDavangereAtlasGeoJson(),
        });
        map.addLayer({
          id: 'dvg-atlas-dots',
          type: 'circle',
          source: 'dvg-atlas-areas',
          paint: {
            'circle-radius': 3,
            'circle-color': '#0F766E',
            'circle-stroke-color': '#FFFFFF',
            'circle-stroke-width': 1,
            'circle-opacity': 0.72,
          },
        });
      }
      if (!map.getSource('urbanix-routes')) {
        map.addSource('urbanix-routes', {
          type: 'geojson',
          data: buildRoutesGeoJson(routeLinesRef.current),
        });
        map.addLayer({
          id: 'urbanix-routes-casing',
          type: 'line',
          source: 'urbanix-routes',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#0F172A',
            'line-width': ['+', ['get', 'width'], 3],
            'line-opacity': 0.65,
          },
        });
        map.addLayer({
          id: 'urbanix-routes-line',
          type: 'line',
          source: 'urbanix-routes',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': ['get', 'width'],
            'line-opacity': 0.95,
          },
        });
      }
      if (!map.getSource('urbanix-cctv-cones')) {
        map.addSource('urbanix-cctv-cones', {
          type: 'geojson',
          data: buildCctvConesGeoJson(
            cctvNodesRef.current,
            cctvAlertStatesRef.current,
            showCctvLayerRef.current
          ),
        });
        map.addLayer({
          id: 'urbanix-cctv-cones-fill',
          type: 'fill',
          source: 'urbanix-cctv-cones',
          paint: {
            'fill-color': ['get', 'color'],
            'fill-opacity': 0.24,
          },
        });
        map.addLayer({
          id: 'urbanix-cctv-cones-outline',
          type: 'line',
          source: 'urbanix-cctv-cones',
          paint: {
            'line-color': ['get', 'color'],
            'line-width': 1.8,
            'line-opacity': 0.85,
          },
        });
      }
      if (!map.getSource('urbanix-home-connector')) {
        const gc = greenConnectorRef.current;
        map.addSource('urbanix-home-connector', {
          type: 'geojson',
          data: buildHomeConnectorGeoJson(gc?.from ?? null, gc?.to ?? null),
        });
        map.addLayer({
          id: 'urbanix-home-connector-glow',
          type: 'line',
          source: 'urbanix-home-connector',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#10B981',
            'line-width': 10,
            'line-opacity': 0.3,
          },
        });
        map.addLayer({
          id: 'urbanix-home-connector-line',
          type: 'line',
          source: 'urbanix-home-connector',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#22C55E',
            'line-width': 4,
            'line-dasharray': [2.2, 1.4],
            'line-opacity': 1.0,
          },
        });
      }
    } catch {
      // ignore while style is transitioning
    }
  };

  useEffect(() => {
    if (!containerRef.current) return;
    const registryAtMount = markerRegistryRef.current;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildPortalMapStyle('osm_lanes'),
      center: DAVANGERE_CENTER,
      zoom: 13.6,
      pitch: 0,
      bearing: 0,
      fadeDuration: 0,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'bottom-right');
    map.on('style.load', () => attachCustomLayers(map));
    map.on('load', () => {
      attachCustomLayers(map);
      map.resize();
    });
    map.on('click', (ev) => {
      // Check if user clicked inside a CCTV FOV vision cone first
      if (!dropPinModeRef.current && map.getLayer('urbanix-cctv-cones-fill')) {
        const coneHits = map.queryRenderedFeatures(ev.point, {
          layers: ['urbanix-cctv-cones-fill'],
        });
        const hitId = coneHits[0]?.properties?.id as string | undefined;
        if (hitId) {
          const found = cctvNodesRef.current.find((n) => n.id === hitId);
          if (found && onSelectCctvNodeRef.current) {
            onSelectCctvNodeRef.current(found);
            return;
          }
        }
      }

      const clicked: LngLat = [ev.lngLat.lng, ev.lngLat.lat];
      let nearest = DAVANGERE_AREAS_ATLAS[0]!;
      let bestDist = Infinity;
      for (const area of DAVANGERE_AREAS_ATLAS) {
        const d = Math.hypot(area.coordinate[0] - clicked[0], area.coordinate[1] - clicked[1]);
        if (d < bestDist) {
          bestDist = d;
          nearest = area;
        }
      }
      const label = `${nearest.name} (${nearest.wardLabel})`;
      setPickedPoint({ coord: clicked, label });
      if (dropPinModeRef.current && onPickCoordinateRef.current) {
        onPickCoordinateRef.current(clicked, label);
      }
    });
    map.on('error', () => {
      // ignore transient raster tile errors
    });
    mapRef.current = map;

    // 60 FPS realistic road-polyline kinematic vehicle loop + throttled 12 Hz Home->Vehicle connector
    let rafId = 0;
    let lastTs = performance.now();
    let lastConnectorSyncMs = 0;
    let lastConnectorLng = 0;
    let lastConnectorLat = 0;

    const tickMotion = (now: number) => {
      rafId = requestAnimationFrame(tickMotion);
      if (document.hidden) {
        lastTs = now;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;

      let trackedTo: LngLat | null = null;
      const gc = greenConnectorRef.current;

      for (const entry of markerRegistryRef.current.values()) {
        if (entry.kinematics) {
          const k = entry.kinematics;
          if (k.dwellSec > 0) {
            k.dwellSec = Math.max(0, k.dwellSec - dt);
          } else {
            // Smooth real-life deceleration when approaching terminus (< 35m)
            const distToEnd = k.dir === 1 ? k.totalMeters - k.distMeters : k.distMeters;
            const speedFactor = distToEnd < 35 ? Math.max(0.28, distToEnd / 35) : 1.0;
            k.distMeters += k.dir * k.speedMetersPerSec * speedFactor * dt;

            if (k.distMeters >= k.totalMeters) {
              k.distMeters = k.totalMeters;
              k.dir = -1;
              k.dwellSec = 1.4;
            } else if (k.distMeters <= 0) {
              k.distMeters = 0;
              k.dir = 1;
              k.dwellSec = 1.4;
            }

            const sample = interpolateAlongLine(k.coords, k.cumDist, k.distMeters);
            const rawBearing = k.dir === -1 ? (sample.headingDeg + 180) % 360 : sample.headingDeg;
            k.headingDeg = shortestAngleLerp(k.headingDeg, rawBearing, Math.min(1, dt * 8));
            entry.currentCoord = sample.coordinate;
            entry.marker.setLngLat(sample.coordinate);

            if (entry.arrowSpan) {
              entry.arrowSpan.style.transform = `rotate(${Math.round(k.headingDeg)}deg)`;
            }
          }
        } else if (entry.item.moving) {
          // Constant-velocity linear glide fallback (never exponential jump-decelerate!)
          if (entry.segmentElapsedSec < entry.segmentDurationSec) {
            entry.segmentElapsedSec = Math.min(
              entry.segmentDurationSec,
              entry.segmentElapsedSec + dt
            );
            const t = entry.segmentDurationSec > 0 ? entry.segmentElapsedSec / entry.segmentDurationSec : 1;
            const lng =
              entry.segmentStartCoord[0] +
              (entry.targetCoord[0] - entry.segmentStartCoord[0]) * t;
            const lat =
              entry.segmentStartCoord[1] +
              (entry.targetCoord[1] - entry.segmentStartCoord[1]) * t;
            entry.currentCoord = [lng, lat];
            entry.marker.setLngLat(entry.currentCoord);
          }
        }

        if (gc?.targetMarkerId && entry.item.id === gc.targetMarkerId) {
          trackedTo = entry.currentCoord;
        }
      }

      // Update Home->Vehicle green connector at max 12 Hz & ONLY when target actually moved
      if (gc && now - lastConnectorSyncMs >= 85 && map.isStyleLoaded()) {
        const dest = trackedTo ?? gc.to;
        if (
          Math.abs(dest[0] - lastConnectorLng) > 1e-6 ||
          Math.abs(dest[1] - lastConnectorLat) > 1e-6
        ) {
          const src = map.getSource('urbanix-home-connector') as GeoJSONSource | undefined;
          if (src) {
            src.setData(buildHomeConnectorGeoJson(gc.from, dest));
            lastConnectorLng = dest[0];
            lastConnectorLat = dest[1];
            lastConnectorSyncMs = now;
          }
        }
      }
    };
    rafId = requestAnimationFrame(tickMotion);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      ro = new ResizeObserver(() => map.resize());
      ro.observe(containerRef.current);
    }
    const resizeTick1 = setTimeout(() => map.resize(), 100);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(resizeTick1);
      ro?.disconnect();
      for (const entry of registryAtMount.values()) entry.marker.remove();
      registryAtMount.clear();
      droppedPinMarkerRef.current?.remove();
      droppedPinMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (firstStyleEffectRef.current) {
      firstStyleEffectRef.current = false;
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(buildPortalMapStyle(mapMode));
  }, [mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const src = map.getSource('urbanix-routes') as GeoJSONSource | undefined;
    if (src) {
      src.setData(buildRoutesGeoJson(routeLines));
    }
  }, [routeLines]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const src = map.getSource('urbanix-cctv-cones') as GeoJSONSource | undefined;
    if (src) {
      src.setData(buildCctvConesGeoJson(cctvNodes, cctvAlertStates, showCctvLayer));
    }
  }, [cctvAlertStates, cctvNodes, showCctvLayer]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const src = map.getSource('urbanix-home-connector') as GeoJSONSource | undefined;
    if (src) {
      src.setData(
        buildHomeConnectorGeoJson(greenConnector?.from ?? null, greenConnector?.to ?? null)
      );
    }
  }, [greenConnector]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (droppedPinMarkerRef.current) {
      droppedPinMarkerRef.current.remove();
      droppedPinMarkerRef.current = null;
    }
    if (droppedPinCoord) {
      const pinEl = document.createElement('div');
      pinEl.style.cssText =
        'display:flex;align-items:center;gap:4px;padding:4px 10px;border-radius:9999px;background:#0F766E;color:#FFFFFF;border:2px solid #FFFFFF;font:700 11px system-ui,sans-serif;box-shadow:0 8px 20px rgba(0,0,0,0.45);';
      pinEl.textContent = 'Pinned Defect';
      droppedPinMarkerRef.current = new maplibregl.Marker({ element: pinEl, anchor: 'bottom' })
        .setLngLat(droppedPinCoord)
        .addTo(map);
    }
  }, [droppedPinCoord]);

  // Combine caller markers + optional Smart CCTV pole markers into unified diffed DOM marker registry
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const registry = markerRegistryRef.current;

    const cctvMarkers: PortalMapMarker[] =
      showCctvLayer && cctvNodes.length > 0
        ? cctvNodes.map((node) => {
            const state = cctvAlertStates[node.id] ?? 'monitoring';
            const color =
              state === 'women_safety_alert' || state === 'tamper_alert'
                ? '#DC2626'
                : state === 'civic_defect'
                ? '#D97706'
                : '#0891B2';
            return {
              id: `cctv-marker-${node.id}`,
              label: node.poleCode,
              subtitle: `${node.name} · Click to open Live Edge AI Camera`,
              coordinate: node.coordinate,
              color,
              badge:
                state === 'women_safety_alert'
                  ? '112 ALERT'
                  : state === 'tamper_alert'
                  ? 'TAMPER'
                  : state === 'civic_defect'
                  ? 'AI ISSUE'
                  : 'CCTV AI',
              iconType: 'cctv',
              active: state !== 'monitoring',
              cctvNodeId: node.id,
            };
          })
        : [];

    const combinedMarkers = [...markers, ...cctvMarkers];
    const incomingIds = new Set(combinedMarkers.map((m) => m.id));

    for (const [id, entry] of registry.entries()) {
      if (!incomingIds.has(id)) {
        entry.marker.remove();
        registry.delete(id);
      }
    }

    for (const item of combinedMarkers) {
      const existing = registry.get(item.id);
      if (existing) {
        existing.item = item;
        // If driven by continuous road-polyline kinematics, DO NOT snap/jump back on React tick!
        if (!existing.kinematics) {
          if (item.moving) {
            const jumpDist = Math.hypot(
              item.coordinate[0] - existing.currentCoord[0],
              item.coordinate[1] - existing.currentCoord[1]
            );
            if (jumpDist > 0.015) {
              existing.currentCoord = [...item.coordinate];
              existing.segmentStartCoord = [...item.coordinate];
              existing.targetCoord = [...item.coordinate];
              existing.segmentElapsedSec = 1;
              existing.marker.setLngLat(item.coordinate);
            } else if (jumpDist > 1e-6) {
              existing.segmentStartCoord = [...existing.currentCoord];
              existing.targetCoord = [...item.coordinate];
              existing.segmentElapsedSec = 0;
              existing.segmentDurationSec = 2.8;
            }
          } else {
            existing.currentCoord = [...item.coordinate];
            existing.targetCoord = [...item.coordinate];
            existing.marker.setLngLat(item.coordinate);
          }
        }
        existing.el.title = item.subtitle ? `${item.label} — ${item.subtitle}` : item.label;
        existing.labelSpan.textContent = item.badge ? `${item.badge} · ${item.label}` : item.label;
        existing.el.style.background = item.active ? '#F6F4EF' : 'rgba(13,16,20,0.92)';
        existing.el.style.color = item.active ? '#111316' : '#F2F4F6';
        existing.el.style.border = item.active
          ? `2px solid ${item.color}`
          : '1px solid rgba(255,255,255,0.22)';
        continue;
      }

      const kinematics = createPolylineKinematics(item);
      const startCoord: LngLat = kinematics
        ? interpolateAlongLine(kinematics.coords, kinematics.cumDist, kinematics.distMeters)
            .coordinate
        : [...item.coordinate];

      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'urbanix-map-pill';
      el.title = item.subtitle ? `${item.label} — ${item.subtitle}` : item.label;
      el.style.cssText = `display:inline-flex;align-items:center;gap:4px;padding:2.5px 8px 2.5px 3.5px;border-radius:9999px;max-width:${
        item.moving || item.cctvNodeId ? '160px' : '132px'
      };background:${
        item.active ? '#F6F4EF' : 'rgba(11,16,23,0.9)'
      };color:${item.active ? '#111316' : '#F2F4F6'};border:${
        item.active ? `2px solid ${item.color}` : '1px solid rgba(255,255,255,0.22)'
      };font:600 10px -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,0.36);cursor:pointer;white-space:nowrap;will-change:transform;`;

      const svg = ICON_SVG[item.iconType ?? 'default'] ?? ICON_SVG.default ?? '';
      const badgeSpan = document.createElement('span');
      badgeSpan.style.cssText = `width:17px;height:17px;border-radius:9999px;background:${item.color};color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;`;
      badgeSpan.innerHTML = svg;
      el.appendChild(badgeSpan);

      const labelSpan = document.createElement('span');
      labelSpan.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;';
      labelSpan.textContent = item.badge ? `${item.badge} · ${item.label}` : item.label;
      el.appendChild(labelSpan);

      let arrowSpan: HTMLSpanElement | null = null;
      if (kinematics) {
        arrowSpan = document.createElement('span');
        arrowSpan.style.cssText = `display:inline-flex;align-items:center;justify-content:center;color:${item.color};transition:transform 80ms linear;transform:rotate(${Math.round(kinematics.headingDeg)}deg);`;
        arrowSpan.innerHTML = HEADING_ARROW_SVG;
        el.appendChild(arrowSpan);
      }

      const entry: TrackedMarkerEntry = {
        marker: new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat(startCoord)
          .addTo(map),
        el,
        labelSpan,
        arrowSpan,
        currentCoord: [...startCoord],
        targetCoord: [...startCoord],
        segmentStartCoord: [...startCoord],
        segmentElapsedSec: 1,
        segmentDurationSec: 2.8,
        kinematics,
        item,
      };

      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const latest = entry.item;
        if (latest.cctvNodeId && onSelectCctvNodeRef.current) {
          const found = cctvNodesRef.current.find((n) => n.id === latest.cctvNodeId);
          if (found) {
            onSelectCctvNodeRef.current(found);
            return;
          }
        }
        if (dropPinModeRef.current && onPickCoordinateRef.current) {
          onPickCoordinateRef.current(entry.currentCoord, latest.label);
          return;
        }
        setPickedPoint({ coord: entry.currentCoord, label: latest.label });
        onSelectMarkerRef.current?.({ ...latest, coordinate: entry.currentCoord });
      });

      registry.set(item.id, entry);
    }
  }, [cctvAlertStates, cctvNodes, markers, showCctvLayer]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusCoord) return;
    map.flyTo({
      center: focusCoord.coord,
      zoom: focusCoord.zoom ?? 15.4,
      pitch: 0,
      duration: 650,
      essential: true,
    });
  }, [focusCoord]);

  const handleOpenCenterStreetView = (mode: 'sv' | 'k') => {
    const map = mapRef.current;
    if (pickedPoint) {
      onOpenStreetView(pickedPoint.coord, pickedPoint.label, mode);
      return;
    }
    if (map) {
      const c = map.getCenter();
      onOpenStreetView([c.lng, c.lat], `${title} · Map Center`, mode);
    } else {
      onOpenStreetView(DAVANGERE_CENTER, `${title} · Davangere`, mode);
    }
  };

  const connectorDistLabel = greenConnector
    ? (() => {
        const m = Math.round(haversineMeters(greenConnector.from, greenConnector.to));
        return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${m} m`;
      })()
    : null;

  return (
    <div
      className={`flex w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0D1014] ${
        heightClass ? '' : 'h-full'
      }`}
    >
      {/* Clean 2D Map Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#101622] px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <MapIcon className="h-4 w-4 shrink-0 text-sky-400" />
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-white">{title}</div>
            <div className="text-[10px] text-slate-400">
              {DAVANGERE_AREAS_ATLAS.length} Davangere Layouts · Road-Locked 60 FPS Fleet &amp; Smart
              CCTV AI
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {cctvNodes.length > 0 && onToggleCctvLayer && (
            <button
              type="button"
              onClick={onToggleCctvLayer}
              className={`inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[10.5px] font-bold transition ${
                showCctvLayer
                  ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/50 hover:bg-cyan-400 hover:text-slate-950'
                  : 'bg-white/5 text-slate-400 ring-1 ring-white/10 hover:text-white'
              }`}
            >
              <Video className="h-3 w-3" />
              <span>CCTV AI ({cctvNodes.length})</span>
            </button>
          )}

          <div className="flex rounded-lg bg-black/40 p-0.5 ring-1 ring-white/10">
            <button
              type="button"
              onClick={() => setMapMode('osm_lanes')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10.5px] font-bold ${
                mapMode === 'osm_lanes'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <MapIcon className="h-3 w-3" />
              <span>2D Street Map</span>
            </button>
            <button
              type="button"
              onClick={() => setMapMode('sat_lanes')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10.5px] font-bold ${
                mapMode === 'sat_lanes'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Satellite className="h-3 w-3" />
              <span>Satellite + Lanes</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleOpenCenterStreetView('sv')}
            className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 text-[10.5px] font-bold text-emerald-300 ring-1 ring-emerald-400/40 hover:bg-emerald-400 hover:text-slate-950"
          >
            <Globe className="h-3 w-3" />
            <span>360° Street View</span>
          </button>
        </div>
      </div>

      {/* Full-Bleed MapLibre 2D Canvas */}
      <div
        className={`relative w-full ${heightClass ?? 'min-h-[260px] flex-1'} bg-[#E2E8F0] ${
          dropPinMode ? 'cursor-crosshair' : ''
        }`}
      >
        <div
          ref={containerRef}
          style={{
            filter:
              opticalMode === 'ops'
                ? 'contrast(1.16) saturate(0.72) brightness(0.84) hue-rotate(175deg)'
                : opticalMode === 'nvg'
                ? 'contrast(1.36) brightness(1.06) sepia(0.9) hue-rotate(84deg) saturate(1.9)'
                : opticalMode === 'flir'
                ? 'contrast(1.45) saturate(2.3) hue-rotate(196deg) brightness(0.95)'
                : 'none',
            transition: 'filter 220ms ease',
          }}
          className="absolute inset-0 h-full w-full"
          aria-label={title}
        />

        {/* Live Glowing Green Line Telemetry Pill (Home -> Tracked Vehicle) */}
        {greenConnector && connectorDistLabel && (
          <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-[#081512]/92 px-3 py-1.5 text-[11px] font-bold text-emerald-200 shadow-xl backdrop-blur-md">
            <span className="h-2 w-2 animate-ping rounded-full bg-emerald-400" />
            <Navigation className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span className="truncate">
              {greenConnector.fromLabel} → <strong className="text-white">{greenConnector.toLabel}</strong> ·{' '}
              <span className="hud-mono text-emerald-300">{connectorDistLabel}</span>
            </span>
          </div>
        )}

        {pickedPoint && !dropPinMode && (
          <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-400/40 bg-[#0E131B]/95 px-3 py-2 text-[11px] shadow-2xl backdrop-blur-md">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span className="max-w-[210px] truncate font-bold text-white">
              {pickedPoint.label}
            </span>
            <button
              type="button"
              onClick={() => onOpenStreetView(pickedPoint.coord, pickedPoint.label, 'sv')}
              className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[10px] font-bold text-slate-950 hover:bg-emerald-400"
            >
              360° Street View
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
