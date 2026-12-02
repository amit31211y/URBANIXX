'use client';

import React, { useMemo, useState } from 'react';
import { Expand, MapPin } from 'lucide-react';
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

// Davangere urban bounding box for clean 2D projection
const MIN_LNG = 75.882;
const MAX_LNG = 75.955;
const MIN_LAT = 14.425;
const MAX_LAT = 14.488;

function projectToSvg(coord: LngLat): { x: number; y: number } {
  const xNorm = (coord[0] - MIN_LNG) / (MAX_LNG - MIN_LNG);
  const yNorm = 1 - (coord[1] - MIN_LAT) / (MAX_LAT - MIN_LAT);
  return {
    x: Math.round(Math.min(95, Math.max(5, xNorm * 100)) * 10) / 10,
    y: Math.round(Math.min(92, Math.max(8, yNorm * 100)) * 10) / 10,
  };
}

/**
 * Compact 2D Davangere Issue Radar Map marking every raised civic issue with tiny red dots.
 * Clicking any dot reveals its details and centers the main map; 1-tap opens full 2D Map view.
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
      .filter((s) => s.recurringDefectsCount > 0 || s.currentStatus === 'reported' || s.currentStatus === 'inspection_pending')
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

  const kundavadaPos = projectToSvg([75.8939, 14.4515]);
  const jayadevaPos = projectToSvg([75.9212, 14.4633]);
  const vidyanagaraPos = projectToSvg([75.908, 14.442]);

  return (
    <div className={`rounded-2xl border p-3.5 space-y-2.5 ${cardBg}`}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-extrabold">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#E11D48]" />
            <span className={titleText}>2D Issue Radar Map (Davangere)</span>
          </div>
          <p className={`text-[10.5px] ${mutedText}`}>
            {openDotsCount} active red-dot issues raised across wards · Tap any dot to locate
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

      {/* Crisp Interactive 2D SVG Map Surface with Tiny Red Issue Dots */}
      <div
        className={`relative h-44 w-full overflow-hidden rounded-xl border ${
          isDark
            ? 'border-white/10 bg-[#081312]'
            : 'border-[#CFD9D6] bg-[#EDF5F3]'
        }`}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="h-full w-full"
          role="img"
          aria-label="2D Davangere map showing red dots for all raised issues"
        >
          {/* Subtle city grid */}
          {[20, 40, 60, 80].map((v) => (
            <React.Fragment key={v}>
              <line
                x1={v}
                y1="0"
                x2={v}
                y2="100"
                stroke={isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,118,110,0.09)'}
                strokeWidth="0.3"
              />
              <line
                x1="0"
                y1={v}
                x2="100"
                y2={v}
                stroke={isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,118,110,0.09)'}
                strokeWidth="0.3"
              />
            </React.Fragment>
          ))}

          {/* Kundavada Lake silhouette */}
          <ellipse
            cx={kundavadaPos.x}
            cy={kundavadaPos.y}
            rx="8"
            ry="9"
            fill={isDark ? 'rgba(56,189,248,0.18)' : 'rgba(14,165,233,0.22)'}
            stroke={isDark ? 'rgba(56,189,248,0.45)' : 'rgba(2,132,199,0.45)'}
            strokeWidth="0.4"
          />

          {/* Major Davangere Arterial Spines (PB Road & Ring Road) */}
          <path
            d="M 8 24 Q 44 38 78 66"
            fill="none"
            stroke={isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.18)'}
            strokeWidth="1.2"
          />
          <path
            d="M 16 74 Q 48 82 80 42 Q 66 16 26 22"
            fill="none"
            stroke={isDark ? 'rgba(20,184,166,0.28)' : 'rgba(15,118,110,0.28)'}
            strokeWidth="0.8"
            strokeDasharray="2 1.5"
          />

          {/* Tiny Red Issue Dots */}
          {dots.map((d) => {
            const p = projectToSvg(d.coordinate);
            const isSelected = selectedDot?.id === d.id;
            const fill = d.resolved ? '#10B981' : '#E11D48';
            return (
              <g
                key={d.id}
                onClick={() => {
                  setSelectedDotId(d.id);
                  onFocusMap(d.coordinate);
                }}
                className="cursor-pointer"
              >
                {!d.resolved && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isSelected ? '4.8' : '3.2'}
                    fill="rgba(225,29,72,0.28)"
                  />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isSelected ? '2.4' : '1.75'}
                  fill={fill}
                  stroke="#FFFFFF"
                  strokeWidth={isSelected ? '0.65' : '0.45'}
                />
              </g>
            );
          })}
        </svg>

        {/* Crisp Ward Landmark Labels */}
        <div
          className={`pointer-events-none absolute text-[8.5px] font-bold opacity-70 ${mutedText}`}
          style={{ left: `${kundavadaPos.x - 4}%`, top: `${kundavadaPos.y + 8}%` }}
        >
          Kundavada
        </div>
        <div
          className={`pointer-events-none absolute text-[8.5px] font-bold opacity-70 ${mutedText}`}
          style={{ left: `${jayadevaPos.x - 6}%`, top: `${jayadevaPos.y - 10}%` }}
        >
          PB Rd / Central
        </div>
        <div
          className={`pointer-events-none absolute text-[8.5px] font-bold opacity-70 ${mutedText}`}
          style={{ left: `${vidyanagaraPos.x - 4}%`, top: `${vidyanagaraPos.y + 6}%` }}
        >
          Vidyanagara
        </div>

        {/* Legend Pill */}
        <div className="pointer-events-none absolute bottom-1.5 right-1.5 flex items-center gap-2 rounded-lg bg-black/70 px-2 py-0.5 text-[9px] font-bold text-white">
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
