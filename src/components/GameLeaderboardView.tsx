'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useState } from 'react';
import {
  Award,
  CalendarClock,
  Check,
  Copy,
  Crown,
  ExternalLink,
  FileText,
  MapPin,
  Medal,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  buildRtiPaperworkRequestText,
  computeContractTenureProtection,
  PUBLIC_DAVANGERE_CONTRACTORS,
  type PublicDavangereContractor,
} from '@/domain/davangereContractorsRegistry';
import {
  computeContractorPerformanceIndex,
  computeRoadReliabilityIndex,
  DEMO_CONTRACTORS,
  DEMO_ROAD_SECTIONS,
  type RoadSection,
} from '@/domain/roadtraceEngine';
import type { LngLat, Locale } from '@/domain/types';
import { useTheme } from '@/i18n/ThemeContext';
import { localizeDomainText } from '@/i18n/urbanixUiCopy';

interface GameLeaderboardViewProps {
  locale: Locale;
  onLocateRoadOnMap: (coord: LngLat) => void;
}

type ArenaTab = 'contractors' | 'corridors' | 'pilot_sandbox';
type AuthorityFilter = 'ALL' | 'DSCL' | 'NHAI' | 'DCC' | 'PWD';

interface RankedPublicContractor {
  rank: number;
  tier: 'S-TIER' | 'A-TIER' | 'B-TIER' | 'C-TIER';
  tierLabel: string;
  xpCoverageScore: number;
  contractor: PublicDavangereContractor;
  linkedSections: RoadSection[];
}

function daysSinceIso(iso: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return Math.max(1, Math.round((Date.now() - ms) / 86_400_000));
}

function getTierMeta(pub: PublicDavangereContractor): {
  tier: 'S-TIER' | 'A-TIER' | 'B-TIER' | 'C-TIER';
  tierLabel: string;
  xpCoverageScore: number;
} {
  if (pub.authority === 'NHAI') {
    return {
      tier: 'S-TIER',
      tierLabel: '15-Yr NHAI HAM O&M Warranty',
      xpCoverageScore: 98,
    };
  }
  if (pub.id === 'PUB-DVG-UIPL') {
    return {
      tier: 'S-TIER',
      tierLabel: '5–10 Yr White-Topping DLP',
      xpCoverageScore: 95,
    };
  }
  if (pub.authority === 'DSCL') {
    return {
      tier: 'A-TIER',
      tierLabel: '5-Yr DSCL Smart Road PQC DLP',
      xpCoverageScore: 91,
    };
  }
  if (pub.authority === 'DCC' && pub.typicalDlpMonths >= 60) {
    return {
      tier: 'B-TIER',
      tierLabel: '5-Yr ULB Cement Concrete DLP',
      xpCoverageScore: 84,
    };
  }
  if (pub.authority === 'DCC') {
    return {
      tier: 'B-TIER',
      tierLabel: '2–5 Yr Municipal Ward DLP',
      xpCoverageScore: 78,
    };
  }
  return {
    tier: 'C-TIER',
    tierLabel: '2–3 Yr Karnataka PWD SH DLP',
    xpCoverageScore: 74,
  };
}

function ContractorEmblem({
  contractor,
  size = 'md',
}: {
  contractor: PublicDavangereContractor;
  size?: 'sm' | 'md' | 'lg';
}) {
  const boxCls =
    size === 'lg'
      ? 'h-14 w-20 rounded-xl p-1.5'
      : size === 'sm'
      ? 'h-9 w-12 rounded-lg p-1'
      : 'h-12 w-16 rounded-xl p-1.5';

  if (contractor.logoUrl) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden bg-white shadow-sm ring-1 ring-black/15 ${boxCls}`}
        title={contractor.contractorName}
      >
        <img
          src={contractor.logoUrl}
          alt={`${contractor.shortName} official logo`}
          className="max-h-full max-w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex shrink-0 flex-col items-center justify-center overflow-hidden border border-amber-500/40 bg-gradient-to-br from-[#0f242c] via-[#132f38] to-[#0a1920] text-white shadow-sm ${boxCls}`}
      title={`${contractor.contractorName} — ${contractor.registrationClass}`}
    >
      <img
        src={contractor.authorityLogoUrl}
        alt={`${contractor.authority} seal`}
        className="h-4 w-4 object-contain opacity-95"
      />
      <span className="hud-mono mt-0.5 text-[10px] font-black tracking-wider text-amber-300">
        {contractor.monogram}
      </span>
      <span className="text-[7px] font-bold uppercase tracking-widest text-teal-200/85">
        {contractor.authority} · CL-I
      </span>
    </div>
  );
}

export function GameLeaderboardView({
  locale,
  onLocateRoadOnMap,
}: GameLeaderboardViewProps) {
  const { isDark } = useTheme();
  const [arenaTab, setArenaTab] = useState<ArenaTab>('contractors');
  const [authorityFilter, setAuthorityFilter] = useState<AuthorityFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedContractor, setSelectedContractor] = useState<RankedPublicContractor | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const labels = useMemo(() => {
    if (locale === 'kn') {
      return {
        eyebrow: 'ದಾವಣಗೆರೆ ಅಧಿಕೃತ ಗುತ್ತಿಗೆದಾರರ ಹೊಣೆಗಾರಿಕೆ ಲೀಡರ್‌ಬೋರ್ಡ್',
        title: 'ರಸ್ತೆ ಗುತ್ತಿಗೆದಾರರ ಅರೇನಾ ಮತ್ತು ಡಿಎಲ್‌ಪಿ ವಾರಂಟಿ ಟ್ರ್ಯಾಕರ್',
        subtitle:
          'ದಾವಣಗೆರೆ ನಗರದಲ್ಲಿ ರಸ್ತೆ ಕಾಮಗಾರಿ ನಡೆಸಿದ 9 ಅಧಿಕೃತ ಗುತ್ತಿಗೆದಾರರು, ಸಕ್ರಿಯ DLP ವಾರಂಟಿ ಅವಧಿ, ಮತ್ತು ಪ್ರತಿಯೊಂದು ರಸ್ತೆಯ ಮೊದಲು-ನಂತರದ ಫೋಟೋ ಪುರಾವೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.',
        tabContractors: 'ಅಧಿಕೃತ ಗುತ್ತಿಗೆದಾರರು (9)',
        tabCorridors: 'ರಸ್ತೆ ಬಾಳಿಕೆ ಪುರಾವೆ (8)',
        tabSandbox: 'ಪೈಲಟ್ CPI ಸಿಮ್ಯುಲೇಶನ್',
        searchPlaceholder: 'ಗುತ್ತಿಗೆದಾರರು, ರಸ್ತೆ ಅಥವಾ ಪ್ರಾಧಿಕಾರ ಹುಡುಕಿ...',
        inspectDossier: 'ಪೂರ್ಣ ವಿವರ ಮತ್ತು ಫೋಟೋ ನೋಡಿ',
        locateMap: '3D ನಕ್ಷೆಯಲ್ಲಿ ತೋರಿಸಿ',
        copyRti: 'RTI / KPPP ವಿನಂತಿ ನಕಲಿಸಿ',
        copied: 'ನಕಲಿಸಲಾಗಿದೆ!',
        verifyKppp: 'KPPP / ಅಧಿಕೃತ ಪೋರ್ಟಲ್',
        before: 'ಮೊದಲು',
        after: 'ನಂತರ',
        daysAgo: 'ದಿನಗಳ ಹಿಂದೆ ದುರಸ್ತಿ',
        zeroSpend: 'ಸಕ್ರಿಯ DLP ಅವಧಿ — ಸಾರ್ವಜನಿಕ ಹಣ ಉಳಿತಾಯ ರಕ್ಷಣೆ',
      };
    }
    if (locale === 'hi') {
      return {
        eyebrow: 'दावणगेरे प्रामाणिक ठेकेदार जवाबदेही लीडरबोर्ड',
        title: 'सड़क ठेकेदार अरीना और DLP वारंटी ट्रैकर',
        subtitle:
          'दावणगेरे में कार्य करने वाले 9 प्रामाणिक ठेकेदार, सक्रिय DLP वारंटी अवधि और हर सड़क क्षेत्र के पहले-बाद के सत्यापित फोटो देखें।',
        tabContractors: 'प्रामाणिक ठेकेदार (9)',
        tabCorridors: 'सड़क टिकाऊपन प्रमाण (8)',
        tabSandbox: 'पायलट CPI सिमुलेशन',
        searchPlaceholder: 'ठेकेदार, सड़क या प्राधिकरण खोजें...',
        inspectDossier: 'पूरा विवरण व फोटो देखें',
        locateMap: '3D मैप पर दिखाएं',
        copyRti: 'RTI / KPPP अनुरोध कॉपी करें',
        copied: 'कॉपी हो गया!',
        verifyKppp: 'KPPP / आधिकारिक पोर्टल',
        before: 'पहले',
        after: 'बाद में',
        daysAgo: 'दिन पहले मरम्मत',
        zeroSpend: 'सक्रिय DLP वारंटी — शून्य अतिरिक्त सरकारी खर्च',
      };
    }
    return {
      eyebrow: 'DAVANGERE AUTHENTIC CONTRACTORS ARENA',
      title: 'Contractor Accountability Leaderboard & DLP Warranty Tracker',
      subtitle:
        'Explore all 9 publicly documented Davangere road contractors, Karnataka Defect Liability Period (DLP) taxpayer protection rules, and verified matched Before & After corridor proof.',
      tabContractors: 'Authentic Contractors (9)',
      tabCorridors: 'Corridor Durability Proof (8)',
      tabSandbox: 'Pilot CPI Telemetry (DEMO)',
      searchPlaceholder: 'Search contractor, Davangere corridor, DSCL / NHAI / DCC / PWD...',
      inspectDossier: 'Inspect Work & Proof',
      locateMap: 'Locate in 3D Map',
      copyRti: 'Copy Official RTI / KPPP Request',
      copied: 'Copied to Clipboard',
      verifyKppp: 'Verify on KPPP / Official Portal',
      before: 'BEFORE',
      after: 'AFTER',
      daysAgo: 'days since completion',
      zeroSpend: 'Active DLP Warranty Shield — Zero Extra Taxpayer Spend',
    };
  }, [locale]);

  const rankedContractors = useMemo<RankedPublicContractor[]>(() => {
    const base = PUBLIC_DAVANGERE_CONTRACTORS.map((contractor) => {
      const meta = getTierMeta(contractor);
      const linkedSections = DEMO_ROAD_SECTIONS.filter((s) =>
        contractor.linkedRoadSectionIds.includes(s.id)
      );
      return {
        rank: 0,
        tier: meta.tier,
        tierLabel: meta.tierLabel,
        xpCoverageScore: meta.xpCoverageScore,
        contractor,
        linkedSections,
      };
    });
    base.sort((a, b) => b.xpCoverageScore - a.xpCoverageScore);
    return base.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, []);

  const filteredContractors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rankedContractors.filter((item) => {
      if (authorityFilter !== 'ALL' && item.contractor.authority !== authorityFilter) return false;
      if (!q) return true;
      return (
        item.contractor.contractorName.toLowerCase().includes(q) ||
        item.contractor.authority.toLowerCase().includes(q) ||
        item.contractor.workScope.toLowerCase().includes(q) ||
        item.contractor.corridorsWorked.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [authorityFilter, rankedContractors, searchQuery]);

  const topThreePodium = rankedContractors.slice(0, 3);

  const rankedCorridors = useMemo(() => {
    return [...DEMO_ROAD_SECTIONS]
      .map((section) => {
        const rri = computeRoadReliabilityIndex(section);
        const linkedPublic =
          PUBLIC_DAVANGERE_CONTRACTORS.find((c) => c.linkedRoadSectionIds.includes(section.id)) ??
          null;
        const tenure = computeContractTenureProtection({ section, contractor: null });
        return { section, rri, linkedPublic, tenure };
      })
      .sort((a, b) => (b.rri.score ?? -1) - (a.rri.score ?? -1));
  }, []);

  const handleCopyRti = async (pub: PublicDavangereContractor) => {
    try {
      await navigator.clipboard?.writeText(buildRtiPaperworkRequestText(pub));
      setCopiedId(pub.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === pub.id ? null : prev)), 2500);
    } catch {
      // ignore clipboard denial in headless browsers
    }
  };

  const pageBg = isDark ? 'bg-[#0b1116] text-[#eef3f5]' : 'bg-[#f4f7f8] text-[#1f3038]';
  const surfaceCard = isDark
    ? 'border-white/10 bg-[#121c24] text-[#eef3f5]'
    : 'border-[#1f3038]/12 bg-white text-[#1f3038]';
  const subtleBox = isDark
    ? 'border-white/10 bg-[#0d151c] text-slate-300'
    : 'border-[#1f3038]/10 bg-[#f7f9fa] text-[#3a4b53]';

  const tierPillStyle = (tier: RankedPublicContractor['tier']) => {
    if (tier === 'S-TIER')
      return 'bg-amber-500/15 text-amber-600 ring-1 ring-amber-500/35 dark:text-amber-300';
    if (tier === 'A-TIER')
      return 'bg-teal-500/15 text-teal-700 ring-1 ring-teal-500/35 dark:text-teal-300';
    if (tier === 'B-TIER')
      return 'bg-sky-500/15 text-sky-700 ring-1 ring-sky-500/35 dark:text-sky-300';
    return 'bg-slate-500/15 text-slate-700 ring-1 ring-slate-500/30 dark:text-slate-300';
  };

  return (
    <div className={`fast-scroll h-full w-full ${pageBg}`}>
      <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* HERO BANNER */}
        <div
          className={`relative overflow-hidden rounded-2xl border p-5 sm:p-6 ${
            isDark
              ? 'border-teal-500/25 bg-gradient-to-br from-[#0f1d24] via-[#121c24] to-[#0b1116]'
              : 'border-[#0d7480]/20 bg-gradient-to-br from-white via-[#eef6f7] to-white shadow-xs'
          }`}
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0d7480]/12 px-3 py-1 text-[11px] font-bold tracking-wider text-[#0d7480] dark:bg-[#14b8a6]/15 dark:text-[#14b8a6]">
                <Trophy className="h-3.5 w-3.5" />
                <span>{labels.eyebrow}</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{labels.title}</h1>
              <p className="text-sm leading-relaxed opacity-80">{labels.subtitle}</p>
            </div>

            {/* Summary KPI Badges */}
            <div className="grid grid-cols-3 gap-2.5 sm:w-auto">
              <div className={`rounded-xl border px-3.5 py-2.5 text-center ${surfaceCard}`}>
                <div className="hud-mono text-xl font-bold text-[#0d7480] dark:text-[#14b8a6]">
                  {PUBLIC_DAVANGERE_CONTRACTORS.length}
                </div>
                <div className="text-[11px] font-medium opacity-75">Real Firms</div>
              </div>
              <div className={`rounded-xl border px-3.5 py-2.5 text-center ${surfaceCard}`}>
                <div className="hud-mono text-xl font-bold text-emerald-600 dark:text-emerald-400">
                  {DEMO_ROAD_SECTIONS.length}
                </div>
                <div className="text-[11px] font-medium opacity-75">Corridors</div>
              </div>
              <div className={`rounded-xl border px-3.5 py-2.5 text-center ${surfaceCard}`}>
                <div className="hud-mono text-xl font-bold text-amber-600 dark:text-amber-400">
                  16
                </div>
                <div className="text-[11px] font-medium opacity-75">B/A Photos</div>
              </div>
            </div>
          </div>

          {/* Arena Sub-Tabs */}
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-current/10 pt-4">
            {(
              [
                { id: 'contractors', label: labels.tabContractors, icon: Trophy },
                { id: 'corridors', label: labels.tabCorridors, icon: Award },
                { id: 'pilot_sandbox', label: labels.tabSandbox, icon: Sparkles },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = arenaTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setArenaTab(t.id)}
                  className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-bold transition sm:text-sm ${
                    active
                      ? 'bg-[#0d7480] text-white shadow-sm dark:bg-[#14b8a6] dark:text-[#071314]'
                      : isDark
                      ? 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
                      : 'bg-white text-[#1f3038] ring-1 ring-[#1f3038]/12 hover:bg-[#ecf0f2]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: AUTHENTIC DAVANGERE CONTRACTORS GAME ARENA (9 REAL FIRMS) */}
        {arenaTab === 'contractors' && (
          <div className="space-y-6">
            {/* TOP 3 GAME PODIUM */}
            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider opacity-80">
                  <Crown className="h-4 w-4 text-amber-500" />
                  <span>Top Flagship Infrastructure &amp; Warranty Coverage Podium</span>
                </h2>
                <span className="text-xs opacity-70">
                  Ranked by documented public scope &amp; statutory DLP/O&amp;M warranty duration
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {topThreePodium.map((item, idx) => {
                  const medalTheme =
                    idx === 0
                      ? {
                          ring: 'border-amber-400/60 ring-1 ring-amber-400/25',
                          badge: 'bg-amber-500 text-slate-950',
                          label: `#1 GOLD · ${item.contractor.authority} FLAGSHIP`,
                        }
                      : idx === 1
                      ? {
                          ring: 'border-slate-400/50 ring-1 ring-slate-400/20',
                          badge: 'bg-slate-200 text-slate-950',
                          label: `#2 SILVER · ${item.contractor.authority} PSU / HAM`,
                        }
                      : {
                          ring: 'border-amber-700/50 ring-1 ring-amber-700/20',
                          badge: 'bg-amber-700 text-white',
                          label: `#3 BRONZE · ${item.contractor.authority} SMART CITY`,
                        };
                  const heroSection = item.linkedSections[0] ?? null;

                  return (
                    <button
                      key={item.contractor.id}
                      type="button"
                      onClick={() => setSelectedContractor(item)}
                      className={`group flex flex-col justify-between overflow-hidden rounded-2xl border text-left transition hover:-translate-y-0.5 hover:shadow-lg ${surfaceCard} ${medalTheme.ring}`}
                    >
                      {heroSection?.afterPhotoUrl && (
                        <div className="relative h-40 w-full overflow-hidden bg-slate-900">
                          <img
                            src={heroSection.afterPhotoUrl}
                            alt={heroSection.name}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15" />
                          <span
                            className={`absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black tracking-wide shadow-sm ${medalTheme.badge}`}
                          >
                            <Medal className="h-3 w-3" />
                            {medalTheme.label}
                          </span>
                          <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-2 py-1 text-[10px] font-extrabold text-slate-900 shadow-sm">
                            <img
                              src={item.contractor.authorityLogoUrl}
                              alt={item.contractor.authority}
                              className="h-3.5 w-3.5 object-contain"
                            />
                            {item.contractor.authority}
                          </span>
                          <div className="absolute bottom-2.5 left-3 right-3 flex items-end gap-2.5 text-white">
                            <ContractorEmblem contractor={item.contractor} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-bold">
                                {item.contractor.contractorName}
                              </div>
                              <div className="truncate text-[10.5px] font-medium text-teal-200">
                                {item.contractor.registrationClass}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-1 flex-col justify-between space-y-3 p-4">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10.5px] font-extrabold ${tierPillStyle(item.tier)}`}
                            >
                              {item.tier}
                            </span>
                            <span className="hud-mono text-xs font-bold text-[#0d7480] dark:text-[#14b8a6]">
                              DLP Shield {item.xpCoverageScore}/100
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-current/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#0d7480] to-emerald-500"
                              style={{ width: `${item.xpCoverageScore}%` }}
                            />
                          </div>
                          <p className="line-clamp-2 text-xs opacity-80">
                            {item.contractor.workScope}
                          </p>
                        </div>

                        <div className="flex items-center justify-between border-t border-current/10 pt-2.5 text-xs font-semibold text-[#0d7480] dark:text-[#14b8a6]">
                          <span className="truncate">{item.tierLabel}</span>
                          <span className="shrink-0 group-hover:underline">
                            {labels.inspectDossier} →
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* FILTER BAR */}
            <div
              className={`flex flex-col gap-3 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${surfaceCard}`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {(['ALL', 'DSCL', 'NHAI', 'DCC', 'PWD'] as AuthorityFilter[]).map((auth) => (
                  <button
                    key={auth}
                    type="button"
                    onClick={() => setAuthorityFilter(auth)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      authorityFilter === auth
                        ? 'bg-[#0d7480] text-white dark:bg-[#14b8a6] dark:text-[#071314]'
                        : isDark
                        ? 'bg-white/5 text-slate-300 hover:bg-white/10'
                        : 'bg-[#f1f5f7] text-[#1f3038] hover:bg-[#e3eaee]'
                    }`}
                  >
                    {auth === 'ALL' ? `All Authorities (${PUBLIC_DAVANGERE_CONTRACTORS.length})` : auth}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 opacity-50" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={labels.searchPlaceholder}
                  className={`h-9 w-full rounded-xl border pl-9 pr-3 text-xs focus:border-[#0d7480] focus:outline-none ${subtleBox}`}
                />
              </div>
            </div>

            {/* COMPLETE GAME-STYLE LEADERBOARD ROSTER (ALL 9 REAL DAVANGERE CONTRACTORS) */}
            <div className="space-y-2.5">
              {filteredContractors.map((item) => {
                const { contractor, linkedSections } = item;
                const primaryRoad = linkedSections[0] ?? null;
                const daysSince = daysSinceIso(primaryRoad?.lastRepairDate ?? null);
                return (
                  <div
                    key={contractor.id}
                    onClick={() => setSelectedContractor(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedContractor(item);
                      }
                    }}
                    className={`group grid cursor-pointer grid-cols-1 items-center gap-4 rounded-2xl border p-4 transition hover:border-[#0d7480] hover:shadow-md md:grid-cols-12 ${surfaceCard}`}
                  >
                    {/* Rank + Official Company Logo / Class-I Seal + Firm Identity */}
                    <div className="flex items-center gap-3 md:col-span-5">
                      <div
                        className={`hud-mono flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-black shadow-xs ${
                          item.rank === 1
                            ? 'bg-amber-500 text-slate-950'
                            : item.rank === 2
                            ? 'bg-slate-200 text-slate-950'
                            : item.rank === 3
                            ? 'bg-amber-700 text-white'
                            : isDark
                            ? 'bg-white/10 text-white'
                            : 'bg-[#ecf0f2] text-[#1f3038]'
                        }`}
                      >
                        #{item.rank}
                      </div>
                      <ContractorEmblem contractor={contractor} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold">
                            {contractor.contractorName}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${tierPillStyle(item.tier)}`}
                          >
                            {item.tier}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-900 ring-1 ring-black/10">
                            <img
                              src={contractor.authorityLogoUrl}
                              alt={contractor.authority}
                              className="h-3 w-3 object-contain"
                            />
                            {contractor.authority}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            <ShieldCheck className="h-3 w-3" />
                            {contractor.registrationClass}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] opacity-75">
                          <span>{contractor.pavementSpec}</span>
                          {contractor.headquarters && (
                            <>
                              <span>·</span>
                              <span className="truncate">{contractor.headquarters}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Corridors Worked & Disclosed Value */}
                    <div className="space-y-1 md:col-span-4">
                      <div className="flex flex-wrap gap-1.5">
                        {contractor.corridorsWorked.slice(0, 2).map((corridor) => (
                          <span
                            key={corridor}
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${subtleBox}`}
                          >
                            {corridor}
                          </span>
                        ))}
                      </div>
                      <div className="text-[11px] opacity-75">
                        {contractor.disclosedValue}
                        {daysSince !== null && (
                          <span className="ml-2 font-semibold text-emerald-600 dark:text-emerald-400">
                            · {daysSince} {labels.daysAgo}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Warranty Bar + Action */}
                    <div className="flex items-center justify-between gap-3 md:col-span-3 md:justify-end">
                      <div className="w-36 space-y-1">
                        <div className="flex items-center justify-between text-[10.5px] font-bold">
                          <span className="opacity-75">DLP Norm</span>
                          <span className="hud-mono text-[#0d7480] dark:text-[#14b8a6]">
                            {contractor.typicalDlpMonths >= 120
                              ? `${Math.round(contractor.typicalDlpMonths / 12)} Yrs`
                              : `${contractor.typicalDlpMonths} Mo`}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-current/10">
                          <div
                            className="h-full rounded-full bg-[#0d7480] dark:bg-[#14b8a6]"
                            style={{ width: `${item.xpCoverageScore}%` }}
                          />
                        </div>
                      </div>
                      <span className="inline-flex h-9 shrink-0 items-center rounded-xl bg-[#0d7480]/12 px-3 text-xs font-bold text-[#0d7480] transition group-hover:bg-[#0d7480] group-hover:text-white dark:bg-[#14b8a6]/15 dark:text-[#14b8a6] dark:group-hover:bg-[#14b8a6] dark:group-hover:text-[#071314]">
                        {labels.inspectDossier}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Fairness & Transparency Disclosure */}
            <div
              className={`flex items-start gap-3 rounded-2xl border p-4 text-xs leading-relaxed ${subtleBox}`}
            >
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0d7480] dark:text-[#14b8a6]" />
              <div>
                <strong>Authentic Public Directory &amp; Zero-Defamation Standard:</strong> Every
                company listed above is a real contractor documented in Davanagere Smart City
                Limited (DSCL), Karnataka e-Procurement (KPPP), NHAI NH-48, or Karnataka PWD public
                notices. Rankings reflect documented project scale &amp; statutory Karnataka DLP /
                HAM warranty coverage — never fabricated defect penalties. Always verify exact live
                Award of Contract (AOC) and Completion Certificate dates on{' '}
                <a
                  href="https://kppp.karnataka.gov.in"
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-[#0d7480] underline dark:text-[#14b8a6]"
                >
                  kppp.karnataka.gov.in
                </a>
                .
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ALL 8 CORRIDORS WITH UNIQUE VERIFIED MATCHED BEFORE & AFTER PHOTOS */}
        {arenaTab === 'corridors' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {rankedCorridors.map(({ section, rri, linkedPublic, tenure }, index) => {
              const daysAgo = daysSinceIso(section.lastRepairDate);
              return (
                <div
                  key={section.id}
                  className={`flex flex-col justify-between overflow-hidden rounded-2xl border p-4 space-y-3.5 ${surfaceCard}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="hud-mono rounded-md bg-[#0d7480]/12 px-2 py-0.5 text-[11px] font-bold text-[#0d7480] dark:bg-[#14b8a6]/15 dark:text-[#14b8a6]">
                          #{index + 1} · {section.id}
                        </span>
                        <span className="text-xs opacity-70">
                          Ward {section.wardNumber} · {localizeDomainText(section.wardName, locale)}
                        </span>
                      </div>
                      <h3 className="mt-1 text-base font-bold leading-snug">
                        {localizeDomainText(section.name, locale)}
                      </h3>
                      <p className="text-xs opacity-75">
                        {linkedPublic
                          ? `Documented Corridor Contractor: ${linkedPublic.contractorName}`
                          : section.authority}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <div
                        className={`hud-mono rounded-xl px-2.5 py-1 text-sm font-black ${
                          rri.score === null
                            ? 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                            : rri.score >= 75
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : rri.score >= 58
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {rri.score !== null ? `RRI ${rri.score}` : 'Pending 60d'}
                      </div>
                      {daysAgo !== null && (
                        <div className="mt-0.5 text-[10.5px] opacity-70">
                          {daysAgo}d since work
                        </div>
                      )}
                    </div>
                  </div>

                  {/* MATCHED UNIQUE DAYTIME BEFORE & AFTER PHOTO PAIR */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className={`overflow-hidden rounded-xl border ${subtleBox}`}>
                      <img
                        src={section.beforePhotoUrl ?? '/real-media/roadtrace/avk-road-before.jpg'}
                        alt={`${section.name} before repair`}
                        className="h-36 w-full object-cover sm:h-40"
                        loading="lazy"
                      />
                      <div className="flex items-center justify-between px-2.5 py-1.5 text-[10.5px] font-bold">
                        <span className="text-rose-600 dark:text-rose-400">{labels.before}</span>
                        <span className="hud-mono opacity-75">{section.beforePhotoDate ?? 'Logged'}</span>
                      </div>
                    </div>
                    <div className={`overflow-hidden rounded-xl border ${subtleBox}`}>
                      <img
                        src={section.afterPhotoUrl ?? '/real-media/roadtrace/avk-road-after.jpg'}
                        alt={`${section.name} after repair`}
                        className="h-36 w-full object-cover sm:h-40"
                        loading="lazy"
                      />
                      <div className="flex items-center justify-between px-2.5 py-1.5 text-[10.5px] font-bold">
                        <span className="text-emerald-600 dark:text-emerald-400">{labels.after}</span>
                        <span className="hud-mono opacity-75">{section.afterPhotoDate ?? 'Verified'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Active DLP Tenure Shield */}
                  <div
                    className={`rounded-xl border px-3 py-2 text-xs ${
                      tenure.isUnderActiveContract
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                        : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>{tenure.taxpayerProtectionHeadline}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-current/10 pt-2.5">
                    <div className="flex items-center gap-3 text-xs opacity-80">
                      <span>
                        Condition <strong>{section.conditionScore}</strong>
                      </span>
                      <span>
                        Durability <strong>{section.durabilityScore || '—'}</strong>
                      </span>
                      <span>
                        Recurring <strong>{section.recurringDefectsCount}</strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLocateRoadOnMap(section.coordinate)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0d7480] px-3 text-xs font-bold text-white hover:opacity-90 dark:bg-[#14b8a6] dark:text-[#071314]"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{labels.locateMap}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: PILOT CPI TELEMETRY SANDBOX (CLEARLY LABELLED SIMULATED DEMO) */}
        {arenaTab === 'pilot_sandbox' && (
          <div className="space-y-4">
            <div className={`rounded-2xl border p-4 text-xs leading-relaxed ${subtleBox}`}>
              <strong>Pilot CPI Formula Sandbox (Simulated Demo Data):</strong> Demonstrates how
              URBANIX scores live contractor durability (35% Durability + 20% Inspection Quality +
              20% Attributable Recurrence + 15% Timely Rectification + 10% Documentation) with
              automatic Right-of-Reply dispute logging once connected to DCC&apos;s live KPPP
              work-order feed.
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {DEMO_CONTRACTORS.map((c) => {
                const cpi = computeContractorPerformanceIndex(c);
                return (
                  <div
                    key={c.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 space-y-3 ${surfaceCard}`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="hud-mono text-[11px] font-bold opacity-70">
                          {c.workOrderId}
                        </span>
                        <span className="rounded-md bg-slate-500/15 px-2 py-0.5 text-[10px] font-bold uppercase">
                          DEMO SIM
                        </span>
                      </div>
                      <h3 className="text-sm font-bold">{c.businessName}</h3>
                      <p className="text-xs opacity-75">{c.workScope}</p>
                    </div>
                    <div className={`rounded-xl border p-3 ${subtleBox}`}>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>CPI Score</span>
                        <span className="hud-mono text-base text-[#0d7480] dark:text-[#14b8a6]">
                          {cpi.score !== null ? `${cpi.score} / 100` : 'Insufficient Data'}
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] opacity-80">
                        <div>Durability: {c.durabilityPct}%</div>
                        <div>Inspection: {c.inspectionQualityPct}%</div>
                        <div>DLP: {c.defectLiabilityMonths} mo</div>
                        <div>Disputes: {c.contractorResponses.length}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* CONTRACTOR FULL DOSSIER MODAL (SOLVED WORKS + MATCHED BEFORE/AFTER + KPPP + RTI) */}
      {selectedContractor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          onClick={() => setSelectedContractor(null)}
        >
          <div
            className={`fast-scroll max-h-[90vh] w-full max-w-3xl rounded-2xl border p-5 shadow-2xl sm:p-6 space-y-5 ${surfaceCard}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <ContractorEmblem contractor={selectedContractor.contractor} size="lg" />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="hud-mono rounded-md bg-amber-500 px-2 py-0.5 text-xs font-black text-slate-950">
                      RANK #{selectedContractor.rank}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-bold ${tierPillStyle(selectedContractor.tier)}`}
                    >
                      {selectedContractor.tier} · {selectedContractor.contractor.authority}
                    </span>
                    <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      {selectedContractor.contractor.registrationClass}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold">{selectedContractor.contractor.contractorName}</h2>
                  {selectedContractor.contractor.headquarters && (
                    <p className="text-xs opacity-75">{selectedContractor.contractor.headquarters}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedContractor(null)}
                aria-label="Close dossier"
                className="rounded-lg p-1.5 opacity-70 hover:bg-current/10 hover:opacity-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Key Contract Facts */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className={`rounded-xl border p-3.5 text-xs space-y-1 ${subtleBox}`}>
                <div className="font-bold uppercase tracking-wider opacity-65">
                  Documented Davangere Work Scope
                </div>
                <p className="leading-relaxed font-medium">
                  {selectedContractor.contractor.workScope}
                </p>
                <div className="pt-1 font-bold text-[#0d7480] dark:text-[#14b8a6]">
                  Value: {selectedContractor.contractor.disclosedValue}
                </div>
              </div>
              <div className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${subtleBox}`}>
                <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Active DLP Warranty Protection</span>
                </div>
                <p className="font-semibold">{selectedContractor.contractor.standardDlpRule}</p>
                <p className="opacity-80">{selectedContractor.contractor.securityDepositClause}</p>
                <div className="text-[11px] opacity-70">
                  Source: {selectedContractor.contractor.publicSourceLabel}
                </div>
              </div>
            </div>

            {/* Corridors List */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider opacity-75">
                Davangere Corridors Executed
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedContractor.contractor.corridorsWorked.map((c) => (
                  <span
                    key={c}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${subtleBox}`}
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>

            {/* Linked Corridor Before/After Photographic Proof */}
            {selectedContractor.linkedSections.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider opacity-75">
                  <span>Corridor Visual Evidence (Matched Before &amp; After)</span>
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <CalendarClock className="h-3.5 w-3.5" />
                    {daysSinceIso(selectedContractor.linkedSections[0]?.lastRepairDate ?? null) ??
                      '—'}{' '}
                    {labels.daysAgo}
                  </span>
                </div>
                {selectedContractor.linkedSections.map((sec) => (
                  <div key={sec.id} className={`rounded-xl border p-3 space-y-2.5 ${subtleBox}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold">
                        {sec.id} · {sec.name} (Ward {sec.wardNumber})
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedContractor(null);
                          onLocateRoadOnMap(sec.coordinate);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0d7480] px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
                      >
                        <MapPin className="h-3 w-3" />
                        {labels.locateMap}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="overflow-hidden rounded-lg border border-current/10">
                        <img
                          src={sec.beforePhotoUrl ?? '/real-media/roadtrace/avk-road-before.jpg'}
                          alt={`${sec.name} before`}
                          className="h-40 w-full object-cover"
                        />
                        <div className="flex items-center justify-between px-2.5 py-1 text-[11px] font-bold">
                          <span className="text-rose-600 dark:text-rose-400">{labels.before}</span>
                          <span className="hud-mono opacity-75">{sec.beforePhotoDate}</span>
                        </div>
                      </div>
                      <div className="overflow-hidden rounded-lg border border-current/10">
                        <img
                          src={sec.afterPhotoUrl ?? '/real-media/roadtrace/avk-road-after.jpg'}
                          alt={`${sec.name} after`}
                          className="h-40 w-full object-cover"
                        />
                        <div className="flex items-center justify-between px-2.5 py-1 text-[11px] font-bold">
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {labels.after}
                          </span>
                          <span className="hud-mono opacity-75">{sec.afterPhotoDate}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Official Paperwork Verification Actions */}
            <div className={`rounded-xl border p-3.5 text-xs space-y-2.5 ${subtleBox}`}>
              <div className="flex items-center gap-1.5 font-bold">
                <FileText className="h-4 w-4 text-[#0d7480] dark:text-[#14b8a6]" />
                <span>Official Paperwork &amp; Active DLP Check</span>
              </div>
              <p className="opacity-80">{selectedContractor.contractor.verificationNote}</p>
              <div className="hud-mono rounded-lg border border-current/10 px-2.5 py-1.5 text-[11px]">
                KPPP Search Term: {selectedContractor.contractor.kpppSearchQuery}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopyRti(selectedContractor.contractor)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0d7480] px-3.5 text-xs font-bold text-white hover:opacity-90 dark:bg-[#14b8a6] dark:text-[#071314]"
                >
                  {copiedId === selectedContractor.contractor.id ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>{labels.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{labels.copyRti}</span>
                    </>
                  )}
                </button>
                <a
                  href={selectedContractor.contractor.verifyPortalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold hover:border-[#0d7480] ${surfaceCard}`}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{labels.verifyKppp}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
