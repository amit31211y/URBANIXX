'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useState } from 'react';
import { Expand, Layers, MapPin } from 'lucide-react';
import type { RoadSection } from '@/domain/roadtraceEngine';
import type { CivicReport, LngLat, Locale } from '@/domain/types';
import { useTheme } from '@/i18n/ThemeContext';
import { localizeDomainText } from '@/i18n/urbanixUiCopy';

export interface CityPulseIssueRadarMapProps {
  reports: CivicReport[];
  sections: RoadSection[];
  locale: Locale;
  onFocusMap: (coord: LngLat) => void;
  onOpenFull2DMap?: (coord?: LngLat) => void;
}

interface RadarDot {
  id: string;
  title: string;
  wardOrCorridor: string;
  coordinate: LngLat;
  resolved: boolean;
  kind: 'report' | 'road_defect';
}

// Exact Web Mercator (EPSG:3857) tile math for Davangere at Zoom 14
// Aspect ratio locked to 16:10 (xSpan / ySpan = 3.68 / 2.3 = 1.6) so map imagery
// and circular GPS issue pins render at true 1:1 proportions with zero stretching.
const RADAR_ZOOM = 14;
const CENTER_LNG = 75.9135;
const CENTER_LAT = 14.4605;
const VIEW_X_SPAN = 3.68;
const VIEW_Y_SPAN = 2.3;

function lngToTileX(lng: number, z: number): number {
  return ((lng + 180) / 360) * Math.pow(2, z);
}

function latToTileY(lat: number, z: number): number {
  const rad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z);
}

const CENTER_TILE_X = lngToTileX(CENTER_LNG, RADAR_ZOOM);
const CENTER_TILE_Y = latToTileY(CENTER_LAT, RADAR_ZOOM);
const MIN_TILE_X = CENTER_TILE_X - VIEW_X_SPAN / 2;
const MIN_TILE_Y = CENTER_TILE_Y - VIEW_Y_SPAN / 2;

const TILE_XS: number[] = [];
for (let tx = Math.floor(MIN_TILE_X); tx <= Math.floor(MIN_TILE_X + VIEW_X_SPAN); tx += 1) {
  TILE_XS.push(tx);
}
const TILE_YS: number[] = [];
for (let ty = Math.floor(MIN_TILE_Y); ty <= Math.floor(MIN_TILE_Y + VIEW_Y_SPAN); ty += 1) {
  TILE_YS.push(ty);
}

export function projectCoordToRadarPercent(coord: LngLat): { xPct: number; yPct: number } {
  const tx = lngToTileX(coord[0], RADAR_ZOOM);
  const ty = latToTileY(coord[1], RADAR_ZOOM);
  const xPct = ((tx - MIN_TILE_X) / VIEW_X_SPAN) * 100;
  const yPct = ((ty - MIN_TILE_Y) / VIEW_Y_SPAN) * 100;
  return {
    xPct: Math.round(Math.min(95, Math.max(5, xPct)) * 100) / 100,
    yPct: Math.round(Math.min(93, Math.max(7, yPct)) * 100) / 100,
  };
}

function buildEsriTileUrl(style: 'street' | 'satellite', z: number, x: number, y: number): string {
  const service = style === 'satellite' ? 'World_Imagery' : 'World_Street_Map';
  return `https://server.arcgisonline.com/ArcGIS/rest/services/${service}/MapServer/tile/${z}/${y}/${x}`;
}

/**
 * Realistic 2D Davangere Issue Radar Map built on true Web Mercator Esri World Street /
 * Satellite map tiles with perfectly circular pulsing red/emerald GPS issue pins.
 */
export const CityPulseIssueRadarMap = React.memo(function CityPulseIssueRadarMap({
  reports,
  sections,
  locale,
  onFocusMap,
  onOpenFull2DMap,
}: CityPulseIssueRadarMapProps) {
  const { isDark } = useTheme();
  const [selectedDotId, setSelectedDotId] = useState<string | null>(null);
  const [basemap, setBasemap] = useState<'street' | 'satellite'>('street');

  const dots = useMemo<RadarDot[]>(() => {
    const fromReports: RadarDot[] = reports.map((r) => ({
      id: r.id,
      title: r.title,
      wardOrCorridor: r.corridor,
      coordinate: r.coordinate,
      resolved: r.status === 'resolved',
      kind: 'report',
    }));

    const fromRecurringRoads: RadarDot[] = sections
      .filter(
        (s) =>
          s.recurringDefectsCount > 0 ||
          s.currentStatus === 'reported' ||
          s.currentStatus === 'inspection_pending'
      )
      .map((s) => ({
        id: s.id,
        title: `${s.name} (${s.recurringDefectsCount} recurring)`,
        wardOrCorridor: `Ward ${s.wardNumber} · ${s.wardName}`,
        coordinate: s.coordinate,
        resolved: false,
        kind: 'road_defect',
      }));

    return [...fromReports, ...fromRecurringRoads];
  }, [reports, sections]);

  const openDotsCount = useMemo(() => dots.filter((d) => !d.resolved).length, [dots]);
  const selectedDot = useMemo(
    () => dots.find((d) => d.id === selectedDotId) ?? dots[0] ?? null,
    [dots, selectedDotId]
  );

  const cardBg = isDark ? 'border-white/10 bg-[#12211F]' : 'border-[#DCD9CE] bg-white shadow-xs';
  const titleText = isDark ? 'text-white' : 'text-[#14201E]';
  const mutedText = isDark ? 'text-slate-400' : 'text-[#5B6B68]';

  const tileWidthPct = (1 / VIEW_X_SPAN) * 100;
  const tileHeightPct = (1 / VIEW_Y_SPAN) * 100;

  return (
    <div className={`rounded-2xl border p-3.5 space-y-2.5 ${cardBg}`}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-extrabold">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#E11D48]" />
            <span className={titleText}>2D Issue Radar Map (Davangere)</span>
          </div>
          <p className={`text-[10.5px] ${mutedText}`}>
            {openDotsCount} active red-dot issues on real Davangere street map · Tap any pin to locate
          </p>
        </div>
        {onOpenFull2DMap && (
          <button
            type="button"
            onClick={() => onOpenFull2DMap(selectedDot?.coordinate)}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 text-[10.5px] font-bold text-white hover:bg-[#0D625B]"
          >
            <Expand className="h-3 w-3" />
            Full 2D Map
          </button>
        )}
      </div>

      {/* True-Aspect Realistic Esri Davangere 2D Street / Satellite Tile Map */}
      <div
        role="region"
        aria-label="2D Davangere map showing red dots for all raised issues"
        className={`relative aspect-[16/10] w-full overflow-hidden rounded-xl border ${
          isDark ? 'border-white/15 bg-[#0e1b1f]' : 'border-[#CFD9D6] bg-[#E8EFEA]'
        }`}
      >
        {/* Real Esri Web Mercator Tiles (100% aspect-locked, zero distortion) */}
        <div
          className={`pointer-events-none absolute inset-0 select-none ${
            isDark && basemap === 'street' ? 'brightness-[0.86] contrast-[1.06] saturate-[0.95]' : ''
          }`}
        >
          {TILE_YS.map((ty) =>
            TILE_XS.map((tx) => (
              <img
                key={`${basemap}-${tx}-${ty}`}
                src={buildEsriTileUrl(basemap, RADAR_ZOOM, tx, ty)}
                alt=""
                draggable={false}
                className="absolute block max-w-none"
                style={{
                  left: `${((tx - MIN_TILE_X) / VIEW_X_SPAN) * 100}%`,
                  top: `${((ty - MIN_TILE_Y) / VIEW_Y_SPAN) * 100}%`,
                  width: `${tileWidthPct + 0.25}%`,
                  height: `${tileHeightPct + 0.25}%`,
                }}
              />
            ))
          )}
        </div>

        {/* Subtle Edge Vignette for Crisp Pin Contrast */}
        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_24px_rgba(0,0,0,0.22)]" />

        {/* Street / Satellite Basemap Switcher */}
        <div className="absolute left-2 top-2 z-20 flex items-center gap-1 rounded-lg border border-white/15 bg-slate-950/80 p-0.5 text-[9.5px] font-bold text-white backdrop-blur-xs">
          <Layers className="ml-1 h-3 w-3 text-teal-300" />
          <button
            type="button"
            onClick={() => setBasemap('street')}
            className={`rounded-md px-1.5 py-0.5 transition ${
              basemap === 'street' ? 'bg-[#0F766E] text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Street
          </button>
          <button
            type="button"
            onClick={() => setBasemap('satellite')}
            className={`rounded-md px-1.5 py-0.5 transition ${
              basemap === 'satellite' ? 'bg-[#0F766E] text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Satellite
          </button>
        </div>

        {/* Live GPS Coordinate Compass Tag */}
        <div className="pointer-events-none absolute right-2 top-2 z-20 rounded-md bg-slate-950/75 px-2 py-0.5 text-[9px] font-bold text-teal-200 backdrop-blur-xs">
          <span className="hud-mono">DAVANGERE · 14.46°N 75.91°E</span>
        </div>

        {/* Perfectly Circular Interactive Red/Emerald Issue Pins */}
        {dots.map((d) => {
          const pos = projectCoordToRadarPercent(d.coordinate);
          const isSelected = selectedDot?.id === d.id;
          return (
            <button
              key={d.id}
              type="button"
              title={`${d.title} (${d.wardOrCorridor})`}
              aria-label={`Locate ${d.title}`}
              onClick={() => {
                setSelectedDotId(d.id);
                onFocusMap(d.coordinate);
              }}
              className={`group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer focus:outline-none ${
                isSelected ? 'z-30' : 'z-10 hover:z-20'
              }`}
              style={{ left: `${pos.xPct}%`, top: `${pos.yPct}%` }}
            >
              {/* Soft Pulsing Halo for Open Red Issues */}
              {!d.resolved && (
                <span
                  className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                    isSelected
                      ? 'h-7 w-7 animate-ping bg-[#E11D48]/35'
                      : 'h-5 w-5 bg-[#E11D48]/28'
                  }`}
                />
              )}
              {/* True Circular Pin Core */}
              <span
                className={`relative block rounded-full border-2 border-white shadow-md transition-transform group-hover:scale-125 ${
                  isSelected ? 'h-4 w-4 scale-115' : 'h-3 w-3'
                }`}
                style={{ backgroundColor: d.resolved ? '#10B981' : '#E11D48' }}
              />
            </button>
          );
        })}

        {/* Bottom Attribution + Open/Fixed Legend */}
        <div className="pointer-events-none absolute bottom-1.5 left-2 z-20 rounded bg-black/65 px-1.5 py-0.5 text-[8.5px] font-medium text-white/85">
          Esri Real Street Tiles
        </div>
        <div className="pointer-events-none absolute bottom-1.5 right-2 z-20 flex items-center gap-2 rounded-lg bg-slate-950/80 px-2 py-0.5 text-[9.5px] font-bold text-white backdrop-blur-xs">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#E11D48]" />
            Open ({openDotsCount})
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Fixed ({dots.length - openDotsCount})
          </span>
        </div>
      </div>

      {/* Selected Red-Dot Issue Preview Bar */}
      {selectedDot && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-[11px] ${
            isDark ? 'border-white/10 bg-[#0B1514]' : 'border-[#E2E8E5] bg-[#F7FAF9]'
          }`}
        >
          <div className="min-w-0">
            <div className={`truncate font-bold ${titleText}`}>{selectedDot.title}</div>
            <div className={`truncate text-[10px] ${mutedText}`}>
              {localizeDomainText(selectedDot.wardOrCorridor, locale)} ·{' '}
              <span className="hud-mono">
                {selectedDot.coordinate[1].toFixed(4)}°N, {selectedDot.coordinate[0].toFixed(4)}°E
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onFocusMap(selectedDot.coordinate)}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-rose-600/15 px-2 text-[10.5px] font-bold text-rose-500 hover:bg-rose-600/25"
          >
            <MapPin className="h-3 w-3" />
            Locate
          </button>
        </div>
      )}
    </div>
  );
});
