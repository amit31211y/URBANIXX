'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  FileWarning,
  MapPin,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
} from 'lucide-react';
import {
  buildRtiPaperworkRequestText,
  computeContractTenureProtection,
  DSCL_OFFICIAL_OFFICE,
  PUBLIC_DAVANGERE_CONTRACTORS,
} from '@/domain/davangereContractorsRegistry';
import type { ContractorRecord, RoadSection } from '@/domain/roadtraceEngine';
import type { LngLat, Locale } from '@/domain/types';
import { useTheme } from '@/i18n/ThemeContext';
import { getUrbanixCopy, localizeDomainText } from '@/i18n/urbanixUiCopy';

export interface DavangereContractWatchPanelProps {
  sections: RoadSection[];
  contractors: ContractorRecord[];
  locale: Locale;
  onFocusMap: (coord: LngLat) => void;
  onReportUnderWarranty: (section: RoadSection) => void;
}

type TenureFilter = 'all' | 'active' | 'ended';

export const DavangereContractWatchPanel = React.memo(function DavangereContractWatchPanel({
  sections,
  contractors,
  locale,
  onFocusMap,
  onReportUnderWarranty,
}: DavangereContractWatchPanelProps) {
  const { isDark } = useTheme();
  const copy = getUrbanixCopy(locale);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TenureFilter>('all');
  const [copiedRtiId, setCopiedRtiId] = useState<string | null>(null);

  const handleCopyRti = async (pub: (typeof PUBLIC_DAVANGERE_CONTRACTORS)[number]) => {
    const text = buildRtiPaperworkRequestText(pub);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedRtiId(pub.id);
    setTimeout(() => setCopiedRtiId(null), 2200);
  };

  const evaluatedCorridors = useMemo(() => {
    return sections.map((sec) => {
      const contractor = sec.contractorId
        ? contractors.find((c) => c.id === sec.contractorId) ?? null
        : null;
      const tenure = computeContractTenureProtection({ section: sec, contractor });
      return { section: sec, contractor, tenure };
    });
  }, [contractors, sections]);

  const activeCount = useMemo(
    () => evaluatedCorridors.filter((c) => c.tenure.isUnderActiveContract).length,
    [evaluatedCorridors]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredCorridors = useMemo(() => {
    return evaluatedCorridors.filter(({ section, contractor, tenure }) => {
      if (filter === 'active' && !tenure.isUnderActiveContract) return false;
      if (filter === 'ended' && tenure.status !== 'tenure_ended_routine_budget') return false;
      if (!normalizedQuery) return true;
      const hay = [
        section.id,
        section.name,
        section.wardName,
        `ward ${section.wardNumber}`,
        section.locality,
        section.authority,
        section.workOrderId ?? '',
        contractor?.businessName ?? '',
        contractor?.tenderRef ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [evaluatedCorridors, filter, normalizedQuery]);

  const filteredPublicContractors = useMemo(() => {
    if (!normalizedQuery) return PUBLIC_DAVANGERE_CONTRACTORS;
    return PUBLIC_DAVANGERE_CONTRACTORS.filter((p) => {
      const hay = [
        p.contractorName,
        p.authority,
        p.workScope,
        p.pavementSpec,
        ...p.corridorsWorked,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [normalizedQuery]);

  const cardBg = isDark ? 'border-white/10 bg-[#12211F]' : 'border-[#DCD9CE] bg-white shadow-xs';
  const subBoxBg = isDark ? 'border-white/10 bg-[#0C1716]' : 'border-[#E5E2D9] bg-[#F8F7F3]';
  const inputBg = isDark
    ? 'border-white/12 bg-[#0B1413] text-white placeholder:text-slate-500'
    : 'border-[#D4D0C5] bg-[#FAF9F6] text-[#14201E] placeholder:text-slate-400';
  const titleText = isDark ? 'text-white' : 'text-[#14201E]';
  const mutedText = isDark ? 'text-slate-400' : 'text-[#5B6B68]';

  return (
    <div className="space-y-3.5">
      {/* Taxpayer Zero-Extra-Spend Shield Card */}
      <div
        className={`rounded-2xl border p-3.5 space-y-2 ${
          isDark
            ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-100'
            : 'border-emerald-300 bg-emerald-50 text-emerald-950'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4.5 w-4.5 shrink-0 text-emerald-500" />
            <h4 className="text-xs font-extrabold">{copy.cpZeroExtraSpendTitle}</h4>
          </div>
          <span className="hud-mono shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-black text-white">
            {activeCount}/{sections.length} DLP
          </span>
        </div>
        <p className="text-[11px] leading-relaxed opacity-90">{copy.cpZeroExtraSpendDesc}</p>
      </div>

      {/* Search + Tenure Filter Pills */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.cpSearchContractPlaceholder}
            className={`h-9 w-full rounded-xl border pl-8 pr-3 text-xs ${inputBg}`}
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-bold">
          {(
            [
              { id: 'all', label: `${copy.cpFilterAllContracts} (${sections.length})` },
              { id: 'active', label: `${copy.cpFilterUnderContract} (${activeCount})` },
              {
                id: 'ended',
                label: `${copy.cpFilterEnded} (${evaluatedCorridors.filter((c) => c.tenure.status === 'tenure_ended_routine_budget').length})`,
              },
            ] as Array<{ id: TenureFilter; label: string }>
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`rounded-lg border py-1.5 text-center transition ${
                filter === chip.id
                  ? 'border-[#0F766E] bg-[#0F766E] text-white'
                  : isDark
                  ? 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  : 'border-[#DCD9CE] bg-white text-[#4B5C59] hover:bg-[#F1EFE7]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Corridor Contract & DLP Tenure Cards (DEMO Work Orders) */}
      <div className="space-y-2.5">
        {filteredCorridors.map(({ section, contractor, tenure }) => {
          const badgeStyle =
            tenure.status === 'under_contract_no_extra_spend'
              ? isDark
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-emerald-300 bg-emerald-100 text-emerald-900'
              : tenure.status === 'tenure_ended_routine_budget'
              ? isDark
                ? 'border-slate-500/40 bg-slate-700/60 text-slate-200'
                : 'border-slate-300 bg-slate-200 text-slate-800'
              : isDark
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              : 'border-amber-300 bg-amber-100 text-amber-900';

          return (
            <div key={section.id} className={`rounded-2xl border p-3.5 space-y-2.5 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="hud-mono rounded bg-[#0F766E]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#14B8A6]">
                    {section.id}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9.5px] font-extrabold ${badgeStyle}`}
                  >
                    {tenure.isUnderActiveContract ? (
                      <ShieldAlert className="h-3 w-3" />
                    ) : tenure.status === 'tenure_ended_routine_budget' ? (
                      <ShieldCheck className="h-3 w-3" />
                    ) : (
                      <ShieldQuestion className="h-3 w-3" />
                    )}
                    {tenure.isUnderActiveContract
                      ? copy.cpUnderActiveContract
                      : tenure.status === 'tenure_ended_routine_budget'
                      ? copy.cpTenureEnded
                      : copy.cpNoContractRecord}
                  </span>
                </div>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#14B8A6]">
                  DEMO
                </span>
              </div>

              <div>
                <h4 className={`text-xs font-extrabold ${titleText}`}>
                  {localizeDomainText(section.name, locale)}
                </h4>
                <p className={`text-[10.5px] ${mutedText}`}>
                  {localizeDomainText(`Ward ${section.wardNumber}`, locale)} ({localizeDomainText(section.wardName, locale)}) •{' '}
                  {contractor ? localizeDomainText(contractor.businessName, locale) : section.authority}
                </p>
              </div>

              {/* Contract Tenure Progress Bar */}
              {tenure.dlpMonths && tenure.startDateIso && tenure.expiryDateIso && (
                <div className={`rounded-xl border p-2.5 space-y-1.5 ${subBoxBg}`}>
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className={mutedText}>
                      {tenure.startDateIso} → {tenure.expiryDateIso} ({tenure.dlpMonths}m DLP)
                    </span>
                    <span className={tenure.isUnderActiveContract ? 'text-emerald-500' : mutedText}>
                      {tenure.isUnderActiveContract
                        ? `${tenure.monthsRemaining} ${copy.cpMonthsLeft} (${tenure.daysRemaining}d)`
                        : '100%'}
                    </span>
                  </div>
                  <div
                    className={`h-1.5 w-full overflow-hidden rounded-full ${
                      isDark ? 'bg-white/10' : 'bg-slate-200'
                    }`}
                  >
                    <div
                      className={`h-full rounded-full ${
                        tenure.isUnderActiveContract ? 'bg-emerald-500' : 'bg-slate-400'
                      }`}
                      style={{ width: `${Math.max(4, tenure.elapsedPct)}%` }}
                    />
                  </div>
                  <p className={`text-[10px] leading-snug ${mutedText}`}>
                    {tenure.taxpayerProtectionDetail}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => onFocusMap(section.coordinate)}
                  className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[10.5px] font-bold ${
                    isDark
                      ? 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                      : 'border-[#D4D0C5] bg-white text-[#14201E] hover:bg-[#ECEAE2]'
                  }`}
                >
                  <MapPin className="h-3 w-3 text-[#14B8A6]" />
                  {copy.cpLocateMap}
                </button>

                {tenure.isUnderActiveContract && (
                  <button
                    type="button"
                    onClick={() => onReportUnderWarranty(section)}
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 text-[10.5px] font-bold text-white hover:bg-[#0D625B]"
                  >
                    <FileWarning className="h-3 w-3" />
                    {copy.cpReportFreeWarrantyBtn}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Verified Public Davangere City Road Contractors Directory */}
      <div className={`rounded-2xl border p-3.5 space-y-3 ${cardBg}`}>
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold">
              <Building2 className="h-4 w-4 text-[#14B8A6]" />
              <span className={titleText}>{copy.cpPublicDirTitle}</span>
            </div>
            <span className="rounded-full bg-[#0F766E]/20 px-2 py-0.5 text-[9.5px] font-bold text-[#14B8A6]">
              {filteredPublicContractors.length} PUBLIC
            </span>
          </div>
          <p className={`mt-0.5 text-[10.5px] ${mutedText}`}>{copy.cpPublicDirSub}</p>
        </div>

        <div className="space-y-2">
          {filteredPublicContractors.map((pub) => (
            <div key={pub.id} className={`rounded-xl border p-3 space-y-1.5 ${subBoxBg}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  {pub.logoUrl ? (
                    <div className="flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1 shadow-xs ring-1 ring-black/15">
                      <img
                        src={pub.logoUrl}
                        alt={`${pub.shortName} logo`}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="flex h-10 w-12 shrink-0 flex-col items-center justify-center rounded-lg border border-amber-500/40 bg-[#0f242c] text-white">
                      <img
                        src={pub.authorityLogoUrl}
                        alt={pub.authority}
                        className="h-3.5 w-3.5 object-contain"
                      />
                      <span className="hud-mono text-[9px] font-black text-amber-300">
                        {pub.monogram}
                      </span>
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-[#0F766E] px-1.5 py-0.5 text-[9.5px] font-black text-white">
                        {pub.authority}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                          isDark ? 'bg-white/10 text-teal-300' : 'bg-teal-50 text-teal-800'
                        }`}
                      >
                        {pub.pavementSpec}
                      </span>
                    </div>
                    <h5 className={`mt-1 text-xs font-extrabold ${titleText}`}>{pub.contractorName}</h5>
                    <div className="text-[9.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {pub.registrationClass}
                    </div>
                  </div>
                </div>
                <span className={`shrink-0 text-[10px] font-bold ${mutedText}`}>
                  {pub.disclosedValue}
                </span>
              </div>

              <p className={`text-[10.5px] leading-snug ${titleText}`}>{pub.workScope}</p>

              <div className="flex flex-wrap gap-1">
                {pub.corridorsWorked.map((cor) => (
                  <span
                    key={cor}
                    className={`rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold ${
                      isDark
                        ? 'border-white/10 bg-white/5 text-slate-300'
                        : 'border-[#DCD9CE] bg-white text-[#4B5C59]'
                    }`}
                  >
                    {localizeDomainText(cor, locale)}
                  </span>
                ))}
              </div>

              <div className="text-[10px] font-semibold text-[#14B8A6]">{pub.standardDlpRule}</div>
              <div className={`text-[10px] ${mutedText}`}>{pub.securityDepositClause}</div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[10px]">
                <button
                  type="button"
                  onClick={() => handleCopyRti(pub)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-bold transition ${
                    copiedRtiId === pub.id
                      ? 'border-emerald-500 bg-emerald-600 text-white'
                      : isDark
                      ? 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                      : 'border-[#CBD8D5] bg-white text-[#14201E] hover:bg-[#ECEAE2]'
                  }`}
                >
                  {copiedRtiId === pub.id ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
                  {copiedRtiId === pub.id ? 'RTI Request Copied' : 'Copy RTI / AOC Paperwork Request'}
                </button>
                <a
                  href={pub.verifyPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[#0F766E]/40 bg-[#0F766E]/15 px-2 py-1 font-bold text-[#14B8A6] hover:bg-[#0F766E]/25"
                >
                  {copy.cpVerifyKpppBtn}
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
              <p className={`text-[9.5px] italic ${mutedText}`}>
                {pub.publicSourceLabel} — {pub.verificationNote}
              </p>
            </div>
          ))}
        </div>

        <div className={`rounded-xl border px-3 py-2 text-[9.5px] leading-relaxed ${subBoxBg} ${mutedText}`}>
          <strong className={titleText}>DSCL Paperwork Desk:</strong> {DSCL_OFFICIAL_OFFICE}
        </div>
      </div>
    </div>
  );
});
