'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BrainCircuit,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  LogOut,
  MapPin,
  Moon,
  Phone,
  Plane,
  Plus,
  Radio,
  RefreshCw,
  ScrollText,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Video,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import type { AdminAiRecommendation } from '@/app/api/admin/ai-briefing/route';
import {
  DAVANGERE_CCTV_NODES,
  type DavangereCctvNode,
} from '@/data/davangereCctvNodes';
import type { AdminSession, AuditLogEntry } from '@/lib/adminAuth';
import type { KeyOrigin, ProviderProbeStatus } from '@/lib/adminApiKeys';
import {
  computeContractTenureProtection,
  PUBLIC_DAVANGERE_CONTRACTORS,
} from '@/domain/davangereContractorsRegistry';
import { detectNearbyDuplicateReport } from '@/domain/indianRoadAi';
import { calculatePriorityScore } from '@/domain/priorityScore';
import {
  computeRoadReliabilityIndex,
  computeTruthfulConditionScore,
  type RepairLifecycleStage,
  type RoadSection,
} from '@/domain/roadtraceEngine';
import type { CivicReport } from '@/domain/types';
import { useTheme } from '@/i18n/ThemeContext';
import { AdminRepairProofModal } from './AdminRepairProofModal';
import { GodsEyeAdminIntelGrid, useGodsEyeLiveIntel } from './GodsEyeIntelHud';
import type { LiveStreamCapturePayload } from './LiveAiCctvStream';
import { UrbanixLogo } from './UrbanixLogo';

const LiveAiCctvStream = dynamic(
  () => import('./LiveAiCctvStream').then((mod) => mod.LiveAiCctvStream),
  { ssr: false }
);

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

type AdminTab = 'citizen_queue' | 'live_ops' | 'roadtrace' | 'api_keys' | 'audit';
type ReportFilter = 'all' | 'open' | 'overdue' | 'cctv' | 'critical' | 'transit' | 'resolved';
type AuditFilter = 'all' | 'allowed' | 'blocked';

interface AdminAiBriefingData {
  engineUsed: string;
  generatedAtIso: string;
  executiveBrief: string;
  recommendations: AdminAiRecommendation[];
}

const FALLBACK_BEFORE_PHOTO = '/real-media/roadtrace/dvg-real/wm-karnataka-road-damage-1.jpg';
const FALLBACK_AFTER_PHOTO = '/real-media/roadtrace/dvg-real/dscl-mandipet-2024.jpg';
const FALLBACK_SEAL_LOGO = '/real-media/logos/karnataka-govt-seal.png';

function resolveSafePhotoUrl(url: string | null | undefined, fallback: string): string {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  // Guard against truncated/corrupt base64 stubs that render as broken icons
  if (trimmed.startsWith('data:image/') && trimmed.length < 96) return fallback;
  return trimmed;
}

function handleImgFallback(e: React.SyntheticEvent<HTMLImageElement>, fallback: string) {
  const img = e.currentTarget;
  if (img.dataset.fallbackApplied === '1') return;
  img.dataset.fallbackApplied = '1';
  img.src = fallback;
}

function getPhotoSourceLabel(url: string | null | undefined, isAfter = false): string {
  if (!url) return 'No Photo Logged';
  if (url.startsWith('data:image/')) {
    return isAfter ? 'Verified On-Site After Proof' : 'Live Camera / CCTV Edge Capture';
  }
  if (url.includes('/dscl-')) return 'DSCL Official Smart City Portal';
  if (url.includes('/wm-') || url.includes('/feed-') || url.includes('/footpath-')) {
    return 'Wikimedia Commons CC Archive';
  }
  return isAfter ? 'Verified Field Archive' : 'Field Evidence Archive';
}

function formatIstTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 19).replace('T', ' ');
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function mapAuditActionMeta(action: string, outcome: string): {
  title: string;
  category: string;
  catCls: string;
} {
  const a = action.toLowerCase();
  if (outcome !== 'allowed' || a.includes('denied') || a.includes('blocked') || a.includes('rejected')) {
    return {
      title: a.includes('proof') || a.includes('resolve')
        ? 'Unverified Repair Proof Blocked by AI Gate'
        : a.includes('login')
        ? 'Failed Admin Sign-In Attempt Blocked'
        : `Security / RBAC Guard Blocked (${action.replace(/_/g, ' ')})`,
      category: 'SECURITY BLOCK',
      catCls: 'bg-rose-500/15 text-rose-500 border-rose-500/35',
    };
  }
  if (a.includes('cctv')) {
    return {
      title:
        outcome !== 'allowed'
          ? 'Manipulated / Tampered CCTV Payload Blocked'
          : 'Smart CCTV Edge AI Incident Auto-Dispatched',
      category: 'CCTV EDGE AI',
      catCls:
        outcome !== 'allowed'
          ? 'bg-rose-500/15 text-rose-500 border-rose-500/35'
          : 'bg-cyan-500/15 text-cyan-400 border-cyan-500/35',
    };
  }
  if (a.includes('resolve') || a.includes('proof') || a.includes('witness')) {
    return {
      title: a.includes('witness')
        ? 'On-Site GPS Witness Check-In Token Issued'
        : 'Citizen Issue Resolved with AI + GPS Proof',
      category: 'AI PROOF',
      catCls: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35',
    };
  }
  if (a.includes('assign') || a.includes('review') || a.includes('report')) {
    return {
      title: a.includes('assign')
        ? 'Municipal Crew & SLA Dispatched'
        : 'Citizen Issue Status Reviewed by Officer',
      category: 'TRIAGE',
      catCls: 'bg-sky-500/15 text-sky-500 border-sky-500/35',
    };
  }
  if (a.includes('roadtrace') || a.includes('finding')) {
    return {
      title: 'ROADTRACE Corridor Official Finding Logged',
      category: 'ROAD WORKS',
      catCls: 'bg-amber-500/15 text-amber-500 border-amber-500/35',
    };
  }
  if (a.includes('key') || a.includes('provider') || a.includes('probe')) {
    return {
      title: a.includes('create')
        ? 'Scoped Authority API Key Issued'
        : a.includes('revoke')
        ? 'Authority API Key Revoked'
        : 'Municipal API Keys Probed & Updated',
      category: 'API VAULT',
      catCls: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/35',
    };
  }
  if (a.includes('login') || a.includes('logout')) {
    return {
      title: a.includes('logout') ? 'Admin Portal Session Signed Out' : 'Admin Portal Sign-In Verified',
      category: 'AUTH',
      catCls: 'bg-teal-500/15 text-teal-500 border-teal-500/35',
    };
  }
  return {
    title: action.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()),
    category: 'SYSTEM',
    catCls: 'bg-slate-500/15 text-slate-400 border-slate-500/35',
  };
}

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

  // Filters, Proof Modal, AI Command & Lightbox
  const [reportFilter, setReportFilter] = useState<ReportFilter>('all');
  const [reportSearch, setReportSearch] = useState('');
  const [auditFilter, setAuditFilter] = useState<AuditFilter>('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [proofModalReport, setProofModalReport] = useState<CivicReport | null>(null);
  const [aiBriefing, setAiBriefing] = useState<AdminAiBriefingData | null>(null);
  const [aiScanning, setAiScanning] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; caption: string } | null>(null);

  // Per-report triage drafts
  const [deptDrafts, setDeptDrafts] = useState<Record<string, string>>({});
  const [dismissedDuplicateIds, setDismissedDuplicateIds] = useState<Record<string, boolean>>({});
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
  const [selectedLiveCam, setSelectedLiveCam] = useState<DavangereCctvNode>(
    DAVANGERE_CCTV_NODES[0]!
  );
  const [liveCamDispatching, setLiveCamDispatching] = useState(false);
  const liveCamCaptureRef = useRef<(() => Promise<LiveStreamCapturePayload | null>) | null>(null);
  const { intel: liveIntel } = useGodsEyeLiveIntel(60_000);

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

  const runAiOperationsBriefing = useCallback(async (silent = false) => {
    setAiScanning(true);
    try {
      const res = await fetch('/api/admin/ai-briefing', {
        method: 'POST',
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as AdminAiBriefingData;
        setAiBriefing(data);
        if (!silent) showToast(`AI Operations Scan updated (${data.engineUsed}).`, 'ok');
      }
    } catch {
      if (!silent) showToast('Could not refresh AI Operations scan.', 'err');
    } finally {
      setAiScanning(false);
    }
  }, [showToast]);

  // Initial load + automatic 10-second live sync across all 3 admin portals!
  useEffect(() => {
    loadDashboardData(false);
    runAiOperationsBriefing(true);
    const id = window.setInterval(() => {
      if (!document.hidden) loadDashboardData(true);
    }, 10_000);
    return () => window.clearInterval(id);
  }, [loadDashboardData, runAiOperationsBriefing]);

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.refresh();
  };

  const handleOfficerUpdate = async (
    reportId: string,
    payload:
      | { action: 'review'; status: 'verified' | 'in_progress' | 'rejected' }
      | { action: 'assign_department'; assignedDepartment: string; slaHours: number }
      | { action: 'merge_duplicate'; primaryReportId: string; officerNote?: string }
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

  const isTransitOrRoadSafety = useCallback((r: CivicReport) => {
    return (
      r.category === 'bus_stop_damage' ||
      r.category === 'missing_crossing' ||
      r.category === 'obstruction' ||
      r.title.toLowerCase().includes('bus') ||
      r.corridor.toLowerCase().includes('ksrtc') ||
      r.corridor.toLowerCase().includes('pb road')
    );
  }, []);

  const isCctvReport = useCallback((r: CivicReport) => {
    return (
      r.title.toUpperCase().includes('[CCTV') ||
      (r.authorityRefId?.toUpperCase().startsWith('CCTV-') ?? false) ||
      r.corridor.toLowerCase().includes('cctv')
    );
  }, []);

  const isWomenSafetyAlert = useCallback((r: CivicReport) => {
    const t = `${r.title} ${r.description}`.toLowerCase();
    return t.includes('women safety') || t.includes('distress') || t.includes('112');
  }, []);

  const isOverdueSla = useCallback((r: CivicReport) => {
    if (r.status === 'resolved' || r.status === 'rejected') return false;
    const createdMs = Date.parse(r.createdAt);
    if (!Number.isFinite(createdMs)) return false;
    const slaHrs = r.slaHours ?? 48;
    return Date.now() - createdMs > slaHrs * 3_600_000;
  }, []);

  const metrics = useMemo(() => {
    const open = reports.filter((r) => r.status !== 'resolved' && r.status !== 'rejected');
    const overdue = open.filter((r) => isOverdueSla(r));
    const cctv = reports.filter((r) => isCctvReport(r));
    const critical = open.filter(
      (r) => (r.overrideScore ?? calculatePriorityScore(r.priorityInputs).effectiveScore) >= 80
    );
    const transit = reports.filter((r) => isTransitOrRoadSafety(r));
    const resolved = reports.filter((r) => r.status === 'resolved');
    const activeDlpCorridors = rtSections.filter((sec) => {
      const dlp = computeContractTenureProtection({ section: sec, contractor: null });
      return dlp.isUnderActiveContract;
    });
    const activeKeys = partnerKeys.filter((k) => k.active).length;
    const blockedLogs = logs.filter((l) => l.outcome !== 'allowed').length;
    return {
      openCount: open.length,
      overdueCount: overdue.length,
      cctvCount: cctv.length,
      criticalCount: critical.length,
      transitCount: transit.length,
      resolvedCount: resolved.length,
      activeDlpCount: activeDlpCorridors.length,
      activeKeys,
      blockedLogs,
    };
  }, [isCctvReport, isOverdueSla, isTransitOrRoadSafety, logs, partnerKeys, reports, rtSections]);

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return reports.filter((r) => {
      const score = r.overrideScore ?? calculatePriorityScore(r.priorityInputs).effectiveScore;
      if (reportFilter === 'open' && (r.status === 'resolved' || r.status === 'rejected')) {
        return false;
      }
      if (reportFilter === 'overdue' && !isOverdueSla(r)) {
        return false;
      }
      if (reportFilter === 'cctv' && !isCctvReport(r)) {
        return false;
      }
      if (
        reportFilter === 'critical' &&
        (score < 80 || r.status === 'resolved' || r.status === 'rejected')
      ) {
        return false;
      }
      if (reportFilter === 'transit' && !isTransitOrRoadSafety(r)) {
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
  }, [isCctvReport, isOverdueSla, isTransitOrRoadSafety, reportFilter, reportSearch, reports]);

  const handleExportIssuesCsv = () => {
    const header = [
      'Ticket ID',
      'Title',
      'Category',
      'Status',
      'Priority Score',
      'Location',
      'Corridor',
      'Latitude',
      'Longitude',
      'Assigned Department',
      'SLA Hours',
      'Has Repair Proof',
      'Created At (IST)',
    ];
    const rows = filteredReports.map((r) => {
      const score = r.overrideScore ?? calculatePriorityScore(r.priorityInputs).effectiveScore;
      return [
        r.id,
        r.title.replace(/"/g, '""'),
        r.category,
        r.status,
        String(score),
        r.locationLabel.replace(/"/g, '""'),
        r.corridor.replace(/"/g, '""'),
        String(r.coordinate[1]),
        String(r.coordinate[0]),
        (r.assignedDepartment ?? 'Unassigned').replace(/"/g, '""'),
        String(r.slaHours ?? 48),
        r.repairEvidence?.afterPhotoDataUrl ? 'YES' : 'NO',
        formatIstTimestamp(r.createdAt),
      ]
        .map((v) => `"${v}"`)
        .join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `urbanix-davangere-issues-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredReports.length} citizen issues to CSV.`, 'ok');
  };

  const handleAdminLiveCctvCapture = async () => {
    setLiveCamDispatching(true);
    try {
      const payload = await liveCamCaptureRef.current?.();
      if (!payload || payload.frames.length < 3) {
        showToast('Wait 1 second for the live HD stream to buffer before capturing 3 frames.', 'err');
        return;
      }
      const res = await fetch('/api/cctv/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cameraId: selectedLiveCam.id,
          feedMode: payload.feedMode,
          frames: payload.frames,
          neuralSummary: payload.neuralSummary,
          frameDataUrl: payload.frameDataUrl,
          autoDispatchToAdmin: true,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        dispatchedReport?: CivicReport | null;
      };
      if (!res.ok) {
        showToast(data.error || 'Blocked by Anti-Tamper CCTV Guard.', 'err');
        return;
      }
      if (data.dispatchedReport) {
        setReports((prev) => [
          data.dispatchedReport!,
          ...prev.filter((r) => r.id !== data.dispatchedReport!.id),
        ]);
        showToast(
          `Verified 3 live HD frames on ${selectedLiveCam.poleCode} & logged Ticket ${data.dispatchedReport.id}!`,
          'ok'
        );
        await loadDashboardData(true);
      } else {
        showToast(
          `Verified 3 live HD frames on ${selectedLiveCam.poleCode} (${payload.neuralSummary.persons} person, ${payload.neuralSummary.vehicles} vehicles) — corridor normal, zero false ticket.`,
          'ok'
        );
      }
    } catch {
      showToast('Live CCTV capture verification failed.', 'err');
    } finally {
      setLiveCamDispatching(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return logs.filter((entry) => {
      if (auditFilter === 'allowed' && entry.outcome !== 'allowed') return false;
      if (auditFilter === 'blocked' && entry.outcome === 'allowed') return false;
      if (!q) return true;
      const meta = mapAuditActionMeta(entry.action, entry.outcome);
      return (
        entry.id.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.actor.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        meta.title.toLowerCase().includes(q) ||
        meta.category.toLowerCase().includes(q)
      );
    });
  }, [auditFilter, auditSearch, logs]);

  const handleExportAuditCsv = () => {
    const header = ['Audit ID', 'Timestamp (IST)', 'Category', 'Event', 'Outcome', 'Actor', 'Role', 'Details'];
    const rows = filteredLogs.map((entry) => {
      const meta = mapAuditActionMeta(entry.action, entry.outcome);
      return [
        entry.id,
        formatIstTimestamp(entry.timestamp),
        meta.category,
        meta.title,
        entry.outcome.toUpperCase(),
        entry.actor,
        entry.role,
        entry.details.replace(/"/g, '""'),
      ]
        .map((v) => `"${v}"`)
        .join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `urbanix-iccc-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredLogs.length} audit events to CSV.`, 'ok');
  };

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
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex min-w-0 shrink-0 items-center gap-2">
            <Link
              href="/"
              className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-xs font-semibold ${cardCls}`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Citizen Portal</span>
            </Link>
            <div className="flex shrink-0 items-center gap-1.5">
              <UrbanixLogo size={26} />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="whitespace-nowrap text-xs font-extrabold sm:text-sm">
                    URBANIX <span className="hidden xl:inline">ICCC</span>
                  </span>
                  <span
                    className={`hidden whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-extrabold tracking-wide 2xl:inline-flex ${roleMeta.accent}`}
                  >
                    {roleMeta.label}
                  </span>
                </div>
                <div className={`hidden truncate text-[10.5px] 2xl:block ${mutedCls}`}>
                  {session.displayName} · {session.department}
                </div>
              </div>
            </div>
          </div>

          <nav
            className={`flex shrink-0 items-center gap-0.5 rounded-xl border p-1 text-[11px] font-bold sm:gap-1 sm:text-xs ${
              isDark ? 'border-white/10 bg-white/[0.04]' : 'border-[#1f3038]/10 bg-[#eef2f4]'
            }`}
          >
            {(
              [
                {
                  id: 'citizen_queue',
                  label: `Issues (${metrics.openCount})`,
                  fullLabel: `Citizen Issues (${metrics.openCount})`,
                  icon: ClipboardCheck,
                },
                {
                  id: 'live_ops',
                  label: 'Live CCTV',
                  fullLabel: 'Live Ops & HD CCTV',
                  icon: Video,
                },
                {
                  id: 'roadtrace',
                  label: `Roads (${rtSections.length})`,
                  fullLabel: `Road Works (${rtSections.length})`,
                  icon: Building2,
                },
                {
                  id: 'api_keys',
                  label: 'AI & Keys',
                  fullLabel: 'AI Command & Keys',
                  icon: Sparkles,
                },
                {
                  id: 'audit',
                  label: `Audit (${logs.length})`,
                  fullLabel: `Audit Log (${logs.length})`,
                  icon: ScrollText,
                },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 transition lg:px-2.5 ${
                    activeTab === t.id
                      ? 'bg-[#0d7480] text-white dark:bg-[#14b8a6] dark:text-[#071314]'
                      : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-[#1f3038]/75 hover:bg-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline lg:hidden">{t.label}</span>
                  <span className="hidden lg:inline">{t.fullLabel}</span>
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
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold ${cardCls}`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span className="hidden 2xl:inline">Sync ({lastSyncedAt})</span>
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
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold hover:border-rose-500 hover:text-rose-500 ${cardCls}`}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Sign out</span>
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
                <div className="text-[10px] text-rose-300">{metrics.criticalCount} Critical ≥80</div>
              </div>
              <div className="rounded-xl border border-white/15 bg-black/45 px-3 py-2 backdrop-blur-xs">
                <div className="text-[10px] font-bold uppercase text-slate-400">Active Warranty</div>
                <div className="hud-mono text-lg font-extrabold text-emerald-300">
                  {metrics.activeDlpCount}/{rtSections.length}
                </div>
                <div className="text-[10px] text-emerald-200">Under DLP Contract</div>
              </div>
              <div className="rounded-xl border border-white/15 bg-black/45 px-3 py-2 backdrop-blur-xs">
                <div className="text-[10px] font-bold uppercase text-slate-400">Resolved</div>
                <div className="hud-mono text-lg font-extrabold text-sky-300">
                  {metrics.resolvedCount}
                </div>
                <div className="text-[10px] text-slate-300">AI + GPS Proof</div>
              </div>
              <div className="rounded-xl border border-white/15 bg-black/45 px-3 py-2 backdrop-blur-xs">
                <div className="text-[10px] font-bold uppercase text-slate-400">AI &amp; Keys</div>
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
            {/* LIVE AI OPERATIONS TRIAGE COPILOT STRIP (ACTIVE ACROSS ADMIN PORTAL) */}
            <div
              className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 md:flex-row md:items-center ${
                isDark
                  ? 'border-teal-500/30 bg-gradient-to-r from-[#0d1f26] via-[#0e1a24] to-[#0b131b]'
                  : 'border-[#0d7480]/25 bg-gradient-to-r from-[#ecfaf8] via-white to-[#f1f6fb]'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#0d7480] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                    <BrainCircuit className="h-3 w-3" />
                    URBANIX AI COPILOT
                  </span>
                  <span className={`text-[11px] font-bold ${mutedCls}`}>
                    {aiBriefing?.engineUsed ?? '6-Gate Vision + DSLR EXIF + IRC:82 Triage Engine'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed font-medium">
                  {aiBriefing?.executiveBrief ??
                    'Running live municipal AI triage across open citizen issues, road distress telemetry, and active DLP warranty obligations...'}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => runAiOperationsBriefing(false)}
                  disabled={aiScanning}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold ${cardCls}`}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${aiScanning ? 'animate-spin' : ''}`} />
                  {aiScanning ? 'Scanning...' : 'Re-Scan AI'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('api_keys')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0d7480] px-3 text-xs font-bold text-white hover:opacity-90"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  AI Command Center
                </button>
              </div>
            </div>

            {/* RESPONSIVE FILTER PILLS + SEARCH BAR (ZERO OVERFLOW / CLIPPING) */}
            <div className={`space-y-2.5 rounded-2xl border p-3.5 ${cardCls}`}>
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All Reports (${reports.length})` },
                      { id: 'open', label: `Active Queue (${metrics.openCount})` },
                      { id: 'overdue', label: `SLA Overdue (${metrics.overdueCount})` },
                      { id: 'cctv', label: `CCTV Edge AI (${metrics.cctvCount})` },
                      { id: 'critical', label: `Critical ≥80 (${metrics.criticalCount})` },
                      { id: 'transit', label: `Transit & Safety (${metrics.transitCount})` },
                      { id: 'resolved', label: `Resolved (${metrics.resolvedCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setReportFilter(f.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                        reportFilter === f.id
                          ? 'border-[#0d7480] bg-[#0d7480] text-white shadow-xs'
                          : subCardCls
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="flex w-full items-center gap-2 lg:w-auto">
                  <input
                    type="search"
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    placeholder="Search ward, issue ID, corridor..."
                    className={`h-9 flex-1 rounded-lg border px-3 text-xs lg:w-56 ${inputCls}`}
                  />
                  <button
                    type="button"
                    onClick={handleExportIssuesCsv}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#0d7480] px-3 text-xs font-bold text-white hover:opacity-90"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Export CSV</span>
                  </button>
                </div>
              </div>

              <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] ${mutedCls}`}>
                <span>
                  Showing <strong className="text-current">{filteredReports.length}</strong> of{' '}
                  <strong>{reports.length}</strong> civic reports · Filter:{' '}
                  <strong className="uppercase text-[#0d7480] dark:text-[#14b8a6]">
                    {reportFilter === 'critical'
                      ? 'Critical Priority ≥ 80/100'
                      : reportFilter === 'overdue'
                      ? 'SLA Overdue Unresolved Tickets'
                      : reportFilter === 'cctv'
                      ? 'Smart CCTV Edge AI Auto-Detections'
                      : reportFilter === 'open'
                      ? 'All Unresolved Open Queue'
                      : reportFilter === 'transit'
                      ? 'Transit Stops & Road Safety'
                      : reportFilter === 'resolved'
                      ? 'Verified Resolved With Proof'
                      : 'All Municipal Reports'}
                  </strong>
                </span>
                {(reportFilter !== 'all' || reportSearch.trim().length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setReportFilter('all');
                      setReportSearch('');
                    }}
                    className="font-bold text-[#0d7480] underline hover:opacity-80 dark:text-[#14b8a6]"
                  >
                    Reset filter
                  </button>
                )}
              </div>
            </div>

            {filteredReports.length === 0 && (
              <div className={`rounded-2xl border p-8 text-center text-xs ${cardCls}`}>
                <p className="font-bold">No citizen issues match the current filter or search term.</p>
                <button
                  type="button"
                  onClick={() => {
                    setReportFilter('all');
                    setReportSearch('');
                  }}
                  className="mt-3 rounded-lg bg-[#0d7480] px-4 py-1.5 text-xs font-bold text-white"
                >
                  Show All Reports
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredReports.map((r) => {
                const priorityCalc = calculatePriorityScore(r.priorityInputs);
                const score = r.overrideScore ?? priorityCalc.effectiveScore;
                const cond = getConditionMeta(score);
                const beforePhoto = resolveSafePhotoUrl(r.photoDataUrl, FALLBACK_BEFORE_PHOTO);
                const rawAfter = r.repairEvidence?.afterPhotoDataUrl || null;
                const afterPhoto = rawAfter
                  ? resolveSafePhotoUrl(rawAfter, FALLBACK_AFTER_PHOTO)
                  : null;
                const isCctv = isCctvReport(r);
                const isWomenSafety = isWomenSafetyAlert(r);
                const isBusy = busyReportId === r.id;
                const duplicateMatch =
                  r.status !== 'resolved' &&
                  r.status !== 'rejected' &&
                  !dismissedDuplicateIds[r.id]
                    ? detectNearbyDuplicateReport(
                        r.coordinate,
                        r.category,
                        reports.filter((other) => other.id !== r.id),
                        120
                      )
                    : null;

                return (
                  <article
                    key={r.id}
                    className={`flex flex-col overflow-hidden rounded-2xl border ${cardCls}`}
                  >
                    {/* VISUAL EVIDENCE PHOTO HEADER (BEFORE vs VERIFIED ON-SITE AFTER) */}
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
                            caption: `${r.id} · Reported Defect — ${r.locationLabel} (${getPhotoSourceLabel(r.photoDataUrl, false)})`,
                          })
                        }
                        className="group relative h-44 w-full overflow-hidden bg-slate-950 text-left"
                      >
                        <img
                          src={beforePhoto}
                          alt={r.title}
                          loading="lazy"
                          onError={(e) => handleImgFallback(e, FALLBACK_BEFORE_PHOTO)}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <span className="absolute left-2 top-2 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-extrabold uppercase text-rose-300 backdrop-blur-xs">
                          {isCctv ? 'CCTV AI · DETECTED' : 'BEFORE · Reported'}
                        </span>
                        {isWomenSafety && (
                          <span className="absolute right-2 top-2 rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white shadow">
                            WOMEN SAFETY · 112/108
                          </span>
                        )}
                        <span className="absolute bottom-2 left-2 rounded-md bg-black/75 px-2 py-0.5 text-[9.5px] font-semibold text-slate-200 backdrop-blur-xs">
                          Source: {getPhotoSourceLabel(beforePhoto, false)}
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
                              caption: `${r.id} · Post-Repair Proof (${getPhotoSourceLabel(afterPhoto, true)})`,
                            })
                          }
                          className="group relative h-44 w-full overflow-hidden bg-slate-950 text-left"
                        >
                          <img
                            src={afterPhoto}
                            alt={`Resolved proof for ${r.title}`}
                            loading="lazy"
                            onError={(e) => handleImgFallback(e, FALLBACK_AFTER_PHOTO)}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                          <span className="absolute left-2 top-2 rounded-md bg-emerald-600/90 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                            AFTER · Verified Proof
                          </span>
                          <span className="absolute bottom-2 left-2 rounded-md bg-black/75 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-200 backdrop-blur-xs">
                            Source: {getPhotoSourceLabel(afterPhoto, true)}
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

                        {/* TRANSPARENT PRIORITY SCORE BREAKDOWN */}
                        <div className={`hud-mono rounded-lg border px-2.5 py-1.5 text-[10px] ${subCardCls}`}>
                          Priority Formula: Sev {Math.round(r.priorityInputs.severity * 100)}×30% +
                          Ped {Math.round(r.priorityInputs.pedestrianImpact * 100)}×25% + Safe{' '}
                          {Math.round(r.priorityInputs.safetyRisk * 100)}×20% + Repeat{' '}
                          {Math.round(r.priorityInputs.repeatHistory * 100)}×15% + Loc{' '}
                          {Math.round(r.priorityInputs.locationImportance * 100)}×10% ={' '}
                          <strong className="text-[#0d7480] dark:text-[#14b8a6]">
                            {score}/100
                          </strong>
                          {(r.reopenedCount ?? 0) > 0 && (
                            <span className="ml-2 font-extrabold text-rose-500">
                              · REOPENED ×{r.reopenedCount} BY CITIZEN
                            </span>
                          )}
                        </div>

                        {/* OFFICER DUPLICATE DETECTION & MERGE DECISION */}
                        {duplicateMatch?.isDuplicate && duplicateMatch.matchingReport && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                            <span>
                              <strong>Duplicate Candidate ({duplicateMatch.distanceMeters}m):</strong>{' '}
                              Matches open report <code>{duplicateMatch.matchingReport.id}</code>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleOfficerUpdate(r.id, {
                                    action: 'merge_duplicate',
                                    primaryReportId: duplicateMatch.matchingReport!.id,
                                    officerNote: `Merged by ${session.displayName} (${duplicateMatch.distanceMeters}m proximity).`,
                                  })
                                }
                                className="rounded-md bg-amber-600 px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-amber-500 disabled:opacity-50"
                              >
                                Merge into {duplicateMatch.matchingReport.id}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDismissedDuplicateIds((prev) => ({ ...prev, [r.id]: true }))
                                }
                                className={`rounded-md border px-2 py-1 text-[10.5px] font-bold ${cardCls}`}
                              >
                                Keep Separate
                              </button>
                            </div>
                          </div>
                        )}

                        {r.repairEvidence && (
                          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-700 dark:text-emerald-200">
                            <div className="font-extrabold">
                              Verified Repair Proof ({r.repairEvidence.afterDate}) ·{' '}
                              {r.repairEvidence.verifiedBy}
                            </div>
                            <p className="mt-0.5">{r.repairEvidence.afterSummary}</p>
                          </div>
                        )}
                      </div>

                      {/* REAL MUNICIPAL WORKFLOW: ASSIGN DEPT + MANDATORY ON-SITE AI RESOLUTION */}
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
                                slaHours: score >= 80 ? 12 : 24,
                              })
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-700 px-3 text-xs font-bold text-white hover:bg-slate-600 disabled:opacity-50"
                          >
                            <Send className="h-3 w-3" />
                            Dispatch Crew
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleOfficerUpdate(r.id, { action: 'review', status: 'verified' })
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0d7480] px-2.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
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
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-600 px-2.5 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-50"
                          >
                            <Wrench className="h-3.5 w-3.5" />
                            In Progress
                          </button>
                          {r.status !== 'resolved' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setProofModalReport(r)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-50"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              Resolve On-Site (AI + GPS / DSLR)
                            </button>
                          ) : (
                            <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2.5 text-[11px] font-extrabold text-emerald-500">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Verified On-Site
                            </span>
                          )}
                          {r.status !== 'resolved' && (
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
                          )}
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
                  ROADTRACE Davangere Corridors — Work Photos, Official Contractor Desk &amp; Road Warranty
                </h2>
                <p className={`text-xs ${mutedCls}`}>
                  Every corridor computes a deterministic Condition Score from pavement class, repeat
                  defects, and lifecycle stage — paired with verified Davangere / Karnataka site
                  photography, active road warranty dates, and admin-only contractor contact desks.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {rtSections.map((sec) => {
                const rri = computeRoadReliabilityIndex(sec);
                const truthCond = computeTruthfulConditionScore(sec);
                const dlp = computeContractTenureProtection({ section: sec, contractor: null });
                const linkedPub = PUBLIC_DAVANGERE_CONTRACTORS.find((c) =>
                  c.linkedRoadSectionIds.includes(sec.id)
                );
                const beforeUrl = resolveSafePhotoUrl(sec.beforePhotoUrl, FALLBACK_BEFORE_PHOTO);
                const afterUrl = resolveSafePhotoUrl(
                  sectionPhotoDrafts[sec.id] || sec.afterPhotoUrl,
                  FALLBACK_AFTER_PHOTO
                );
                const condTone =
                  truthCond.band === 'critical'
                    ? 'text-rose-500'
                    : truthCond.band === 'poor'
                    ? 'text-amber-500'
                    : truthCond.band === 'fair'
                    ? 'text-sky-500'
                    : 'text-emerald-500';
                const condPillCls =
                  truthCond.band === 'critical'
                    ? 'border-rose-500/35 bg-rose-500/15 text-rose-500'
                    : truthCond.band === 'poor'
                    ? 'border-amber-500/35 bg-amber-500/15 text-amber-500'
                    : truthCond.band === 'fair'
                    ? 'border-sky-500/35 bg-sky-500/15 text-sky-500'
                    : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-500';

                return (
                  <div
                    key={sec.id}
                    className={`overflow-hidden rounded-2xl border ${cardCls}`}
                  >
                    {/* REAL BEFORE / AFTER DAVANGERE WORK PHOTO PAIR WITH PROVENANCE */}
                    <div className="grid grid-cols-2 gap-px bg-black/25">
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxPhoto({
                            url: beforeUrl,
                            caption: `${sec.id} BEFORE (${sec.beforePhotoDate ?? 'Baseline'}) · ${sec.name} · ${getPhotoSourceLabel(beforeUrl, false)}`,
                          })
                        }
                        className="group relative h-40 w-full overflow-hidden bg-slate-950 text-left"
                      >
                        <img
                          src={beforeUrl}
                          alt={`Before work on ${sec.name}`}
                          loading="lazy"
                          onError={(e) => handleImgFallback(e, FALLBACK_BEFORE_PHOTO)}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <span className="absolute left-2 top-2 rounded bg-rose-600/90 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          BEFORE · {sec.beforePhotoDate ?? 'Logged'}
                        </span>
                        <span className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-slate-200 backdrop-blur-xs">
                          {getPhotoSourceLabel(beforeUrl, false)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setLightboxPhoto({
                            url: afterUrl,
                            caption: `${sec.id} AFTER (${sec.afterPhotoDate ?? 'Completed'}) · ${sec.name} · ${getPhotoSourceLabel(afterUrl, true)}`,
                          })
                        }
                        className="group relative h-40 w-full overflow-hidden bg-slate-950 text-left"
                      >
                        <img
                          src={afterUrl}
                          alt={`After work on ${sec.name}`}
                          loading="lazy"
                          onError={(e) => handleImgFallback(e, FALLBACK_AFTER_PHOTO)}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <span className="absolute left-2 top-2 rounded bg-emerald-600/90 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          AFTER · {sec.afterPhotoDate ?? 'Verified'}
                        </span>
                        <span className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-200 backdrop-blur-xs">
                          {getPhotoSourceLabel(afterUrl, true)}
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
                        <span
                          className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase ${condPillCls}`}
                        >
                          {truthCond.label}
                        </span>
                      </div>

                      {/* EXPLICIT ROAD WARRANTY (DLP) STATUS BANNER */}
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] font-bold ${
                          dlp.isUnderActiveContract
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                            : 'border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {dlp.isUnderActiveContract
                              ? `WORK-ORDER DLP WINDOW · ${dlp.monthsRemaining}m left (as per signed work order — verify on KPPP)`
                              : `WORK-ORDER DLP ENDED (${dlp.expiryDateIso?.slice(0, 10) ?? 'verify on KPPP'})`}
                          </span>
                        </div>
                        <span className="hud-mono text-[10px] uppercase opacity-90">
                          {sec.dlpMonths ?? linkedPub?.typicalDlpMonths ?? 24}m {sec.pavementType ?? 'BC'} DLP
                        </span>
                      </div>

                      {/* LINKED REAL CONTRACTOR LOGO / AUTHORITY SEAL + ADMIN-ONLY PHONE DESK */}
                      {linkedPub && (
                        <div className={`space-y-2 rounded-xl border p-2.5 ${subCardCls}`}>
                          <div className="flex items-center gap-2.5">
                            {linkedPub.logoUrl ? (
                              <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg bg-white p-1.5 ring-1 ring-black/10">
                                <img
                                  src={linkedPub.logoUrl}
                                  alt={linkedPub.shortName}
                                  onError={(e) => handleImgFallback(e, FALLBACK_SEAL_LOGO)}
                                  className="max-h-full max-w-full object-contain"
                                />
                              </div>
                            ) : (
                              <div className="flex h-11 w-16 shrink-0 items-center justify-center gap-1 rounded-lg bg-white px-1.5 py-1 ring-1 ring-black/10">
                                <img
                                  src={linkedPub.authorityLogoUrl}
                                  alt={linkedPub.authority}
                                  onError={(e) => handleImgFallback(e, FALLBACK_SEAL_LOGO)}
                                  className="h-7 w-7 object-contain"
                                />
                                <span className="hud-mono text-[10px] font-black text-[#0f2430]">
                                  {linkedPub.monogram}
                                </span>
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-extrabold">
                                {linkedPub.contractorName}
                              </div>
                              <div className={`truncate text-[10.5px] ${mutedCls}`}>
                                {linkedPub.registrationClass} · {linkedPub.disclosedValue}
                              </div>
                            </div>
                          </div>

                          {/* ADMIN-ONLY VERIFIED CONTRACTOR / AUTHORITY PHONE NUMBER */}
                          <div
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                              isDark
                                ? 'border-white/10 bg-[#070e13]'
                                : 'border-[#1f3038]/12 bg-white'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 font-extrabold text-[#0d7480] dark:text-[#14b8a6]">
                                <Phone className="h-3 w-3 shrink-0" />
                                <span className="hud-mono">{linkedPub.adminContactPhone}</span>
                                <span className="rounded bg-[#0d7480]/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase">
                                  ADMIN ONLY
                                </span>
                              </div>
                              <div className={`truncate text-[10px] ${mutedCls}`}>
                                {linkedPub.adminContactOfficeLabel}
                                {linkedPub.adminContactEmail ? ` · ${linkedPub.adminContactEmail}` : ''}
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <a
                                href={`tel:${linkedPub.adminContactPhone.replace(/[^+\d]/g, '')}`}
                                className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-[10.5px] font-bold text-white hover:bg-emerald-500"
                              >
                                <Phone className="h-3 w-3" />
                                Call
                              </a>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(linkedPub.adminContactPhone);
                                  showToast(`Copied official phone for ${linkedPub.shortName}: ${linkedPub.adminContactPhone}`);
                                }}
                                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[10.5px] font-bold ${cardCls}`}
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* TRUTHFUL CONDITION SCORE + RRI + REPEAT DEFECTS */}
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                          <div className={`rounded-lg border py-1.5 ${subCardCls}`}>
                            <div className={`text-[10px] ${mutedCls}`}>RRI Score</div>
                            <div className="hud-mono font-extrabold">
                              {rri.score !== null ? `${rri.score}/100` : 'Unranked'}
                            </div>
                          </div>
                          <div
                            title={truthCond.formulaNote}
                            className={`rounded-lg border py-1.5 ${subCardCls}`}
                          >
                            <div className={`text-[10px] ${mutedCls}`}>Condition (AI Calc)</div>
                            <div className={`hud-mono font-extrabold ${condTone}`}>
                              {truthCond.score}/100
                            </div>
                          </div>
                          <div className={`rounded-lg border py-1.5 ${subCardCls}`}>
                            <div className={`text-[10px] ${mutedCls}`}>Repeat Defects</div>
                            <div
                              className={`hud-mono font-extrabold ${
                                sec.recurringDefectsCount > 0 ? 'text-rose-500' : 'text-emerald-500'
                              }`}
                            >
                              {sec.recurringDefectsCount}
                            </div>
                          </div>
                        </div>
                        <div className={`hud-mono rounded-lg px-2 py-1 text-[10px] ${mutedCls}`}>
                          Formula: {truthCond.formulaNote}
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
            TAB 3: URBANIX STRONG AI COMMAND CENTER + SCOPED API KEYS VAULT
           =================================================================== */}
        {activeTab === 'api_keys' && (
          <div className="space-y-6">
            {/* STRONG AI OPERATIONS COMMAND CENTER (FRONT & CENTER!) */}
            <section
              className={`space-y-4 rounded-2xl border p-5 ${
                isDark
                  ? 'border-teal-500/35 bg-gradient-to-br from-[#0c1d24] via-[#101c25] to-[#0a131a]'
                  : 'border-[#0d7480]/30 bg-gradient-to-br from-[#eefaf8] via-white to-[#f2f7fb]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0d7480] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                      <BrainCircuit className="h-3.5 w-3.5" />
                      ACTIVE MUNICIPAL AI COMMAND
                    </span>
                    <span className={`text-[11px] font-bold ${mutedCls}`}>
                      {aiBriefing?.engineUsed ?? 'URBANIX 6-Gate Vision + DSLR EXIF + IRC:82 AI'}
                    </span>
                  </div>
                  <h2 className="text-base font-extrabold">
                    AI Triage, DLP Warranty Enforcement &amp; Dispatch Copilot
                  </h2>
                  <p className={`max-w-3xl text-xs leading-relaxed ${mutedCls}`}>
                    Automatically analyzes open citizen defects, verifies On-Site Camera &amp; DSLR
                    EXIF repair proofs, flags roads failing during active DLP warranties, and drafts
                    ready-to-issue Contractor Rectification Notices with direct contractor dial actions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => runAiOperationsBriefing(false)}
                  disabled={aiScanning}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0d7480] px-4 text-xs font-extrabold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <Sparkles className={`h-3.5 w-3.5 ${aiScanning ? 'animate-spin' : ''}`} />
                  {aiScanning ? 'Running AI Scan...' : 'Run Deep AI Scan'}
                </button>
              </div>

              <div className={`rounded-xl border p-3.5 text-xs leading-relaxed ${subCardCls}`}>
                <div className="mb-1 text-[10.5px] font-extrabold uppercase tracking-wider text-[#0d7480] dark:text-[#14b8a6]">
                  Executive AI Situation Brief
                </div>
                <p className="font-semibold">
                  {aiBriefing?.executiveBrief ??
                    'Analyzing open civic queues, repeat road distress, and contractor DLP warranty windows...'}
                </p>
              </div>

              {aiBriefing && aiBriefing.recommendations.length > 0 && (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {aiBriefing.recommendations.map((rec) => (
                    <div
                      key={rec.id}
                      className={`flex flex-col justify-between space-y-2.5 rounded-xl border p-3.5 ${subCardCls}`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase ${
                              rec.urgency === 'critical'
                                ? 'bg-rose-500/15 text-rose-500'
                                : rec.urgency === 'high'
                                ? 'bg-amber-500/15 text-amber-500'
                                : 'bg-sky-500/15 text-sky-500'
                            }`}
                          >
                            {rec.urgency} AI PRIORITY · {rec.targetId}
                          </span>
                          <span className={`text-[10.5px] font-bold ${mutedCls}`}>
                            {rec.department}
                          </span>
                        </div>
                        <h3 className="text-xs font-extrabold">{rec.title}</h3>
                        <p className={`text-[11px] leading-relaxed ${mutedCls}`}>
                          {rec.actionSummary}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-current/10 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(rec.draftNotice);
                            showToast(`Copied AI official notice for ${rec.targetId}.`, 'ok');
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#0d7480] px-2.5 text-[11px] font-bold text-white hover:opacity-90"
                        >
                          <Copy className="h-3 w-3" />
                          Copy AI Notice
                        </button>
                        {rec.contractorPhone && (
                          <a
                            href={`tel:${rec.contractorPhone.replace(/[^+\d]/g, '')}`}
                            className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-500"
                          >
                            <Phone className="h-3 w-3" />
                            Call {rec.contractorPhone}
                          </a>
                        )}
                        {rec.contractorName && (
                          <span className={`truncate text-[10.5px] font-semibold ${mutedCls}`}>
                            {rec.contractorName}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className={`space-y-4 rounded-2xl border p-5 ${cardCls}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold">
                    <Activity className="h-4 w-4 text-[#0d7480] dark:text-[#14b8a6]" />
                    <span>Live Municipal API Integrations &amp; Key Health</span>
                  </h2>
                  <p className={`mt-0.5 text-xs ${mutedCls}`}>
                    Real-time HTTP health checks across Davangere live weather/monsoon feed, Esri
                    Web Mercator tiles, 6-Gate + DSLR Vision AI, Transit GTFS-RT, and DCC/KPPP DLP sync.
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
            TAB 2: GOD'S-EYE LIVE OPS & CONTINUOUS HD NEURAL CCTV WALL
           =================================================================== */}
        {activeTab === 'live_ops' && (
          <section className="space-y-4">
            <GodsEyeAdminIntelGrid intel={liveIntel} isDark={isDark} />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* LEFT 7 COLS: LIVE HD CONTINUOUS HLS STREAM + 60 FPS COCO-SSD TRACKER */}
              <div className={`space-y-3 rounded-2xl border p-4 lg:col-span-7 ${cardCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-extrabold">
                      <Video className="h-4 w-4 text-cyan-500" />
                      Live HD Neural Surveillance Command Wall — {selectedLiveCam.poleCode}
                    </h2>
                    <p className={`text-xs ${mutedCls}`}>
                      {selectedLiveCam.name} · {selectedLiveCam.wardLabel} · {selectedLiveCam.assignedDepartment}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={liveCamDispatching}
                    onClick={handleAdminLiveCctvCapture}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0d7480] px-3.5 text-xs font-extrabold text-white hover:opacity-90 disabled:opacity-60"
                  >
                    {liveCamDispatching ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {liveCamDispatching
                        ? 'Verifying 3 Live Frames...'
                        : 'Capture 3 Live Frames & Log Ticket'}
                    </span>
                  </button>
                </div>

                {/* Smart Pole Selector Strip */}
                <div className="flex flex-wrap gap-1.5">
                  {DAVANGERE_CCTV_NODES.map((node) => {
                    const active = node.id === selectedLiveCam.id;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedLiveCam(node)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                          active
                            ? 'border-cyan-500 bg-cyan-600 text-white'
                            : `${subCardCls} hover:border-cyan-500/60`
                        }`}
                      >
                        <Radio className="h-3 w-3" />
                        <span>{node.poleCode}</span>
                        <span className="opacity-75">· W{node.wardNumber}</span>
                      </button>
                    );
                  })}
                </div>

                <LiveAiCctvStream node={selectedLiveCam} captureRef={liveCamCaptureRef} />
              </div>

              {/* RIGHT 5 COLS: DAVANGERE SMART POLE STATUS & LIVE OVERHEAD AIRSPACE TABLE */}
              <div className="space-y-4 lg:col-span-5">
                <div className={`space-y-2.5 rounded-2xl border p-4 ${cardCls}`}>
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-500">
                      <Radio className="h-3.5 w-3.5" />
                      Active Davangere Smart Poles ({DAVANGERE_CCTV_NODES.length})
                    </h3>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-500">
                      HD HLS LIVE
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {DAVANGERE_CCTV_NODES.map((pole) => {
                      const active = pole.id === selectedLiveCam.id;
                      return (
                        <button
                          key={pole.id}
                          type="button"
                          onClick={() => setSelectedLiveCam(pole)}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl border p-2.5 text-left text-xs transition ${
                            active
                              ? 'border-cyan-500/60 bg-cyan-500/10'
                              : `${subCardCls} hover:border-cyan-500/40`
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-extrabold">
                              <span className="hud-mono text-cyan-500">{pole.poleCode}</span>
                              <span className="truncate">{pole.name}</span>
                            </div>
                            <div className={`truncate text-[10.5px] ${mutedCls}`}>
                              {pole.wardLabel} · Azimuth {pole.azimuthDeg}° · FOV {pole.fovDeg}°
                            </div>
                          </div>
                          <span className="shrink-0 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                            {active ? 'VIEWING' : 'LIVE'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className={`space-y-2.5 rounded-2xl border p-4 ${cardCls}`}>
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-500">
                      <Plane className="h-3.5 w-3.5" />
                      Live Overhead Airspace (adsb.lol · 180 nm)
                    </h3>
                    <span className="hud-mono text-[10px] font-bold text-sky-400">
                      {liveIntel?.airspace.totalCount ?? 0} TRACKED
                    </span>
                  </div>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                    {(liveIntel?.airspace.aircraft ?? []).slice(0, 6).map((ac) => (
                      <div
                        key={ac.hex}
                        className={`hud-mono flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] ${subCardCls}`}
                      >
                        <div>
                          <span className="font-extrabold text-sky-400">{ac.callsign}</span>{' '}
                          <span className={`text-[10px] ${mutedCls}`}>({ac.aircraftType})</span>
                        </div>
                        <div className="text-[10.5px]">
                          FL{Math.round(ac.altitudeFt / 100)} · {ac.speedKt}kt · {ac.distanceKm} km
                        </div>
                      </div>
                    ))}
                    {(!liveIntel || liveIntel.airspace.aircraft.length === 0) && (
                      <div className={`py-3 text-center text-xs ${mutedCls}`}>
                        Syncing live ADS-B transponders around Davangere...
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ===================================================================
            TAB 4: APPEND-ONLY SECURITY & OPERATIONS AUDIT LOG
           =================================================================== */}
        {activeTab === 'audit' && (
          <section className={`space-y-4 rounded-2xl border p-5 ${cardCls}`}>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider">
                  <ShieldAlert className="h-4 w-4 text-emerald-500" />
                  <span>Human-Readable Security &amp; Operations Audit Trail ({logs.length})</span>
                </h2>
                <p className={`mt-0.5 text-xs ${mutedCls}`}>
                  Every officer sign-in, department dispatch, AI proof check, and blocked tamper
                  attempt is logged server-side with IST timestamps and role identity.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportAuditCsv}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#0d7480] px-3.5 text-xs font-bold text-white hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                Export Audit CSV
              </button>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All Events (${logs.length})` },
                    { id: 'allowed', label: `Allowed (${logs.length - metrics.blockedLogs})` },
                    { id: 'blocked', label: `Blocked / Security (${metrics.blockedLogs})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAuditFilter(f.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                      auditFilter === f.id
                        ? 'border-[#0d7480] bg-[#0d7480] text-white'
                        : subCardCls
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter by officer, event, report ID..."
                className={`h-9 w-full rounded-lg border px-3 text-xs sm:w-64 ${inputCls}`}
              />
            </div>

            {filteredLogs.length === 0 ? (
              <div className={`rounded-xl border p-6 text-center text-xs ${subCardCls}`}>
                No audit events match your current filter.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredLogs.map((entry) => {
                  const meta = mapAuditActionMeta(entry.action, entry.outcome);
                  return (
                    <div
                      key={entry.id}
                      className={`flex flex-col justify-between gap-2 rounded-xl border p-3.5 text-xs md:flex-row md:items-center ${subCardCls}`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[9.5px] font-extrabold uppercase ${meta.catCls}`}
                          >
                            {meta.category}
                          </span>
                          <span className="text-xs font-extrabold">{meta.title}</span>
                          <span className="hud-mono text-[10.5px] font-bold text-[#0d7480] dark:text-[#14b8a6]">
                            #{entry.id}
                          </span>
                        </div>
                        <p className={`text-[11.5px] leading-snug ${mutedCls}`}>{entry.details}</p>
                        <div className={`flex flex-wrap items-center gap-2 text-[10.5px] ${mutedCls}`}>
                          <span>
                            Officer / Actor: <strong className="text-current">{entry.actor}</strong>
                          </span>
                          <span>·</span>
                          <span className="rounded bg-current/10 px-1.5 py-0.5 text-[9.5px] font-bold uppercase">
                            {entry.role.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-row items-center justify-between gap-2 md:flex-col md:items-end">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            entry.outcome === 'allowed'
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-rose-500/15 text-rose-500'
                          }`}
                        >
                          {entry.outcome === 'allowed' ? 'VERIFIED ALLOWED' : 'BLOCKED'}
                        </span>
                        <span className={`hud-mono text-[10.5px] ${mutedCls}`}>
                          {formatIstTimestamp(entry.timestamp)} IST
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* MANDATORY ON-SITE AI + GPS + DSLR AFTER-REPAIR PROOF MODAL */}
      {proofModalReport && (
        <AdminRepairProofModal
          report={proofModalReport}
          officerName={session.displayName}
          officerDepartment={session.department}
          isDark={isDark}
          onClose={() => setProofModalReport(null)}
          onResolved={(updatedReport) => {
            setReports((prev) =>
              prev.map((item) => (item.id === updatedReport.id ? updatedReport : item))
            );
            setProofModalReport(null);
            showToast(
              `Issue ${updatedReport.id} resolved with 6-Gate AI + GPS verified on-site after photo.`,
              'ok'
            );
            loadDashboardData(true);
            runAiOperationsBriefing(true);
          }}
        />
      )}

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
              src={resolveSafePhotoUrl(lightboxPhoto.url, FALLBACK_BEFORE_PHOTO)}
              alt={lightboxPhoto.caption}
              onError={(e) => handleImgFallback(e, FALLBACK_BEFORE_PHOTO)}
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
