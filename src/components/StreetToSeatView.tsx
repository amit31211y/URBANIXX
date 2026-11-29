'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bus,
  CheckCircle2,
  Footprints,
  Info,
  Sun,
} from 'lucide-react';
import { BUS_ROUTES, CORRIDOR_NODES, ROAD_SEGMENTS } from '@/data/davangereGeo';
import { findCorridorRoute, type RoutingMode } from '@/domain/routing';
import type { BusVehicleState, CivicReport } from '@/domain/types';
import { useLocale } from '@/i18n/LocaleContext';
import { Davangere3DMap } from './Davangere3DMap';
import { ConfidenceLabel } from './ui/ConfidenceLabel';
import { DataStatusBadge } from './ui/StatusBadge';

interface StreetToSeatViewProps {
  vehicles: BusVehicleState[];
  reports: CivicReport[];
}

export function StreetToSeatView({ vehicles, reports }: StreetToSeatViewProps) {
  const { locale, t } = useLocale();
  const [fromNodeId, setFromNodeId] = useState('node-ksrtc');
  const [toNodeId, setToNodeId] = useState('node-chigateri');
  const [mode, setMode] = useState<RoutingMode>('easier_walking');

  const routeResult = useMemo(
    () => findCorridorRoute(CORRIDOR_NODES, ROAD_SEGMENTS, fromNodeId, toNodeId, mode),
    [fromNodeId, toNodeId, mode]
  );

  const shortestComparison = useMemo(
    () => findCorridorRoute(CORRIDOR_NODES, ROAD_SEGMENTS, fromNodeId, toNodeId, 'shortest'),
    [fromNodeId, toNodeId]
  );

  const easierComparison = useMemo(
    () => findCorridorRoute(CORRIDOR_NODES, ROAD_SEGMENTS, fromNodeId, toNodeId, 'easier_walking'),
    [fromNodeId, toNodeId]
  );

  const nodeLabel = (id: string) => {
    const node = CORRIDOR_NODES.find((n) => n.id === id);
    if (!node) return id;
    if (locale === 'kn') return `${node.knName} (${node.name})`;
    if (locale === 'hi') return `${node.hiName} (${node.name})`;
    return node.name;
  };

  // Matching static corridor bus routes that connect near origin/destination
  const matchingBusRoutes = useMemo(() => {
    const fromStop = CORRIDOR_NODES.find((n) => n.id === fromNodeId)?.busStopId;
    const toStop = CORRIDOR_NODES.find((n) => n.id === toNodeId)?.busStopId;
    if (!fromStop || !toStop) return BUS_ROUTES.slice(0, 1);
    const direct = BUS_ROUTES.filter(
      (r) => r.stopIds.includes(fromStop) && r.stopIds.includes(toStop)
    );
    return direct.length > 0 ? direct : BUS_ROUTES.slice(0, 2);
  }, [fromNodeId, toNodeId]);

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172B3A]">
            {t.streetToSeat.title}
          </h1>
          <p className="mt-1 text-sm text-[#4A5B68]">{t.streetToSeat.subtitle}</p>
        </div>
        <DataStatusBadge status="DEMO_SIMULATED" />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Control + Explanation Panel */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-[#D5DBD6] bg-white p-4 shadow-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#172B3A]">
                {t.streetToSeat.originLabel}
                <select
                  value={fromNodeId}
                  onChange={(e) => setFromNodeId(e.target.value)}
                  className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-[#6B7782] bg-[#F4F5F1] px-3 py-2 text-sm text-[#172B3A]"
                >
                  {CORRIDOR_NODES.map((n) => (
                    <option key={n.id} value={n.id}>
                      {nodeLabel(n.id)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-semibold text-[#172B3A]">
                {t.streetToSeat.destinationLabel}
                <select
                  value={toNodeId}
                  onChange={(e) => setToNodeId(e.target.value)}
                  className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-[#6B7782] bg-[#F4F5F1] px-3 py-2 text-sm text-[#172B3A]"
                >
                  {CORRIDOR_NODES.map((n) => (
                    <option key={n.id} value={n.id}>
                      {nodeLabel(n.id)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Routing Mode Selector */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {(
                [
                  ['easier_walking', t.streetToSeat.modeEasier, <Footprints key="e" className="h-4 w-4" />],
                  ['shortest', t.streetToSeat.modeShortest, <CheckCircle2 key="s" className="h-4 w-4" />],
                  ['shaded', t.streetToSeat.modeShaded, <Sun key="sh" className="h-4 w-4" />],
                ] as Array<[RoutingMode, string, React.ReactNode]>
              ).map(([m, label, icon]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-semibold transition-colors ${
                    mode === m
                      ? 'border-[#14705F] bg-[#14705F] text-white'
                      : 'border-[#D5DBD6] bg-[#F4F5F1] text-[#172B3A] hover:bg-white'
                  }`}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* Route Result or Honest Unavailable State */}
            {!routeResult.available ? (
              <div className="mt-4 rounded-xl border border-[#B42318]/40 bg-[#FDECEA] p-3.5 text-sm text-[#172B3A]">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B42318]" />
                  <div>
                    <p className="font-semibold text-[#B42318]">Route Mode Unavailable</p>
                    <p className="mt-1 text-xs leading-relaxed">{routeResult.reason}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3.5">
                {/* Key metrics */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#E3F1EE] p-3">
                    <div className="text-xs font-medium text-[#4A5B68]">
                      {t.streetToSeat.distance}
                    </div>
                    <div className="mt-0.5 text-2xl font-bold text-[#172B3A]">
                      {routeResult.totalDistanceMeters} {t.streetToSeat.meters}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F4F5F1] p-3">
                    <div className="text-xs font-medium text-[#4A5B68]">
                      {t.streetToSeat.estWalk}
                    </div>
                    <div className="mt-0.5 text-2xl font-bold text-[#172B3A]">
                      {routeResult.estimatedWalkMinutes} {t.streetToSeat.minutes}
                    </div>
                  </div>
                </div>

                {/* Comparison callout when Easier Walking avoids barriers */}
                {shortestComparison.available &&
                  easierComparison.available &&
                  shortestComparison.barriersEncountered.length >
                    easierComparison.barriersEncountered.length && (
                    <div className="rounded-xl border border-[#1B887A] bg-[#E3F1EE]/60 p-3 text-xs text-[#172B3A]">
                      <strong>Why Easier Walking differs:</strong> Shortest path (
                      {shortestComparison.totalDistanceMeters} m) crosses{' '}
                      {shortestComparison.barriersEncountered.length} barrier/unknown flags; Easier
                      Walking ({easierComparison.totalDistanceMeters} m) avoids them using surveyed
                      footpaths.
                    </div>
                  )}

                {/* Exact Data-Confidence Label */}
                <ConfidenceLabel confidence={routeResult.confidence} />

                {/* Barriers & Unknowns */}
                <div className="rounded-xl border border-[#D5DBD6] bg-white p-3.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#4A5B68]">
                    {t.streetToSeat.barriersTitle}
                  </h3>
                  {routeResult.barriersEncountered.length === 0 ? (
                    <p className="mt-1.5 text-xs font-medium text-[#14705F]">
                      {t.streetToSeat.noBarriers}
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1.5 text-xs text-[#172B3A]">
                      {routeResult.barriersEncountered.map((b) => (
                        <li
                          key={b}
                          className="flex items-start gap-2 rounded-lg bg-[#FCF1DE] px-2.5 py-1.5"
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#172B3A]" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Bus Leg Connection */}
                <div className="rounded-xl border border-[#D5DBD6] bg-[#F4F5F1] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#172B3A]">
                      <Bus className="h-4 w-4 text-[#14705F]" /> {t.streetToSeat.busLegTitle}
                    </h3>
                    <DataStatusBadge status="MANUALLY_UPDATED" compact />
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {matchingBusRoutes.map((route) => (
                      <div
                        key={route.id}
                        className="rounded-lg bg-white px-3 py-2 text-xs text-[#172B3A]"
                      >
                        <span className="font-bold text-[#14705F]">{route.routeNumber}</span> ·{' '}
                        {route.name}
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-[#4A5B68]">{t.streetToSeat.busLegNote}</p>
                </div>
              </div>
            )}

            {/* Honest Accessibility Disclaimer */}
            <p className="mt-4 flex items-start gap-2 border-t border-[#D5DBD6] pt-3 text-xs text-[#4A5B68]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#14705F]" />
              <span>{t.streetToSeat.accessibilityDisclaimer}</span>
            </p>
          </div>
        </div>

        {/* Right Map-Led Route Visualization */}
        <div className="lg:col-span-7">
          <Davangere3DMap
            vehicles={vehicles}
            reports={reports}
            selectedBusId={null}
            followBusId={null}
            selectedStopId={null}
            selectedReportId={null}
            activeRouteResult={routeResult}
            initialLayers={{
              buildings: true,
              buses: true,
              routes: true,
              stops: true,
              walkability: true,
              issues: false,
              hospitals: true,
            }}
          />
        </div>
      </div>
    </section>
  );
}
