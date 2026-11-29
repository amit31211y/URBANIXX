'use client';

import React from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import type { RouteConfidenceSummary } from '@/domain/confidence';
import { DataStatusBadge } from './StatusBadge';

export function ConfidenceLabel({
  confidence,
}: {
  confidence: RouteConfidenceSummary;
}) {
  const hasUnknown = confidence.unknownSegments > 0;

  return (
    <div className="rounded-xl border border-[#D5DBD6] bg-[#F4F5F1] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#172B3A]">
          {hasUnknown ? (
            <AlertTriangle className="w-4 h-4 text-[#172B3A] shrink-0" aria-hidden="true" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-[#14705F] shrink-0" aria-hidden="true" />
          )}
          <span>{confidence.formattedLabel}</span>
        </div>
        <DataStatusBadge status={confidence.freshnessStatus} compact />
      </div>

      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#D5DBD6]">
        <div
          className="h-full rounded-full bg-[#14705F] transition-all duration-200"
          style={{ width: `${confidence.confidencePercent}%` }}
        />
      </div>

      {hasUnknown && (
        <p className="mt-2 text-xs text-[#4A5B68]">
          Unsurveyed (dashed on map):{' '}
          <span className="font-medium text-[#172B3A]">
            {confidence.unknownSegmentNames.join(', ')}
          </span>
        </p>
      )}
    </div>
  );
}
