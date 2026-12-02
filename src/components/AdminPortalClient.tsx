'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  Sun,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { AdminSession, AuditLogEntry } from '@/lib/adminAuth';
import type { KeyOrigin, ProviderProbeStatus } from '@/lib/adminApiKeys';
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
  initialSession: AdminSession | null;
  initialReports: CivicReport[];
  initialLogs: AuditLogEntry[];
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
  scope: 'read_public' | 'civic_ingest' | 'transit_feed' | 'full_admin';
  prefix: string;
  createdAtIso: string;
  createdBy: string;
  active: boolean;
}

type AdminTab = 'operations' | 'api_keys' | 'audit';

export function AdminPortalClient({
  initialSession,
  initialReports,
  initialLogs,
}: AdminPortalClientProps) {
  const { isDark, toggleTheme } = useTheme();
  const [session, setSession] = useState<AdminSession | null>(initialSession);
  const [activeTab, setActiveTab] = useState<AdminTab>('operations');
  const [reports, setReports] = useState<CivicReport[]>(initialReports);
  const [logs, setLogs] = useState<AuditLogEntry[]>(initialLogs);
  const [rtSections, setRtSections] = useState<RoadSection[]>([]);

  // Minimal Instagram-style Login State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // ROADTRACE finding drafts
  const [findingDrafts, setFindingDrafts] = useState<Record<string, string>>({});
  const [stageDrafts, setStageDrafts] = useState<Record<string, RepairLifecycleStage>>({});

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
  const [newKeyScope, setNewKeyScope] = useState<PartnerKeyItem['scope']>('civic_ingest');
  const [freshPlainKey, setFreshPlainKey] = useState<string | null>(null);

  const loadDashboardData = useCallback(async () => {
    try {
      const [auditRes, rtRes, keysRes] = await Promise.all([
        fetch('/api/admin/audit'),
        fetch('/api/roadtrace'),
        fetch('/api/admin/api-keys'),
      ]);
      if (auditRes.ok) {
        const d = await auditRes.json();
        if (Array.isArray(d.logs)) setLogs(d.logs);
      }
      if (rtRes.ok) {
        const d = await rtRes.json();
        if (Array.isArray(d.sections)) setRtSections(d.sections);
      }
      if (keysRes.ok) {
        const d = await keysRes.json();
        if (d.providers) {
          setProviderView(d.providers);
          setGtfsInput(d.providers.transitGtfsFeedUrl || '');
        }
        if (Array.isArray(d.probes)) setProviderProbes(d.probes);
        if (Array.isArray(d.partnerKeys)) setPartnerKeys(d.partnerKeys);
      }
    } catch {
      // ignore network error
    }
  }, []);

  useEffect(() => {
    if (session) {
      loadDashboardData();
    }
  }, [loadDashboardData, session]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid credentials.');
      } else {
        setSession(data.session);
        setPassword('');
        await loadDashboardData();
      }
    } catch {
      setAuthError('Unable to reach authentication service.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    setSession(null);
    setLogs([]);
    setToast(null);
  };

  const handleOfficerUpdate = async (
    reportId: string,
    payload:
      | { action: 'review'; status: 'verified' | 'in_progress' | 'rejected' }
      | { action: 'resolve_with_evidence'; afterSummary: string; verifiedBy: string }
  ) => {
    setToast(null);
    const res = await fetch(`/api/reports/${reportId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok && data.report) {
      setReports((prev) => prev.map((r) => (r.id === reportId ? data.report : r)));
      setToast(`Updated ${reportId} successfully.`);
      await loadDashboardData();
    } else {
      setToast(data.error || 'Action denied.');
    }
  };

  const handlePublishRoadtraceFinding = async (section: RoadSection) => {
    setToast(null);
    const findingNote =
      findingDrafts[section.id]?.trim() ||
      `Verified site inspection completed by ${session?.displayName ?? 'Officer'} on ${section.id}.`;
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
      }),
    });
    const data = await res.json();
    if (res.ok) {
      if (Array.isArray(data.sections)) setRtSections(data.sections);
      setFindingDrafts((prev) => ({ ...prev, [section.id]: '' }));
      setToast(`Official finding saved for ${section.id} (${nextStage}).`);
      await loadDashboardData();
    } else {
      setToast(data.error || 'Unable to save finding.');
    }
  };

  const handleProbeAllApis = async () => {
    setProbingKeys(true);
    setToast(null);
    try {
      const res = await fetch('/api/admin/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify_providers' }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.providers) setProviderView(data.providers);
        if (Array.isArray(data.probes)) setProviderProbes(data.probes);
        setToast('Fetched live server API keys & verified all provider integrations.');
      }
    } finally {
      setProbingKeys(false);
    }
  };

  const handleSaveProviderKeys = async (e: React.FormEvent) => {
    e.preventDefault();
    setToast(null);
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
    const data = await res.json();
    if (res.ok) {
      setProviderView(data.providers);
      if (Array.isArray(data.probes)) setProviderProbes(data.probes);
      setGeminiInput('');
      setOpenaiInput('');
      setMapsInput('');
      setWorkOrderInput('');
      setToast('API keys saved securely in server vault. Live providers updated immediately.');
      await loadDashboardData();
    } else {
      setToast(data.error || 'Failed to save API keys.');
    }
  };

  const handleCreatePartnerKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newKeyLabel.trim().length < 3) return;
    setToast(null);
    const res = await fetch('/api/admin/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_partner_key',
        label: newKeyLabel.trim(),
        scope: newKeyScope,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setPartnerKeys(data.partnerKeys || []);
      setFreshPlainKey(data.newlyCreatedKey || null);
      setNewKeyLabel('');
      setToast('New URBANIX API key issued. Copy it now — it will not be shown again.');
      await loadDashboardData();
    }
  };

  const handleRevokePartnerKey = async (keyId: string) => {
    const res = await fetch('/api/admin/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'revoke_partner_key', keyId }),
    });
    if (res.ok) {
      const data = await res.json();
      setPartnerKeys(data.partnerKeys || []);
      setToast(`Revoked key ${keyId}.`);
      await loadDashboardData();
    }
  };

  // Theme-aware tokens (fixed Light & Dark parity!)
  const pageBg = isDark ? 'bg-[#0b1116] text-[#eef3f5]' : 'bg-[#f4f7f8] text-[#1f3038]';
  const cardCls = isDark
    ? 'border-white/10 bg-[#121c24] text-[#eef3f5]'
    : 'border-[#1f3038]/12 bg-white text-[#1f3038] shadow-xs';
  const subCardCls = isDark
    ? 'border-white/10 bg-[#0c141b] text-slate-200'
    : 'border-[#1f3038]/10 bg-[#f7f9fa] text-[#1f3038]';
  const inputCls = isDark
    ? 'border-white/12 bg-[#0a1016] text-white placeholder:text-slate-500'
    : 'border-[#cbd5dc] bg-white text-[#1f3038] placeholder:text-slate-400';
  const mutedCls = isDark ? 'text-slate-400' : 'text-[#54656e]';

  // =========================================================================
  // SLEEK, MINIMAL INSTAGRAM-STYLE WEB-ONLY LOGIN CARD
  // =========================================================================
  if (!session) {
    return (
      <div className={`urbanix-app flex min-h-screen flex-col items-center justify-center px-4 py-10 ${pageBg}`}>
        <div className="mb-4 flex w-full max-w-[370px] justify-end">
          <button
            type="button"
            onClick={toggleTheme}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold ${cardCls}`}
          >
            {isDark ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-[#0d7480]" />}
            <span>{isDark ? 'Light' : 'Dark'}</span>
          </button>
        </div>

        <div className="w-full max-w-[370px] space-y-3">
          <div className={`rounded-2xl border px-8 py-9 shadow-xl ${cardCls}`}>
            <div className="text-center">
              <UrbanixLogo size={56} className="mx-auto" />
              <h1 className="mt-4 text-2xl font-extrabold tracking-tight">URBANIX</h1>
              <p className={`mt-1 text-xs ${mutedCls}`}>
                Municipal Officer Console · Web Only
              </p>
            </div>

            <form onSubmit={handleLogin} className="mt-7 space-y-2.5">
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Officer email"
                className={`h-11 w-full rounded-lg border px-3.5 text-sm focus:border-[#0095F6] focus:outline-none ${inputCls}`}
              />

              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className={`h-11 w-full rounded-lg border pl-3.5 pr-10 text-sm focus:border-[#0095F6] focus:outline-none ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0095F6]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {authError && (
                <p className="pt-1 text-center text-xs font-semibold text-rose-500">{authError}</p>
              )}

              <button
                type="submit"
                disabled={busy || !email || !password}
                className="mt-2 h-10 w-full rounded-lg bg-[#0095F6] text-sm font-bold text-white transition hover:bg-[#1877F2] disabled:opacity-45"
              >
                {busy ? 'Signing in...' : 'Log in'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />
              <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">
                Protected
              </span>
              <div className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />
            </div>

            <div className={`flex items-center justify-center gap-1.5 text-[11px] ${mutedCls}`}>
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              <span>HttpOnly Session · Rate-Limited RBAC</span>
            </div>
          </div>

          <div className={`rounded-2xl border px-6 py-4 text-center text-xs ${cardCls}`}>
            Looking for public civic services?{' '}
            <Link href="/" className="font-bold text-[#0095F6] hover:underline">
              Return to URBANIX
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CLEAN, PROFESSIONAL ADMIN DASHBOARD (3 FOCUSED TABS · LIGHT & DARK)
  // =========================================================================
  return (
    <div className={`urbanix-app min-h-screen ${pageBg}`}>
      <header
        className={`sticky top-0 z-20 border-b ${
          isDark ? 'border-white/10 bg-[#0b1116]' : 'border-[#1f3038]/12 bg-white'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${cardCls}`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Portal
            </Link>
            <div className="flex items-center gap-2">
              <UrbanixLogo size={28} />
              <div>
                <span className="text-sm font-extrabold">URBANIX Admin</span>
                <span className={`ml-2 hidden text-[11px] sm:inline ${mutedCls}`}>
                  {session.displayName}
                </span>
              </div>
            </div>
          </div>

          <nav
            className={`flex items-center gap-1 rounded-xl border p-1 text-xs font-bold ${
              isDark ? 'border-white/10 bg-white/[0.04]' : 'border-[#1f3038]/10 bg-[#eef2f4]'
            }`}
          >
            {(
              [
                { id: 'operations', label: 'Operations', icon: ClipboardCheck },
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
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    activeTab === t.id
                      ? 'bg-[#0d7480] text-white dark:bg-[#14b8a6] dark:text-[#071314]'
                      : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-[#1f3038]/75 hover:bg-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${cardCls}`}
            >
              {isDark ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-[#0d7480]" />}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold hover:border-rose-500 hover:text-rose-500 ${cardCls}`}
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {toast && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            {toast}
          </div>
        )}

        {/* TAB 1: OPERATIONS (ROADTRACE + REPORTS) */}
        {activeTab === 'operations' && (
          <div className="space-y-6">
            <section className="space-y-3">
              <h2 className={`text-xs font-extrabold uppercase tracking-wider ${mutedCls}`}>
                ROADTRACE Official Findings ({rtSections.length} Corridors)
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {rtSections.map((sec) => {
                  const rri = computeRoadReliabilityIndex(sec);
                  return (
                    <div key={sec.id} className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
                      <div className="flex items-center justify-between">
                        <span className="hud-mono text-xs font-bold text-[#0d7480] dark:text-[#14b8a6]">
                          {sec.id} · Ward {sec.wardNumber}
                        </span>
                        <span className="rounded-md bg-current/10 px-2 py-0.5 text-[10px] font-bold uppercase">
                          {sec.currentStatus.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div>
                        <div className="text-sm font-bold">{sec.name}</div>
                        <div className={`text-xs ${mutedCls}`}>
                          RRI: {rri.score !== null ? `${rri.score}/100` : 'Insufficient Data'} ·
                          Work Order: {sec.workOrderId ?? 'None'}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <select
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
                          placeholder="Inspection finding note..."
                          className={`h-9 flex-1 rounded-lg border px-3 text-xs ${inputCls}`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePublishRoadtraceFinding(sec)}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0d7480] text-xs font-bold text-white hover:opacity-90"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Save Official Finding
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="space-y-3">
              <h2 className={`text-xs font-extrabold uppercase tracking-wider ${mutedCls}`}>
                Citizen Reports Queue ({reports.length})
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {reports.map((r) => (
                  <div key={r.id} className={`rounded-2xl border p-4 space-y-2.5 ${cardCls}`}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="hud-mono font-bold text-[#0d7480] dark:text-[#14b8a6]">
                        {r.id}
                      </span>
                      <span className="rounded bg-current/10 px-2 py-0.5 text-[10px] font-bold uppercase">
                        {r.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-sm font-bold">{r.title}</div>
                    <div className={`text-xs ${mutedCls}`}>
                      {r.corridor} · Priority{' '}
                      {r.overrideScore ?? calculatePriorityScore(r.priorityInputs).effectiveScore}
                      /100
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleOfficerUpdate(r.id, { action: 'review', status: 'verified' })
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0d7480] px-3 text-xs font-bold text-white hover:opacity-90"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verify
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleOfficerUpdate(r.id, { action: 'review', status: 'in_progress' })
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-700 px-3 text-xs font-bold text-white hover:bg-slate-600"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        Assign
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleOfficerUpdate(r.id, {
                            action: 'resolve_with_evidence',
                            afterSummary: 'Repair completed and verified by field inspection.',
                            verifiedBy: session.displayName,
                          })
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
                      >
                        Resolve
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: API KEYS & LIVE INTEGRATIONS VAULT */}
        {activeTab === 'api_keys' && (
          <div className="space-y-6">
            {/* LIVE FETCH & HEALTH PROBE BANNER */}
            <section className={`rounded-2xl border p-5 space-y-4 ${cardCls}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold">
                    <Activity className="h-4 w-4 text-[#0d7480] dark:text-[#14b8a6]" />
                    <span>Live API Integrations &amp; Key Health</span>
                  </h2>
                  <p className={`mt-0.5 text-xs ${mutedCls}`}>
                    Automatically detects server environment variables, runtime vault secrets &amp;
                    built-in open-data feeds.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleProbeAllApis}
                  disabled={probingKeys}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0d7480] px-3.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${probingKeys ? 'animate-spin' : ''}`} />
                  <span>{probingKeys ? 'Fetching & Probing...' : 'Fetch & Verify API Keys'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                {providerProbes.map((p) => (
                  <div key={p.id} className={`rounded-xl border p-3 space-y-1.5 ${subCardCls}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{p.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          p.status === 'active_live'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : p.status === 'active_builtin_free'
                            ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : p.status === 'error'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {p.status === 'active_live'
                          ? 'LIVE KEY'
                          : p.status === 'active_builtin_free'
                          ? 'FREE ACTIVE'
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
                className={`rounded-2xl border p-5 space-y-4 lg:col-span-7 ${cardCls}`}
              >
                <div>
                  <h2 className="text-base font-bold">Configure Provider API Keys</h2>
                  <p className={`mt-0.5 text-xs ${mutedCls}`}>
                    Stored server-side only under `data/admin-api-keys.json`. Adding a Gemini or
                    OpenAI key upgrades CityPulse Vision AI immediately.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-bold">Gemini Vision API Key</label>
                      <span
                        className={`text-[10.5px] font-bold ${
                          providerView?.geminiConfigured ? 'text-emerald-600 dark:text-emerald-400' : mutedCls
                        }`}
                      >
                        {providerView?.geminiConfigured
                          ? `Configured via ${providerView.geminiSource ?? 'vault'} (${providerView.geminiMasked})`
                          : 'Using Free Local 5-Gate AI'}
                      </span>
                    </div>
                    <input
                      type="password"
                      value={geminiInput}
                      onChange={(e) => setGeminiInput(e.target.value)}
                      placeholder="AIzaSy... (leave blank to keep current)"
                      className={`mt-1 h-10 w-full rounded-lg border px-3 text-xs ${inputCls}`}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-bold">OpenAI Vision API Key</label>
                      <span
                        className={`text-[10.5px] font-bold ${
                          providerView?.openaiConfigured ? 'text-emerald-600 dark:text-emerald-400' : mutedCls
                        }`}
                      >
                        {providerView?.openaiConfigured
                          ? `Configured via ${providerView.openaiSource ?? 'vault'} (${providerView.openaiMasked})`
                          : 'Not set (optional)'}
                      </span>
                    </div>
                    <input
                      type="password"
                      value={openaiInput}
                      onChange={(e) => setOpenaiInput(e.target.value)}
                      placeholder="sk-... (leave blank to keep current)"
                      className={`mt-1 h-10 w-full rounded-lg border px-3 text-xs ${inputCls}`}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-bold">Google Maps / Street View API Key</label>
                      <span
                        className={`text-[10.5px] font-bold ${
                          providerView?.googleMapsConfigured ? 'text-emerald-600 dark:text-emerald-400' : mutedCls
                        }`}
                      >
                        {providerView?.googleMapsConfigured
                          ? `Configured via ${providerView.googleMapsSource ?? 'vault'} (${providerView.googleMapsMasked})`
                          : 'Free MapLibre + Esri + Embed Active'}
                      </span>
                    </div>
                    <input
                      type="password"
                      value={mapsInput}
                      onChange={(e) => setMapsInput(e.target.value)}
                      placeholder="AIzaSy..."
                      className={`mt-1 h-10 w-full rounded-lg border px-3 text-xs ${inputCls}`}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold">
                      Live Transit GTFS-RT / AIS-140 Feed URL
                    </label>
                    <input
                      type="url"
                      value={gtfsInput}
                      onChange={(e) => setGtfsInput(e.target.value)}
                      placeholder="https://transit.example.gov.in/gtfs-rt/vehicles"
                      className={`mt-1 h-10 w-full rounded-lg border px-3 text-xs ${inputCls}`}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-bold">DCC / KPPP Municipal Work-Order API Key</label>
                      <span
                        className={`text-[10.5px] font-bold ${
                          providerView?.municipalWorkOrderConfigured
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : mutedCls
                        }`}
                      >
                        {providerView?.municipalWorkOrderConfigured
                          ? `Configured (${providerView.municipalWorkOrderMasked})`
                          : 'Public KPPP Lookup Active'}
                      </span>
                    </div>
                    <input
                      type="password"
                      value={workOrderInput}
                      onChange={(e) => setWorkOrderInput(e.target.value)}
                      placeholder="DCC / e-Procurement integration token"
                      className={`mt-1 h-10 w-full rounded-lg border px-3 text-xs ${inputCls}`}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="h-10 w-full rounded-xl bg-[#0d7480] text-xs font-bold text-white hover:opacity-90"
                >
                  Save Provider API Keys to Server Vault
                </button>
              </form>

              {/* Issued URBANIX Partner API Keys */}
              <div className={`rounded-2xl border p-5 space-y-4 lg:col-span-5 ${cardCls}`}>
                <div>
                  <h2 className="text-base font-bold">URBANIX Partner API Keys</h2>
                  <p className={`mt-0.5 text-xs ${mutedCls}`}>
                    Issue and revoke scoped bearer tokens for municipal webhooks &amp; telemetry.
                  </p>
                </div>

                <form onSubmit={handleCreatePartnerKey} className="space-y-2.5">
                  <input
                    required
                    value={newKeyLabel}
                    onChange={(e) => setNewKeyLabel(e.target.value)}
                    placeholder="Key label (e.g. DCC SWM Fleet Sync)"
                    className={`h-9 w-full rounded-lg border px-3 text-xs ${inputCls}`}
                  />
                  <div className="flex gap-2">
                    <select
                      value={newKeyScope}
                      onChange={(e) => setNewKeyScope(e.target.value as PartnerKeyItem['scope'])}
                      className={`h-9 flex-1 rounded-lg border px-2.5 text-xs ${inputCls}`}
                    >
                      <option value="civic_ingest">civic_ingest</option>
                      <option value="transit_feed">transit_feed</option>
                      <option value="read_public">read_public</option>
                      <option value="full_admin">full_admin</option>
                    </select>
                    <button
                      type="submit"
                      className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Generate
                    </button>
                  </div>
                </form>

                {freshPlainKey && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/12 p-3 text-xs space-y-1.5">
                    <div className="font-bold text-emerald-700 dark:text-emerald-300">
                      Copy New API Key (Shown Once)
                    </div>
                    <div className="flex items-center gap-2">
                      <code className="hud-mono flex-1 truncate rounded bg-black/25 px-2 py-1 text-[11px]">
                        {freshPlainKey}
                      </code>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(freshPlainKey)}
                        className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-500"
                        title="Copy API key"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  {partnerKeys.map((k) => (
                    <div
                      key={k.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs ${subCardCls}`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold">{k.label}</div>
                        <div className={`hud-mono text-[10.5px] ${mutedCls}`}>
                          {k.prefix}•••• · {k.scope} · {k.active ? 'Active' : 'Revoked'}
                        </div>
                      </div>
                      {k.active && (
                        <button
                          type="button"
                          onClick={() => handleRevokePartnerKey(k.id)}
                          className="rounded-lg p-1.5 opacity-70 hover:bg-rose-500/20 hover:text-rose-500 hover:opacity-100"
                          title="Revoke key"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: AUDIT LOG */}
        {activeTab === 'audit' && (
          <section className={`rounded-2xl border p-5 ${cardCls}`}>
            <h2 className={`text-xs font-extrabold uppercase tracking-wider ${mutedCls}`}>
              Append-Only Security &amp; Operations Audit Log
            </h2>
            <div className="mt-3 space-y-2">
              {logs.slice(0, 20).map((log) => (
                <div
                  key={log.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${subCardCls}`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          log.outcome === 'blocked_403'
                            ? 'bg-rose-600 text-white'
                            : log.outcome === 'auth_failed'
                            ? 'bg-amber-600 text-white'
                            : 'bg-emerald-600/20 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {log.outcome}
                      </span>
                      <span className="font-bold">{log.action}</span>
                      <span className={`hud-mono ${mutedCls}`}>→ {log.targetId}</span>
                    </div>
                    <div className={mutedCls}>{log.details}</div>
                  </div>
                  <div className={`hud-mono text-right text-[10.5px] ${mutedCls}`}>
                    <div>{log.actor}</div>
                    <div>{log.timestamp.slice(0, 19).replace('T', ' ')}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
