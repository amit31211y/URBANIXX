'use client';

import React, { useMemo, useState } from 'react';
import {
  Building2,
  Clock,
  ExternalLink,
  FileCheck2,
  Globe,
  Hospital,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Search,
  ShieldCheck,
  Siren,
  Zap,
} from 'lucide-react';
import {
  OFFICIAL_DAVANGERE_RECORDS,
  type OfficialRecordCategory,
} from '@/data/davangereOfficialRecords';
import { PUBLIC_DAVANGERE_CONTRACTORS } from '@/domain/davangereContractorsRegistry';
import type { Locale } from '@/domain/types';
import { useTheme } from '@/i18n/ThemeContext';

interface OfficialRecordsPortalProps {
  locale: Locale;
  onOpenLeaderboard: () => void;
}

function toTel(num: string): string {
  return `tel:${num.replace(/[^\d+]/g, '')}`;
}

export function OfficialRecordsPortal({
  locale,
  onOpenLeaderboard,
}: OfficialRecordsPortalProps) {
  const { isDark } = useTheme();
  const [category, setCategory] = useState<'all' | OfficialRecordCategory>('all');
  const [query, setQuery] = useState('');

  const ui = useMemo(() => {
    if (locale === 'kn') {
      return {
        eyebrow: 'ದಾವಣಗೆರೆ ಅಧಿಕೃತ ದಾಖಲೆಗಳು ಮತ್ತು ಸಹಾಯವಾಣಿ ಕೋಶ',
        title: 'ಅಧಿಕೃತ ದಾವಣಗೆರೆ ಸಂಪರ್ಕಗಳು, ಆಸ್ಪತ್ರೆಗಳು ಮತ್ತು ಸಾರ್ವಜನಿಕ ಪೋರ್ಟಲ್‌ಗಳು',
        subtitle:
          'ಯಾವುದೇ ನಕಲಿ ಸಂಖ್ಯೆಗಳಿಲ್ಲ — ಎಲ್ಲಾ ದೂರವಾಣಿ ಸಂಖ್ಯೆಗಳು, ವಿಳಾಸಗಳು ಮತ್ತು ಸರ್ಕಾರಿ ಪೋರ್ಟಲ್‌ಗಳು ಅಧಿಕೃತ ದಾವಣಗೆರೆ ನಗರ ಪಾಲಿಕೆ, ಡಿಎಸ್‌ಸಿಎಲ್, ಆಸ್ಪತ್ರೆ ಮತ್ತು ಕರ್ನಾಟಕ ಸರ್ಕಾರದ ದಾಖಲೆಗಳಿಂದ ಪರಿಶೀಲಿಸಲ್ಪಟ್ಟಿವೆ.',
        all: 'ಎಲ್ಲಾ ದಾಖಲೆಗಳು',
        municipal: 'ಮಹಾನಗರ ಪಾಲಿಕೆ & DSCL',
        hospitals: '24×7 ಆಸ್ಪತ್ರೆಗಳು',
        emergency: '108 · 112 · ಪೊಲೀಸ್',
        transit: 'KSRTC · BESCOM · PWD · NHAI',
        portals: 'ಸರ್ಕಾರಿ ಪೋರ್ಟಲ್‌ಗಳು',
        search: 'ಕಚೇರಿ, ಆಸ್ಪತ್ರೆ, ಸಂಖ್ಯೆ ಅಥವಾ ವಿಳಾಸ ಹುಡುಕಿ...',
        callNow: 'ಕರೆ ಮಾಡಿ',
        openPortal: 'ಅಧಿಕೃತ ಪೋರ್ಟಲ್',
        verifiedBadge: 'ಪರಿಶೀಲಿತ ಅಧಿಕೃತ ದಾಖಲೆ',
        openArena: 'ಗುತ್ತಿಗೆದಾರರ ಲೀಡರ್‌ಬೋರ್ಡ್ ತೆರೆಯಿರಿ →',
      };
    }
    if (locale === 'hi') {
      return {
        eyebrow: 'दावणगेरे आधिकारिक रिकॉर्ड एवं हेल्पलाइन डायरेक्टरी',
        title: 'प्रामाणिक दावणगेरे संपर्क, 24×7 अस्पताल और सरकारी पोर्टल',
        subtitle:
          'कोई नकली नंबर नहीं — सभी फोन नंबर, पते और सरकारी पोर्टल दावणगेरे नगर निगम, डीएससीएल, अस्पताल और कर्नाटक सरकार के आधिकारिक रिकॉर्ड से सत्यापित हैं।',
        all: 'सभी रिकॉर्ड',
        municipal: 'नगर निगम व DSCL',
        hospitals: '24×7 अस्पताल',
        emergency: '108 · 112 · पुलिस',
        transit: 'KSRTC · BESCOM · PWD · NHAI',
        portals: 'सरकारी पोर्टल',
        search: 'कार्यालय, अस्पताल, नंबर या पता खोजें...',
        callNow: 'कॉल करें',
        openPortal: 'आधिकारिक पोर्टल',
        verifiedBadge: 'सत्यापित आधिकारिक रिकॉर्ड',
        openArena: 'ठेकेदार लीडरबोर्ड खोलें →',
      };
    }
    return {
      eyebrow: 'DAVANGERE OFFICIAL PUBLIC RECORDS & DIRECTORY',
      title: 'Verified Davangere Contacts, 24×7 Hospitals & Government Portals',
      subtitle:
        '100% authentic, publicly verified Davangere City Corporation (DCC), Smart City (DSCL), Hospital Emergency Desks, Police, KSRTC, BESCOM, PWD, NHAI & KPPP records — zero fake or placeholder numbers.',
      all: 'All Records',
      municipal: 'Municipal & DSCL',
      hospitals: '24×7 Hospitals',
      emergency: '108 · 112 · Police',
      transit: 'KSRTC · BESCOM · PWD · NHAI',
      portals: 'Official Portals',
      search: 'Search office, hospital, phone number or address...',
      callNow: 'Call',
      openPortal: 'Official Portal',
      verifiedBadge: 'VERIFIED OFFICIAL RECORD',
      openArena: 'Open Contractor Leaderboard →',
    };
  }, [locale]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OFFICIAL_DAVANGERE_RECORDS.filter((rec) => {
      if (category !== 'all' && rec.category !== category) return false;
      if (!q) return true;
      return (
        rec.name.toLowerCase().includes(q) ||
        rec.knName.toLowerCase().includes(q) ||
        rec.hiName.toLowerCase().includes(q) ||
        rec.roleOrService.toLowerCase().includes(q) ||
        rec.primaryPhone.toLowerCase().includes(q) ||
        rec.address.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const pageBg = isDark ? 'bg-[#0b1116] text-[#eef3f5]' : 'bg-[#f4f7f8] text-[#1f3038]';
  const cardCls = isDark
    ? 'border-white/10 bg-[#121c24] text-[#eef3f5]'
    : 'border-[#1f3038]/12 bg-white text-[#1f3038]';
  const subtleCls = isDark
    ? 'border-white/10 bg-[#0d151c] text-slate-300'
    : 'border-[#1f3038]/10 bg-[#f7f9fa] text-[#3a4b53]';

  const catIcon = (cat: OfficialRecordCategory) => {
    switch (cat) {
      case 'municipal':
        return Building2;
      case 'hospitals':
        return Hospital;
      case 'emergency':
        return Siren;
      case 'transit_utilities':
        return Zap;
      case 'portals':
        return Globe;
    }
  };

  return (
    <div className={`fast-scroll h-full w-full ${pageBg}`}>
      <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* HEADER */}
        <div
          className={`rounded-2xl border p-5 sm:p-6 ${
            isDark
              ? 'border-teal-500/25 bg-gradient-to-br from-[#0f1d24] via-[#121c24] to-[#0b1116]'
              : 'border-[#0d7480]/20 bg-gradient-to-br from-white via-[#eef6f7] to-white shadow-xs'
          }`}
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1 text-[11px] font-bold tracking-wider text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{ui.eyebrow}</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{ui.title}</h1>
              <p className="text-sm leading-relaxed opacity-80">{ui.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#0d7480] px-4 text-xs font-bold text-white shadow-sm hover:opacity-90 dark:bg-[#14b8a6] dark:text-[#071314]"
            >
              {ui.openArena}
            </button>
          </div>
        </div>

        {/* FILTER + SEARCH */}
        <div
          className={`flex flex-col gap-3 rounded-2xl border p-3.5 lg:flex-row lg:items-center lg:justify-between ${cardCls}`}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `${ui.all} (${OFFICIAL_DAVANGERE_RECORDS.length})` },
                { id: 'municipal', label: ui.municipal },
                { id: 'hospitals', label: ui.hospitals },
                { id: 'emergency', label: ui.emergency },
                { id: 'transit_utilities', label: ui.transit },
                { id: 'portals', label: ui.portals },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  category === tab.id
                    ? 'bg-[#0d7480] text-white dark:bg-[#14b8a6] dark:text-[#071314]'
                    : isDark
                    ? 'bg-white/5 text-slate-300 hover:bg-white/10'
                    : 'bg-[#f1f5f7] text-[#1f3038] hover:bg-[#e3eaee]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 opacity-50" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={ui.search}
              className={`h-9 w-full rounded-xl border pl-9 pr-3 text-xs focus:border-[#0d7480] focus:outline-none ${subtleCls}`}
            />
          </div>
        </div>

        {/* VERIFIED OFFICIAL CONTACTS GRID */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((rec) => {
            const Icon = catIcon(rec.category);
            const displayName =
              locale === 'kn' ? rec.knName : locale === 'hi' ? rec.hiName : rec.name;
            return (
              <div
                key={rec.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 space-y-3.5 transition hover:border-[#0d7480] ${cardCls}`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0d7480]/12 text-[#0d7480] dark:bg-[#14b8a6]/15 dark:text-[#14b8a6]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      {ui.verifiedBadge}
                    </span>
                  </div>
                  <div>
                    <h2 className="text-sm font-bold leading-snug">{displayName}</h2>
                    {locale !== 'en' && (
                      <div className="text-[11px] opacity-65">{rec.name}</div>
                    )}
                    <p className="mt-1 text-xs leading-relaxed opacity-80">{rec.roleOrService}</p>
                  </div>
                </div>

                <div className={`space-y-1.5 rounded-xl border p-3 text-xs ${subtleCls}`}>
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span>{rec.address}</span>
                  </div>
                  <div className="flex items-center gap-2 opacity-80">
                    <Clock className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span>{rec.hours}</span>
                  </div>
                  {rec.email && (
                    <a
                      href={`mailto:${rec.email}`}
                      className="flex items-center gap-2 text-[#0d7480] hover:underline dark:text-[#14b8a6]"
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{rec.email}</span>
                    </a>
                  )}
                  {rec.whatsapp && (
                    <div className="flex items-center gap-2 font-semibold text-emerald-600 dark:text-emerald-400">
                      <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                      <span className="hud-mono">Official WhatsApp: {rec.whatsapp}</span>
                    </div>
                  )}
                </div>

                {/* Click-to-Call & Official Links */}
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={toTel(rec.primaryPhone)}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0d7480] px-3 text-xs font-bold text-white hover:opacity-90 dark:bg-[#14b8a6] dark:text-[#071314]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span className="hud-mono">
                        {ui.callNow} {rec.primaryPhone}
                      </span>
                    </a>
                    {rec.secondaryPhone && (
                      <a
                        href={toTel(rec.secondaryPhone)}
                        className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold hover:border-[#0d7480] ${cardCls}`}
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span className="hud-mono">{rec.secondaryPhone}</span>
                      </a>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10.5px] opacity-70">
                    <span className="truncate">Source: {rec.verifiedSource}</span>
                    {rec.officialUrl && (
                      <a
                        href={rec.officialUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 font-bold text-[#0d7480] hover:underline dark:text-[#14b8a6]"
                      >
                        <span>{ui.openPortal}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* PUBLIC ROAD CONTRACTS & KPPP PAPERWORK INDEX */}
        <div className={`rounded-2xl border p-5 space-y-4 ${cardCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold">
                <FileCheck2 className="h-5 w-5 text-[#0d7480] dark:text-[#14b8a6]" />
                <span>Davangere Public Road Tender &amp; DLP Verification Index (KPPP / NHAI)</span>
              </h2>
              <p className="mt-0.5 text-xs opacity-75">
                Direct statutory reference to all {PUBLIC_DAVANGERE_CONTRACTORS.length} publicly
                documented Davangere road contractors and their Karnataka DLP warranty norms.
              </p>
            </div>
            <a
              href="https://kppp.karnataka.gov.in"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0d7480] px-3.5 text-xs font-bold text-white hover:opacity-90"
            >
              <span>Open KPPP Portal</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-current/12 text-[11px] uppercase tracking-wider opacity-70">
                  <th className="py-2.5 pr-4 font-bold">Contractor (Authentic)</th>
                  <th className="py-2.5 pr-4 font-bold">Authority</th>
                  <th className="py-2.5 pr-4 font-bold">Davangere Corridors</th>
                  <th className="py-2.5 pr-4 font-bold">Disclosed Value</th>
                  <th className="py-2.5 font-bold">Statutory DLP Norm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-current/10">
                {PUBLIC_DAVANGERE_CONTRACTORS.map((pub) => (
                  <tr key={pub.id} className="hover:bg-current/[0.03]">
                    <td className="py-3 pr-4 font-bold">{pub.contractorName}</td>
                    <td className="py-3 pr-4">
                      <span className="rounded bg-[#0d7480]/12 px-2 py-0.5 text-[10.5px] font-bold text-[#0d7480] dark:bg-[#14b8a6]/15 dark:text-[#14b8a6]">
                        {pub.authority}
                      </span>
                    </td>
                    <td className="py-3 pr-4 opacity-85">{pub.corridorsWorked.join(' · ')}</td>
                    <td className="py-3 pr-4 font-medium">{pub.disclosedValue}</td>
                    <td className="py-3 text-emerald-700 dark:text-emerald-400 font-semibold">
                      {pub.standardDlpRule}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
