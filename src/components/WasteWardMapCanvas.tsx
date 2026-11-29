'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, {
  type GeoJSONSource,
  type Map as MapLibreMap,
  type StyleSpecification,
} from 'maplibre-gl';
import { Box, Globe, Map as MapIcon, MapPin, Satellite } from 'lucide-react';
import {
  buildDavangereAtlasGeoJson,
  DAVANGERE_AREAS_ATLAS,
} from '@/data/davangereAtlas';
import { DAVANGERE_CENTER, ILLUSTRATIVE_LANDMARKS } from '@/data/davangereGeo';
import { REAL_DAVANGERE_BUILDINGS } from '@/data/davangereRealCity.generated';
import { buildOrientedBox, type ExtrudedPartFeature } from '@/domain/vehicle3DGeometry';
import type { GarbageVulnerablePoint, LngLat } from '@/domain/types';
import type { WasteVehicleState, WasteWardStreet } from '@/domain/wasteTypes';

export type WasteMapVisualMode = '3d' | 'satellite' | 'osm';

interface WasteWardMapCanvasProps {
  wasteVehicles: WasteVehicleState[];
  selectedStreet: WasteWardStreet;
  savedHomeStreet: WasteWardStreet | null;
  targetLocation: { coord: LngLat; label: string; kind: 'gps' | 'home' | 'desired' };
  matchedVehicle: WasteVehicleState | null;
  pickupPointOnRoute: LngLat | null;
  gvpHotspots: GarbageVulnerablePoint[];
  focusCoord: { coord: LngLat; zoom?: number; seq: number } | null;
  dropPinMode: boolean;
  onToggleDropPinMode: () => void;
  onDropTargetPin: (coord: LngLat, nearestAreaLabel: string) => void;
  onSelectVehicle: (vehicleId: string) => void;
  onOpenStreetView: (coord: LngLat, label: string, mode?: 'sv' | 'k' | 'm') => void;
}

function buildWasteMapStyle(mode: WasteMapVisualMode): StyleSpecification {
  if (mode === '3d' || mode === 'satellite') {
    return {
      version: 8,
      glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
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
        'esri-labels': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 19,
        },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#091014' } },
        { id: 'sat', type: 'raster', source: 'esri-sat' },
        { id: 'roads', type: 'raster', source: 'esri-roads', paint: { 'raster-opacity': 0.94 } },
        { id: 'labels', type: 'raster', source: 'esri-labels', paint: { 'raster-opacity': 0.92 } },
      ],
    };
  }
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© OpenStreetMap contributors',
      },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#CBD5E1' } },
      { id: 'osm-tiles', type: 'raster', source: 'osm' },
    ],
  };
}

/**
 * Builds 3D volumetric municipal garbage auto-tipper & compactor extrusions
 * (White driver cab + Emerald Wet-Waste compartment + Sky-Blue Dry-Waste hopper + Yellow Beacon).
 */
function build3DWasteVehiclesGeoJson(
  vehicles: WasteVehicleState[],
  matchedVehicleId: string | null
): { type: 'FeatureCollection'; features: ExtrudedPartFeature[] } {
  const features: ExtrudedPartFeature[] = [];
  for (const v of vehicles) {
    const isTipper = v.role === 'door_to_door_tipper';
    const isMatched = v.vehicleId === matchedVehicleId;
    const len = isTipper ? 13 : 19;
    const wid = isTipper ? 4.4 : 5.4;

    // 1. Rear Wet-Waste Hopper (Green) or Orange Bulk Compactor Drum
    features.push({
      type: 'Feature',
      properties: {
        id: v.vehicleId,
        color: isTipper ? (isMatched ? '#34D399' : '#16A34A') : '#EA580C',
        base: 0.4,
        height: isTipper ? 4.6 : 6.0,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [buildOrientedBox(v.coordinate, v.headingDeg, len * 0.65, wid, -len * 0.18)],
      },
    });

    // 2. Partitioned Dry-Waste Blue Bin Top Strip (on door-to-door tippers)
    if (isTipper) {
      features.push({
        type: 'Feature',
        properties: {
          id: `${v.vehicleId}-dry`,
          color: '#38BDF8',
          base: 4.6,
          height: 5.5,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [buildOrientedBox(v.coordinate, v.headingDeg, len * 0.45, wid * 0.85, -len * 0.22)],
        },
      });
    }

    // 3. White Front Driver Cabin
    features.push({
      type: 'Feature',
      properties: {
        id: `${v.vehicleId}-cab`,
        color: isMatched ? '#FEF08A' : '#F8FAFC',
        base: 0.4,
        height: isTipper ? 4.8 : 5.6,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [buildOrientedBox(v.coordinate, v.headingDeg, len * 0.34, wid * 0.92, len * 0.34)],
      },
    });

    // 4. Amber Roof Beacon Light
    features.push({
      type: 'Feature',
      properties: {
        id: `${v.vehicleId}-beacon`,
        color: '#FACC15',
        base: isTipper ? 4.8 : 5.6,
        height: isTipper ? 6.1 : 6.9,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [buildOrientedBox(v.coordinate, v.headingDeg, 1.8, 1.8, len * 0.34)],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

/**
 * Builds crisp 3D Davangere building footprints from real OpenStreetMap building data
 * + iconic Davangere landmark footprints for authentic 3D spatial context!
 */
function build3DDavangereBuildingsGeoJson() {
  const features: ExtrudedPartFeature[] = [];
  // Sample 520 prominent real OSM footprints for silky-smooth 60 FPS GPU extrusion
  const step = Math.max(1, Math.floor(REAL_DAVANGERE_BUILDINGS.length / 520));
  for (let i = 0; i < REAL_DAVANGERE_BUILDINGS.length; i += step) {
    const b = REAL_DAVANGERE_BUILDINGS[i];
    if (!b) continue;
    const [lng, lat, w, d, h, rotRad] = b;
    const headingDeg = (rotRad * 180) / Math.PI;
    features.push({
      type: 'Feature',
      properties: {
        id: `bldg-${i}`,
        color: h >= 14 ? '#334155' : '#1E293B',
        base: 0,
        height: Math.max(6, Math.min(26, h)),
      },
      geometry: {
        type: 'Polygon',
        coordinates: [buildOrientedBox([lng, lat], headingDeg, Math.min(w, 42), Math.min(d, 42))],
      },
    });
  }
  for (const lm of ILLUSTRATIVE_LANDMARKS) {
    // Natural architectural glass/stone tones — zero bright neon green/red Lego blocks!
    const naturalColor =
      lm.category === 'water'
        ? '#0E4C6E'
        : lm.category === 'transit'
        ? '#2B3642'
        : '#33404E';
    features.push({
      type: 'Feature',
      properties: {
        id: lm.id,
        color: naturalColor,
        base: 0,
        height: lm.category === 'water' ? 1 : Math.min(20, lm.heightMeters * 0.65),
      },
      geometry: {
        type: 'Polygon',
        coordinates: [lm.polygon],
      },
    });
  }
  return { type: 'FeatureCollection' as const, features };
}

/**
 * Dedicated Davangere Morning-Shift (6:30–11:00 AM) Municipal Waste Map.
 * Supports 4 Seamless Modes: 3D City Extrusions · HD Satellite + Lanes · Every Lane Street Map · 360° Street View.
 * Strictly zero buses or ambulances — 100% pure SWM Auto-Tippers, AI Arrival Vector & Doorstep Pin Drop!
 */
export function WasteWardMapCanvas(props: WasteWardMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const styleLoadedRef = useRef(false);
  const vehicleMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const gvpMarkersRef = useRef<maplibregl.Marker[]>([]);
  const targetMarkerRef = useRef<maplibregl.Marker | null>(null);
  const firstStyleEffectRef = useRef(true);
  const [mapMode, setMapMode] = useState<WasteMapVisualMode>('3d');
  const [clickedSpot, setClickedSpot] = useState<{ coord: LngLat; label: string } | null>(null);

  const buildings3dGeoJson = useMemo(() => build3DDavangereBuildingsGeoJson(), []);

  const propsRef = useRef(props);
  propsRef.current = props;
  const mapModeRef = useRef(mapMode);
  mapModeRef.current = mapMode;

  const syncDynamicSources = (map: MapLibreMap) => {
    const p = propsRef.current;
    const matchedId = p.matchedVehicle?.vehicleId ?? p.selectedStreet.assignedVehicleId;

    const routeSrc = map.getSource('swm-routes') as GeoJSONSource | undefined;
    routeSrc?.setData({
      type: 'FeatureCollection',
      features: p.wasteVehicles.map((v) => ({
        type: 'Feature',
        properties: {
          id: v.vehicleId,
          role: v.role,
          assigned: v.vehicleId === matchedId,
        },
        geometry: { type: 'LineString', coordinates: v.routeCoordinates },
      })),
    });

    const veh3dSrc = map.getSource('swm-vehicles-3d') as GeoJSONSource | undefined;
    veh3dSrc?.setData(build3DWasteVehiclesGeoJson(p.wasteVehicles, matchedId));

    const aiVecSrc = map.getSource('swm-ai-vector') as GeoJSONSource | undefined;
    if (p.matchedVehicle && p.pickupPointOnRoute) {
      aiVecSrc?.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [
                p.matchedVehicle.coordinate,
                p.pickupPointOnRoute,
                p.targetLocation.coord,
              ],
            },
          },
        ],
      });
    } else {
      aiVecSrc?.setData({ type: 'FeatureCollection', features: [] });
    }
  };

  const attachOverlayLayers = (map: MapLibreMap) => {
    // 1. 3D Extruded Real Davangere Buildings & Landmarks (visible in 3D mode!)
    if (!map.getSource('dvg-3d-buildings')) {
      map.addSource('dvg-3d-buildings', {
        type: 'geojson',
        data: buildings3dGeoJson,
      });
      map.addLayer({
        id: 'dvg-3d-buildings-ext',
        type: 'fill-extrusion',
        source: 'dvg-3d-buildings',
        layout: { visibility: mapModeRef.current === '3d' ? 'visible' : 'none' },
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-opacity': 0.68,
        },
      });
    }

    // 2. All 36 Davangere Area & Layout Labels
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
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 9, 15.5, 11.5],
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': '#A7F3D0',
          'text-halo-color': '#08100D',
          'text-halo-width': 2,
        },
      });
    }

    // 3. Assigned Morning-Shift SWM Route Polylines
    if (!map.getSource('swm-routes')) {
      map.addSource('swm-routes', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'swm-routes-casing',
        type: 'line',
        source: 'swm-routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#052E16',
          'line-width': 8,
          'line-opacity': 0.85,
        },
      });
      map.addLayer({
        id: 'swm-routes-line',
        type: 'line',
        source: 'swm-routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': [
            'case',
            ['==', ['get', 'role'], 'secondary_compactor'],
            '#F97316',
            ['==', ['get', 'assigned'], true],
            '#34D399',
            '#22C55E',
          ],
          'line-width': ['case', ['==', ['get', 'assigned'], true], 5.5, 3],
          'line-opacity': 0.95,
        },
      });
    }

    // 4. Live AI Arrival Vector (Dashed Beam from Approaching Tipper → Pickup Point → User's Doorstep!)
    if (!map.getSource('swm-ai-vector')) {
      map.addSource('swm-ai-vector', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'swm-ai-vector-line',
        type: 'line',
        source: 'swm-ai-vector',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#38BDF8',
          'line-width': 3.5,
          'line-dasharray': [2, 2],
          'line-opacity': 0.95,
        },
      });
    }

    // 5. True 3D Volumetric Garbage Auto-Tippers & Compactors
    if (!map.getSource('swm-vehicles-3d')) {
      map.addSource('swm-vehicles-3d', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'swm-vehicles-3d-ext',
        type: 'fill-extrusion',
        source: 'swm-vehicles-3d',
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-opacity': 0.98,
        },
      });
    }

    styleLoadedRef.current = true;
    syncDynamicSources(map);
  };

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const map = new maplibregl.Map({
      container,
      style: buildWasteMapStyle('3d'),
      center: propsRef.current.targetLocation.coord ?? DAVANGERE_CENTER,
      zoom: 15.2,
      pitch: 58,
      bearing: -22,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    map.on('style.load', () => attachOverlayLayers(map));
    map.on('load', () => {
      map.resize();
      if (!styleLoadedRef.current) attachOverlayLayers(map);
    });
    map.on('click', (ev) => {
      const c: LngLat = [ev.lngLat.lng, ev.lngLat.lat];
      let nearest = DAVANGERE_AREAS_ATLAS[0]!;
      let best = Infinity;
      for (const a of DAVANGERE_AREAS_ATLAS) {
        const d = Math.hypot(a.coordinate[0] - c[0], a.coordinate[1] - c[1]);
        if (d < best) {
          best = d;
          nearest = a;
        }
      }
      const label = `${nearest.name.split('(')[0]!.trim()} (${nearest.wardLabel})`;
      setClickedSpot({ coord: c, label });
      if (propsRef.current.dropPinMode) {
        propsRef.current.onDropTargetPin(c, label);
      }
    });
    map.on('error', () => {
      // ignore transient raster tile errors
    });
    mapRef.current = map;

    // Ensure MapLibre immediately fills viewport on any layout/resize change
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        map.resize();
      });
      ro.observe(container);
    }
    const resizeTick = setTimeout(() => map.resize(), 180);

    const vehMap = vehicleMarkersRef.current;
    return () => {
      clearTimeout(resizeTick);
      ro?.disconnect();
      for (const mk of vehMap.values()) mk.remove();
      vehMap.clear();
      for (const mk of gvpMarkersRef.current) mk.remove();
      gvpMarkersRef.current = [];
      targetMarkerRef.current?.remove();
      targetMarkerRef.current = null;
      styleLoadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch seamlessly between 3D View, Satellite + Lanes, and Every-Lane Street Map (skip initial mount!)
  useEffect(() => {
    if (firstStyleEffectRef.current) {
      firstStyleEffectRef.current = false;
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    styleLoadedRef.current = false;
    map.setStyle(buildWasteMapStyle(mapMode));
    if (mapMode === '3d') {
      map.easeTo({ pitch: 60, bearing: -22, duration: 750 });
    } else if (mapMode === 'satellite') {
      map.easeTo({ pitch: 20, bearing: 0, duration: 650 });
    } else {
      map.easeTo({ pitch: 0, bearing: 0, duration: 650 });
    }
  }, [mapMode]);

  // Sync Routes, 3D Volumetric Waste Vehicles, AI Vector Line & Interactive Markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (styleLoadedRef.current) {
      syncDynamicSources(map);
    }

    const activeIds = new Set<string>();
    for (const wv of props.wasteVehicles) {
      activeIds.add(wv.vehicleId);
      const existing = vehicleMarkersRef.current.get(wv.vehicleId);
      if (existing) {
        existing.setLngLat(wv.coordinate);
      } else {
        const el = document.createElement('button');
        el.type = 'button';
        const isTipper = wv.role === 'door_to_door_tipper';
        el.title = `${isTipper ? 'Door-to-Door Tipper' : 'Secondary Compactor'}: ${wv.regNumber}`;
        el.style.cssText = `display:flex;align-items:center;gap:4px;padding:4px 9px;border-radius:9999px;background:${
          isTipper ? '#16A34A' : '#EA580C'
        };color:#FFFFFF;border:2px solid #DCFCE7;font:800 11px system-ui,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,0.6);cursor:pointer;white-space:nowrap;`;
        el.textContent = `${isTipper ? '♻️' : '🚛'} ${wv.regNumber} · ${isTipper ? 'DOOR' : 'BULK'}`;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          propsRef.current.onSelectVehicle(wv.vehicleId);
        });
        const mk = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -14] })
          .setLngLat(wv.coordinate)
          .addTo(map);
        vehicleMarkersRef.current.set(wv.vehicleId, mk);
      }
    }
    for (const [id, mk] of vehicleMarkersRef.current.entries()) {
      if (!activeIds.has(id)) {
        mk.remove();
        vehicleMarkersRef.current.delete(id);
      }
    }
  }, [
    props.wasteVehicles,
    props.selectedStreet.assignedVehicleId,
    props.matchedVehicle,
    props.pickupPointOnRoute,
    props.targetLocation,
    mapMode,
  ]);

  // Sync Target Location Marker (My Live GPS / Saved Home / Desired Pin!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    targetMarkerRef.current?.remove();
    const { coord, label, kind } = props.targetLocation;
    const el = document.createElement('div');
    const bg = kind === 'gps' ? '#0EA5E9' : kind === 'home' ? '#10B981' : '#8B5CF6';
    const icon = kind === 'gps' ? '📍' : kind === 'home' ? '🏠' : '🎯';
    el.style.cssText = `display:flex;align-items:center;gap:4px;padding:5px 10px;border-radius:9999px;background:${bg};color:#FFFFFF;border:2px solid #FFFFFF;font:800 10.5px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,0.65);white-space:nowrap;`;
    el.textContent = `${icon} ${label.slice(0, 28)}`;
    targetMarkerRef.current = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat(coord)
      .addTo(map);
  }, [props.targetLocation]);

  // Sync GVP Stormwater Drain Hotspot Pins
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const mk of gvpMarkersRef.current) mk.remove();
    const next: maplibregl.Marker[] = [];
    for (const g of props.gvpHotspots) {
      const el = document.createElement('div');
      const cleared = g.status === 'cleared_verified';
      el.title = `${g.name} (${g.wardName}) — ${g.segregationGapNote}`;
      el.style.cssText = `display:flex;align-items:center;gap:3px;padding:3px 7px;border-radius:9999px;background:${
        cleared ? '#065F46' : g.drainageBlockRisk === 'high' ? '#DC2626' : '#D97706'
      };color:#FFFFFF;border:1.5px solid #FFFFFF;font:700 10px system-ui,sans-serif;box-shadow:0 3px 10px rgba(0,0,0,0.5);white-space:nowrap;`;
      el.textContent = cleared ? `✓ ${g.name.slice(0, 14)}` : `⚠ GVP · ${g.name.slice(0, 14)}`;
      const mk = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat(g.coordinate)
        .addTo(map);
      next.push(mk);
    }
    gvpMarkersRef.current = next;
  }, [props.gvpHotspots]);

  // Smooth Camera FlyTo
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !props.focusCoord) return;
    map.flyTo({
      center: props.focusCoord.coord,
      zoom: props.focusCoord.zoom ?? 15.8,
      pitch: mapModeRef.current === '3d' ? 60 : mapModeRef.current === 'satellite' ? 22 : 0,
      duration: 1050,
      essential: true,
    });
  }, [props.focusCoord]);

  return (
    <div className="relative h-full w-full min-h-[380px] bg-[#090F1A]">
      <div
        ref={containerRef}
        className={`absolute inset-0 h-full w-full ${props.dropPinMode ? 'cursor-crosshair' : ''}`}
        aria-label="Davangere 3D, Satellite, and Street Map for Municipal Waste Tracking"
      />

      {/* Top-Right 4-Mode Switcher: Studio Obsidian Capsule — 3D · Satellite · Street Map · Pin · 360° */}
      <div className="studio-pill absolute right-3 top-3 z-20 flex flex-wrap items-center gap-1.5 rounded-[14px] p-1.5 text-[11px] font-medium">
        <div className="flex items-center rounded-[10px] bg-black/45 p-0.5 ring-1 ring-white/[0.05]">
          {(
            [
              ['3d', '3D View', Box],
              ['satellite', 'Satellite', Satellite],
              ['osm', 'Street Map', MapIcon],
            ] as Array<[WasteMapVisualMode, string, React.ComponentType<{ className?: string }>]>
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMapMode(m)}
              className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 transition-colors ${
                mapMode === m
                  ? 'bg-[#F2F4F6] font-semibold text-[#090A0B]'
                  : 'text-[#8B949E] hover:text-[#F2F4F6]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={props.onToggleDropPinMode}
          className={`inline-flex items-center gap-1 rounded-[10px] px-2.5 py-1 transition-colors ${
            props.dropPinMode
              ? 'bg-[#22C58B] font-semibold text-[#06120D]'
              : 'border border-white/[0.08] bg-white/[0.04] text-[#E6E9EC] hover:bg-white/[0.1]'
          }`}
          title="Click anywhere on the map to set your Desired Place and calculate AI vehicle ETA"
        >
          <MapPin className="h-3.5 w-3.5" />
          <span>{props.dropPinMode ? 'Tap Map Now...' : 'Pin Desired Place'}</span>
        </button>

        <button
          type="button"
          onClick={() =>
            props.onOpenStreetView(
              props.targetLocation.coord,
              props.targetLocation.label,
              'sv'
            )
          }
          className="inline-flex items-center gap-1 rounded-[10px] border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 font-medium text-[#E6E9EC] hover:bg-white/[0.1]"
        >
          <Globe className="h-3.5 w-3.5 text-[#22C58B]" />
          <span>360° Street View</span>
        </button>
      </div>

      {/* Drop-Pin Active Banner */}
      {props.dropPinMode && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-20 -translate-x-1/2 rounded-xl border border-violet-400/60 bg-violet-950/90 px-4 py-2 text-xs font-extrabold text-violet-100 shadow-2xl">
          🎯 Tap ANY street, house, or cross on the Davangere map to compute AI Tipper ETA!
        </div>
      )}

      {/* Click-Anywhere Quick Action Bar (Set as Desired Place OR Open 360° Street View!) */}
      {clickedSpot && !props.dropPinMode && (
        <div className="absolute bottom-14 left-3 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-400/40 bg-[#0E1111]/95 px-3 py-2 text-[11px] shadow-2xl backdrop-blur-md">
          <span className="max-w-[210px] truncate font-bold text-white">{clickedSpot.label}</span>
          <button
            type="button"
            onClick={() => props.onDropTargetPin(clickedSpot.coord, clickedSpot.label)}
            className="rounded-lg bg-violet-500 px-2.5 py-1 text-[10px] font-extrabold text-white hover:bg-violet-400"
          >
            AI ETA Here
          </button>
          <button
            type="button"
            onClick={() => props.onOpenStreetView(clickedSpot.coord, clickedSpot.label, 'sv')}
            className="rounded-lg bg-[#34D399] px-2.5 py-1 text-[10px] font-extrabold text-[#08100D]"
          >
            360° Street View
          </button>
          <button
            type="button"
            onClick={() => props.onOpenStreetView(clickedSpot.coord, clickedSpot.label, 'k')}
            className="rounded-lg bg-cyan-400/20 px-2 py-1 text-[10px] font-bold text-cyan-200"
          >
            Google Sat
          </button>
        </div>
      )}

      {/* Bottom-Left Pure SWM Map Legend (Zero Buses / Zero Ambulances!) */}
      <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#0E1111]/90 px-3 py-2 text-[10px] font-bold text-slate-200 backdrop-blur-md">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#34D399]" /> 3D Door-to-Door Tipper
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> AI Arrival Path
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-orange-500" /> Bulk Compactor
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> GVP Hotspot
        </span>
      </div>
    </div>
  );
}
