'use client';

import React, { useEffect, useRef, useState } from 'react';
import maplibregl, {
  type Map as MapLibreMap,
  type StyleSpecification,
} from 'maplibre-gl';
import { Globe, Map as MapIcon, MapPin, Satellite } from 'lucide-react';
import {
  buildDavangereAtlasGeoJson,
  DAVANGERE_AREAS_ATLAS,
} from '@/data/davangereAtlas';
import { DAVANGERE_CENTER } from '@/data/davangereGeo';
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
}

interface PortalSatelliteMapProps {
  title: string;
  markers: PortalMapMarker[];
  focusCoord?: { coord: LngLat; zoom?: number; seq: number } | null;
  heightClass?: string;
  onSelectMarker?: (marker: PortalMapMarker) => void;
  onOpenStreetView: (coord: LngLat, label: string, mode?: 'sv' | 'k' | 'm') => void;
}

function buildPortalMapStyle(mode: 'sat_lanes' | 'osm_lanes'): StyleSpecification {
  if (mode === 'sat_lanes') {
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
        { id: 'bg', type: 'background', paint: { 'background-color': '#0B1117' } },
        { id: 'sat', type: 'raster', source: 'esri-sat' },
        { id: 'roads', type: 'raster', source: 'esri-roads', paint: { 'raster-opacity': 0.92 } },
        { id: 'places', type: 'raster', source: 'esri-places', paint: { 'raster-opacity': 0.92 } },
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
 * Interactive Satellite + Every-Lane + 36-Area Davangere Atlas Map for dedicated portals
 * (/citypulse, /ambulance, etc.) with click-anywhere 360° Google Street View!
 */
export function PortalSatelliteMap({
  title,
  markers,
  focusCoord,
  heightClass = 'h-[400px]',
  onSelectMarker,
  onOpenStreetView,
}: PortalSatelliteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerInstancesRef = useRef<maplibregl.Marker[]>([]);
  const firstStyleEffectRef = useRef(true);
  const [mapMode, setMapMode] = useState<'sat_lanes' | 'osm_lanes'>('sat_lanes');
  const [pickedPoint, setPickedPoint] = useState<{ coord: LngLat; label: string } | null>(null);

  const onSelectMarkerRef = useRef(onSelectMarker);
  onSelectMarkerRef.current = onSelectMarker;

  const attachAtlasLayer = (map: MapLibreMap) => {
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
          'circle-radius': 4,
          'circle-color': '#34D399',
          'circle-stroke-color': '#08100D',
          'circle-stroke-width': 1.5,
          'circle-opacity': 0.85,
        },
      });
      map.addLayer({
        id: 'dvg-atlas-labels',
        type: 'symbol',
        source: 'dvg-atlas-areas',
        layout: {
          'text-field': ['get', 'shortLabel'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 9, 15, 11.5],
          'text-offset': [0, 1.1],
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': '#A7F3D0',
          'text-halo-color': '#08100D',
          'text-halo-width': 2,
        },
      });
    }
  };

  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildPortalMapStyle('sat_lanes'),
      center: DAVANGERE_CENTER,
      zoom: 13.4,
      pitch: 22,
      bearing: 0,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    map.on('style.load', () => attachAtlasLayer(map));
    map.on('load', () => map.resize());
    map.on('click', (ev) => {
      const clicked: LngLat = [ev.lngLat.lng, ev.lngLat.lat];
      // Find nearest Davangere layout name for instant context
      let nearest = DAVANGERE_AREAS_ATLAS[0]!;
      let bestDist = Infinity;
      for (const area of DAVANGERE_AREAS_ATLAS) {
        const d =
          Math.hypot(area.coordinate[0] - clicked[0], area.coordinate[1] - clicked[1]);
        if (d < bestDist) {
          bestDist = d;
          nearest = area;
        }
      }
      setPickedPoint({
        coord: clicked,
        label: `${nearest.name} (${nearest.wardLabel})`,
      });
    });
    map.on('error', () => {
      // ignore transient raster/glyph errors
    });
    mapRef.current = map;

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      ro = new ResizeObserver(() => map.resize());
      ro.observe(containerRef.current);
    }
    const resizeTick = setTimeout(() => map.resize(), 180);

    return () => {
      clearTimeout(resizeTick);
      ro?.disconnect();
      for (const mk of markerInstancesRef.current) mk.remove();
      markerInstancesRef.current = [];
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
    if (!map) return;
    for (const mk of markerInstancesRef.current) mk.remove();
    const next: maplibregl.Marker[] = [];

    const ICON_SVG: Record<string, string> = {
      rail: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="16" rx="2"/><path d="M4 11h16"/><path d="M12 3v8"/><path d="m8 19-2 3"/><path d="m18 22-2-3"/><circle cx="8.5" cy="15.5" r="1"/><circle cx="15.5" cy="15.5" r="1"/></svg>',
      health: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
      nature: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
      heritage: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
      edu: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
      civic: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M12 2 2 7h20Z"/></svg>',
      default: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
    };

    for (const item of markers) {
      const el = document.createElement('button');
      el.type = 'button';
      el.title = item.subtitle ? `${item.label} — ${item.subtitle}` : item.label;
      el.style.cssText = `display:inline-flex;align-items:center;gap:6px;padding:4px 10px 4px 5px;border-radius:9999px;background:${
        item.active ? '#F6F4EF' : 'rgba(13,16,20,0.9)'
      };color:${item.active ? '#111316' : '#F2F4F6'};border:${
        item.active ? `1.5px solid ${item.color}` : '1px solid rgba(255,255,255,0.18)'
      };font:600 11px -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,0.5);cursor:pointer;white-space:nowrap;backdrop-filter:blur(10px);transition:transform 160ms ease;transform:${
        item.active ? 'scale(1.06)' : 'scale(1)'
      };`;
      const svg = ICON_SVG[item.iconType ?? 'default'] ?? ICON_SVG.default;
      const badgeWrap = `<span style="width:20px;height:20px;border-radius:9999px;background:${item.color};color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${svg}</span>`;
      const labelSpan = document.createElement('span');
      labelSpan.textContent = item.badge ? `${item.badge} ${item.label}` : item.label;
      el.innerHTML = badgeWrap;
      el.appendChild(labelSpan);
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setPickedPoint({ coord: item.coordinate, label: item.label });
        onSelectMarkerRef.current?.(item);
      });
      const mk = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat(item.coordinate)
        .addTo(map);
      next.push(mk);
    }
    markerInstancesRef.current = next;
  }, [markers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusCoord) return;
    map.flyTo({
      center: focusCoord.coord,
      zoom: focusCoord.zoom ?? 15.8,
      pitch: 28,
      duration: 950,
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

  return (
    <div className="overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#0D1014]">
      {/* Crisp Studio Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#11151B] px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Satellite className="h-4 w-4 shrink-0 text-[#22C58B]" />
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold tracking-[-0.01em] text-[#F2F4F6]">
              {title}
            </div>
            <div className="text-[10.5px] text-[#8B949E]">
              All {DAVANGERE_AREAS_ATLAS.length} Davangere Layouts &amp; Lanes · Tap any point for 360° Street View
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex rounded-full bg-black/50 p-0.5 ring-1 ring-white/[0.08]">
            <button
              type="button"
              onClick={() => setMapMode('sat_lanes')}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10.5px] font-semibold ${
                mapMode === 'sat_lanes'
                  ? 'bg-[#F6F4EF] text-[#111316]'
                  : 'text-[#9DA4AE] hover:text-white'
              }`}
            >
              <Satellite className="h-3 w-3" />
              <span>Satellite + Lanes</span>
            </button>
            <button
              type="button"
              onClick={() => setMapMode('osm_lanes')}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10.5px] font-semibold ${
                mapMode === 'osm_lanes'
                  ? 'bg-[#F6F4EF] text-[#111316]'
                  : 'text-[#9DA4AE] hover:text-white'
              }`}
            >
              <MapIcon className="h-3 w-3" />
              <span>Every Lane Map</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleOpenCenterStreetView('sv')}
            className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 text-[10.5px] font-extrabold text-emerald-300 ring-1 ring-emerald-400/40 hover:bg-[#34D399] hover:text-[#08100D]"
          >
            <Globe className="h-3 w-3" />
            <span>360° Street View</span>
          </button>
        </div>
      </div>

      {/* Map Canvas */}
      <div className={`relative w-full ${heightClass} min-h-[340px] bg-[#090E14]`}>
        <div ref={containerRef} className="absolute inset-0 h-full w-full" aria-label={title} />

        {/* Click-Anywhere 360° Street View Action Pill */}
        {pickedPoint && (
          <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-400/40 bg-[#0E1111]/95 px-3 py-2 text-[11px] shadow-2xl backdrop-blur-md">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
            <span className="max-w-[230px] truncate font-bold text-white">
              {pickedPoint.label}
            </span>
            <button
              type="button"
              onClick={() => onOpenStreetView(pickedPoint.coord, pickedPoint.label, 'sv')}
              className="rounded-lg bg-[#34D399] px-2.5 py-1 text-[10px] font-extrabold text-[#08100D] hover:bg-emerald-300"
            >
              360° Street View
            </button>
            <button
              type="button"
              onClick={() => onOpenStreetView(pickedPoint.coord, pickedPoint.label, 'k')}
              className="rounded-lg bg-cyan-400/20 px-2 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-400/35"
            >
              Google Sat
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
