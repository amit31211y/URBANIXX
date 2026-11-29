'use client';

import React from 'react';
import {
  Bus,
  Check,
  Crosshair,
  HelpCircle,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {
  BusStopPassport,
  BusVehicleState,
  RoadSegment,
} from '@/domain/types';
import { useLocale } from '@/i18n/LocaleContext';
import { DataStatusBadge } from './ui/StatusBadge';

interface BusRadarPanelProps {
  dataMode: 'live' | 'demo';
  onChangeDataMode: (mode: 'live' | 'demo') => void;
  vehicles: BusVehicleState[];
  selectedBusId: string | null;
  followBusId: string | null;
  selectedStop: BusStopPassport | null;
  selectedSegment: RoadSegment | null;
  isPlaying: boolean;
  speedMultiplier: number;
  onTogglePlay: () => void;
  onReplay: () => void;
  onChangeSpeed: (mult: number) => void;
  onSelectBus: (busId: string) => void;
  onToggleFollow: (busId: string) => void;
  onClearSelection: () => void;
}

function BoolRow({ label, value }: { label: string; value: boolean | null }) {
  const { t } = useLocale();
  return (
    <div className="flex items-center justify-between border-b border-[#D5DBD6]/70 py-1.5 text-xs">
      <span className="text-[#4A5B68]">{label}</span>
      {value === true && (
        <span className="inline-flex items-center gap-1 font-semibold text-[#14705F]">
          <Check className="h-3.5 w-3.5" aria-hidden="true" /> {t.busRadar.yes}
        </span>
      )}
      {value === false && (
        <span className="inline-flex items-center gap-1 font-semibold text-[#B42318]">
          <X className="h-3.5 w-3.5" aria-hidden="true" /> {t.busRadar.no}
        </span>
      )}
      {value === null && (
        <span className="inline-flex items-center gap-1 font-medium text-[#4A5B68]">
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" /> {t.busRadar.unknown}
        </span>
      )}
    </div>
  );
}

export function BusRadarPanel({
  dataMode,
  onChangeDataMode,
  vehicles,
  selectedBusId,
  followBusId,
  selectedStop,
  selectedSegment,
  isPlaying,
  speedMultiplier,
  onTogglePlay,
  onReplay,
  onChangeSpeed,
  onSelectBus,
  onToggleFollow,
  onClearSelection,
}: BusRadarPanelProps) {
  const { t } = useLocale();
  const selectedBus = vehicles.find((v) => v.vehicleId === selectedBusId) ?? null;

  return (
    <aside className="flex h-full flex-col gap-3 rounded-2xl border border-[#D5DBD6] bg-white p-4 shadow-sm">
      {/* Header + Mode Switcher */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-[#172B3A]">{t.busRadar.title}</h2>
          <p className="text-xs text-[#4A5B68]">{t.busRadar.subtitle}</p>
        </div>
        <DataStatusBadge
          status={dataMode === 'live' ? 'UNAVAILABLE' : 'DEMO_SIMULATED'}
          compact
        />
      </div>

      {/* Mode A vs Mode B toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F4F5F1] p-1">
        <button
          type="button"
          onClick={() => onChangeDataMode('demo')}
          className={`min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
            dataMode === 'demo'
              ? 'bg-[#172B3A] text-white'
              : 'text-[#172B3A] hover:bg-white'
          }`}
        >
          {t.busRadar.modeDemo}
        </button>
        <button
          type="button"
          onClick={() => onChangeDataMode('live')}
          className={`min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
            dataMode === 'live'
              ? 'bg-[#172B3A] text-white'
              : 'text-[#172B3A] hover:bg-white'
          }`}
        >
          {t.busRadar.modeLive}
        </button>
      </div>

      {/* Honest Data Mode Notice */}
      {dataMode === 'live' ? (
        <div className="rounded-xl border border-[#B42318]/40 bg-[#FDECEA] p-3 text-xs text-[#172B3A]">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B42318]" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[#B42318]">DSCL / KSRTC Live Feed: UNAVAILABLE</p>
              <p className="mt-1 leading-relaxed">{t.busRadar.liveUnavailableNote}</p>
              <button
                type="button"
                onClick={() => onChangeDataMode('demo')}
                className="mt-2.5 inline-flex min-h-[36px] items-center rounded-lg bg-[#14705F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F594B]"
              >
                Switch to Mode B: Demo Simulation
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#E9A23B] bg-[#FCF1DE] p-2.5 text-xs text-[#172B3A]">
          <p className="leading-snug">{t.busRadar.demoNote}</p>
          {/* Playback controls */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePlay}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#172B3A] px-3 py-1 text-xs font-semibold text-white hover:opacity-90"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? t.busRadar.pause : t.busRadar.play}</span>
            </button>
            <button
              type="button"
              onClick={onReplay}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#172B3A]/20 bg-white px-2.5 py-1 text-xs font-semibold text-[#172B3A] hover:bg-[#F4F5F1]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.busRadar.replay}</span>
            </button>
            <div className="ml-auto flex items-center gap-1">
              {[1, 2, 3].map((mult) => (
                <button
                  key={mult}
                  type="button"
                  onClick={() => onChangeSpeed(mult)}
                  className={`min-h-[32px] rounded-md px-2 text-xs font-bold ${
                    speedMultiplier === mult
                      ? 'bg-[#14705F] text-white'
                      : 'bg-white text-[#172B3A] border border-[#D5DBD6]'
                  }`}
                >
                  {mult}x
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bus Stop Passport Inspector (when a stop is clicked) */}
      {selectedStop && (
        <div className="rounded-xl border-2 border-[#14705F] bg-[#F4F5F1] p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#14705F]">
                {t.busRadar.busStopPassport}
              </span>
              <h3 className="text-sm font-bold text-[#172B3A]">{selectedStop.name}</h3>
              <p className="text-xs text-[#4A5B68]">{selectedStop.corridor}</p>
            </div>
            <button
              type="button"
              onClick={onClearSelection}
              aria-label="Close stop details"
              className="rounded-lg p-1 text-[#4A5B68] hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2">
            <BoolRow label="Shelter" value={selectedStop.hasShelter} />
            <BoolRow label="Shade" value={selectedStop.hasShade} />
            <BoolRow label="Seating" value={selectedStop.hasSeating} />
            <BoolRow label="Lighting" value={selectedStop.hasLighting} />
            <BoolRow label="Footpath to Stop" value={selectedStop.hasFootpathToStop} />
            <BoolRow label="Kerb Ramp" value={selectedStop.hasRamp} />
            <BoolRow label="Safe Crossing" value={selectedStop.hasSafeCrossing} />
          </div>
          <p className="mt-2 text-xs text-[#4A5B68]">{selectedStop.notes}</p>
          <p className="mt-1 text-[11px] text-[#4A5B68]">
            Surveyed: {selectedStop.surveyedAt ?? 'Pending full audit'}
          </p>
        </div>
      )}

      {/* Street Passport Inspector (when a road segment is clicked) */}
      {selectedSegment && !selectedStop && (
        <div className="rounded-xl border-2 border-[#172B3A] bg-[#F4F5F1] p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#14705F]">
                {t.busRadar.streetPassport}
              </span>
              <h3 className="text-sm font-bold text-[#172B3A]">{selectedSegment.name}</h3>
              <p className="text-xs text-[#4A5B68]">
                {selectedSegment.lengthMeters} m · {selectedSegment.surfaceNote}
              </p>
            </div>
            <button
              type="button"
              onClick={onClearSelection}
              aria-label="Close street details"
              className="rounded-lg p-1 text-[#4A5B68] hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2">
            <BoolRow label="Continuous Footpath" value={selectedSegment.hasFootpath} />
            <BoolRow label="Sloped Kerb / Ramp" value={selectedSegment.hasRamp} />
            <BoolRow label="Safe Crossing" value={selectedSegment.hasSafeCrossing} />
            <BoolRow label="Street Lighting" value={selectedSegment.hasLighting} />
            <BoolRow label="Tree Shade" value={selectedSegment.hasShade} />
          </div>
          {selectedSegment.barrierNotes.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#B42318]">
              {selectedSegment.barrierNotes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Selected Bus Journey Inspector */}
      {selectedBus && dataMode === 'demo' && (
        <div className="rounded-xl border-2 border-[#14705F] bg-[#E3F1EE]/60 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-[#172B3A] px-2 py-0.5 text-xs font-bold text-white">
                  {selectedBus.busNumber}
                </span>
                <span className="text-xs font-semibold text-[#14705F]">
                  {selectedBus.speedKmh} km/h (sim)
                </span>
              </div>
              <h3 className="mt-1 text-sm font-bold text-[#172B3A]">
                {selectedBus.routeName}
              </h3>
              <p className="text-xs text-[#4A5B68]">
                {t.busRadar.destination}: <strong className="text-[#172B3A]">{selectedBus.destination}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleFollow(selectedBus.vehicleId)}
              className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                followBusId === selectedBus.vehicleId
                  ? 'bg-[#E9A23B] text-[#172B3A]'
                  : 'bg-[#14705F] text-white hover:bg-[#0F594B]'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>
                {followBusId === selectedBus.vehicleId
                  ? t.busRadar.following
                  : t.busRadar.followBus}
              </span>
            </button>
          </div>

          {/* Route Progress Bar */}
          <div className="mt-3">
            <div className="flex justify-between text-[11px] font-medium text-[#4A5B68]">
              <span>{t.busRadar.routeProgress}</span>
              <span>{Math.round(selectedBus.progressRatio * 100)}%</span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full bg-[#14705F] transition-all duration-300"
                style={{ width: `${Math.round(selectedBus.progressRatio * 100)}%` }}
              />
            </div>
          </div>

          {/* Stop Timeline */}
          <div className="mt-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#4A5B68]">
              {t.busRadar.stopTimeline}
            </h4>
            <ol className="mt-1.5 max-h-40 space-y-1.5 overflow-y-auto pr-1">
              {selectedBus.stopTimeline.map((st) => (
                <li
                  key={st.stopId}
                  className={`flex items-center justify-between rounded-lg px-2 py-1 text-xs ${
                    st.isNext
                      ? 'bg-[#172B3A] font-semibold text-white'
                      : st.passed
                      ? 'text-[#4A5B68] line-through'
                      : 'bg-white text-[#172B3A]'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{st.stopName}</span>
                  </span>
                  {st.isNext && (
                    <span className="rounded bg-[#E9A23B] px-1.5 py-0.5 text-[10px] font-bold text-[#172B3A]">
                      {t.busRadar.nextStop}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>

          <p className="mt-2 text-[11px] text-[#4A5B68]">{t.busRadar.timetableNote}</p>
        </div>
      )}

      {/* Fleet List */}
      {dataMode === 'demo' && (
        <div className="flex-1 overflow-y-auto">
          {!selectedBus && (
            <p className="mb-2 text-xs text-[#4A5B68]">{t.busRadar.selectBusPrompt}</p>
          )}
          <div className="space-y-2">
            {vehicles.map((bus) => {
              const active = bus.vehicleId === selectedBusId;
              return (
                <button
                  key={bus.vehicleId}
                  type="button"
                  onClick={() => onSelectBus(bus.vehicleId)}
                  className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                    active
                      ? 'border-[#14705F] bg-[#E3F1EE]'
                      : 'border-[#D5DBD6] bg-[#F4F5F1] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#172B3A]">
                      <Bus className="h-3.5 w-3.5 text-[#14705F]" aria-hidden="true" />
                      {bus.busNumber}
                    </span>
                    <span className="text-[11px] font-medium text-[#4A5B68]">
                      {Math.round(bus.progressRatio * 100)}%
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-[#172B3A]">
                    → {bus.destination}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#4A5B68]">
                    {t.busRadar.nextStop}: {bus.nextStopName ?? 'Terminal'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
