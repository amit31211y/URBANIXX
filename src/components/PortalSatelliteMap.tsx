'use client';

import React, { useEffect, useRef, useState } from 'react';
import maplibregl, {
  type GeoJSONSource,
  type Map as MapLibreMap,
  type StyleSpecification,
} from 'maplibre-gl';
import { Globe, Map as MapIcon, MapPin, Navigation, Satellite } from 'lucide-react';
import {
  buildDavangereAtlasGeoJson,
  DAVANGERE_AREAS_ATLAS,
} from '@/data/davangereAtlas';
import {
  BUS_ROUTES,
  DAVANGERE_CENTER,
  ILLUSTRATIVE_LANDMARKS,
} from '@/data/davangereGeo';
import { haversineMeters } from '@/domain/busProvider';
import type { LngLat } from '@/domain/types';

export interface PortalMapMarker {
  id: string;
  label: string;
  subtitle?: string;
  coordinate: LngLat;
  color: string;
  badge?: string;
  iconType?: 'rail' | 'health' | 'nature' | 'heritage' | 'civic' | 'edu' | 'default';
  active?: boolean;
  /** When true, marker interpolates smoothly at 60fps between coordinate updates */
  moving?: boolean;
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
        { id: 'sat', type: 'raster', source: 'esri-sat' },
        { id: 'roads', type: 'raster', source: 'esri-roads', paint: { 'raster-opacity': 0.92 } },
        { id: 'places', type: 'raster', source: 'esri-places', paint: { 'raster-opacity': 0.92 } },
      ],
    };
  }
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
      { id: 'bg', type: 'background', paint: { 'background-color': '#EAF0F4' } },
      { id: 'esri-street-tiles', type: 'raster', source: 'esri-street' },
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
  default:
    '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
};

interface TrackedMarkerEntry {
  marker: maplibregl.Marker;
  el: HTMLButtonElement;
  labelSpan: HTMLSpanElement;
  currentCoord: LngLat;
  targetCoord: LngLat;
  item: PortalMapMarker;
}

/**
 * Interactive 60 FPS 2D Street + Satellite + Every-Lane Davangere Map with:
 * - Reusable smooth-lerped markers for moving Buses, 108 Ambulances, and Garbage Tippers
 * - Glowing emerald-green live connector line from user's Home Pin -> tracked vehicle
 * - Click-to-drop-pin support & 360° Street View integration
 */
export function PortalSatelliteMap({
  title,
  markers,
  routeLines = [],
  greenConnector = null,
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
  const onPickCoordinateRef = useRef(onPickCoordinate);
  onPickCoordinateRef.current = onPickCoordinate;
  const dropPinModeRef = useRef(dropPinMode);
  dropPinModeRef.current = dropPinMode;
  const routeLinesRef = useRef(routeLines);
  routeLinesRef.current = routeLines;
  const greenConnectorRef = useRef(greenConnector);
  greenConnectorRef.current = greenConnector;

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
          paint: { 'fill-color': '#38BDF8', 'fill-opacity': 0.45 },
        });
        map.addLayer({
          id: 'dvg-base-campuses',
          type: 'fill',
          source: 'dvg-base-landmarks',
          filter: ['!=', ['get', 'category'], 'water'],
          paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.24 },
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
          paint: { 'line-color': '#94A3B8', 'line-width': 4.5, 'line-opacity': 0.5 },
        });
        map.addLayer({
          id: 'dvg-base-roads-line',
          type: 'line',
          source: 'dvg-base-roads',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#FFFFFF', 'line-width': 2.5, 'line-opacity': 0.8 },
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
            'circle-radius': 3.5,
            'circle-color': '#0F766E',
            'circle-stroke-color': '#FFFFFF',
            'circle-stroke-width': 1.2,
            'circle-opacity': 0.85,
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
      if (!map.getSource('urbanix-home-connector')) {
        const gc = greenConnectorRef.current;
        map.addSource('urbanix-home-connector', {
          type: 'geojson',
          data: buildHomeConnectorGeoJson(gc?.from ?? null, gc?.to ?? null),
        });
        // Glowing emerald halo under the Home -> Vehicle connector
        map.addLayer({
          id: 'urbanix-home-connector-glow',
          type: 'line',
          source: 'urbanix-home-connector',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#10B981',
            'line-width': 10,
            'line-opacity': 0.32,
          },
        });
        // Crisp bright green live line from Home -> Tracked Vehicle
        map.addLayer({
          id: 'urbanix-home-connector-line',
          type: 'line',
          source: 'urbanix-home-connector',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#22C55E',
            'line-width': 4.2,
            'line-dasharray': [2.2, 1.4],
            'line-opacity': 1.0,
          },
        });
      }
    } catch {
      // ignore if style is transitioning
    }
  };

  useEffect(() => {
    if (!containerRef.current) return;
    const registryAtMount = markerRegistryRef.current;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildPortalMapStyle('osm_lanes'),
      center: DAVANGERE_CENTER,
      zoom: 13.5,
      pitch: 0,
      bearing: 0,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'bottom-right');
    map.on('style.load', () => attachCustomLayers(map));
    map.on('load', () => {
      attachCustomLayers(map);
      map.resize();
    });
    map.on('click', (ev) => {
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

    // 60 FPS smooth marker interpolation + live green Home->Vehicle line tracking
    let rafId = 0;
    let lastTs = performance.now();
    const tickMotion = (now: number) => {
      rafId = requestAnimationFrame(tickMotion);
      const dt = Math.min(0.1, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const alpha = Math.min(1, dt * 4.2);

      let trackedTo: LngLat | null = null;
      const gc = greenConnectorRef.current;

      for (const entry of markerRegistryRef.current.values()) {
        const dx = entry.targetCoord[0] - entry.currentCoord[0];
        const dy = entry.targetCoord[1] - entry.currentCoord[1];
        if (Math.abs(dx) > 1e-7 || Math.abs(dy) > 1e-7) {
          // Snap if vehicle wrapped across route end (> 0.012 deg jump), else smoothly glide
          if (Math.hypot(dx, dy) > 0.012) {
            entry.currentCoord = [...entry.targetCoord];
          } else {
            entry.currentCoord = [
              entry.currentCoord[0] + dx * alpha,
              entry.currentCoord[1] + dy * alpha,
            ];
          }
          entry.marker.setLngLat(entry.currentCoord);
        }
        if (gc?.targetMarkerId && entry.item.id === gc.targetMarkerId) {
          trackedTo = entry.currentCoord;
        }
      }

      if (gc && map.isStyleLoaded()) {
        const src = map.getSource('urbanix-home-connector') as GeoJSONSource | undefined;
        if (src) {
          src.setData(buildHomeConnectorGeoJson(gc.from, trackedTo ?? gc.to));
        }
      }
    };
    rafId = requestAnimationFrame(tickMotion);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      ro = new ResizeObserver(() => map.resize());
      ro.observe(containerRef.current);
    }
    const resizeTick1 = setTimeout(() => map.resize(), 120);
    const resizeTick2 = setTimeout(() => map.resize(), 420);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(resizeTick1);
      clearTimeout(resizeTick2);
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

  // Diff & update reusable DOM markers (zero teardown flicker, silky 60fps vehicle motion!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const registry = markerRegistryRef.current;
    const incomingIds = new Set(markers.map((m) => m.id));

    for (const [id, entry] of registry.entries()) {
      if (!incomingIds.has(id)) {
        entry.marker.remove();
        registry.delete(id);
      }
    }

    for (const item of markers) {
      const existing = registry.get(item.id);
      if (existing) {
        existing.item = item;
        existing.targetCoord = [...item.coordinate];
        if (!item.moving) {
          existing.currentCoord = [...item.coordinate];
          existing.marker.setLngLat(item.coordinate);
        }
        existing.el.title = item.subtitle ? `${item.label} — ${item.subtitle}` : item.label;
        existing.labelSpan.textContent = item.badge ? `${item.badge} · ${item.label}` : item.label;
        existing.el.style.background = item.active ? '#F6F4EF' : 'rgba(13,16,20,0.92)';
        existing.el.style.color = item.active ? '#111316' : '#F2F4F6';
        existing.el.style.border = item.active
          ? `2px solid ${item.color}`
          : '1px solid rgba(255,255,255,0.2)';
        continue;
      }

      const el = document.createElement('button');
      el.type = 'button';
      el.title = item.subtitle ? `${item.label} — ${item.subtitle}` : item.label;
      el.style.cssText = `display:inline-flex;align-items:center;gap:5px;padding:3px 9px 3px 4px;border-radius:9999px;background:${
        item.active ? '#F6F4EF' : 'rgba(13,16,20,0.92)'
      };color:${item.active ? '#111316' : '#F2F4F6'};border:${
        item.active ? `2px solid ${item.color}` : '1px solid rgba(255,255,255,0.2)'
      };font:600 10.5px -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,0.4);cursor:pointer;white-space:nowrap;`;
      const svg = ICON_SVG[item.iconType ?? 'default'] ?? ICON_SVG.default;
      const badgeWrap = `<span style="width:18px;height:18px;border-radius:9999px;background:${item.color};color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${svg}</span>`;
      const labelSpan = document.createElement('span');
      labelSpan.textContent = item.badge ? `${item.badge} · ${item.label}` : item.label;
      el.innerHTML = badgeWrap;
      el.appendChild(labelSpan);

      const entry: TrackedMarkerEntry = {
        marker: new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat(item.coordinate)
          .addTo(map),
        el,
        labelSpan,
        currentCoord: [...item.coordinate],
        targetCoord: [...item.coordinate],
        item,
      };

      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const latest = entry.item;
        if (dropPinModeRef.current && onPickCoordinateRef.current) {
          onPickCoordinateRef.current(latest.coordinate, latest.label);
          return;
        }
        setPickedPoint({ coord: latest.coordinate, label: latest.label });
        onSelectMarkerRef.current?.(latest);
      });

      registry.set(item.id, entry);
    }
  }, [markers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusCoord) return;
    map.flyTo({
      center: focusCoord.coord,
      zoom: focusCoord.zoom ?? 15.4,
      pitch: 0,
      duration: 850,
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
              {DAVANGERE_AREAS_ATLAS.length} Davangere Layouts · Live 60 FPS moving Bus, 108 &amp;
              Waste Fleet
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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
        <div ref={containerRef} className="absolute inset-0 h-full w-full" aria-label={title} />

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
}
