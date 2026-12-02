'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  KeyRound,
  LogOut,
  MapPin,
  Moon,
  Plus,
  RefreshCw,
  ScrollText,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import type { AdminSession, AuditLogEntry } from '@/lib/adminAuth';
import type { KeyOrigin, ProviderProbeStatus } from '@/lib/adminApiKeys';
import {
  computeContractTenureProtection,
  PUBLIC_DAVANGERE_CONTRACTORS,
} from '@/domain/davangereContractorsRegistry';
import { calculatePriorityScore } from '@/domain/priorityScore';
import {
  computeRoadReliabilityIndex,
  type RepairLifecycleStage,
  type RoadSection,
} from '@/domain/roadtraceEngine';
import type { CivicReport } from '@/domain/types';
import { useTheme } from '@/i18n/ThemeContext';
import { UrbanixLogo } from './UrbanixLogo';

interface AdminPortalClientProps {
  initialSession: AdminSession;
  initialReports: CivicReport[];
  initialLogs: AuditLogEntry[];
  initialSections?: RoadSection[];
}

interface ProviderKeysView {
  geminiConfigured: boolean;
  geminiMasked: string;
  geminiSource?: KeyOrigin;
  openaiConfigured: boolean;
  openaiMasked: string;
  openaiSource?: KeyOrigin;
  googleMapsConfigured: boolean;
  googleMapsMasked: string;
  googleMapsSource?: KeyOrigin;
  transitGtfsFeedUrl: string;
  transitGtfsSource?: KeyOrigin;
  municipalWorkOrderConfigured: boolean;
  municipalWorkOrderMasked: string;
  municipalWorkOrderSource?: KeyOrigin;
  updatedAtIso: string | null;
  updatedBy: string | null;
}

interface PartnerKeyItem {
  id: string;
  label: string;
  ownerRole: 'super_admin' | 'civic_officer' | 'transport_operator';
  scope: 'read_public' | 'civic_ingest' | 'transit_feed' | 'full_admin';
  prefix: string;
  createdAtIso: string;
  createdBy: string;
  active: boolean;
}

type AdminTab = 'citizen_queue' | 'roadtrace' | 'api_keys' | 'audit';
type ReportFilter = 'all' | 'open' | 'critical' | 'transit' | 'resolved';

function getConditionMeta(score: number): {
  label: string;
  badgeCls: string;
} {
  if (score >= 80) {
    return {
      label: 'CRITICAL CONDITION',
      badgeCls: 'bg-rose-500/15 text-rose-500 border-rose-500/35',
    };
  }
  if (score >= 65) {
    return {
      label: 'SEVERE DEFECT',
      badgeCls: 'bg-amber-500/15 text-amber-500 border-amber-500/35',
    };
  }
  if (score >= 45) {
    return {
      label: 'MODERATE ISSUE',
      badgeCls: 'bg-sky-500/15 text-sky-500 border-sky-500/35',
    };
  }
  return {
    label: 'ROUTINE / LOW',
    badgeCls: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35',
  };
}

function getRoleBadgeMeta(role: AdminSession['role']) {
  if (role === 'super_admin') {
    return {
      label: 'ICCC SUPER ADMIN',
      accent: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/35',
      defaultDept: 'DSCL Smart City ICCC HQ',
    };
  }
  if (role === 'transport_operator') {
    return {
      label: 'TRANSIT & 108 ADMIN',
      accent: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
      defaultDept: 'Davangere City Bus & KSRTC Ops',
    };
  }
  return {
    label: 'DCC FIELD OFFICER',
    accent: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
    defaultDept: 'DCC Roads & Engineering Wing',
  };
}

const DEPARTMENTS = [
  'DCC Roads & Engineering Wing',
  'DSCL Smart City ABD Cell',
  'DCC Solid Waste & SWM Wing',
  'Davangere City Bus & KSRTC Ops',
  'NHAI / PWD Davangere Division',
  'BESCOM / Utility Coordination Cell',
];

async function fileToCompressedDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 960;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => resolve(String(reader.result));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function AdminPortalClient({
  initialSession,
  initialReports,
  initialLogs,
  initialSections = [],
}: AdminPortalClientProps) {
  const router = useRouter();
  const { isDark, toggleTheme } = useTheme();
  const [session] = useState<AdminSession>(initialSession);
  const [activeTab, setActiveTab] = useState<AdminTab>('citizen_queue');
  const [reports, setReports] = useState<CivicReport[]>(initialReports);
  const [logs, setLogs] = useState<AuditLogEntry[]>(initialLogs);
  const [rtSections, setRtSections] = useState<RoadSection[]>(initialSections);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('Just now');
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Filters & Lightbox
  const [reportFilter, setReportFilter] = useState<ReportFilter>('all');
  const [reportSearch, setReportSearch] = useState('');
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; caption: string } | null>(null);

  // Per-report triage drafts
  const [deptDrafts, setDeptDrafts] = useState<Record<string, string>>({});
  const [resolveNotes, setResolveNotes] = useState<Record<string, string>>({});
  const [resolvePhotos, setResolvePhotos] = useState<Record<string, string>>({});
  const [busyReportId, setBusyReportId] = useState<string | null>(null);

  // Per-corridor ROADTRACE drafts
  const [findingDrafts, setFindingDrafts] = useState<Record<string, string>>({});
  const [stageDrafts, setStageDrafts] = useState<Record<string, RepairLifecycleStage>>({});
  const [sectionPhotoDrafts, setSectionPhotoDrafts] = useState<Record<string, string>>({});
  const [busySectionId, setBusySectionId] = useState<string | null>(null);

  // API Keys Vault State
  const [providerView, setProviderView] = useState<ProviderKeysView | null>(null);
  const [providerProbes, setProviderProbes] = useState<ProviderProbeStatus[]>([]);
  const [probingKeys, setProbingKeys] = useState(false);
  const [partnerKeys, setPartnerKeys] = useState<PartnerKeyItem[]>([]);
  const [geminiInput, setGeminiInput] = useState('');
  const [openaiInput, setOpenaiInput] = useState('');
  const [mapsInput, setMapsInput] = useState('');
  const [gtfsInput, setGtfsInput] = useState('');
  const [workOrderInput, setWorkOrderInput] = useState('');
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [newKeyScope, setNewKeyScope] = useState<PartnerKeyItem['scope']>(
    session.role === 'super_admin'
      ? 'full_admin'
      : session.role === 'transport_operator'
      ? 'transit_feed'
      : 'civic_ingest'
  );
  const [newKeyRole, setNewKeyRole] = useState<PartnerKeyItem['ownerRole']>(
    session.role === 'super_admin' ||
      session.role === 'civic_officer' ||
      session.role === 'transport_operator'
      ? session.role
      : 'civic_officer'
  );
  const [freshPlainKey, setFreshPlainKey] = useState<string | null>(null);

  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
  }, []);

  const loadDashboardData = useCallback(async (silent = false) => {
    if (!silent) setSyncing(true);
    try {
      const [repRes, auditRes, rtRes, keysRes] = await Promise.all([
        fetch('/api/reports', { cache: 'no-store' }),
        fetch('/api/admin/audit', { cache: 'no-store' }),
        fetch('/api/roadtrace', { cache: 'no-store' }),
        fetch('/api/admin/api-keys', { cache: 'no-store' }),
      ]);

      // If session expired or was revoked server-side, kick back to login immediately
      if (auditRes.status === 401 || auditRes.status === 403) {
        router.refresh();
        return;
      }

      if (repRes.ok) {
        const d = (await repRes.json()) as { reports?: CivicReport[] };
        if (Array.isArray(d.reports)) setReports(d.reports);
      }
      if (auditRes.ok) {
        const d = (await auditRes.json()) as { logs?: AuditLogEntry[] };
        if (Array.isArray(d.logs)) setLogs(d.logs);
      }
      if (rtRes.ok) {
        const d = (await rtRes.json()) as { sections?: RoadSection[] };
        if (Array.isArray(d.sections)) setRtSections(d.sections);
      }
      if (keysRes.ok) {
        const d = (await keysRes.json()) as {
          providers?: ProviderKeysView;
          probes?: ProviderProbeStatus[];
          partnerKeys?: PartnerKeyItem[];
        };
        if (d.providers) {
          setProviderView(d.providers);
          setGtfsInput((prev) => prev || d.providers?.transitGtfsFeedUrl || '');
        }
        if (Array.isArray(d.probes)) setProviderProbes(d.probes);
        if (Array.isArray(d.partnerKeys)) setPartnerKeys(d.partnerKeys);
      }
      setLastSyncedAt(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    } catch {
      // ignore transient offline hiccup
    } finally {
      if (!silent) setSyncing(false);
    }
  }, [router]);

  // Initial load + automatic 10-second live sync across all 3 admin portals!
  useEffect(() => {
    loadDashboardData(false);
    const id = window.setInterval(() => {
      if (!document.hidden) loadDashboardData(true);
    }, 10_000);
    return () => window.clearInterval(id);
  }, [loadDashboardData]);

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.refresh();
  };

  const handleOfficerUpdate = async (
    reportId: string,
    payload:
      | { action: 'review'; status: 'verified' | 'in_progress' | 'rejected' }
      | { action: 'assign_department'; assignedDepartment: string; slaHours: number }
      | {
          action: 'resolve_with_evidence';
          afterSummary: string;
          verifiedBy: string;
          afterPhotoDataUrl?: string | null;
        }
  ) => {
    setBusyReportId(reportId);
    try {
      const res = await fetch(`/api/reports/${reportId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { report?: CivicReport; error?: string };
      if (res.ok && data.report) {
        setReports((prev) => prev.map((r) => (r.id === reportId ? data.report! : r)));
        setResolveNotes((prev) => ({ ...prev, [reportId]: '' }));
        setResolvePhotos((prev) => {
          const copy = { ...prev };
          delete copy[reportId];
          return copy;
        });
        showToast(`Updated ${reportId} (${payload.action.replace(/_/g, ' ')}).`, 'ok');
        await loadDashboardData(true);
      } else {
        showToast(data.error || 'Action denied by server RBAC.', 'err');
      }
    } finally {
      setBusyReportId(null);
    }
  };

  const handlePublishRoadtraceFinding = async (section: RoadSection) => {
    setBusySectionId(section.id);
    try {
      const findingNote =
        findingDrafts[section.id]?.trim() ||
        `Field inspection logged by ${session.displayName} (${session.department}) on ${section.id}.`;
      const nextStage: RepairLifecycleStage =
        stageDrafts[section.id] ??
        (section.currentStatus === 'inspection_pending' ? 'verified_resolved' : 'monitoring');

      const res = await fetch('/api/roadtrace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'admin_update_finding',
          roadSectionId: section.id,
          stage: nextStage,
          findingNote,
          afterPhotoUrl: sectionPhotoDrafts[section.id] ?? undefined,
        }),
      });
      const data = (await res.json()) as { sections?: RoadSection[]; error?: string };
      if (res.ok) {
        if (Array.isArray(data.sections)) setRtSections(data.sections);
        setFindingDrafts((prev) => ({ ...prev, [section.id]: '' }));
        setSectionPhotoDrafts((prev) => {
          const copy = { ...prev };
          delete copy[section.id];
          return copy;
        });
        showToast(`Official finding published for ${section.id} → ${nextStage.replace(/_/g, ' ')}.`);
        await loadDashboardData(true);
      } else {
        showToast(data.error || 'Unable to save official finding.', 'err');
      }
    } finally {
      setBusySectionId(null);
    }
  };

  const handleProbeAllApis = async () => {
    setProbingKeys(true);
    try {
      const res = await fetch('/api/admin/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify_providers' }),
      });
      const data = (await res.json()) as {
        providers?: ProviderKeysView;
        probes?: ProviderProbeStatus[];
        partnerKeys?: PartnerKeyItem[];
      };
      if (res.ok) {
        if (data.providers) setProviderView(data.providers);
        if (Array.isArray(data.probes)) setProviderProbes(data.probes);
        if (Array.isArray(data.partnerKeys)) setPartnerKeys(data.partnerKeys);
        showToast('Fetched live server API keys & verified all municipal feeds.');
      }
    } finally {
      setProbingKeys(false);
    }
  };

  const handleSaveProviderKeys = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, string> = {
      action: 'save_providers',
      transitGtfsFeedUrl: gtfsInput,
    };
    if (geminiInput.trim()) payload.geminiApiKey = geminiInput.trim();
    if (openaiInput.trim()) payload.openaiApiKey = openaiInput.trim();
    if (mapsInput.trim()) payload.googleMapsApiKey = mapsInput.trim();
    if (workOrderInput.trim()) payload.municipalWorkOrderKey = workOrderInput.trim();

    const res = await fetch('/api/admin/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      providers?: ProviderKeysView;
      probes?: ProviderProbeStatus[];
      error?: string;
    };
    if (res.ok) {
      if (data.providers) setProviderView(data.providers);
      if (Array.isArray(data.probes)) setProviderProbes(data.probes);
      setGeminiInput('');
      setOpenaiInput('');
      setMapsInput('');
      setWorkOrderInput('');
      showToast('Provider keys saved securely in server vault & re-verified.');
      await loadDashboardData(true);
    } else {
      showToast(data.error || 'Failed to save provider keys.', 'err');
    }
  };

  const handleCreatePartnerKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newKeyLabel.trim().length < 3) return;
    const res = await fetch('/api/admin/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_partner_key',
        label: newKeyLabel.trim(),
        scope: newKeyScope,
        ownerRole: newKeyRole,
      }),
    });
    const data = (await res.json()) as {
      partnerKeys?: PartnerKeyItem[];
      newlyCreatedKey?: string;
      error?: string;
    };
    if (res.ok) {
      setPartnerKeys(data.partnerKeys || []);
      setFreshPlainKey(data.newlyCreatedKey || null);
      setNewKeyLabel('');
      showToast('Scoped URBANIX API key issued. Copy it now — shown only once.');
      await loadDashboardData(true);
    } else {
      showToast(data.error || 'Could not issue key.', 'err');
    }
  };

  const handleRevokePartnerKey = async (keyId: string) => {
    const res = await fetch('/api/admin/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'revoke_partner_key', keyId }),
    });
    if (res.ok) {
      const data = (await res.json()) as { partnerKeys?: PartnerKeyItem[] };
      setPartnerKeys(data.partnerKeys || []);
      showToast(`Revoked API key ${keyId}.`);
      await loadDashboardData(true);
    }
  };

  const roleMeta = getRoleBadgeMeta(session.role);

  const metrics = useMemo(() => {
    const open = reports.filter((r) => r.status !== 'resolved' && r.status !== 'rejected');
    const critical = open.filter(
      (r) => (r.overrideScore ?? calculatePriorityScore(r.priorityInputs).effectiveScore) >= 75
    );
    const resolved = reports.filter((r) => r.status === 'resolved');
    const activeDlpCorridors = rtSections.filter((sec) => {
      const dlp = computeContractTenureProtection({ section: sec, contractor: null });
      return dlp.isUnderActiveContract;
    });
    const activeKeys = partnerKeys.filter((k) => k.active).length;
    return {
      openCount: open.length,
      criticalCount: critical.length,
      resolvedCount: resolved.length,
      activeDlpCount: activeDlpCorridors.length,
      activeKeys,
    };
  }, [partnerKeys, reports, rtSections]);

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return reports.filter((r) => {
      const score = r.overrideScore ?? calculatePriorityScore(r.priorityInputs).effectiveScore;
      if (reportFilter === 'open' && (r.status === 'resolved' || r.status === 'rejected')) {
        return false;
      }
      if (
        reportFilter === 'critical' &&
        (score < 75 || r.status === 'resolved' || r.status === 'rejected')
      ) {
        return false;
      }
      if (
        reportFilter === 'transit' &&
        r.category !== 'bus_stop_damage' &&
        r.category !== 'missing_crossing' &&
        r.category !== 'obstruction' &&
        !r.title.toLowerCase().includes('bus') &&
        !r.corridor.toLowerCase().includes('ksrtc') &&
        !r.corridor.toLowerCase().includes('pb road')
      ) {
        return false;
      }
      if (reportFilter === 'resolved' && r.status !== 'resolved') {
        return false;
      }
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.locationLabel.toLowerCase().includes(q) ||
        r.corridor.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });
  }, [reportFilter, reportSearch, reports]);

  const pageBg = isDark ? 'bg-[#090f14] text-[#eef3f5]' : 'bg-[#f4f7f8] text-[#1f3038]';
  const cardCls = isDark
    ? 'border-white/10 bg-[#111b23] text-[#eef3f5]'
    : 'border-[#1f3038]/12 bg-white text-[#1f3038] shadow-xs';
  const subCardCls = isDark
    ? 'border-white/10 bg-[#0b1319] text-slate-200'
    : 'border-[#1f3038]/10 bg-[#f7f9fa] text-[#1f3038]';
  const inputCls = isDark
    ? 'border-white/12 bg-[#080e13] text-white placeholder:text-slate-500'
    : 'border-[#cbd5dc] bg-white text-[#1f3038] placeholder:text-slate-400';
  const mutedCls = isDark ? 'text-slate-400' : 'text-[#54656e]';

  return (
    <div className={`urbanix-app min-h-screen ${pageBg}`}>
      {/* STICKY COMMAND HEADER */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          isDark ? 'border-white/10 bg-[#090f14]/92' : 'border-[#1f3038]/12 bg-white/92'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${cardCls}`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Citizen Portal</span>
            </Link>
            <div className="flex shrink-0 items-center gap-2">
              <UrbanixLogo size={28} />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="whitespace-nowrap text-sm font-extrabold">URBANIX ICCC</span>
                  <span
                    className={`hidden whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-extrabold tracking-wide xl:inline-flex ${roleMeta.accent}`}
                  >
                    {roleMeta.label}
                  </span>
                </div>
                <div className={`hidden truncate text-[10.5px] xl:block ${mutedCls}`}>
                  {session.displayName} · {session.department}
                </div>
              </div>
            </div>
          </div>

          <nav
            className={`flex shrink-0 items-center gap-1 rounded-xl border p-1 text-xs font-bold ${
              isDark ? 'border-white/10 bg-white/[0.04]' : 'border-[#1f3038]/10 bg-[#eef2f4]'
            }`}
          >
            {(
              [
                {
                  id: 'citizen_queue',
                  label: `Citizen Issues (${metrics.openCount})`,
                  icon: ClipboardCheck,
                },
                { id: 'roadtrace', label: `Road Works (${rtSections.length})`, icon: Building2 },
                { id: 'api_keys', label: 'API Keys Vault', icon: KeyRound },
                { id: 'audit', label: 'Audit Log', icon: ScrollText },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 transition ${
                    activeTab === t.id
                      ? 'bg-[#0d7480] text-white dark:bg-[#14b8a6] dark:text-[#071314]'
                      : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-[#1f3038]/75 hover:bg-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">{t.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => loadDashboardData(false)}
              disabled={syncing}
              title={`Last synced: ${lastSyncedAt}`}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold ${cardCls}`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span className="hidden xl:inline">Sync ({lastSyncedAt})</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${cardCls}`}
            >
              {isDark ? (
                <Sun className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[#0d7480]" />
              )}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold hover:border-rose-500 hover:text-rose-500 ${cardCls}`}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5">
        {/* AUTHENTIC DAVANGERE ICCC COMMAND HERO BANNER */}
        <section className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#0b151e] text-white shadow-lg">
          <img
            src="/real-media/roadtrace/dvg-real/dscl-iccc-command.jpg"
            alt="Davangere Smart City Police & Municipal Command and Control Centre (ICCC)"
            className="absolute inset-0 h-full w-full object-cover opacity-30"
          />
          <div className="relative flex flex-col justify-between gap-4 bg-gradient-to-r from-[#071119]/95 via-[#091924]/85 to-[#071119]/70 p-5 md:flex-row md:items-center">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-300 ring-1 ring-emerald-400/40">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  LIVE 3-PORTAL SYNC · SUPER ADMIN · DCC · TRANSIT
                </span>
                <span className="text-[11px] font-semibold text-slate-300">
                  Signed in as <strong className="text-white">{session.email}</strong>
                </span>
              </div>
              <h1 className="text-xl font-extrabold tracking-tight md:text-2xl">
                Davangere Municipal Command &amp; Road Accountability Console
              </h1>
              <p className="max-w-2xl text-xs text-slate-300">
                Every citizen report submitted from desktop or Android/iOS streams live into all 3
                authenticated admin portals with geo-tagged evidence photos, AI distress severity,
                department SLA dispatch, and contractor DLP warranty verification.
              </p>
            </div>

            <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-xl border border-white/15 bg-black/45 px-3 py-2 backdrop-blur-xs">
                <div className="text-[10px] font-bold uppercase text-slate-400">Open Issues</div>
                <div className="hud-mono text-lg font-extrabold text-amber-300">
                  {metrics.openCount}
                </div>
                <div className="text-[10px] text-rose-300">{metrics.criticalCount} Critical</div>
              </div>
              <div className="rounded-xl border border-white/15 bg-black/45 px-3 py-2 backdrop-blur-xs">
                <div className="text-[10px] font-bold uppercase text-slate-400">DLP Shielded</div>
                <div className="hud-mono text-lg font-extrabold text-emerald-300">
                  {metrics.activeDlpCount}/{rtSections.length}
                </div>
                <div className="text-[10px] text-emerald-200">₹0 Extra Spend</div>
              </div>
              <div className="rounded-xl border border-white/15 bg-black/45 px-3 py-2 backdrop-blur-xs">
                <div className="text-[10px] font-bold uppercase text-slate-400">Resolved</div>
                <div className="hud-mono text-lg font-extrabold text-sky-300">
                  {metrics.resolvedCount}
                </div>
                <div className="text-[10px] text-slate-300">With Proof</div>
              </div>
              <div className="rounded-xl border border-white/15 bg-black/45 px-3 py-2 backdrop-blur-xs">
                <div className="text-[10px] font-bold uppercase text-slate-400">Active Keys</div>
                <div className="hud-mono text-lg font-extrabold text-teal-300">
                  {metrics.activeKeys}
                </div>
                <div className="text-[10px] text-slate-300">3 Authorities</div>
              </div>
            </div>
          </div>
        </section>

        {toast && (
          <div
            role="status"
            className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-bold ${
              toast.tone === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
                : 'border-rose-500/40 bg-rose-500/12 text-rose-600 dark:text-rose-300'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ===================================================================
            TAB 1: LIVE CITIZEN REPORTS TRIAGE QUEUE (ALL 3 PORTALS LIVE SYNC!)
           =================================================================== */}
        {activeTab === 'citizen_queue' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All Reports (${reports.length})` },
                    { id: 'open', label: `Active Queue (${metrics.openCount})` },
                    { id: 'critical', label: `Critical ≥75 (${metrics.criticalCount})` },
                    { id: 'transit', label: 'Transit & Road Safety' },
                    { id: 'resolved', label: `Resolved (${metrics.resolvedCount})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReportFilter(f.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                      reportFilter === f.id
                        ? 'border-[#0d7480] bg-[#0d7480] text-white'
                        : cardCls
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                placeholder="Search ward, issue ID, corridor, defect..."
                className={`h-9 w-full max-w-xs rounded-lg border px-3 text-xs ${inputCls}`}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredReports.map((r) => {
                const score =
                  r.overrideScore ?? calculatePriorityScore(r.priorityInputs).effectiveScore;
                const cond = getConditionMeta(score);
                const beforePhoto =
                  r.photoDataUrl || '/real-media/roadtrace/dvg-real/wm-karnataka-road-damage-1.jpg';
                const afterPhoto = r.repairEvidence?.afterPhotoDataUrl || resolvePhotos[r.id] || null;
                const isBusy = busyReportId === r.id;

                return (
                  <article
                    key={r.id}
                    className={`flex flex-col overflow-hidden rounded-2xl border ${cardCls}`}
                  >
                    {/* VISUAL EVIDENCE PHOTO HEADER (BEFORE vs AFTER) */}
                    <div
                      className={`grid gap-px bg-black/20 ${
                        afterPhoto ? 'grid-cols-2' : 'grid-cols-1'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxPhoto({
                            url: beforePhoto,
                            caption: `${r.id} · Citizen Reported Condition — ${r.locationLabel}`,
                          })
                        }
                        className="group relative h-44 w-full overflow-hidden bg-slate-950 text-left"
                      >
                        <img
                          src={beforePhoto}
                          alt={r.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <span className="absolute left-2 top-2 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-extrabold uppercase text-rose-300 backdrop-blur-xs">
                          {r.photoDataUrl ? 'Citizen Geo-Photo' : 'Site Reference'}
                        </span>
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white opacity-90">
                          <ZoomIn className="h-3 w-3" />
                          Inspect
                        </span>
                      </button>

                      {afterPhoto && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxPhoto({
                              url: afterPhoto,
                              caption: `${r.id} · Post-Repair Verification Proof`,
                            })
                          }
                          className="group relative h-44 w-full overflow-hidden bg-slate-950 text-left"
                        >
                          <img
                            src={afterPhoto}
                            alt={`Resolved proof for ${r.title}`}
                            loading="lazy"
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                          <span className="absolute left-2 top-2 rounded-md bg-emerald-600/90 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                            After Repair Proof
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between space-y-3 p-4">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="hud-mono text-[11px] font-bold text-[#0d7480] dark:text-[#14b8a6]">
                            {r.id} · {r.category.replace(/_/g, ' ')}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${cond.badgeCls}`}
                            >
                              {cond.label} ({score}/100)
                            </span>
                            <span className="rounded-md bg-current/10 px-2 py-0.5 text-[10px] font-bold uppercase">
                              {r.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                        </div>

                        <h3 className="text-sm font-extrabold leading-snug">{r.title}</h3>
                        <p className={`text-xs leading-relaxed ${mutedCls}`}>{r.description}</p>

                        {/* GEO, AI VISION CONDITION & SLA METADATA */}
                        <div
                          className={`grid grid-cols-1 gap-1.5 rounded-xl border p-2.5 text-[11px] sm:grid-cols-2 ${subCardCls}`}
                        >
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0d7480] dark:text-[#14b8a6]" />
                            <span className="truncate font-semibold">
                              {r.locationLabel} ({r.coordinate[1].toFixed(4)}°N,{' '}
                              {r.coordinate[0].toFixed(4)}°E)
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                            <span className="truncate">
                              Dept: <strong>{r.assignedDepartment ?? roleMeta.defaultDept}</strong>
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                            <span>
                              AI Check:{' '}
                              <strong>
                                {r.aiVerification ? `${r.aiVerification.score}% Authentic` : 'Logged'}
                              </strong>{' '}
                              · {r.confirmations} citizen votes
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                            <span>
                              Condition:{' '}
                              <strong>
                                {r.indianRoadAi?.detectedDefectLabel ??
                                  r.category.replace(/_/g, ' ').toUpperCase()}
                              </strong>{' '}
                              · SLA {r.slaHours ?? 24}h
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* REAL MUNICIPAL WORKFLOW: ASSIGN DEPT + UPLOAD PROOF + TRIAGE */}
                      <div className="space-y-2 border-t border-current/10 pt-3">
                        <div className="flex flex-wrap gap-2">
                          <select
                            aria-label={`Assign department for ${r.id}`}
                            value={deptDrafts[r.id] ?? r.assignedDepartment ?? DEPARTMENTS[0]}
                            onChange={(e) =>
                              setDeptDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                            }
                            className={`h-8 min-w-[180px] flex-1 rounded-lg border px-2 text-xs ${inputCls}`}
                          >
                            {DEPARTMENTS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleOfficerUpdate(r.id, {
                                action: 'assign_department',
                                assignedDepartment:
                                  deptDrafts[r.id] ?? r.assignedDepartment ?? DEPARTMENTS[0]!,
                                slaHours: score >= 75 ? 12 : 24,
                              })
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-700 px-3 text-xs font-bold text-white hover:bg-slate-600 disabled:opacity-50"
                          >
                            <Send className="h-3 w-3" />
                            Dispatch Crew
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={resolveNotes[r.id] ?? ''}
                            onChange={(e) =>
                              setResolveNotes((prev) => ({ ...prev, [r.id]: e.target.value }))
                            }
                            placeholder="Field officer inspection / repair proof note..."
                            className={`h-8 min-w-[170px] flex-1 rounded-lg border px-2.5 text-xs ${inputCls}`}
                          />
                          <label className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-[#0d7480] px-2.5 text-[11px] font-bold text-[#0d7480] hover:bg-[#0d7480]/10 dark:text-[#14b8a6]">
                            <Camera className="h-3.5 w-3.5" />
                            <span>{resolvePhotos[r.id] ? 'Proof Ready' : 'After Photo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                if (!f) return;
                                const dataUrl = await fileToCompressedDataUrl(f);
                                setResolvePhotos((prev) => ({ ...prev, [r.id]: dataUrl }));
                              }}
                            />
                          </label>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleOfficerUpdate(r.id, { action: 'review', status: 'verified' })
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0d7480] px-3 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verify
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleOfficerUpdate(r.id, { action: 'review', status: 'in_progress' })
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-600 px-3 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-50"
                          >
                            <Wrench className="h-3.5 w-3.5" />
                            In Progress
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleOfficerUpdate(r.id, {
                                action: 'resolve_with_evidence',
                                afterSummary:
                                  resolveNotes[r.id]?.trim() ||
                                  `Field rectification verified & signed off by ${session.displayName}.`,
                                verifiedBy: `${session.displayName} (${session.department})`,
                                afterPhotoDataUrl:
                                  resolvePhotos[r.id] ??
                                  '/real-media/roadtrace/dvg-real/dscl-mandipet-2024.jpg',
                              })
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Resolve + Proof
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleOfficerUpdate(r.id, { action: 'review', status: 'rejected' })
                            }
                            className="ml-auto inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/40 px-2.5 text-xs font-bold text-rose-500 hover:bg-rose-500/10 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* ===================================================================
            TAB 2: ROADTRACE WORKS WITH REAL DAVANGERE PHOTOS & DLP WARRANTY
           =================================================================== */}
        {activeTab === 'roadtrace' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold uppercase tracking-wider">
                  ROADTRACE Davangere Corridors — Work Photos &amp; Contractor DLP Verification
                </h2>
                <p className={`text-xs ${mutedCls}`}>
                  Every corridor pairs real Davangere / Karnataka before-and-after site photography
                  with verified public contractor records and active Karnataka DLP warranty shields.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {rtSections.map((sec) => {
                const rri = computeRoadReliabilityIndex(sec);
                const dlp = computeContractTenureProtection({ section: sec, contractor: null });
                const linkedPub = PUBLIC_DAVANGERE_CONTRACTORS.find((c) =>
                  c.linkedRoadSectionIds.includes(sec.id)
                );
                const beforeUrl =
                  sec.beforePhotoUrl ||
                  '/real-media/roadtrace/dvg-real/wm-karnataka-road-damage-1.jpg';
                const afterUrl =
                  sectionPhotoDrafts[sec.id] ||
                  sec.afterPhotoUrl ||
                  '/real-media/roadtrace/dvg-real/dscl-mandipet-2024.jpg';

                return (
                  <div
                    key={sec.id}
                    className={`overflow-hidden rounded-2xl border ${cardCls}`}
                  >
                    {/* REAL BEFORE / AFTER DAVANGERE WORK PHOTO PAIR */}
                    <div className="grid grid-cols-2 gap-px bg-black/25">
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxPhoto({
                            url: beforeUrl,
                            caption: `${sec.id} BEFORE (${sec.beforePhotoDate ?? 'Baseline'}) · ${sec.name}`,
                          })
                        }
                        className="group relative h-40 w-full overflow-hidden bg-slate-950 text-left"
                      >
                        <img
                          src={beforeUrl}
                          alt={`Before work on ${sec.name}`}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <span className="absolute left-2 top-2 rounded bg-rose-600/90 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          BEFORE · {sec.beforePhotoDate ?? 'Logged'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setLightboxPhoto({
                            url: afterUrl,
                            caption: `${sec.id} AFTER (${sec.afterPhotoDate ?? 'Completed'}) · ${sec.name}`,
                          })
                        }
                        className="group relative h-40 w-full overflow-hidden bg-slate-950 text-left"
                      >
                        <img
                          src={afterUrl}
                          alt={`After work on ${sec.name}`}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <span className="absolute left-2 top-2 rounded bg-emerald-600/90 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          AFTER · {sec.afterPhotoDate ?? 'Verified'}
                        </span>
                      </button>
                    </div>

                    <div className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="hud-mono text-[11px] font-bold text-[#0d7480] dark:text-[#14b8a6]">
                            {sec.id} · Ward {sec.wardNumber} ({sec.wardName}) ·{' '}
                            {sec.workOrderId ?? 'KPPP Ref'}
                          </div>
                          <h3 className="mt-0.5 text-sm font-extrabold">{sec.name}</h3>
                        </div>
                        <span className="shrink-0 rounded-md bg-current/10 px-2 py-0.5 text-[10px] font-bold uppercase">
                          {sec.currentStatus.replace(/_/g, ' ')}
                        </span>
                      </div>

                      {/* LINKED REAL CONTRACTOR + DLP SHIELD */}
                      {linkedPub && (
                        <div className={`flex items-center gap-2.5 rounded-xl border p-2.5 ${subCardCls}`}>
                          {linkedPub.logoUrl ? (
                            <div className="flex h-10 w-14 shrink-0 items-center justify-center rounded-lg bg-white p-1 ring-1 ring-black/10">
                              <img
                                src={linkedPub.logoUrl}
                                alt={linkedPub.shortName}
                                className="max-h-full max-w-full object-contain"
                              />
                            </div>
                          ) : (
                            <div className="flex h-10 w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-[#102630] text-amber-300">
                              <span className="hud-mono text-xs font-black">
                                {linkedPub.monogram}
                              </span>
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-extrabold">
                              {linkedPub.contractorName}
                            </div>
                            <div className={`truncate text-[10.5px] ${mutedCls}`}>
                              {linkedPub.disclosedValue}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              dlp.isUnderActiveContract
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : 'bg-amber-500/15 text-amber-500'
                            }`}
                          >
                            {dlp.isUnderActiveContract
                              ? `DLP ${dlp.monthsRemaining}m Left`
                              : 'DLP Ended'}
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                        <div className={`rounded-lg border py-1.5 ${subCardCls}`}>
                          <div className={`text-[10px] ${mutedCls}`}>RRI Score</div>
                          <div className="hud-mono font-extrabold">
                            {rri.score !== null ? `${rri.score}/100` : 'Unranked'}
                          </div>
                        </div>
                        <div className={`rounded-lg border py-1.5 ${subCardCls}`}>
                          <div className={`text-[10px] ${mutedCls}`}>Condition</div>
                          <div className="hud-mono font-extrabold">{sec.conditionScore}/100</div>
                        </div>
                        <div className={`rounded-lg border py-1.5 ${subCardCls}`}>
                          <div className={`text-[10px] ${mutedCls}`}>Repeat Defects</div>
                          <div className="hud-mono font-extrabold text-rose-500">
                            {sec.recurringDefectsCount}
                          </div>
                        </div>
                      </div>

                      {sec.confirmedInspectionFindings[0] && (
                        <div className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${subCardCls}`}>
                          <span className="font-bold">Latest Finding: </span>
                          {sec.confirmedInspectionFindings[0]}
                        </div>
                      )}

                      {/* OFFICER INSPECTION & PHOTO UPLOAD CONTROLS */}
                      <div className="flex flex-wrap gap-2">
                        <select
                          aria-label={`Lifecycle stage for ${sec.id}`}
                          value={stageDrafts[sec.id] ?? sec.currentStatus}
                          onChange={(e) =>
                            setStageDrafts((prev) => ({
                              ...prev,
                              [sec.id]: e.target.value as RepairLifecycleStage,
                            }))
                          }
                          className={`h-9 rounded-lg border px-2 text-xs ${inputCls}`}
                        >
                          <option value="verified">Verified</option>
                          <option value="assigned">Assigned</option>
                          <option value="work_started">Work Started</option>
                          <option value="inspection_pending">Inspection Pending</option>
                          <option value="verified_resolved">Verified Resolved</option>
                          <option value="monitoring">Monitoring</option>
                        </select>
                        <input
                          value={findingDrafts[sec.id] ?? ''}
                          onChange={(e) =>
                            setFindingDrafts((prev) => ({ ...prev, [sec.id]: e.target.value }))
                          }
                          placeholder="Inspection finding / DLP notice note..."
                          className={`h-9 min-w-[160px] flex-1 rounded-lg border px-3 text-xs ${inputCls}`}
                        />
                        <label className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-[#0d7480] px-2.5 text-[11px] font-bold text-[#0d7480] hover:bg-[#0d7480]/10 dark:text-[#14b8a6]">
                          <Camera className="h-3.5 w-3.5" />
                          <span>{sectionPhotoDrafts[sec.id] ? 'Photo Set' : 'Photo'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              const url = await fileToCompressedDataUrl(f);
                              setSectionPhotoDrafts((prev) => ({ ...prev, [sec.id]: url }));
                            }}
                          />
                        </label>
                      </div>

                      <button
                        type="button"
                        disabled={busySectionId === sec.id}
                        onClick={() => handlePublishRoadtraceFinding(sec)}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0d7480] text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Save Official Finding &amp; Evidence
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ===================================================================
            TAB 3: API KEYS VAULT FOR SUPER ADMIN, DCC OFFICER & TRANSIT ADMIN
           =================================================================== */}
        {activeTab === 'api_keys' && (
          <div className="space-y-6">
            <section className={`space-y-4 rounded-2xl border p-5 ${cardCls}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold">
                    <Activity className="h-4 w-4 text-[#0d7480] dark:text-[#14b8a6]" />
                    <span>Live Municipal API Integrations &amp; Key Health</span>
                  </h2>
                  <p className={`mt-0.5 text-xs ${mutedCls}`}>
                    Real-time HTTP health checks across Davangere live weather/monsoon feed, Esri
                    Web Mercator tiles, 5-Gate Vision AI, Transit GTFS-RT, and DCC/KPPP DLP sync.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleProbeAllApis}
                  disabled={probingKeys}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0d7480] px-3.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${probingKeys ? 'animate-spin' : ''}`} />
                  <span>{probingKeys ? 'Probing Live APIs...' : 'Fetch & Verify API Keys'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                {providerProbes.map((p) => (
                  <div key={p.id} className={`space-y-1.5 rounded-xl border p-3 ${subCardCls}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{p.name}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          p.status === 'active_live'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : p.status === 'active_builtin_free'
                            ? 'bg-sky-500/15 text-sky-500'
                            : p.status === 'error'
                            ? 'bg-rose-500/15 text-rose-500'
                            : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {p.status === 'active_live'
                          ? `LIVE · ${p.latencyMs}ms`
                          : p.status === 'active_builtin_free'
                          ? 'ACTIVE FREE'
                          : p.status === 'error'
                          ? 'CHECK KEY'
                          : 'OPTIONAL'}
                      </span>
                    </div>
                    <p className={`text-[11px] leading-snug ${mutedCls}`}>{p.detail}</p>
                  </div>
                ))}
              </div>
            </section>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* External Provider API Keys Form */}
              <form
                onSubmit={handleSaveProviderKeys}
                className={`space-y-4 rounded-2xl border p-5 lg:col-span-6 ${cardCls}`}
              >
                <div>
                  <h2 className="text-base font-bold">Configure External Cloud Provider Keys</h2>
                  <p className={`mt-0.5 text-xs ${mutedCls}`}>
                    Stored strictly server-side in the atomic vault. Raw keys are never exposed to
                    client browsers.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-bold">Gemini Vision API Key</label>
                      <span className={`text-[10.5px] font-bold ${mutedCls}`}>
                        {providerView?.geminiConfigured
                          ? `Configured (${providerView.geminiMasked})`
                          : 'Free Local 5-Gate AI Active'}
                      </span>
                    </div>
                    <input
                      type="password"
                      value={geminiInput}
                      onChange={(e) => setGeminiInput(e.target.value)}
                      placeholder="AIzaSy... (optional cloud upgrade)"
                      className={`mt-1 h-9 w-full rounded-lg border px-3 text-xs ${inputCls}`}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-bold">OpenAI Vision API Key</label>
                      <span className={`text-[10.5px] font-bold ${mutedCls}`}>
                        {providerView?.openaiConfigured
                          ? `Configured (${providerView.openaiMasked})`
                          : 'Optional'}
                      </span>
                    </div>
                    <input
                      type="password"
                      value={openaiInput}
                      onChange={(e) => setOpenaiInput(e.target.value)}
                      placeholder="sk-... (optional fallback)"
                      className={`mt-1 h-9 w-full rounded-lg border px-3 text-xs ${inputCls}`}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-bold">Google Maps / Street View API Key</label>
                      <span className={`text-[10.5px] font-bold ${mutedCls}`}>
                        {providerView?.googleMapsConfigured
                          ? `Configured (${providerView.googleMapsMasked})`
                          : 'Free Esri + Embed Active'}
                      </span>
                    </div>
                    <input
                      type="password"
                      value={mapsInput}
                      onChange={(e) => setMapsInput(e.target.value)}
                      placeholder="AIzaSy..."
                      className={`mt-1 h-9 w-full rounded-lg border px-3 text-xs ${inputCls}`}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold">
                      Transit Admin · Live GTFS-RT / AIS-140 Feed URL
                    </label>
                    <input
                      type="url"
                      value={gtfsInput}
                      onChange={(e) => setGtfsInput(e.target.value)}
                      placeholder="https://ksrtc-gtfs.karnataka.gov.in/rt/vehicles"
                      className={`mt-1 h-9 w-full rounded-lg border px-3 text-xs ${inputCls}`}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold">
                      DCC Officer · KPPP / Municipal Work-Order API Token
                    </label>
                    <input
                      type="password"
                      value={workOrderInput}
                      onChange={(e) => setWorkOrderInput(e.target.value)}
                      placeholder="DCC / KPPP integration token"
                      className={`mt-1 h-9 w-full rounded-lg border px-3 text-xs ${inputCls}`}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="h-10 w-full rounded-xl bg-[#0d7480] text-xs font-bold text-white hover:opacity-90"
                >
                  Save Provider Keys to Server Vault
                </button>
              </form>

              {/* URBANIX Scoped Municipal Partner Keys for ALL 3 Roles */}
              <div className={`space-y-4 rounded-2xl border p-5 lg:col-span-6 ${cardCls}`}>
                <div>
                  <h2 className="text-base font-bold">
                    Scoped Authority API Keys (Super Admin · DCC · Transit)
                  </h2>
                  <p className={`mt-0.5 text-xs ${mutedCls}`}>
                    Dedicated SHA-256 hashed bearer tokens pre-provisioned for all 3 Davangere
                    municipal admin authorities. Issue or rotate keys anytime.
                  </p>
                </div>

                <form onSubmit={handleCreatePartnerKey} className="space-y-2">
                  <input
                    value={newKeyLabel}
                    onChange={(e) => setNewKeyLabel(e.target.value)}
                    placeholder="Key label (e.g. DCC Ward 14 SWM Scanner)"
                    className={`h-9 w-full rounded-lg border px-3 text-xs ${inputCls}`}
                  />
                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label="Authority Role"
                      value={newKeyRole}
                      onChange={(e) => {
                        const r = e.target.value as PartnerKeyItem['ownerRole'];
                        setNewKeyRole(r);
                        setNewKeyScope(
                          r === 'super_admin'
                            ? 'full_admin'
                            : r === 'transport_operator'
                            ? 'transit_feed'
                            : 'civic_ingest'
                        );
                      }}
                      className={`h-9 flex-1 rounded-lg border px-2 text-xs ${inputCls}`}
                    >
                      <option value="super_admin">Super Admin (ICCC)</option>
                      <option value="civic_officer">DCC Field Officer</option>
                      <option value="transport_operator">Transit Admin (Bus/108)</option>
                    </select>
                    <select
                      aria-label="API Scope"
                      value={newKeyScope}
                      onChange={(e) => setNewKeyScope(e.target.value as PartnerKeyItem['scope'])}
                      className={`h-9 flex-1 rounded-lg border px-2 text-xs ${inputCls}`}
                    >
                      <option value="full_admin">full_admin</option>
                      <option value="civic_ingest">civic_ingest</option>
                      <option value="transit_feed">transit_feed</option>
                      <option value="read_public">read_public</option>
                    </select>
                    <button
                      type="submit"
                      className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Issue Key
                    </button>
                  </div>
                </form>

                {freshPlainKey && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
                    <div className="text-[11px] font-bold text-emerald-500">
                      Copy your newly issued bearer key now (shown once):
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <code className="hud-mono flex-1 break-all text-xs font-bold">
                        {freshPlainKey}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(freshPlainKey);
                          showToast('Bearer API key copied to clipboard.');
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-bold text-white"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  {partnerKeys.map((k) => {
                    const roleChip =
                      k.ownerRole === 'super_admin'
                        ? { lbl: 'SUPER ADMIN', cls: 'bg-indigo-500/15 text-indigo-400' }
                        : k.ownerRole === 'transport_operator'
                        ? { lbl: 'TRANSIT ADMIN', cls: 'bg-sky-500/15 text-sky-400' }
                        : { lbl: 'DCC OFFICER', cls: 'bg-emerald-500/15 text-emerald-400' };

                    return (
                      <div
                        key={k.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${subCardCls}`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-bold">{k.label}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${roleChip.cls}`}
                            >
                              {roleChip.lbl}
                            </span>
                          </div>
                          <div className={`hud-mono text-[11px] ${mutedCls}`}>
                            {k.prefix}•••• · {k.scope} ·{' '}
                            <span className={k.active ? 'text-emerald-500' : 'text-rose-500'}>
                              {k.active ? 'Active' : 'Revoked'}
                            </span>
                          </div>
                        </div>
                        {k.active && (
                          <button
                            type="button"
                            onClick={() => handleRevokePartnerKey(k.id)}
                            aria-label={`Revoke ${k.label}`}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================
            TAB 4: IMMUTABLE SECURITY & TAMPER-DETECTION AUDIT LOG
           =================================================================== */}
        {activeTab === 'audit' && (
          <section className={`space-y-3 rounded-2xl border p-5 ${cardCls}`}>
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider">
                <ShieldAlert className="h-4 w-4 text-emerald-500" />
                <span>Append-Only Officer &amp; Anti-Tamper Audit Trail ({logs.length})</span>
              </h2>
            </div>

            <div className="space-y-2">
              {logs.map((entry) => (
                <div
                  key={entry.id}
                  className={`flex flex-col justify-between gap-1.5 rounded-xl border p-3 text-xs sm:flex-row sm:items-center ${subCardCls}`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="hud-mono font-bold text-[#0d7480] dark:text-[#14b8a6]">
                        {entry.id}
                      </span>
                      <span className="font-bold">{entry.action}</span>
                      <span className={`text-[11px] ${mutedCls}`}>
                        by {entry.actor} ({entry.role})
                      </span>
                    </div>
                    <p className={`text-[11.5px] ${mutedCls}`}>{entry.details}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                        entry.outcome === 'allowed'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-rose-500/15 text-rose-500'
                      }`}
                    >
                      {entry.outcome}
                    </span>
                    <span className={`hud-mono text-[10.5px] ${mutedCls}`}>
                      {entry.timestamp.slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* FULL-SCREEN PHOTO INSPECTION LIGHTBOX */}
      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#0b1116] shadow-2xl"
          >
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.caption}
              className="max-h-[78vh] w-full object-contain"
            />
            <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3 text-xs text-white">
              <span className="font-semibold">{lightboxPhoto.caption}</span>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/10 px-3 font-bold hover:bg-white/20"
              >
                <X className="h-4 w-4" />
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
