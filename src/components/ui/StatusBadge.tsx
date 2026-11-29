'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  HelpCircle,
  Radio,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { DataStatusLabel, ReportStatus } from '@/domain/types';
import { useLocale } from '@/i18n/LocaleContext';

export function DataStatusBadge({
  status,
  compact = false,
}: {
  status: DataStatusLabel;
  compact?: boolean;
}) {
  const { t } = useLocale();
  const label = t.statuses[status];

  const styles: Record<DataStatusLabel, { bg: string; icon: React.ReactNode }> = {
    LIVE: {
      bg: 'bg-[#14705F] text-white border-[#14705F]',
      icon: <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    VERIFIED: {
      bg: 'bg-[#E3F1EE] text-[#14705F] border-[#1B887A]',
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    MANUALLY_UPDATED: {
      bg: 'bg-[#E3F1EE] text-[#172B3A] border-[#1B887A]',
      icon: <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    CITIZEN_SUBMITTED: {
      bg: 'bg-[#FCF1DE] text-[#172B3A] border-[#E9A23B]',
      icon: <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    CACHED: {
      bg: 'bg-[#F4F5F1] text-[#172B3A] border-[#6B7782]',
      icon: <Database className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    STALE: {
      bg: 'bg-[#FCF1DE] text-[#172B3A] border-[#E9A23B]',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    UNAVAILABLE: {
      bg: 'bg-[#FDECEA] text-[#B42318] border-[#B42318]',
      icon: <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    DEMO_SIMULATED: {
      bg: 'bg-[#E9A23B] text-[#172B3A] border-[#172B3A]/20 font-semibold',
      icon: <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
  };

  const style = styles[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border ${style.bg} ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      } leading-tight tracking-wide`}
    >
      {style.icon}
      <span>{label}</span>
    </span>
  );
}

export function ReportStatusBadge({ status }: { status: ReportStatus }) {
  const { t } = useLocale();
  const label = t.reportStatuses[status];

  const map: Record<ReportStatus, { bg: string; icon: React.ReactNode }> = {
    submitted: {
      bg: 'bg-[#FCF1DE] text-[#172B3A] border-[#E9A23B]',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    under_review: {
      bg: 'bg-[#F4F5F1] text-[#172B3A] border-[#6B7782]',
      icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    verified: {
      bg: 'bg-[#E3F1EE] text-[#14705F] border-[#1B887A]',
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    in_progress: {
      bg: 'bg-[#E9A23B] text-[#172B3A] border-[#172B3A]/20',
      icon: <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    resolved: {
      bg: 'bg-[#14705F] text-white border-[#14705F]',
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    rejected: {
      bg: 'bg-[#FDECEA] text-[#B42318] border-[#B42318]',
      icon: <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
  };

  const item = map[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${item.bg}`}
    >
      {item.icon}
      <span>{label}</span>
    </span>
  );
}
