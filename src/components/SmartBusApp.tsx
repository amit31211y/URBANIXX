'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpDown,
  Bell,
  Bus,
  CheckCircle2,
  Clock,
  Eye,
  IndianRupee,
  MapPin,
  Navigation,
  QrCode,
  Search,
} from 'lucide-react';
import { DAVANGERE_AREAS_ATLAS } from '@/data/davangereAtlas';
import { BUS_ROUTES, BUS_STOP_PASSPORTS } from '@/data/davangereGeo';
import { getRealBusPhotoForVehicle } from '@/data/realFleetMedia';
import { haversineMeters } from '@/domain/busProvider';
import type { BusRoute, BusStopPassport, BusVehicleState, CivicReport, LngLat, Locale } from '@/domain/types';
import { useTheme } from '@/i18n/ThemeContext';
import { getUrbanixCopy, localizeDomainText } from '@/i18n/urbanixUiCopy';

interface SmartBusAppProps {
  vehicles: BusVehicleState[];
  reports: CivicReport[];
  locale: Locale;
  userCoordinate: LngLat;
  selectedRouteIdExternal?: string | null;
  watchPlace: { coordinate: LngLat; label: string; radiusMeters: number } | null;
  onSetWatchPlace: (wp: { coordinate: LngLat; label: string; radiusMeters: number } | null) => void;
  onFocusMap: (coord: LngLat, busId?: string, routeId?: string) => void;
  onOpenStreetView?: (coord: LngLat, label: string) => void;
  /** Emits the exact matching bus route IDs whenever Boarding -> Destination changes so 2D & 3D simulators show ONLY matching buses */
  onAppliedRoutesChange?: (routeIds: string[] | null, tripLabel?: string | null) => void;
}

interface UnifiedPlaceOption {
  key: string;
  label: string;
  wardSubtitle: string;
  stopId: string;
  coordinate: LngLat;
  kind: 'stop' | 'ward';
}

function calcStageFareInr(stopDelta: number): { ordinary: number; express: number } {
  const hops = Math.max(1, Math.abs(stopDelta));
  const ordinary = Math.min(35, 10 + (hops - 1) * 5);
  const express = Math.min(50, ordinary + 10);
  return { ordinary, express };
}

function resolveStopById(id: string): BusStopPassport {
  return BUS_STOP_PASSPORTS.find((s) => s.id === id) ?? BUS_STOP_PASSPORTS[0]!;
}

/**
 * Builds the complete searchable directory combining ALL 26 Davangere bus stops
 * AND ALL 36 Davangere wards/layouts (mapped to their nearest bus stop).
 */
function buildAllDavangerePlaces(): UnifiedPlaceOption[] {
  const stops: UnifiedPlaceOption[] = BUS_STOP_PASSPORTS.map((s) => ({
    key: `stop:${s.id}`,
    label: s.name,
    wardSubtitle: s.corridor,
    stopId: s.id,
    coordinate: s.coordinate,
    kind: 'stop',
  }));

  const wards: UnifiedPlaceOption[] = DAVANGERE_AREAS_ATLAS.map((area) => {
    const nearestStop = resolveStopById(area.nearestBusStopId);
    return {
      key: `ward:${area.id}`,
      label: `${area.name} (${area.wardLabel})`,
      wardSubtitle: `Nearest stop: ${nearestStop.name}`,
      stopId: nearestStop.id,
      coordinate: area.coordinate,
      kind: 'ward',
    };
  });

  return [...stops, ...wards];
}

interface DirectRouteMatch {
  route: BusRoute;
  fromRouteIdx: number;
  toRouteIdx: number;
  reversed: boolean;
  hops: number;
  fare: { ordinary: number; express: number };
  distKm: string;
  durationMin: number;
}

interface TransferMatch {
  leg1: BusRoute;
  leg2: BusRoute;
  transferStop: BusStopPassport;
  totalOrdinaryFare: number;
  totalExpressFare: number;
}

export const SmartBusApp = React.memo(function SmartBusApp({
  vehicles,
  locale,
  userCoordinate,
  selectedRouteIdExternal,
  watchPlace,
  onSetWatchPlace,
  onFocusMap,
  onOpenStreetView,
  onAppliedRoutesChange,
}: SmartBusAppProps) {
  const copy = getUrbanixCopy(locale);
  const { isDark } = useTheme();

  const allPlaces = useMemo(() => buildAllDavangerePlaces(), []);

  // City-wide From / To Trip State (defaults to Railway Station -> SSIMS)
  const [fromPlaceKey, setFromPlaceKey] = useState<string>('stop:stop-railway');
  const [toPlaceKey, setToPlaceKey] = useState<string>('stop:stop-ssims');
  const [wardFilterQuery, setWardFilterQuery] = useState<string>('');
  const [selectedRouteId, setSelectedRouteId] = useState<string>(
    selectedRouteIdExternal || BUS_ROUTES[0]?.id || 'route-101'
  );
  const [tripStopsOnly, setTripStopsOnly] = useState<boolean>(false);
  const [filterSimulatorToRoute, setFilterSimulatorToRoute] = useState<boolean>(true);
  const [photoIdx, setPhotoIdx] = useState<number>(0);

  const fromPlace = useMemo(
    () => allPlaces.find((p) => p.key === fromPlaceKey) ?? allPlaces[0]!,
    [allPlaces, fromPlaceKey]
  );
  const toPlace = useMemo(
    () => allPlaces.find((p) => p.key === toPlaceKey) ?? allPlaces[5] ?? allPlaces[1]!,
    [allPlaces, toPlaceKey]
  );

  const fromStop = useMemo(() => resolveStopById(fromPlace.stopId), [fromPlace.stopId]);
  const toStop = useMemo(() => resolveStopById(toPlace.stopId), [toPlace.stopId]);

  // Find ALL direct routes connecting Boarding Stop -> Destination Stop (in either direction!)
  const directMatches = useMemo<DirectRouteMatch[]>(() => {
    if (fromStop.id === toStop.id) return [];
    const matches: DirectRouteMatch[] = [];
    for (const route of BUS_ROUTES) {
      const iFrom = route.stopIds.indexOf(fromStop.id);
      const iTo = route.stopIds.indexOf(toStop.id);
      if (iFrom !== -1 && iTo !== -1 && iFrom !== iTo) {
        const hops = Math.abs(iTo - iFrom);
        const fare = calcStageFareInr(hops);
        const distKm = Math.max(0.6, haversineMeters(fromStop.coordinate, toStop.coordinate) / 1000);
        const durationMin = Math.max(4, Math.round((distKm / 18) * 60) + hops * 2);
        matches.push({
          route,
          fromRouteIdx: iFrom,
          toRouteIdx: iTo,
          reversed: iTo < iFrom,
          hops,
          fare,
          distKm: distKm.toFixed(1),
          durationMin,
        });
      }
    }
    return matches.sort((a, b) => a.hops - b.hops);
  }, [fromStop, toStop]);

  // If no direct bus connects those two wards, automatically calculate best 1-transfer connection!
  const transferMatch = useMemo<TransferMatch | null>(() => {
    if (directMatches.length > 0 || fromStop.id === toStop.id) return null;
    const routesFrom = BUS_ROUTES.filter((r) => r.stopIds.includes(fromStop.id));
    const routesTo = BUS_ROUTES.filter((r) => r.stopIds.includes(toStop.id));
    for (const r1 of routesFrom) {
      for (const r2 of routesTo) {
        const sharedStopId = r1.stopIds.find((sid) => sid !== fromStop.id && sid !== toStop.id && r2.stopIds.includes(sid));
        if (sharedStopId) {
          const transferStop = resolveStopById(sharedStopId);
          const f1 = calcStageFareInr(Math.abs(r1.stopIds.indexOf(sharedStopId) - r1.stopIds.indexOf(fromStop.id)));
          const f2 = calcStageFareInr(Math.abs(r2.stopIds.indexOf(toStop.id) - r2.stopIds.indexOf(sharedStopId)));
          return {
            leg1: r1,
            leg2: r2,
            transferStop,
            totalOrdinaryFare: f1.ordinary + f2.ordinary,
            totalExpressFare: f1.express + f2.express,
          };
        }
      }
    }
    return null;
  }, [directMatches.length, fromStop.id, toStop.id]);

  // Sync external route clicks (e.g. clicking a bus on the 3D/2D map)
  useEffect(() => {
    if (selectedRouteIdExternal && BUS_ROUTES.some((r) => r.id === selectedRouteIdExternal)) {
      setSelectedRouteId(selectedRouteIdExternal);
      const r = BUS_ROUTES.find((item) => item.id === selectedRouteIdExternal);
      if (r && r.stopIds.length >= 2) {
        setFromPlaceKey(`stop:${r.stopIds[0]!}`);
        setToPlaceKey(`stop:${r.stopIds[r.stopIds.length - 1]!}`);
      }
    }
  }, [selectedRouteIdExternal]);

  // CRITICAL FIX: Whenever Boarding or Destination changes, AUTOMATICALLY switch the active route below
  // AND filter the 2D + 3D Simulator to display ONLY the buses serving the user's desired destination!
  useEffect(() => {
    if (directMatches.length > 0) {
      const stillValid = directMatches.some((m) => m.route.id === selectedRouteId);
      if (!stillValid) {
        const best = directMatches[0]!;
        setSelectedRouteId(best.route.id);
        const liveBus = vehicles.find((v) => v.routeId === best.route.id);
        onFocusMap(liveBus?.coordinate ?? fromStop.coordinate, liveBus?.vehicleId, best.route.id);
      }
    } else if (transferMatch) {
      if (selectedRouteId !== transferMatch.leg1.id && selectedRouteId !== transferMatch.leg2.id) {
        setSelectedRouteId(transferMatch.leg1.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromStop.id, toStop.id, directMatches.length, transferMatch?.leg1.id]);

  // Emit exact route filter to parent simulator whenever Boarding -> Destination or filter toggle changes
  useEffect(() => {
    if (!onAppliedRoutesChange) return;
    if (!filterSimulatorToRoute) {
      onAppliedRoutesChange(null, null);
      return;
    }
    const tripSummary = `${fromStop.name} → ${toStop.name}`;
    if (directMatches.length > 0) {
      onAppliedRoutesChange(
        directMatches.map((m) => m.route.id),
        tripSummary
      );
    } else if (transferMatch) {
      onAppliedRoutesChange([transferMatch.leg1.id, transferMatch.leg2.id], tripSummary);
    } else {
      onAppliedRoutesChange([selectedRouteId], tripSummary);
    }
  }, [
    directMatches,
    filterSimulatorToRoute,
    fromStop.name,
    onAppliedRoutesChange,
    selectedRouteId,
    toStop.name,
    transferMatch,
  ]);

  const activeRoute = useMemo(
    () => BUS_ROUTES.find((r) => r.id === selectedRouteId) ?? BUS_ROUTES[0]!,
    [selectedRouteId]
  );

  const activeDirectMatch = useMemo(
    () => directMatches.find((m) => m.route.id === activeRoute.id) ?? null,
    [activeRoute.id, directMatches]
  );

  // Ordered stops reflecting the citizen's ACTUAL travel direction!
  const orderedRouteStops = useMemo(() => {
    const base = activeRoute.stopIds.map((id) => resolveStopById(id));
    if (activeDirectMatch?.reversed) {
      return [...base].reverse();
    }
    return base;
  }, [activeDirectMatch?.reversed, activeRoute.stopIds]);

  const activeFromIdx = useMemo(() => {
    const idx = orderedRouteStops.findIndex((s) => s.id === fromStop.id);
    return idx >= 0 ? idx : 0;
  }, [fromStop.id, orderedRouteStops]);

  const activeToIdx = useMemo(() => {
    const idx = orderedRouteStops.findIndex((s) => s.id === toStop.id);
    return idx >= 0 ? idx : Math.max(1, orderedRouteStops.length - 1);
  }, [orderedRouteStops, toStop.id]);

  const activeRouteBus = useMemo(() => {
    return vehicles.find((v) => v.routeId === activeRoute.id) ?? vehicles[0] ?? null;
  }, [activeRoute.id, vehicles]);

  const liveTrackInfo = useMemo(() => {
    if (!activeRouteBus || orderedRouteStops.length < 2) {
      return { currentStopIdx: 1, nextStopIdx: 2, distToNextM: 340, speedKmh: 24 };
    }
    let nearestIdx = 0;
    let bestD = Infinity;
    orderedRouteStops.forEach((st, idx) => {
      const d = haversineMeters(activeRouteBus.coordinate, st.coordinate);
      if (d < bestD) {
        bestD = d;
        nearestIdx = idx;
      }
    });
    const currentStopIdx = Math.min(orderedRouteStops.length - 2, nearestIdx);
    const nextStopIdx = Math.min(orderedRouteStops.length - 1, currentStopIdx + 1);
    const distToNextM = Math.max(
      90,
      Math.round(haversineMeters(activeRouteBus.coordinate, orderedRouteStops[nextStopIdx]!.coordinate))
    );
    return {
      currentStopIdx,
      nextStopIdx,
      distToNextM,
      speedKmh: Math.round(activeRouteBus.speedKmh ?? 24),
    };
  }, [activeRouteBus, orderedRouteStops]);

  const stopTimeline = useMemo(() => {
    let cumMeters = 0;
    const minTripIdx = Math.min(activeFromIdx, activeToIdx);
    const maxTripIdx = Math.max(activeFromIdx, activeToIdx);

    const rows = orderedRouteStops.map((stop, idx) => {
      if (idx > 0) {
        cumMeters += Math.round(
          haversineMeters(orderedRouteStops[idx - 1]!.coordinate, stop.coordinate)
        );
      }
      const isPassed = idx < liveTrackInfo.currentStopIdx;
      const isCurrent = idx === liveTrackInfo.currentStopIdx;
      const stopsAhead = Math.max(0, idx - liveTrackInfo.currentStopIdx);
      const etaMin =
        idx <= liveTrackInfo.currentStopIdx
          ? 0
          : Math.max(1, Math.round(liveTrackInfo.distToNextM / 250) + (stopsAhead - 1) * 4);
      const isBoardStop = stop.id === fromStop.id;
      const isDropStop = stop.id === toStop.id;
      const inMyTrip = idx >= minTripIdx && idx <= maxTripIdx;
      const fareFromBoard = calcStageFareInr(Math.max(1, Math.abs(idx - activeFromIdx)));

      return {
        stop,
        idx,
        cumKm: (cumMeters / 1000).toFixed(1),
        isPassed,
        isCurrent,
        etaMin,
        isBoardStop,
        isDropStop,
        inMyTrip,
        fareFromBoard,
      };
    });

    return tripStopsOnly ? rows.filter((r) => r.inMyTrip) : rows;
  }, [activeFromIdx, activeToIdx, fromStop.id, liveTrackInfo, orderedRouteStops, toStop.id, tripStopsOnly]);

  const journeyFareSummary = useMemo(() => {
    if (activeDirectMatch) {
      return {
        ordinary: activeDirectMatch.fare.ordinary,
        express: activeDirectMatch.fare.express,
        distKm: activeDirectMatch.distKm,
        durationMin: activeDirectMatch.durationMin,
      };
    }
    if (transferMatch) {
      const distKm = Math.max(1.2, haversineMeters(fromStop.coordinate, toStop.coordinate) / 1000);
      return {
        ordinary: transferMatch.totalOrdinaryFare,
        express: transferMatch.totalExpressFare,
        distKm: distKm.toFixed(1),
        durationMin: Math.max(12, Math.round((distKm / 15) * 60) + 8),
      };
    }
    const hops = Math.max(1, Math.abs(activeToIdx - activeFromIdx));
    const f = calcStageFareInr(hops);
    const distKm = Math.max(0.6, haversineMeters(fromStop.coordinate, toStop.coordinate) / 1000);
    return {
      ordinary: f.ordinary,
      express: f.express,
      distKm: distKm.toFixed(1),
      durationMin: Math.max(5, Math.round((distKm / 18) * 60) + hops),
    };
  }, [activeDirectMatch, activeFromIdx, activeToIdx, fromStop.coordinate, toStop.coordinate, transferMatch]);

  const filteredPlaceOptions = useMemo(() => {
    const q = wardFilterQuery.trim().toLowerCase();
    if (!q) return allPlaces;
    return allPlaces.filter(
      (p) => p.label.toLowerCase().includes(q) || p.wardSubtitle.toLowerCase().includes(q)
    );
  }, [allPlaces, wardFilterQuery]);

  const nearestApproachingBus = useMemo(() => {
    if (vehicles.length === 0) return null;
    let best = vehicles[0]!;
    let bestDist = Infinity;
    for (const v of vehicles) {
      const d = haversineMeters(userCoordinate, v.coordinate);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    const route = BUS_ROUTES.find((r) => r.id === best.routeId) ?? BUS_ROUTES[0]!;
    return {
      bus: best,
      route,
      distanceMeters: Math.round(bestDist),
      etaMin: Math.max(1, Math.round(bestDist / 260)),
    };
  }, [userCoordinate, vehicles]);

  const busPhoto = useMemo(
    () => getRealBusPhotoForVehicle(activeRouteBus?.vehicleId ?? 'bus-01', photoIdx),
    [activeRouteBus?.vehicleId, photoIdx]
  );

  const shellBg = isDark ? 'bg-[#0B1520] text-slate-100' : 'bg-[#F0F7FF] text-[#0F172A]';
  const headerBg = isDark ? 'border-white/10 bg-[#0D1B2A]' : 'border-sky-200 bg-white';
  const cardBg = isDark ? 'border-white/10 bg-[#0E1E2E]' : 'border-sky-200 bg-white shadow-xs';
  const inputCls = isDark
    ? 'border-white/12 bg-[#0A1520] text-white placeholder:text-slate-400'
    : 'border-sky-200 bg-sky-50/50 text-slate-900 placeholder:text-slate-400';
  const titleText = isDark ? 'text-white' : 'text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className={`flex h-full flex-col ${shellBg}`}>
      {/* Header */}
      <div className={`shrink-0 border-b px-4 py-3 ${headerBg}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/20 text-sky-500 ring-1 ring-sky-400/40">
              <Bus className="h-5 w-5" />
            </div>
            <div>
              <h2 className={`text-base font-extrabold tracking-tight ${titleText}`}>
                {copy.busTitle}
              </h2>
              <p className={`text-[11px] ${isDark ? 'text-sky-300/80' : 'text-sky-700'}`}>
                {copy.busHeaderSub} · 36 Davangere Wards
              </p>
            </div>
          </div>
          <span className="rounded-full bg-sky-500/15 px-2.5 py-1 text-[10px] font-bold text-sky-500 ring-1 ring-sky-400/30">
            DEMO SIM
          </span>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="fast-scroll flex-1 space-y-3.5 p-4">
        {/* DEMO SAFETY DISCLOSURE BANNER */}
        <div
          role="note"
          className="rounded-xl border border-amber-500/45 bg-amber-500/12 px-3 py-2 text-[11px] font-bold text-amber-800 dark:text-amber-200"
        >
          Demo only — simulated city bus positions &amp; timings. Call 108 directly in an emergency.
        </div>

        {/* CITY-WIDE EASY JOURNEY FINDER (ALL 36 DAVANGERE WARDS + 26 BUS STOPS) */}
        <div className={`rounded-2xl border p-3.5 space-y-3 ${cardBg}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-500">
              <IndianRupee className="h-4 w-4" />
              <span>{copy.busExactFare}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterSimulatorToRoute((v) => !v)}
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold transition ${
                  filterSimulatorToRoute
                    ? 'bg-[#0d7480] text-white'
                    : 'bg-slate-500/15 text-slate-400 hover:text-white'
                }`}
              >
                {filterSimulatorToRoute ? 'Map: Matching Buses Only' : 'Map: All City Buses'}
              </button>
              <span className="hud-mono rounded-lg bg-emerald-500/15 px-2.5 py-0.5 text-sm font-black text-emerald-500">
                ₹{journeyFareSummary.ordinary}
              </span>
            </div>
          </div>

          {/* Quick Ward / Stop Filter */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={wardFilterQuery}
              onChange={(e) => setWardFilterQuery(e.target.value)}
              placeholder="Filter any Davangere ward or stop (e.g. Vidyanagara, Mandipet, BIET, SS Layout)..."
              className={`h-9 w-full rounded-xl border pl-8 pr-3 text-xs focus:border-sky-400 focus-visible:outline-2 focus-visible:outline-[#0d7480] ${inputCls}`}
            />
          </div>

          {/* Full-Width Stacked From ⇄ To Selectors (Zero text cutoff!) */}
          <div className="relative space-y-2">
            <div>
              <label className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-500">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {copy.busFromStop} (Stop / Ward)
              </label>
              <select
                value={fromPlaceKey}
                onChange={(e) => setFromPlaceKey(e.target.value)}
                className={`mt-1 h-10 w-full rounded-xl border px-3 text-xs font-semibold ${inputCls}`}
              >
                <optgroup label="Davangere City Bus Stops (26)">
                  {filteredPlaceOptions
                    .filter((p) => p.kind === 'stop')
                    .map((p) => (
                      <option key={p.key} value={p.key}>
                        {localizeDomainText(p.label, locale)} — {localizeDomainText(p.wardSubtitle, locale)}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="All 36 Davangere Wards & Layouts">
                  {filteredPlaceOptions
                    .filter((p) => p.kind === 'ward')
                    .map((p) => (
                      <option key={p.key} value={p.key}>
                        {localizeDomainText(p.label, locale)}
                      </option>
                    ))}
                </optgroup>
              </select>
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setFromPlaceKey(toPlaceKey);
                  setToPlaceKey(fromPlaceKey);
                }}
                aria-label="Swap boarding and destination"
                className={`inline-flex h-7 items-center gap-1 rounded-full border px-3 text-[10.5px] font-bold transition ${
                  isDark
                    ? 'border-sky-400/35 bg-sky-950/60 text-sky-300 hover:bg-sky-900/60'
                    : 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                }`}
              >
                <ArrowUpDown className="h-3 w-3" />
                Swap
              </button>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-500">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                {copy.busToStop} (Stop / Ward)
              </label>
              <select
                value={toPlaceKey}
                onChange={(e) => setToPlaceKey(e.target.value)}
                className={`mt-1 h-10 w-full rounded-xl border px-3 text-xs font-semibold ${inputCls}`}
              >
                <optgroup label="Davangere City Bus Stops (26)">
                  {filteredPlaceOptions
                    .filter((p) => p.kind === 'stop')
                    .map((p) => (
                      <option key={p.key} value={p.key}>
                        {localizeDomainText(p.label, locale)} — {localizeDomainText(p.wardSubtitle, locale)}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="All 36 Davangere Wards & Layouts">
                  {filteredPlaceOptions
                    .filter((p) => p.kind === 'ward')
                    .map((p) => (
                      <option key={p.key} value={p.key}>
                        {localizeDomainText(p.label, locale)}
                      </option>
                    ))}
                </optgroup>
              </select>
            </div>
          </div>

          {/* Exact Fare + Distance + Street View Drop-Off Preview CTA */}
          <div
            className={`grid grid-cols-3 gap-2 rounded-xl p-2.5 text-center text-[11px] ${
              isDark ? 'bg-black/25' : 'bg-sky-50'
            }`}
          >
            <div>
              <div className={mutedText}>{copy.busOrdinary}</div>
              <div className="hud-mono font-extrabold text-emerald-500">
                ₹{journeyFareSummary.ordinary}
              </div>
            </div>
            <div>
              <div className={mutedText}>{copy.busExpressAc}</div>
              <div className="hud-mono font-extrabold text-sky-500">
                ₹{journeyFareSummary.express}
              </div>
            </div>
            <div>
              <div className={mutedText}>{copy.busDistTime}</div>
              <div className={`hud-mono font-bold ${titleText}`}>
                {journeyFareSummary.distKm} km · {journeyFareSummary.durationMin}m
              </div>
            </div>
          </div>

          {/* Drop-Off Street View Preview Button (So riders see EXACTLY where the bus drops them!) */}
          <div
            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] ${
              isDark
                ? 'border-sky-500/30 bg-sky-950/35 text-sky-100'
                : 'border-sky-200 bg-sky-50/80 text-sky-950'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-sky-500">
                Drop-Off Location Preview
              </div>
              <div className="truncate font-bold">
                {localizeDomainText(toStop.name, locale)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (onOpenStreetView) {
                  onOpenStreetView(toStop.coordinate, toStop.name);
                } else {
                  onFocusMap(toStop.coordinate, undefined, activeRoute.id);
                }
              }}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-[11px] font-extrabold text-white hover:bg-sky-500"
            >
              <Eye className="h-3.5 w-3.5" />
              Street View
            </button>
          </div>

          {/* Matching Buses for THIS Exact Boarding -> Destination Trip */}
          {directMatches.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-500">
                {directMatches.length} Direct Bus{directMatches.length > 1 ? 'es' : ''} For Your Trip
              </div>
              <div className="space-y-1.5">
                {directMatches.map((m) => {
                  const isSelected = m.route.id === activeRoute.id;
                  const b = vehicles.find((v) => v.routeId === m.route.id);
                  return (
                    <button
                      key={m.route.id}
                      type="button"
                      onClick={() => {
                        setSelectedRouteId(m.route.id);
                        onFocusMap(b?.coordinate ?? fromStop.coordinate, b?.vehicleId, m.route.id);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                        isSelected
                          ? 'border-sky-500 bg-sky-600 text-white'
                          : isDark
                          ? 'border-white/10 bg-white/[0.03] text-slate-200 hover:bg-white/[0.08]'
                          : 'border-sky-200 bg-white text-slate-800 hover:bg-sky-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`hud-mono rounded px-1.5 py-0.5 text-[10.5px] font-black ${
                              isSelected ? 'bg-white/20 text-white' : 'bg-sky-500/15 text-sky-500'
                            }`}
                          >
                            {m.route.routeNumber}
                          </span>
                          <span className="truncate text-xs font-extrabold">
                            {m.hops} stops · {m.durationMin}m
                          </span>
                        </div>
                        <div className={`mt-0.5 truncate text-[10px] ${isSelected ? 'text-sky-100' : mutedText}`}>
                          {localizeDomainText(fromStop.name, locale)} → {localizeDomainText(toStop.name, locale)}
                        </div>
                      </div>
                      <span className={`hud-mono shrink-0 text-xs font-black ${isSelected ? 'text-white' : 'text-emerald-500'}`}>
                        ₹{m.fare.ordinary}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : transferMatch ? (
            <div
              className={`rounded-xl border p-2.5 text-[11px] space-y-1.5 ${
                isDark
                  ? 'border-amber-500/40 bg-amber-950/35 text-amber-100'
                  : 'border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              <div className="font-extrabold">
                1-Transfer Trip via {localizeDomainText(transferMatch.transferStop.name, locale)} (₹{transferMatch.totalOrdinaryFare})
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedRouteId(transferMatch.leg1.id)}
                  className={`rounded-lg border px-2 py-1 text-[10.5px] font-bold ${
                    activeRoute.id === transferMatch.leg1.id
                      ? 'border-sky-500 bg-sky-600 text-white'
                      : 'border-amber-400/40 bg-black/10'
                  }`}
                >
                  Leg 1: {transferMatch.leg1.routeNumber}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRouteId(transferMatch.leg2.id)}
                  className={`rounded-lg border px-2 py-1 text-[10.5px] font-bold ${
                    activeRoute.id === transferMatch.leg2.id
                      ? 'border-sky-500 bg-sky-600 text-white'
                      : 'border-amber-400/40 bg-black/10'
                  }`}
                >
                  Leg 2: {transferMatch.leg2.routeNumber}
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Closest Bus To GPS Sightline */}
        {nearestApproachingBus && (
          <div
            className={`rounded-2xl border p-3 ${
              isDark ? 'border-sky-400/30 bg-sky-950/45' : 'border-sky-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-sky-500">
              <span className="flex items-center gap-1">
                <Navigation className="h-3 w-3" />
                {copy.busClosestTitle}
              </span>
              <span className="hud-mono text-emerald-500">
                {nearestApproachingBus.distanceMeters}m • ~{nearestApproachingBus.etaMin}m
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className={`truncate text-xs font-extrabold ${titleText}`}>
                  {nearestApproachingBus.route.routeNumber} →{' '}
                  {localizeDomainText(nearestApproachingBus.route.destination, locale)}
                </div>
                <div className={`text-[10.5px] ${mutedText}`}>
                  {nearestApproachingBus.bus.busNumber} •{' '}
                  {Math.round(nearestApproachingBus.bus.speedKmh ?? 24)} km/h
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedRouteId(nearestApproachingBus.route.id);
                  const r = nearestApproachingBus.route;
                  if (r.stopIds.length >= 2) {
                    setFromPlaceKey(`stop:${r.stopIds[0]!}`);
                    setToPlaceKey(`stop:${r.stopIds[r.stopIds.length - 1]!}`);
                  }
                  onFocusMap(
                    nearestApproachingBus.bus.coordinate,
                    nearestApproachingBus.bus.vehicleId,
                    nearestApproachingBus.route.id
                  );
                }}
                className="shrink-0 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-sky-500"
              >
                {copy.busTrackLive}
              </button>
            </div>
          </div>
        )}

        {/* LIVE STOP-BY-STOP VERTICAL BUS TRACKER (Updates dynamically with Boarding & Destination!) */}
        <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
          <div
            className={`flex flex-wrap items-center justify-between gap-2 border-b pb-3 ${
              isDark ? 'border-white/10' : 'border-slate-200'
            }`}
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="hud-mono rounded-md bg-sky-600 px-2 py-0.5 text-xs font-black text-white">
                  {activeRoute.routeNumber}
                </span>
                <span className={`text-xs font-extrabold ${titleText}`}>{copy.busLiveTimeline}</span>
              </div>
              <div
                className={`mt-1 flex flex-wrap items-center gap-1.5 text-[11px] ${
                  isDark ? 'text-sky-200' : 'text-sky-900'
                }`}
              >
                <span>
                  {copy.busCurrentlyNear}:{' '}
                  <strong>
                    {localizeDomainText(orderedRouteStops[liveTrackInfo.currentStopIdx]?.name ?? '', locale)}
                  </strong>
                </span>
                <ArrowRight className="h-3 w-3 text-sky-500" />
                <span>
                  {copy.busHeadingTo}:{' '}
                  <strong>
                    {localizeDomainText(orderedRouteStops[liveTrackInfo.nextStopIdx]?.name ?? '', locale)}
                  </strong>{' '}
                  ({liveTrackInfo.distToNextM}m · {liveTrackInfo.speedKmh} km/h)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTripStopsOnly((v) => !v)}
                className={`rounded-lg border px-2 py-1 text-[10.5px] font-bold ${
                  tripStopsOnly
                    ? 'border-emerald-500 bg-emerald-600 text-white'
                    : isDark
                    ? 'border-white/15 bg-white/5 text-slate-200'
                    : 'border-slate-300 bg-slate-100 text-slate-800'
                }`}
              >
                {tripStopsOnly ? 'Full Route' : 'My Trip Only'}
              </button>
              {activeRouteBus && (
                <button
                  type="button"
                  onClick={() =>
                    onFocusMap(activeRouteBus.coordinate, activeRouteBus.vehicleId, activeRoute.id)
                  }
                  className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-[10.5px] font-bold text-sky-500 hover:bg-sky-500/25"
                >
                  {copy.busFocusOnMap}
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 space-y-0">
            {stopTimeline.map(
              (
                { stop, cumKm, isPassed, isCurrent, etaMin, isBoardStop, isDropStop, inMyTrip, fareFromBoard },
                rowIndex
              ) => {
                const isLast = rowIndex === stopTimeline.length - 1;
                const isWatched = watchPlace?.label === stop.name;
                return (
                  <div key={stop.id} className="relative flex gap-3 pb-3.5">
                    <div className="flex flex-col items-center">
                      <div
                        className={`z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                          isBoardStop
                            ? 'border-emerald-300 bg-emerald-600 text-white shadow'
                            : isDropStop
                            ? 'border-rose-300 bg-rose-600 text-white shadow'
                            : isCurrent
                            ? 'border-sky-300 bg-sky-500 text-white shadow'
                            : isPassed
                            ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-500'
                            : isDark
                            ? 'border-sky-400/50 bg-[#0B1520] text-sky-300'
                            : 'border-sky-400 bg-white text-sky-600'
                        }`}
                      >
                        {isCurrent ? (
                          <Bus className="h-3.5 w-3.5" />
                        ) : isPassed ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <span className={`h-2 w-2 rounded-full ${inMyTrip ? 'bg-emerald-400' : 'bg-sky-500'}`} />
                        )}
                      </div>
                      {!isLast && (
                        <div
                          className={`w-0.5 flex-1 ${
                            inMyTrip
                              ? 'bg-emerald-500'
                              : isPassed || isCurrent
                              ? 'bg-sky-500'
                              : isDark
                              ? 'bg-white/15'
                              : 'bg-slate-200'
                          }`}
                        />
                      )}
                    </div>

                    <div
                      className={`min-w-0 flex-1 rounded-xl border px-3 py-2 transition ${
                        isBoardStop
                          ? isDark
                            ? 'border-emerald-400/70 bg-emerald-950/45'
                            : 'border-emerald-400 bg-emerald-50'
                          : isDropStop
                          ? isDark
                            ? 'border-rose-400/70 bg-rose-950/40'
                            : 'border-rose-400 bg-rose-50'
                          : isCurrent
                          ? isDark
                            ? 'border-sky-400/60 bg-sky-500/15'
                            : 'border-sky-400 bg-sky-50'
                          : inMyTrip
                          ? isDark
                            ? 'border-emerald-500/25 bg-emerald-950/15'
                            : 'border-emerald-200 bg-emerald-50/35'
                          : isDark
                          ? 'border-white/5 bg-white/[0.02] opacity-65'
                          : 'border-slate-200 bg-slate-50/70 opacity-75'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onFocusMap(stop.coordinate, undefined, activeRoute.id)}
                          className="min-w-0 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`truncate text-xs font-extrabold ${titleText}`}>
                              {localizeDomainText(stop.name, locale)}
                            </span>
                            {isBoardStop && (
                              <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                                BOARD
                              </span>
                            )}
                            {isDropStop && (
                              <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                                DROP-OFF
                              </span>
                            )}
                            {isCurrent && (
                              <span className="rounded bg-sky-500 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                                {copy.busLivePill}
                              </span>
                            )}
                          </div>
                          <div className={`mt-0.5 flex flex-wrap items-center gap-2 text-[10.5px] ${mutedText}`}>
                            <span className="hud-mono">{cumKm} km</span>
                            <span>•</span>
                            <span className="hud-mono font-bold text-emerald-500">
                              ₹{fareFromBoard.ordinary}
                            </span>
                            <span>•</span>
                            <span>{localizeDomainText(stop.corridor, locale)}</span>
                          </div>
                        </button>

                        <div className="shrink-0 text-right">
                          <div
                            className={`hud-mono text-xs font-extrabold ${
                              isCurrent
                                ? 'text-sky-500'
                                : isPassed
                                ? 'text-slate-400'
                                : 'text-emerald-500'
                            }`}
                          >
                            {isCurrent
                              ? copy.busArrived
                              : isPassed
                              ? copy.busPassed
                              : `~${etaMin} min`}
                          </div>
                          <div className="mt-1 flex items-center justify-end gap-1">
                            {onOpenStreetView && (
                              <button
                                type="button"
                                onClick={() => onOpenStreetView(stop.coordinate, stop.name)}
                                title="Preview drop-off in Street View"
                                className={`rounded p-1 ${
                                  isDropStop
                                    ? 'bg-sky-600 text-white'
                                    : isDark
                                    ? 'bg-white/10 text-sky-300 hover:text-white'
                                    : 'bg-sky-100 text-sky-700 hover:bg-sky-200'
                                }`}
                              >
                                <Eye className="h-3 w-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onSetWatchPlace({
                                  coordinate: stop.coordinate,
                                  label: stop.name,
                                  radiusMeters: 900,
                                })
                              }
                              title={copy.busSetHomeAlert}
                              className={`rounded p-1 ${
                                isWatched
                                  ? 'bg-emerald-500 text-white'
                                  : isDark
                                  ? 'bg-white/10 text-slate-300 hover:text-white'
                                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                              }`}
                            >
                              <Bell className="h-3 w-3" />
                            </button>
                            <Link
                              href={`/stop/${stop.id}`}
                              title={copy.busQrBoard}
                              className={`rounded p-1 ${
                                isDark
                                  ? 'bg-white/10 text-slate-300 hover:text-white'
                                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                              }`}
                            >
                              <QrCode className="h-3 w-3" />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </div>

        {/* All 14 Davangere City Bus Routes Strip */}
        <div className="space-y-1.5">
          <div className={`text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
            All 14 Davangere City Routes
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {BUS_ROUTES.map((route) => {
              const active = route.id === activeRoute.id;
              return (
                <button
                  key={route.id}
                  type="button"
                  onClick={() => {
                    setSelectedRouteId(route.id);
                    if (route.stopIds.length >= 2) {
                      setFromPlaceKey(`stop:${route.stopIds[0]!}`);
                      setToPlaceKey(`stop:${route.stopIds[route.stopIds.length - 1]!}`);
                    }
                    const b = vehicles.find((v) => v.routeId === route.id);
                    if (b) onFocusMap(b.coordinate, b.vehicleId, route.id);
                  }}
                  className={`shrink-0 rounded-xl border px-3 py-1.5 text-left transition ${
                    active
                      ? 'border-sky-500 bg-sky-600 text-white'
                      : isDark
                      ? 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]'
                      : 'border-sky-200 bg-white text-slate-700 hover:bg-sky-50'
                  }`}
                >
                  <div className={`hud-mono text-xs font-extrabold ${active ? 'text-white' : 'text-sky-500'}`}>
                    {route.routeNumber}
                  </div>
                  <div className={`max-w-[115px] truncate text-[10px] ${active ? 'text-sky-100' : mutedText}`}>
                    {localizeDomainText(route.destination, locale)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Reference Photo */}
        <div className={`overflow-hidden rounded-2xl border ${cardBg}`}>
          <div className="relative h-32 w-full">
            <img src={busPhoto.url} alt={busPhoto.caption} className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent" />
            <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between gap-2 text-[10.5px]">
              <span className="truncate font-semibold text-white">{busPhoto.caption}</span>
              <button
                type="button"
                onClick={() => setPhotoIdx((i) => i + 1)}
                className="shrink-0 rounded-lg bg-black/65 px-2 py-1 font-bold text-sky-300 hover:bg-black/80"
              >
                {copy.busNextPhoto}
              </button>
            </div>
          </div>
          <div className={`flex items-center justify-between px-3 py-2 text-[10.5px] ${mutedText}`}>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3 text-sky-500" />
              {copy.busFreqNote}
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="h-3 w-3 text-emerald-500" />
              {orderedRouteStops.length} {copy.busStopsLabel}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});
