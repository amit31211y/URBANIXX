'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FileCheck2,
  MapPin,
  Phone,
  Printer,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
} from 'lucide-react';
import {
  formatOfficialComplaintText,
  OFFICIAL_DAVANGERE_CHANNELS,
  type DefectBoundingBox,
  type IrcSeverityAssessment,
  type NearestRoadLookup,
} from '@/domain/roadSeverityEngine';
import type { LngLat, Locale } from '@/domain/types';
import { useTheme } from '@/i18n/ThemeContext';
import { getUrbanixCopy, localizeDomainText } from '@/i18n/urbanixUiCopy';

export interface ComplaintDossierCardProps {
  complaintId: string;
  title: string;
  description: string;
  coordinate: LngLat;
  locationLabel: string;
  photoUrl: string | null;
  photoCount: number;
  ircSeverity: IrcSeverityAssessment;
  boundingBox: DefectBoundingBox | null;
  roadLookup: NearestRoadLookup | null;
  locale: Locale;
}

export const ComplaintDossierCard = React.memo(function ComplaintDossierCard({
  complaintId,
  title,
  description,
  coordinate,
  locationLabel,
  photoUrl,
  photoCount,
  ircSeverity,
  boundingBox,
  roadLookup,
  locale,
}: ComplaintDossierCardProps) {
  const { isDark } = useTheme();
  const copy = getUrbanixCopy(locale);
  const [showAiBox, setShowAiBox] = useState(true);
  const [copied, setCopied] = useState(false);

  const timestampIso = useMemo(() => new Date().toISOString(), []);

  const plainDossierText = useMemo(
    () =>
      formatOfficialComplaintText({
        complaintId,
        timestampIso,
        title,
        description,
        coordinate,
        locationLabel,
        photoCount,
        irc: ircSeverity,
        lookup: roadLookup,
      }),
    [complaintId, coordinate, description, ircSeverity, locationLabel, photoCount, roadLookup, timestampIso, title]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(plainDossierText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // Fallback for non-HTTPS contexts
      const ta = document.createElement('textarea');
      ta.value = plainDossierText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    }
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=760,height=920');
    if (!win) return;
    const escaped = plainDossierText
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    win.document.write(`<!doctype html>
<html>
<head>
  <title>URBANIX Dossier — ${complaintId}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; padding: 28px; color: #14201E; background: #fff; }
    h1 { font-size: 18px; margin: 0 0 6px; color: #0F766E; }
    .meta { font-size: 12px; color: #4B5C59; margin-bottom: 16px; }
    img { max-width: 100%; max-height: 280px; border-radius: 10px; border: 1px solid #cbd5e1; margin-bottom: 16px; object-fit: cover; }
    pre { white-space: pre-wrap; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; background: #f8fafc; padding: 16px; border-radius: 10px; border: 1px solid #e2e8f0; line-height: 1.55; }
  </style>
</head>
<body>
  <h1>URBANIX • ROADTRACE Official Civic Evidence Dossier</h1>
  <div class="meta">Generated on ${new Date().toLocaleString()} · Reference ${complaintId}</div>
  ${photoUrl ? `<img src="${photoUrl}" alt="Road defect evidence" />` : ''}
  <pre>${escaped}</pre>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  const tierLabel =
    ircSeverity.tier === 'large'
      ? copy.cpIrcLarge
      : ircSeverity.tier === 'small'
      ? copy.cpIrcSmall
      : copy.cpIrcMedium;

  const tierColors =
    ircSeverity.tier === 'large'
      ? {
          stroke: '#F43F5E',
          fill: 'rgba(244,63,94,0.16)',
          badge: isDark
            ? 'border-rose-500/45 bg-rose-950/60 text-rose-200'
            : 'border-rose-300 bg-rose-50 text-rose-800',
        }
      : ircSeverity.tier === 'small'
      ? {
          stroke: '#14B8A6',
          fill: 'rgba(20,184,166,0.16)',
          badge: isDark
            ? 'border-teal-500/45 bg-teal-950/60 text-teal-200'
            : 'border-teal-300 bg-teal-50 text-teal-800',
        }
      : {
          stroke: '#F59E0B',
          fill: 'rgba(245,158,11,0.16)',
          badge: isDark
            ? 'border-amber-500/45 bg-amber-950/60 text-amber-200'
            : 'border-amber-300 bg-amber-50 text-amber-800',
        };

  const warranty = roadLookup?.warranty ?? null;
  const warrantyBadgeClass =
    warranty?.status === 'active'
      ? isDark
        ? 'border-emerald-500/45 bg-emerald-950/50 text-emerald-200'
        : 'border-emerald-300 bg-emerald-50 text-emerald-900'
      : warranty?.status === 'expired'
      ? isDark
        ? 'border-slate-500/40 bg-slate-800/70 text-slate-200'
        : 'border-slate-300 bg-slate-100 text-slate-800'
      : isDark
      ? 'border-amber-500/35 bg-amber-950/35 text-amber-200'
      : 'border-amber-200 bg-amber-50 text-amber-900';

  const cardSurface = isDark
    ? 'border-teal-500/35 bg-[#0D1C1A] text-[#EEF5F3]'
    : 'border-[#0F766E]/35 bg-[#F4FAF9] text-[#14201E]';
  const innerSurface = isDark
    ? 'border-white/10 bg-[#0A1413]'
    : 'border-[#D7E6E3] bg-white';
  const mutedText = isDark ? 'text-slate-400' : 'text-[#526562]';
  const strongText = isDark ? 'text-white' : 'text-[#14201E]';

  return (
    <div className={`rounded-2xl border p-3.5 space-y-3 ${cardSurface}`}>
      {/* Header Strip */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0F766E] px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-white">
              <FileCheck2 className="h-3 w-3" />
              {copy.cpDossierReadyBadge}
            </span>
            <span className="hud-mono text-[10.5px] font-bold text-[#14B8A6]">{complaintId}</span>
          </div>
          <h4 className={`mt-1 text-xs font-extrabold ${strongText}`}>{copy.cpDossierTitle}</h4>
        </div>

        <span className={`shrink-0 rounded-lg border px-2 py-0.5 text-[10px] font-extrabold ${tierColors.badge}`}>
          {tierLabel}
        </span>
      </div>

      {/* Annotated Photo + Toggleable SVG Bounding Box */}
      {photoUrl && (
        <div className={`relative overflow-hidden rounded-xl border ${isDark ? 'border-white/12' : 'border-[#CBD8D5]'}`}>
          <img
            src={photoUrl}
            alt="Annotated road defect evidence"
            className="h-44 w-full object-cover"
          />
          {showAiBox && boundingBox && (
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-label="AI defect highlight overlay"
            >
              <rect
                x={boundingBox.xPct}
                y={boundingBox.yPct}
                width={boundingBox.wPct}
                height={boundingBox.hPct}
                rx="1.6"
                fill={tierColors.fill}
                stroke={tierColors.stroke}
                strokeWidth="1.2"
                strokeDasharray="3 1.5"
              />
              {/* Crisp corner brackets */}
              <path
                d={`M ${boundingBox.xPct} ${boundingBox.yPct + 5} L ${boundingBox.xPct} ${boundingBox.yPct} L ${boundingBox.xPct + 5} ${boundingBox.yPct}`}
                fill="none"
                stroke={tierColors.stroke}
                strokeWidth="1.8"
              />
              <path
                d={`M ${boundingBox.xPct + boundingBox.wPct - 5} ${boundingBox.yPct} L ${boundingBox.xPct + boundingBox.wPct} ${boundingBox.yPct} L ${boundingBox.xPct + boundingBox.wPct} ${boundingBox.yPct + 5}`}
                fill="none"
                stroke={tierColors.stroke}
                strokeWidth="1.8"
              />
              <path
                d={`M ${boundingBox.xPct} ${boundingBox.yPct + boundingBox.hPct - 5} L ${boundingBox.xPct} ${boundingBox.yPct + boundingBox.hPct} L ${boundingBox.xPct + 5} ${boundingBox.yPct + boundingBox.hPct}`}
                fill="none"
                stroke={tierColors.stroke}
                strokeWidth="1.8"
              />
              <path
                d={`M ${boundingBox.xPct + boundingBox.wPct - 5} ${boundingBox.yPct + boundingBox.hPct} L ${boundingBox.xPct + boundingBox.wPct} ${boundingBox.yPct + boundingBox.hPct} L ${boundingBox.xPct + boundingBox.wPct} ${boundingBox.yPct + boundingBox.hPct - 5}`}
                fill="none"
                stroke={tierColors.stroke}
                strokeWidth="1.8"
              />
            </svg>
          )}

          {showAiBox && boundingBox && (
            <div
              className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white"
              style={{ borderLeft: `3px solid ${tierColors.stroke}` }}
            >
              {boundingBox.label}
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowAiBox((v) => !v)}
            className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/75 px-2 py-1 text-[10px] font-bold text-white hover:bg-black/90"
          >
            {showAiBox ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            {showAiBox ? copy.cpShowRawPhoto : copy.cpShowAiBox}
          </button>
        </div>
      )}

      {/* IRC:82 Engineering Dimensions & Prescribed Repair */}
      <div className={`rounded-xl border p-2.5 text-[11px] space-y-1.5 ${innerSurface}`}>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className={`block text-[10px] font-semibold ${mutedText}`}>{copy.cpIrcDepth}</span>
            <span className={`hud-mono font-bold ${strongText}`}>{ircSeverity.depthGuidelineMm}</span>
          </div>
          <div>
            <span className={`block text-[10px] font-semibold ${mutedText}`}>{copy.cpIrcWidth}</span>
            <span className={`hud-mono font-bold ${strongText}`}>{ircSeverity.diameterGuidelineMm}</span>
          </div>
        </div>
        <div>
          <span className={`text-[10px] font-bold uppercase tracking-wide ${mutedText}`}>
            {copy.cpIrcRepairMethod}:
          </span>{' '}
          <span className={strongText}>{ircSeverity.repairMethod}</span>
        </div>
        <div className={`text-[10px] italic ${mutedText}`}>{copy.cpIrcAdvisory}</div>
      </div>

      {/* Automatic Road Construction Warranty (DLP) Status Banner */}
      <div className={`rounded-xl border p-2.5 text-[11px] space-y-1 ${warrantyBadgeClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-1.5 font-extrabold">
          <span className="inline-flex items-center gap-1.5">
            {warranty?.status === 'active' ? (
              <ShieldAlert className="h-3.5 w-3.5 text-emerald-500" />
            ) : warranty?.status === 'expired' ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <ShieldQuestion className="h-3.5 w-3.5 text-amber-500" />
            )}
            {warranty?.status === 'active'
              ? `${copy.cpWarrantyActive} · ${warranty.monthsRemaining} ${copy.cpMonthsLeft}`
              : warranty?.status === 'expired'
              ? copy.cpWarrantyExpired
              : copy.cpWarrantyUnlinked}
          </span>
          {warranty?.expiryDateIso && (
            <span className="hud-mono text-[10px] opacity-90">
              {warranty.completionDate} → {warranty.expiryDateIso}
            </span>
          )}
        </div>
        <p className="text-[10.5px] leading-snug opacity-95">
          {warranty?.recommendation ??
            'Pin is outside seeded Davangere corridors; Ward Engineer inspection will match KPPP contract.'}
        </p>
      </div>

      {/* Structured Contract & Location Grid */}
      <div className={`grid grid-cols-2 gap-2 rounded-xl border p-2.5 text-[10.5px] ${innerSurface}`}>
        <div className="min-w-0">
          <div className={mutedText}>GPS / Ward</div>
          <div className={`flex items-center gap-1 truncate font-bold ${strongText}`}>
            <MapPin className="h-3 w-3 shrink-0 text-[#14B8A6]" />
            <span className="truncate">
              {roadLookup
                ? `${roadLookup.section.id} · ${localizeDomainText(`Ward ${roadLookup.section.wardNumber}`, locale)}`
                : localizeDomainText(locationLabel, locale)}
            </span>
          </div>
          <div className={`hud-mono text-[9.5px] ${mutedText}`}>
            {coordinate[1].toFixed(5)}°N, {coordinate[0].toFixed(5)}°E
          </div>
        </div>

        <div className="min-w-0">
          <div className={mutedText}>{copy.cpDossierPavement}</div>
          <div className={`truncate font-bold ${strongText}`}>
            {localizeDomainText(warranty?.pavementLabel ?? 'Pending Inspection', locale)}
          </div>
        </div>

        <div className="min-w-0">
          <div className={mutedText}>{copy.cpDossierOfficerRole}</div>
          <div className={`truncate font-semibold ${strongText}`}>
            {roadLookup?.section.responsibleOfficerRole ?? 'DCC Assistant Executive Engineer'}
          </div>
        </div>

        <div className="min-w-0">
          <div className={mutedText}>{copy.cpDossierTenderWo}</div>
          <div className={`hud-mono truncate font-bold ${strongText}`}>
            {roadLookup?.contractor
              ? `${roadLookup.contractor.tenderRef} · ${roadLookup.contractor.workOrderId}`
              : roadLookup?.section.workOrderId ?? 'Not linked'}
          </div>
          {roadLookup?.contractor && (
            <div className={`truncate text-[9.5px] ${mutedText}`}>
              {localizeDomainText(roadLookup.contractor.businessName, locale)}
            </div>
          )}
        </div>
      </div>

      {/* Action Buttons: Copy for DCC/1902 & Print/PDF */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-bold transition ${
            copied
              ? 'border-emerald-500 bg-emerald-600 text-white'
              : isDark
              ? 'border-teal-500/40 bg-teal-950/40 text-teal-200 hover:bg-teal-900/50'
              : 'border-[#0F766E]/40 bg-white text-[#0F766E] hover:bg-[#E6F4F1]'
          }`}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? copy.cpDossierCopied : copy.cpDossierCopyBtn}
        </button>

        <button
          type="button"
          onClick={handlePrint}
          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-bold transition ${
            isDark
              ? 'border-white/15 bg-white/5 text-white hover:bg-white/10'
              : 'border-[#CBD8D5] bg-white text-[#14201E] hover:bg-[#ECEAE2]'
          }`}
        >
          <Printer className="h-3.5 w-3.5 text-[#14B8A6]" />
          {copy.cpDossierPrintBtn}
        </button>
      </div>

      {/* Official Davangere Escalation Reference */}
      <div className={`flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[10px] ${isDark ? 'border-white/10' : 'border-[#D7E6E3]'}`}>
        <span className={`font-semibold ${mutedText}`}>{copy.cpDossierChannelsTitle}:</span>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`tel:${OFFICIAL_DAVANGERE_CHANNELS.dccHelplineWhatsapp}`}
            className="inline-flex items-center gap-1 rounded-md bg-[#0F766E]/15 px-1.5 py-0.5 font-bold text-[#14B8A6] hover:underline"
          >
            <Phone className="h-2.5 w-2.5" />
            DCC {OFFICIAL_DAVANGERE_CHANNELS.dccHelplineWhatsapp}
          </a>
          <a
            href={`tel:${OFFICIAL_DAVANGERE_CHANNELS.janaspandanaHelpline}`}
            className="inline-flex items-center gap-1 rounded-md bg-[#0F766E]/15 px-1.5 py-0.5 font-bold text-[#14B8A6] hover:underline"
          >
            <Phone className="h-2.5 w-2.5" />
            iPGRS {OFFICIAL_DAVANGERE_CHANNELS.janaspandanaHelpline}
          </a>
        </div>
        <p className={`w-full text-[9.5px] ${mutedText}`}>{copy.cpDossierDemoNote}</p>
      </div>
    </div>
  );
});
