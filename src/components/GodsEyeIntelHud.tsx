'use client';

import React, { useEffect, useState } from 'react';
import {
  Activity,
  CloudRain,
  Compass,
  Plane,
  Radio,
  Satellite,
  Wind,
  X,
} from 'lucide-react';
import type { GodsEyeLiveIntelPayload } from '@/domain/godsEyeIntel';

export function useGodsEyeLiveIntel(pollMs = 60_000): {
  intel: GodsEyeLiveIntelPayload | null;
  loading: boolean;
} {
  const [intel, setIntel] = useState<GodsEyeLiveIntelPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch('/api/live-intel', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as GodsEyeLiveIntelPayload;
        if (active) setIntel(data);
      } catch {
        // fail gracefully without blocking UI
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    const timer = window.setInterval(() => {
      if (!document.hidden) load();
    }, pollMs);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [pollMs]);

  return { intel, loading };
}

interface GodsEyeCompactStripProps {
  intel: GodsEyeLiveIntelPayload | null;
  showAirspace: boolean;
  onToggleAirspace: () => void;
}

/**
 * Compact God's-Eye-View Spatial Intel Pill + 1-Click Expandable Telemetry Drawer.
 * Sits cleanly in the bottom-left corner of the 2D & 3D simulator without obstructing controls.
 */
export function GodsEyeCompactStrip({
  intel,
  showAirspace,
  onToggleAirspace,
}: GodsEyeCompactStripProps) {
  const [expanded, setExpanded] = useState(false);

  const w = intel?.weather;
  const aq = intel?.airQuality;
  const flights = intel?.airspace.totalCount ?? 0;
  const quakes = intel?.seismic.southAsiaCount ?? 0;

  return (
    <div className="pointer-events-auto flex flex-col items-start gap-2">
      {expanded && intel && (
        <div className="w-[330px] max-w-[calc(100vw-28px)] overflow-hidden rounded-2xl border border-cyan-400/40 bg-[#071019]/95 text-slate-100 shadow-2xl backdrop-blur-md sm:w-[375px]">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#0b1927] px-3 py-2">
            <div className="flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 animate-pulse text-cyan-400" />
              <span className="hud-mono text-[11px] font-extrabold tracking-wide text-cyan-300">
                GOD&apos;S EYE · DAVANGERE LIVE INTEL
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Collapse God's Eye Intel"
              className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="max-h-[190px] space-y-2.5 overflow-y-auto p-3 text-[11px] lg:max-h-[320px]">
            {/* Weather + AQI Grid */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase text-sky-300">
                  <span className="flex items-center gap-1">
                    <CloudRain className="h-3 w-3" /> Weather
                  </span>
                  <span className={w?.live ? 'text-emerald-400' : 'text-amber-300'}>
                    {w?.live ? 'LIVE' : 'BASE'}
                  </span>
                </div>
                <div className="hud-mono mt-1 text-base font-extrabold text-white">
                  {w ? `${w.temperatureC.toFixed(1)}°C` : '--'}
                </div>
                <div className="text-[10px] text-slate-300">
                  {w?.weatherLabel} · Rain {w?.rainMmHr ?? 0}mm/h
                </div>
                <div className="mt-1 text-[9.5px] font-bold text-cyan-300">
                  Road Risk: {w?.monsoonRoadRisk.toUpperCase()} · Wind {w?.windKmh ?? 0} km/h
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase text-emerald-300">
                  <span className="flex items-center gap-1">
                    <Wind className="h-3 w-3" /> CAMS AQI
                  </span>
                  <span className={aq?.live ? 'text-emerald-400' : 'text-amber-300'}>
                    {aq?.live ? 'LIVE' : 'BASE'}
                  </span>
                </div>
                <div className="hud-mono mt-1 text-base font-extrabold text-white">
                  US AQI {aq?.usAqi ?? '--'}
                </div>
                <div className="text-[10px] text-slate-300">
                  {aq?.category} · PM2.5 {aq?.pm25 ?? '--'}
                </div>
                <div className="mt-1 text-[9.5px] font-bold text-slate-400">
                  PM10 {aq?.pm10 ?? '--'} · NO₂ {aq?.no2 ?? '--'}
                </div>
              </div>
            </div>

            {/* Live Karnataka ADS-B Overhead Aviation */}
            <div className="space-y-1.5 rounded-xl border border-sky-400/25 bg-sky-500/8 p-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-sky-300">
                  <Plane className="h-3 w-3" />
                  Karnataka ADS-B Airspace ({flights} Live · 180 nm)
                </span>
                <button
                  type="button"
                  onClick={onToggleAirspace}
                  className={`rounded px-2 py-0.5 text-[9.5px] font-extrabold ${
                    showAirspace
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-white/10 text-slate-300 hover:bg-white/20'
                  }`}
                >
                  {showAirspace ? '3D Jets ON' : '3D Jets OFF'}
                </button>
              </div>
              {intel.airspace.aircraft.length === 0 ? (
                <div className="text-[10px] text-slate-400">No overhead ADS-B transponders in range.</div>
              ) : (
                <div className="space-y-1">
                  {intel.airspace.aircraft.slice(0, 4).map((ac) => (
                    <div
                      key={ac.hex}
                      className="hud-mono flex items-center justify-between rounded bg-black/35 px-2 py-1 text-[10px]"
                    >
                      <span className="font-bold text-sky-200">
                        {ac.callsign} <span className="text-slate-400">({ac.aircraftType})</span>
                      </span>
                      <span className="text-slate-300">
                        FL{Math.round(ac.altitudeFt / 100)} · {ac.speedKt}kt · {ac.distanceKm}km
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Live USGS Seismic + CelesTrak ISS Orbit */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2">
                <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase text-amber-300">
                  <Activity className="h-3 w-3" /> USGS Seismic
                </div>
                <div className="mt-1 text-[10.5px] font-bold text-white">
                  {quakes} South Asia (7d)
                </div>
                <div className="truncate text-[9.5px] text-slate-400">
                  {intel.seismic.nearestEvents[0]
                    ? `M${intel.seismic.nearestEvents[0].magnitude} · ${intel.seismic.nearestEvents[0].place}`
                    : `${intel.seismic.globalWeekCount} global M2.5+`}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2">
                <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase text-purple-300">
                  <Satellite className="h-3 w-3" /> ISS Orbit (LEO)
                </div>
                <div className="hud-mono mt-1 text-[10.5px] font-bold text-white">
                  {intel.orbital.lat.toFixed(1)}°, {intel.orbital.lon.toFixed(1)}°
                </div>
                <div className="hud-mono text-[9.5px] text-slate-400">
                  {intel.orbital.altitudeKm}km · {intel.orbital.velocityKmh.toLocaleString()}km/h
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1 pt-0.5 text-[9px] text-slate-400">
              {intel.sources.map((s) => (
                <span key={s.name} className="rounded bg-white/5 px-1.5 py-0.5">
                  {s.name} ({s.license})
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Compact Single-Line Tactical Telemetry Pill */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        title="Expand God's Eye View Live Davangere Spatial Intelligence"
        className="flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-[#07111a]/92 px-2.5 py-1.5 text-[10.5px] font-bold text-slate-100 shadow-lg backdrop-blur-md transition hover:border-cyan-300"
      >
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-400" />
        <Compass className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
        <span className="hud-mono text-cyan-300">
          {w ? `${w.temperatureC.toFixed(0)}°C` : '...'}
        </span>
        <span className="opacity-40">·</span>
        <span className="hud-mono text-emerald-300">AQI {aq?.usAqi ?? '--'}</span>
        <span className="hidden opacity-40 sm:inline">·</span>
        <span className="hud-mono hidden items-center gap-1 text-sky-300 sm:inline-flex">
          <Plane className="h-3 w-3" /> {flights}
        </span>
        <span className="hidden opacity-40 md:inline">·</span>
        <span className="hud-mono hidden text-amber-300 md:inline">EQ {quakes}</span>
      </button>
    </div>
  );
}

/**
 * 4-Card Live Environmental, Airspace, Seismic & Orbital Ribbon for Admin Portal Live Ops tab.
 */
export function GodsEyeAdminIntelGrid({
  intel,
  isDark,
}: {
  intel: GodsEyeLiveIntelPayload | null;
  isDark: boolean;
}) {
  const cardCls = isDark
    ? 'border-white/10 bg-[#0b1319] text-slate-100'
    : 'border-[#1f3038]/12 bg-[#f7fafb] text-[#1f3038]';
  const muted = isDark ? 'text-slate-400' : 'text-[#54656e]';

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className={`rounded-xl border p-3.5 ${cardCls}`}>
        <div className="flex items-center justify-between text-[10.5px] font-extrabold uppercase text-sky-500">
          <span className="flex items-center gap-1">
            <CloudRain className="h-3.5 w-3.5" /> Davangere Weather
          </span>
          <span className="hud-mono text-[9.5px] text-emerald-500">
            {intel?.weather.live ? 'LIVE OPEN-METEO' : 'LOADING'}
          </span>
        </div>
        <div className="hud-mono mt-1.5 text-xl font-extrabold">
          {intel ? `${intel.weather.temperatureC.toFixed(1)}°C` : '--'}
        </div>
        <div className={`mt-0.5 text-[11px] ${muted}`}>
          {intel?.weather.weatherLabel ?? 'Syncing weather...'} · Rain {intel?.weather.rainMmHr ?? 0}mm/h
        </div>
        <div className="mt-1 text-[10.5px] font-bold text-cyan-500">
          Monsoon Pothole SLA Risk: {intel?.weather.monsoonRoadRisk.toUpperCase() ?? 'LOW'}
        </div>
      </div>

      <div className={`rounded-xl border p-3.5 ${cardCls}`}>
        <div className="flex items-center justify-between text-[10.5px] font-extrabold uppercase text-emerald-500">
          <span className="flex items-center gap-1">
            <Wind className="h-3.5 w-3.5" /> Air Quality (CAMS)
          </span>
          <span className="hud-mono text-[9.5px] text-emerald-500">LIVE</span>
        </div>
        <div className="hud-mono mt-1.5 text-xl font-extrabold">
          US AQI {intel?.airQuality.usAqi ?? '--'}
        </div>
        <div className={`mt-0.5 text-[11px] ${muted}`}>
          {intel?.airQuality.category ?? 'Syncing'} · PM2.5 {intel?.airQuality.pm25 ?? '--'} µg/m³
        </div>
        <div className={`mt-1 text-[10.5px] ${muted}`}>
          PM10 {intel?.airQuality.pm10 ?? '--'} · NO₂ {intel?.airQuality.no2 ?? '--'} · O₃ {intel?.airQuality.ozone ?? '--'}
        </div>
      </div>

      <div className={`rounded-xl border p-3.5 ${cardCls}`}>
        <div className="flex items-center justify-between text-[10.5px] font-extrabold uppercase text-indigo-400">
          <span className="flex items-center gap-1">
            <Plane className="h-3.5 w-3.5" /> Overhead ADS-B
          </span>
          <span className="hud-mono text-[9.5px] text-sky-400">ADSB.LOL</span>
        </div>
        <div className="hud-mono mt-1.5 text-xl font-extrabold">
          {intel?.airspace.totalCount ?? 0} Aircraft
        </div>
        <div className={`mt-0.5 truncate text-[11px] ${muted}`}>
          {intel?.airspace.aircraft[0]
            ? `Nearest: ${intel.airspace.aircraft[0].callsign} (${intel.airspace.aircraft[0].distanceKm}km · FL${Math.round(intel.airspace.aircraft[0].altitudeFt / 100)})`
            : '180 nm radius around Davangere'}
        </div>
        <div className={`mt-1 text-[10.5px] ${muted}`}>
          Live transponder telemetry (ODbL)
        </div>
      </div>

      <div className={`rounded-xl border p-3.5 ${cardCls}`}>
        <div className="flex items-center justify-between text-[10.5px] font-extrabold uppercase text-amber-500">
          <span className="flex items-center gap-1">
            <Satellite className="h-3.5 w-3.5" /> Seismic &amp; ISS LEO
          </span>
          <span className="hud-mono text-[9.5px] text-amber-400">USGS + NORAD</span>
        </div>
        <div className="hud-mono mt-1.5 text-xl font-extrabold">
          {intel?.seismic.southAsiaCount ?? 0} Regional EQ
        </div>
        <div className={`mt-0.5 truncate text-[11px] ${muted}`}>
          {intel?.seismic.nearestEvents[0]
            ? `M${intel.seismic.nearestEvents[0].magnitude} · ${intel.seismic.nearestEvents[0].place}`
            : 'Zero local Davangere seismic alerts'}
        </div>
        <div className={`hud-mono mt-1 text-[10.5px] ${muted}`}>
          ISS: {intel ? `${intel.orbital.lat.toFixed(1)}°, ${intel.orbital.lon.toFixed(1)}° · ${intel.orbital.altitudeKm}km` : '--'}
        </div>
      </div>
    </div>
  );
}
