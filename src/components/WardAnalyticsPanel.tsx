'use client';

import React, { useMemo } from 'react';
import { BarChart3, ShieldCheck } from 'lucide-react';
import {
  computeWardRoadAnalytics,
  type WardAnalyticsSummary,
} from '@/domain/roadSeverityEngine';
import type { ContractorRecord, RoadSection } from '@/domain/roadtraceEngine';
import type { CivicReport, Locale } from '@/domain/types';
import { useTheme } from '@/i18n/ThemeContext';
import { getUrbanixCopy, localizeDomainText } from '@/i18n/urbanixUiCopy';

export interface WardAnalyticsPanelProps {
  sections: RoadSection[];
  reports: CivicReport[];
  contractors: ContractorRecord[];
  locale: Locale;
  selectedWardFilter: string;
  onSelectWardFilter: (wardNumber: string) => void;
}

export const WardAnalyticsPanel = React.memo(function WardAnalyticsPanel({
  sections,
  reports,
  contractors,
  locale,
  selectedWardFilter,
  onSelectWardFilter,
}: WardAnalyticsPanelProps) {
  const { isDark } = useTheme();
  const copy = getUrbanixCopy(locale);

  const summary: WardAnalyticsSummary = useMemo(
    () => computeWardRoadAnalytics(sections, reports, contractors),
    [contractors, reports, sections]
  );

  const resolvedPct =
    summary.totalIdentified > 0
      ? Math.round((summary.totalRepaired / summary.totalIdentified) * 100)
      : 0;
  const openWarrantyPct =
    summary.totalIdentified > 0
      ? Math.round((summary.openUnderActiveWarranty / summary.totalIdentified) * 100)
      : 0;

  // Pure SVG Donut math (radius = 34, circumference = 2 * PI * 34 ≈ 213.63)
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const repairedLen = (resolvedPct / 100) * circumference;
  const warrantyOpenLen = (openWarrantyPct / 100) * circumference;
  const maxWardTotal = Math.max(1, ...summary.wards.map((w) => w.identified));

  const cardBg = isDark ? 'border-white/10 bg-[#12211F]' : 'border-[#DCD9CE] bg-white shadow-xs';
  const subBox = isDark ? 'border-white/10 bg-[#0C1716]' : 'border-[#E5E2D9] bg-[#F8F7F3]';
  const titleText = isDark ? 'text-white' : 'text-[#14201E]';
  const mutedText = isDark ? 'text-slate-400' : 'text-[#5B6B68]';

  return (
    <div className={`rounded-2xl border p-3.5 space-y-3 ${cardBg}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-extrabold">
            <BarChart3 className="h-4 w-4 text-[#14B8A6]" />
            <span className={titleText}>{copy.cpWardAnalyticsTitle}</span>
          </div>
          <p className={`text-[10.5px] ${mutedText}`}>{copy.cpWardAnalyticsSub}</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#0F766E]/20 px-2 py-0.5 text-[9.5px] font-bold text-[#14B8A6]">
          <ShieldCheck className="h-3 w-3" />
          {summary.activeWarrantyRoads} DLP
        </span>
      </div>

      {/* Donut Chart + KPI Grid */}
      <div className={`flex items-center gap-3.5 rounded-xl border p-3 ${subBox}`}>
        <div className="relative h-22 w-22 shrink-0">
          <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90" role="img" aria-label="Road repair resolution chart">
            {/* Base track (Open routine defects) */}
            <circle
              cx="44"
              cy="44"
              r={radius}
              fill="none"
              stroke={isDark ? 'rgba(255,255,255,0.12)' : '#E2E8F0'}
              strokeWidth="10"
            />
            {/* Verified Repaired Arc (Teal) */}
            <circle
              cx="44"
              cy="44"
              r={radius}
              fill="none"
              stroke="#14B8A6"
              strokeWidth="10"
              strokeDasharray={`${repairedLen} ${circumference}`}
              strokeLinecap="butt"
            />
            {/* Open Under Active Warranty Arc (Amber) */}
            <circle
              cx="44"
              cy="44"
              r={radius}
              fill="none"
              stroke="#F59E0B"
              strokeWidth="10"
              strokeDasharray={`${warrantyOpenLen} ${circumference}`}
              strokeDashoffset={-repairedLen}
              strokeLinecap="butt"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className={`hud-mono text-sm font-black leading-none ${titleText}`}>
              {resolvedPct}%
            </span>
            <span className={`mt-0.5 text-[9px] font-semibold ${mutedText}`}>
              {copy.cpResolvedPct}
            </span>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-2 text-[10.5px]">
          <div className={`rounded-lg border px-2 py-1.5 ${cardBg}`}>
            <div className={mutedText}>{copy.cpTotalIdentified}</div>
            <div className={`hud-mono text-sm font-black ${titleText}`}>
              {summary.totalIdentified}
            </div>
          </div>
          <div className={`rounded-lg border px-2 py-1.5 ${cardBg}`}>
            <div className="flex items-center gap-1 text-[#14B8A6]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#14B8A6]" />
              <span>{copy.cpVerifiedRepaired}</span>
            </div>
            <div className="hud-mono text-sm font-black text-[#14B8A6]">
              {summary.totalRepaired}
            </div>
          </div>
          <div className={`rounded-lg border px-2 py-1.5 ${cardBg}`}>
            <div className="flex items-center gap-1 text-rose-500">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
              <span>{copy.cpOpenDefects}</span>
            </div>
            <div className="hud-mono text-sm font-black text-rose-500">
              {summary.totalOpen}
            </div>
          </div>
          <div className={`rounded-lg border px-2 py-1.5 ${cardBg}`}>
            <div className="flex items-center gap-1 text-amber-500">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              <span>{copy.cpUnderActiveDlp}</span>
            </div>
            <div className="hud-mono text-sm font-black text-amber-500">
              {summary.openUnderActiveWarranty}
            </div>
          </div>
        </div>
      </div>

      {/* Ward-by-Ward Horizontal Comparison Bars */}
      <div className="space-y-1.5">
        <div className={`text-[10px] font-semibold ${mutedText}`}>{copy.cpTapWardFilter}</div>
        {summary.wards.map((w) => {
          const isSelected = selectedWardFilter === String(w.wardNumber);
          const repairedWidth = Math.round((w.repaired / maxWardTotal) * 100);
          const dlpOpenWidth = Math.round((w.underActiveWarranty / maxWardTotal) * 100);
          const otherOpen = Math.max(0, w.open - w.underActiveWarranty);
          const otherOpenWidth = Math.round((otherOpen / maxWardTotal) * 100);

          return (
            <button
              key={w.wardNumber}
              type="button"
              onClick={() =>
                onSelectWardFilter(isSelected ? 'all' : String(w.wardNumber))
              }
              className={`w-full rounded-xl border px-2.5 py-2 text-left transition ${
                isSelected
                  ? 'border-[#14B8A6] bg-[#0F766E]/15'
                  : isDark
                  ? 'border-white/8 bg-white/[0.02] hover:bg-white/[0.06]'
                  : 'border-[#E8E5DC] bg-[#FAF9F5] hover:bg-[#F1EFE7]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className={`truncate font-bold ${titleText}`}>
                  {localizeDomainText(`Ward ${w.wardNumber}`, locale)} ·{' '}
                  {localizeDomainText(w.wardName, locale)}
                </span>
                <span className={`hud-mono shrink-0 text-[10px] font-bold ${mutedText}`}>
                  {w.repaired}/{w.identified} ·{' '}
                  <span className={w.open > 0 ? 'text-rose-500' : 'text-[#14B8A6]'}>
                    {w.open} {copy.cpOpenDefects}
                  </span>
                </span>
              </div>
              <div
                className={`mt-1.5 flex h-2 w-full overflow-hidden rounded-full ${
                  isDark ? 'bg-white/10' : 'bg-slate-200'
                }`}
              >
                {repairedWidth > 0 && (
                  <div
                    className="h-full bg-[#14B8A6]"
                    style={{ width: `${repairedWidth}%` }}
                  />
                )}
                {dlpOpenWidth > 0 && (
                  <div
                    className="h-full bg-amber-500"
                    style={{ width: `${dlpOpenWidth}%` }}
                  />
                )}
                {otherOpenWidth > 0 && (
                  <div
                    className="h-full bg-rose-500"
                    style={{ width: `${otherOpenWidth}%` }}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
});
