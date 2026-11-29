'use client';

import React, { useMemo, useState } from 'react';
import { Compass, Info, Layers, X } from 'lucide-react';
import { formatWgs84Readout } from '@/domain/geoProjection';
import type { LngLat } from '@/domain/types';

export interface GisCartographyOverlayProps {
  coordinate: LngLat;
  bearingDeg: number;
  /** Camera height above ground in meters (3D mode) or derived from MapLibre zoom */
  altitudeMeters: number;
  modeLabel: '3D Twin' | 'Satellite GIS' | 'Vector Map';
  fps?: number;
  onResetNorth?: () => void;
}

function computeScaleBar(altitudeMeters: number): { label: string; widthPx: number } {
  // Approximate ground meters visible per 100px at 50deg FOV & ~900px viewport height
  const groundMetersPerPx = Math.max(0.25, (altitudeMeters * 0.92) / 900);
  const targetMeters = groundMetersPerPx * 84;
  const niceSteps = [25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
  let chosen = niceSteps[0]!;
  for (const step of niceSteps) {
    if (step <= targetMeters * 1.35) chosen = step;
  }
  const widthPx = Math.max(46, Math.min(112, Math.round(chosen / groundMetersPerPx)));
  const label = chosen >= 1000 ? `${chosen / 1000} km` : `${chosen} m`;
  return { label, widthPx };
}

export function GisCartographyOverlay({
  coordinate,
  bearingDeg,
  altitudeMeters,
  modeLabel,
  fps,
  onResetNorth,
}: GisCartographyOverlayProps) {
  const [legendOpen, setLegendOpen] = useState(false);

  const scale = useMemo(() => computeScaleBar(altitudeMeters), [altitudeMeters]);
  const wgs84Text = useMemo(() => formatWgs84Readout(coordinate), [coordinate]);
  const roundedBearing = Math.round(((bearingDeg % 360) + 360) % 360);

  return (
    <div
      className="pointer-events-none fixed bottom-16 right-3 z-20 flex flex-col items-end gap-2 sm:bottom-20"
      aria-label="GIS Cartographic Telemetry and Legend"
    >
      {legendOpen && (
        <div className="studio-panel pointer-events-auto w-72 rounded-[14px] p-3 text-xs text-[#E6E9EC]">
          <div className="mb-2 flex items-center justify-between border-b border-white/[0.08] pb-2">
            <div className="flex items-center gap-1.5 font-semibold text-[#F2F4F6]">
              <Layers className="h-3.5 w-3.5 text-[#22C58B]" />
              <span>GIS Map Legend &amp; Data Integrity</span>
            </div>
            <button
              type="button"
              onClick={() => setLegendOpen(false)}
              aria-label="Close GIS Legend"
              className="rounded-md p-1 text-[#9DA4AE] hover:bg-white/[0.08] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[#CBD5E1]">
                <span className="h-1.5 w-5 rounded-full bg-[#4B5563] ring-1 ring-white/30" />
                OSM / OSRM Arterial Roads
              </span>
              <span className="rounded bg-[#22C58B]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#22C58B]">
                Verified
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[#CBD5E1]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#22C58B] ring-2 ring-white/25" />
                Davangere City Landmarks
              </span>
              <span className="rounded bg-[#22C58B]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#22C58B]">
                OSM GPS
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[#CBD5E1]">
                <span className="h-1.5 w-5 rounded-full bg-[#EF4444]" />
                108 Emergency Green-Wave
              </span>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                Demo Sim
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[#CBD5E1]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#0284C7]" />
                Buses, Autos &amp; Cars (IDM)
              </span>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                Simulated
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[#CBD5E1]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B] ring-1 ring-amber-300/60" />
                Repair Memory / Civic Audits
              </span>
              <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                Derived
              </span>
            </div>
          </div>

          <p className="mt-2.5 border-t border-white/[0.07] pt-2 text-[10.5px] leading-relaxed text-[#9DA4AE]">
            Projection: WGS84 (EPSG:4326) → Conformal Local Metric Web Mercator (EPSG:3857, 1 unit = 10.0m). Live municipal telemetry requires MCC/KSRTC API feed.
          </p>
        </div>
      )}

      <div className="studio-pill pointer-events-auto flex items-center gap-2.5 rounded-[12px] px-2.5 py-1.5 text-[11px] text-[#D8DEE6]">
        {/* Interactive North Compass */}
        <button
          type="button"
          onClick={onResetNorth}
          title={`Camera Bearing ${roundedBearing}° — Click to align True North`}
          aria-label={`Compass bearing ${roundedBearing} degrees. Click to align True North.`}
          className="inline-flex items-center gap-1 rounded-[8px] border border-white/[0.08] bg-white/[0.04] px-1.5 py-1 text-[#F2F4F6] hover:bg-white/[0.1]"
        >
          <span
            className="inline-flex h-4 w-4 items-center justify-center transition-transform duration-150"
            style={{ transform: `rotate(${-roundedBearing}deg)` }}
          >
            <Compass className="h-3.5 w-3.5 text-[#22C58B]" />
          </span>
          <span className="hud-mono text-[10.5px] font-semibold">
            {`N ${String(roundedBearing).padStart(3, '0')}°`}
          </span>
        </button>

        {/* Dynamic Metric Scale Bar */}
        <div className="hidden flex-col items-center sm:flex" title={`Approx. camera altitude ${altitudeMeters}m`}>
          <div className="flex w-full items-center justify-between text-[9.5px] text-[#9DA4AE]">
            <span className="hud-mono">0</span>
            <span className="hud-mono font-medium text-[#E6E9EC]">{scale.label}</span>
          </div>
          <div
            className="mt-0.5 flex h-1.5 items-end border-b border-l border-r border-[#9DA4AE]"
            style={{ width: `${scale.widthPx}px` }}
          >
            <span className="h-full w-1/2 bg-[#22C58B]/70" />
          </div>
        </div>

        {/* Live WGS84 Coordinates */}
        <div className="hidden border-l border-white/[0.08] pl-2.5 md:block">
          <div className="hud-mono text-[10.5px] font-medium text-[#F2F4F6]">{wgs84Text}</div>
          <div className="flex items-center gap-1.5 text-[9.5px] text-[#9DA4AE]">
            <span>{modeLabel}</span>
            <span>·</span>
            <span className="hud-mono">EPSG:3857</span>
            {typeof fps === 'number' && (
              <>
                <span>·</span>
                <span className="hud-mono text-[#22C58B]">{fps} FPS</span>
              </>
            )}
          </div>
        </div>

        {/* Legend Toggle */}
        <button
          type="button"
          onClick={() => setLegendOpen((prev) => !prev)}
          aria-expanded={legendOpen}
          aria-label="Toggle GIS Legend and Data Integrity Guide"
          className={`inline-flex h-7 items-center gap-1 rounded-[8px] px-2 text-[11px] font-medium ${
            legendOpen
              ? 'bg-[#22C58B] font-semibold text-[#06120D]'
              : 'border border-white/[0.08] bg-white/[0.04] text-[#D8DEE6] hover:bg-white/[0.1]'
          }`}
        >
          <Info className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Legend</span>
        </button>
      </div>
    </div>
  );
}
