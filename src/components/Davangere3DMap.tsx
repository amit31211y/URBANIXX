'use client';

import React, { useEffect, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource, type Map as MapLibreMap, type StyleSpecification } from 'maplibre-gl';
import {
  Box,
  Compass,
  Eye,
  Layers,
  List,
  Map as MapIcon,
  RotateCcw,
} from 'lucide-react';
import {
  BUS_ROUTES,
  BUS_STOP_PASSPORTS,
  DAVANGERE_INITIAL_CAMERA,
  EMERGENCY_CONTACTS,
  ILLUSTRATIVE_LANDMARKS,
  ROAD_SEGMENTS,
} from '@/data/davangereGeo';
import type {
  BusStopPassport,
  BusVehicleState,
  CivicReport,
  LngLat,
  RoadSegment,
} from '@/domain/types';
import type { RouteResult } from '@/domain/routing';
import { useLocale } from '@/i18n/LocaleContext';

export interface MapLayerVisibility {
  buildings: boolean;
  buses: boolean;
  routes: boolean;
  stops: boolean;
  walkability: boolean;
  issues: boolean;
  hospitals: boolean;
}

interface Davangere3DMapProps {
  vehicles: BusVehicleState[];
  reports: CivicReport[];
  selectedBusId: string | null;
  followBusId: string | null;
  selectedStopId: string | null;
  selectedReportId: string | null;
  activeRouteResult?: RouteResult | null;
  focusCoordinate?: LngLat | null;
  compact?: boolean;
  initialLayers?: Partial<MapLayerVisibility>;
  onSelectBus?: (busId: string) => void;
  onSelectStop?: (stop: BusStopPassport) => void;
  onSelectSegment?: (segment: RoadSegment) => void;
  onSelectReport?: (report: CivicReport) => void;
}

const DEFAULT_STYLE_URL =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty';

const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': '#ECEFE9' },
    },
  ],
};

function buildLandmarksGeoJson() {
  return {
    type: 'FeatureCollection' as const,
    features: ILLUSTRATIVE_LANDMARKS.map((lm) => ({
      type: 'Feature' as const,
      properties: {
        id: lm.id,
        name: lm.name,
        category: lm.category,
        height: lm.heightMeters,
        color: lm.color,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [lm.polygon],
      },
    })),
  };
}

function buildRoutesGeoJson() {
  return {
    type: 'FeatureCollection' as const,
    features: BUS_ROUTES.map((route) => ({
      type: 'Feature' as const,
      properties: {
        id: route.id,
        routeNumber: route.routeNumber,
        name: route.name,
        color: route.color,
      },
      geometry: {
        type: 'LineString' as const,
        coordinates: route.coordinates,
      },
    })),
  };
}

function buildWalkabilityGeoJson() {
  return {
    type: 'FeatureCollection' as const,
    features: ROAD_SEGMENTS.map((seg) => {
      let category = 'surveyed_clear';
      if (!seg.surveyed) {
        category = 'unknown';
      } else if (seg.hasFootpath === false || seg.hasSafeCrossing === false || seg.hasObstruction === true) {
        category = 'barrier';
      }
      return {
        type: 'Feature' as const,
        properties: {
          id: seg.id,
          name: seg.name,
          category,
        },
        geometry: {
          type: 'LineString' as const,
          coordinates: seg.coordinates,
        },
      };
    }),
  };
}

function buildStopsGeoJson() {
  return {
    type: 'FeatureCollection' as const,
    features: BUS_STOP_PASSPORTS.map((stop) => ({
      type: 'Feature' as const,
      properties: {
        id: stop.id,
        name: stop.name,
        corridor: stop.corridor,
      },
      geometry: {
        type: 'Point' as const,
        coordinates: stop.coordinate,
      },
    })),
  };
}

function buildHospitalsGeoJson() {
  return {
    type: 'FeatureCollection' as const,
    features: EMERGENCY_CONTACTS.filter((c) => c.type === 'hospital').map((h) => ({
      type: 'Feature' as const,
      properties: {
        id: h.id,
        name: h.name,
      },
      geometry: {
        type: 'Point' as const,
        coordinates: h.coordinate,
      },
    })),
  };
}

function buildReportsGeoJson(reports: CivicReport[]) {
  return {
    type: 'FeatureCollection' as const,
    features: reports.map((r) => ({
      type: 'Feature' as const,
      properties: {
        id: r.id,
        title: r.title,
        status: r.status,
      },
      geometry: {
        type: 'Point' as const,
        coordinates: r.coordinate,
      },
    })),
  };
}

function buildActiveRouteGeoJson(routeResult?: RouteResult | null) {
  if (!routeResult || !routeResult.available || routeResult.segments.length === 0) {
    return { type: 'FeatureCollection' as const, features: [] };
  }
  return {
    type: 'FeatureCollection' as const,
    features: routeResult.segments.map((seg) => ({
      type: 'Feature' as const,
      properties: {
        id: seg.id,
        surveyed: seg.surveyed ? 'yes' : 'no',
      },
      geometry: {
        type: 'LineString' as const,
        coordinates: seg.coordinates,
      },
    })),
  };
}

export function Davangere3DMap({
  vehicles,
  reports,
  selectedBusId,
  followBusId,
  selectedStopId,
  selectedReportId,
  activeRouteResult,
  focusCoordinate,
  compact = false,
  initialLayers,
  onSelectBus,
  onSelectStop,
  onSelectSegment,
  onSelectReport,
}: Davangere3DMapProps) {
  const { t } = useLocale();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const busMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [is3D, setIs3D] = useState(true);
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [listMode, setListMode] = useState(false);

  const [layers, setLayers] = useState<MapLayerVisibility>({
    buildings: initialLayers?.buildings ?? true,
    buses: initialLayers?.buses ?? true,
    routes: initialLayers?.routes ?? true,
    stops: initialLayers?.stops ?? true,
    walkability: initialLayers?.walkability ?? true,
    issues: initialLayers?.issues ?? true,
    hospitals: initialLayers?.hospitals ?? true,
  });

  // Latest callbacks in refs so MapLibre event listeners never go stale
  const onSelectStopRef = useRef(onSelectStop);
  const onSelectSegmentRef = useRef(onSelectSegment);
  const onSelectReportRef = useRef(onSelectReport);
  const reportsRef = useRef(reports);
  const activeRouteRef = useRef(activeRouteResult);
  onSelectStopRef.current = onSelectStop;
  onSelectSegmentRef.current = onSelectSegment;
  onSelectReportRef.current = onSelectReport;
  reportsRef.current = reports;
  activeRouteRef.current = activeRouteResult;

  useEffect(() => {
    if (!containerRef.current || listMode) return;
    const markersMap = busMarkersRef.current;

    let map: MapLibreMap | null = null;
    let fallbackApplied = false;

    const attachCustomLayers = (instance: MapLibreMap) => {
      if (instance.getSource('dvg-landmarks')) return;

      // 1. Natural translucent landmark outlines (zero opaque neon green/red blocks)
      instance.addSource('dvg-landmarks', {
        type: 'geojson',
        data: buildLandmarksGeoJson(),
      });
      instance.addLayer({
        id: 'dvg-landmarks-3d',
        type: 'fill',
        source: 'dvg-landmarks',
        paint: {
          'fill-color': ['match', ['get', 'id'], 'lm-kundavada', '#0EA5E9', '#E2E8F0'],
          'fill-opacity': ['match', ['get', 'id'], 'lm-kundavada', 0.24, 0.1],
        },
      });

      // 2. Walkability surveyed & unknown segments
      instance.addSource('dvg-walkability', {
        type: 'geojson',
        data: buildWalkabilityGeoJson(),
      });
      instance.addLayer({
        id: 'dvg-walkability-clear',
        type: 'line',
        source: 'dvg-walkability',
        filter: ['==', ['get', 'category'], 'surveyed_clear'],
        paint: {
          'line-color': '#14705F',
          'line-width': 3.5,
          'line-opacity': 0.85,
        },
      });
      instance.addLayer({
        id: 'dvg-walkability-barrier',
        type: 'line',
        source: 'dvg-walkability',
        filter: ['==', ['get', 'category'], 'barrier'],
        paint: {
          'line-color': '#B42318',
          'line-width': 4,
          'line-opacity': 0.88,
        },
      });
      instance.addLayer({
        id: 'dvg-walkability-unknown',
        type: 'line',
        source: 'dvg-walkability',
        filter: ['==', ['get', 'category'], 'unknown'],
        paint: {
          'line-color': '#4A5B68',
          'line-width': 3.5,
          'line-dasharray': [2.5, 2.5],
          'line-opacity': 0.9,
        },
      });

      // 3. Bus routes (crisp road-aligned lines)
      instance.addSource('dvg-routes', {
        type: 'geojson',
        data: buildRoutesGeoJson(),
      });
      instance.addLayer({
        id: 'dvg-routes-casing',
        type: 'line',
        source: 'dvg-routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 5.5,
          'line-opacity': 0.85,
        },
      });
      instance.addLayer({
        id: 'dvg-routes-line',
        type: 'line',
        source: 'dvg-routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 3,
          'line-opacity': 0.95,
        },
      });

      // 4. Active Street-to-Seat Route highlight
      instance.addSource('dvg-active-route', {
        type: 'geojson',
        data: buildActiveRouteGeoJson(activeRouteRef.current),
      });
      instance.addLayer({
        id: 'dvg-active-route-surveyed',
        type: 'line',
        source: 'dvg-active-route',
        filter: ['==', ['get', 'surveyed'], 'yes'],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#172B3A',
          'line-width': 6,
          'line-opacity': 0.95,
        },
      });
      instance.addLayer({
        id: 'dvg-active-route-unknown',
        type: 'line',
        source: 'dvg-active-route',
        filter: ['==', ['get', 'surveyed'], 'no'],
        paint: {
          'line-color': '#E9A23B',
          'line-width': 6,
          'line-dasharray': [2, 2],
        },
      });

      // 5. Bus stops
      instance.addSource('dvg-stops', {
        type: 'geojson',
        data: buildStopsGeoJson(),
      });
      instance.addLayer({
        id: 'dvg-stops-circle',
        type: 'circle',
        source: 'dvg-stops',
        paint: {
          'circle-radius': 7,
          'circle-color': '#FFFFFF',
          'circle-stroke-color': '#14705F',
          'circle-stroke-width': 3,
        },
      });

      // 6. Hospitals
      instance.addSource('dvg-hospitals', {
        type: 'geojson',
        data: buildHospitalsGeoJson(),
      });
      instance.addLayer({
        id: 'dvg-hospitals-circle',
        type: 'circle',
        source: 'dvg-hospitals',
        paint: {
          'circle-radius': 8.5,
          'circle-color': '#B42318',
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2.5,
        },
      });

      // 7. Civic Issues
      instance.addSource('dvg-issues', {
        type: 'geojson',
        data: buildReportsGeoJson(reportsRef.current),
      });
      instance.addLayer({
        id: 'dvg-issues-circle',
        type: 'circle',
        source: 'dvg-issues',
        paint: {
          'circle-radius': 8,
          'circle-color': [
            'match',
            ['get', 'status'],
            'resolved',
            '#14705F',
            'in_progress',
            '#E9A23B',
            '#172B3A',
          ],
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2,
        },
      });

      // Click handlers
      instance.on('click', 'dvg-stops-circle', (e) => {
        const stopId = e.features?.[0]?.properties?.id as string | undefined;
        if (!stopId) return;
        const found = BUS_STOP_PASSPORTS.find((s) => s.id === stopId);
        if (found) onSelectStopRef.current?.(found);
      });

      for (const segLayer of [
        'dvg-walkability-clear',
        'dvg-walkability-barrier',
        'dvg-walkability-unknown',
      ]) {
        instance.on('click', segLayer, (e) => {
          const segId = e.features?.[0]?.properties?.id as string | undefined;
          if (!segId) return;
          const found = ROAD_SEGMENTS.find((s) => s.id === segId);
          if (found) onSelectSegmentRef.current?.(found);
        });
      }

      instance.on('click', 'dvg-issues-circle', (e) => {
        const repId = e.features?.[0]?.properties?.id as string | undefined;
        if (!repId) return;
        const found = reportsRef.current.find((r) => r.id === repId);
        if (found) onSelectReportRef.current?.(found);
      });

      for (const interactiveLayer of [
        'dvg-stops-circle',
        'dvg-issues-circle',
        'dvg-walkability-clear',
        'dvg-walkability-barrier',
        'dvg-walkability-unknown',
      ]) {
        instance.on('mouseenter', interactiveLayer, () => {
          instance.getCanvas().style.cursor = 'pointer';
        });
        instance.on('mouseleave', interactiveLayer, () => {
          instance.getCanvas().style.cursor = '';
        });
      }

      setMapReady(true);
    };

    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: DEFAULT_STYLE_URL,
        center: DAVANGERE_INITIAL_CAMERA.center,
        zoom: compact ? 13.7 : DAVANGERE_INITIAL_CAMERA.zoom,
        pitch: DAVANGERE_INITIAL_CAMERA.pitch,
        bearing: DAVANGERE_INITIAL_CAMERA.bearing,
        attributionControl: { compact: true },
      });

      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

      map.on('load', () => {
        if (map) attachCustomLayers(map);
      });

      map.on('error', () => {
        if (!fallbackApplied && map && !map.isStyleLoaded()) {
          fallbackApplied = true;
          map.setStyle(FALLBACK_STYLE);
          map.once('styledata', () => {
            if (map) attachCustomLayers(map);
          });
        }
      });

      mapRef.current = map;
    } catch {
      setMapError('WebGL 3D map is unavailable in this browser. Showing accessible list view.');
      setListMode(true);
    }

    return () => {
      for (const marker of markersMap.values()) {
        marker.remove();
      }
      markersMap.clear();
      map?.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [compact, listMode]);

  // Sync reports GeoJSON when reports change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('dvg-issues') as GeoJSONSource | undefined;
    src?.setData(buildReportsGeoJson(reports));
  }, [reports, mapReady]);

  // Sync active Street-to-Seat route highlight
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('dvg-active-route') as GeoJSONSource | undefined;
    src?.setData(buildActiveRouteGeoJson(activeRouteResult));
    if (activeRouteResult?.available && activeRouteResult.coordinates.length >= 2) {
      const bounds = new maplibregl.LngLatBounds();
      for (const pt of activeRouteResult.coordinates) {
        bounds.extend(pt);
      }
      map.fitBounds(bounds, { padding: 70, duration: 500, pitch: is3D ? 48 : 0 });
    }
  }, [activeRouteResult, mapReady, is3D]);

  // Sync layer visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const setVis = (id: string, visible: boolean) => {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
      }
    };

    setVis('dvg-landmarks-3d', layers.buildings);
    setVis('dvg-routes-casing', layers.routes);
    setVis('dvg-routes-line', layers.routes);
    setVis('dvg-stops-circle', layers.stops);
    setVis('dvg-walkability-clear', layers.walkability);
    setVis('dvg-walkability-barrier', layers.walkability);
    setVis('dvg-walkability-unknown', layers.walkability);
    setVis('dvg-issues-circle', layers.issues);
    setVis('dvg-hospitals-circle', layers.hospitals);
  }, [layers, mapReady]);

  // Sync moving bus HTML markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const existing = busMarkersRef.current;
    const activeIds = new Set(layers.buses ? vehicles.map((v) => v.vehicleId) : []);

    // Remove stale markers
    for (const [id, marker] of existing.entries()) {
      if (!activeIds.has(id)) {
        marker.remove();
        existing.delete(id);
      }
    }

    if (!layers.buses) return;

    for (const bus of vehicles) {
      const isSelected = bus.vehicleId === selectedBusId;
      let marker = existing.get(bus.vehicleId);

      if (!marker) {
        const el = document.createElement('button');
        el.type = 'button';
        el.setAttribute('aria-label', `Bus ${bus.busNumber} to ${bus.destination} (Demo simulated)`);
        el.className = 'dvg-bus-marker cursor-pointer border-0 bg-transparent p-0';
        el.onclick = (evt) => {
          evt.stopPropagation();
          onSelectBus?.(bus.vehicleId);
        };
        marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat(bus.coordinate)
          .addTo(map);
        existing.set(bus.vehicleId, marker);
      } else {
        marker.setLngLat(bus.coordinate);
      }

      const el = marker.getElement();
      el.innerHTML = `
        <div style="
          display:flex;align-items:center;gap:5px;
          padding:4px 8px;border-radius:999px;
          background:${isSelected ? '#172B3A' : '#14705F'};
          color:#FFFFFF;font-weight:700;font-size:11px;
          border:2px solid ${isSelected ? '#E9A23B' : '#FFFFFF'};
          box-shadow:0 4px 12px rgba(23,43,58,0.32);
          white-space:nowrap;
        ">
          <span style="display:inline-block;width:7px;height:7px;border-radius:999px;background:#E9A23B;"></span>
          <span>${bus.busNumber}</span>
        </div>
      `;
    }

    // Follow selected bus smoothly if enabled
    if (followBusId) {
      const target = vehicles.find((v) => v.vehicleId === followBusId);
      if (target) {
        map.easeTo({ center: target.coordinate, duration: 450, essential: true });
      }
    }
  }, [vehicles, layers.buses, selectedBusId, followBusId, mapReady, onSelectBus]);

  // Fly to focused coordinate when user clicks an item in a side panel
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !focusCoordinate) return;
    map.flyTo({
      center: focusCoordinate,
      zoom: 15.6,
      pitch: is3D ? 56 : 0,
      duration: 650,
    });
  }, [focusCoordinate, mapReady, is3D]);

  const toggle2D3D = () => {
    const next3D = !is3D;
    setIs3D(next3D);
    mapRef.current?.easeTo({
      pitch: next3D ? 54 : 0,
      bearing: next3D ? -18 : 0,
      duration: 500,
    });
  };

  const resetCamera = () => {
    setIs3D(true);
    mapRef.current?.flyTo({
      center: DAVANGERE_INITIAL_CAMERA.center,
      zoom: compact ? 13.7 : DAVANGERE_INITIAL_CAMERA.zoom,
      pitch: DAVANGERE_INITIAL_CAMERA.pitch,
      bearing: DAVANGERE_INITIAL_CAMERA.bearing,
      duration: 700,
    });
  };

  const toggleLayer = (key: keyof MapLayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-[#D5DBD6] bg-[#ECEFE9] ${
        compact ? 'h-[430px] lg:h-[500px]' : 'h-[560px] lg:h-[680px]'
      }`}
    >
      {/* Top-left floating camera & view controls */}
      <div className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={toggle2D3D}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D5DBD6] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#172B3A] shadow-sm hover:bg-[#E3F1EE]"
        >
          {is3D ? <MapIcon className="h-4 w-4 text-[#14705F]" /> : <Box className="h-4 w-4 text-[#14705F]" />}
          <span>{is3D ? t.map.mode2d : t.map.mode3d}</span>
        </button>

        <button
          type="button"
          onClick={resetCamera}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D5DBD6] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#172B3A] shadow-sm hover:bg-[#E3F1EE]"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[#14705F]" />
          <span>{t.map.resetView}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowLayerMenu((v) => !v)}
          aria-expanded={showLayerMenu}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D5DBD6] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#172B3A] shadow-sm hover:bg-[#E3F1EE]"
        >
          <Layers className="h-4 w-4 text-[#14705F]" />
          <span>{t.map.layersTitle}</span>
        </button>

        <button
          type="button"
          onClick={() => setListMode((v) => !v)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D5DBD6] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#172B3A] shadow-sm hover:bg-[#E3F1EE]"
        >
          {listMode ? <Compass className="h-4 w-4 text-[#14705F]" /> : <List className="h-4 w-4 text-[#14705F]" />}
          <span>{listMode ? t.map.toggleMapView : t.map.toggleListView}</span>
        </button>
      </div>

      {/* Layer toggle popover */}
      {showLayerMenu && !listMode && (
        <div className="absolute left-3 top-16 z-20 w-64 rounded-xl border border-[#D5DBD6] bg-white p-3.5 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#4A5B68]">
              {t.map.layersTitle}
            </span>
            <Eye className="h-3.5 w-3.5 text-[#14705F]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 text-xs">
            {(
              [
                ['buildings', t.map.layerBuildings],
                ['buses', t.map.layerBuses],
                ['routes', t.map.layerRoutes],
                ['stops', t.map.layerStops],
                ['walkability', t.map.layerWalkability],
                ['issues', t.map.layerIssues],
                ['hospitals', t.map.layerHospitals],
              ] as Array<[keyof MapLayerVisibility, string]>
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 hover:bg-[#F4F5F1]"
              >
                <span className="font-medium text-[#172B3A]">{label}</span>
                <input
                  type="checkbox"
                  checked={layers[key]}
                  onChange={() => toggleLayer(key)}
                  className="h-4 w-4 accent-[#14705F]"
                />
              </label>
            ))}
          </div>
          <p className="mt-2.5 border-t border-[#D5DBD6] pt-2 text-[11px] leading-snug text-[#4A5B68]">
            {t.map.buildingsDisclosure}
          </p>
        </div>
      )}

      {/* Compact legend bottom-left */}
      {!listMode && (
        <div className="absolute bottom-3 left-3 z-20 hidden max-w-md flex-wrap items-center gap-3 rounded-xl border border-[#D5DBD6] bg-white/95 px-3 py-2 text-[11px] font-medium text-[#172B3A] shadow-sm sm:flex">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1 w-4 rounded bg-[#14705F]" /> Surveyed Walkable
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1 w-4 rounded bg-[#B42318]" /> Surveyed Barrier
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-[#4A5B68]" /> Unknown
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#B42318]" /> Hospital
          </span>
        </div>
      )}

      {/* Map canvas or accessible List Fallback */}
      {listMode ? (
        <div className="h-full overflow-y-auto bg-white p-5 pt-16">
          <h3 className="text-base font-bold text-[#172B3A]">{t.map.listFallbackTitle}</h3>
          {mapError && <p className="mt-1 text-xs text-[#B42318]">{mapError}</p>}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#4A5B68]">
                {t.map.layerStops} ({BUS_STOP_PASSPORTS.length})
              </h4>
              <ul className="mt-2 space-y-2">
                {BUS_STOP_PASSPORTS.map((stop) => (
                  <li key={stop.id}>
                    <button
                      type="button"
                      onClick={() => onSelectStop?.(stop)}
                      className={`w-full rounded-xl border p-3 text-left text-sm transition-colors ${
                        selectedStopId === stop.id
                          ? 'border-[#14705F] bg-[#E3F1EE]'
                          : 'border-[#D5DBD6] bg-[#F4F5F1] hover:bg-white'
                      }`}
                    >
                      <div className="font-semibold text-[#172B3A]">{stop.name}</div>
                      <div className="text-xs text-[#4A5B68]">{stop.corridor}</div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#4A5B68]">
                {t.map.layerIssues} ({reports.length})
              </h4>
              <ul className="mt-2 space-y-2">
                {reports.map((rep) => (
                  <li key={rep.id}>
                    <button
                      type="button"
                      onClick={() => onSelectReport?.(rep)}
                      className={`w-full rounded-xl border p-3 text-left text-sm transition-colors ${
                        selectedReportId === rep.id
                          ? 'border-[#14705F] bg-[#E3F1EE]'
                          : 'border-[#D5DBD6] bg-[#F4F5F1] hover:bg-white'
                      }`}
                    >
                      <div className="font-semibold text-[#172B3A]">{rep.title}</div>
                      <div className="text-xs text-[#4A5B68]">{rep.locationLabel}</div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <div ref={containerRef} className="h-full w-full" aria-label="Interactive 3D map of Davangere" />
      )}
    </div>
  );
}
