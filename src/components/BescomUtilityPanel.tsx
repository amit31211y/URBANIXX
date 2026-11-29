'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crosshair,
  ExternalLink,
  Megaphone,
  PhoneCall,
  ShieldCheck,
  ThumbsUp,
  WifiOff,
  Zap,
} from 'lucide-react';
import { DAVANGERE_WASTE_STREETS } from '@/data/davangereWasteData';
import type { LngLat } from '@/domain/types';
import type { UtilityOutageNotice, UtilityServiceType } from '@/domain/wasteTypes';

interface BescomUtilityPanelProps {
  notices: UtilityOutageNotice[];
  savedHomeStreetId: string | null;
  onNoticeCreated: (notice: UtilityOutageNotice) => void;
  onNoticeUpdated: (notice: UtilityOutageNotice) => void;
  onLocateOutage: (notice: UtilityOutageNotice) => void;
  onFlyTo: (coord: LngLat, zoom?: number, pitch?: number, bearing?: number) => void;
}

export function BescomUtilityPanel(props: BescomUtilityPanelProps) {
  const [mode, setMode] = useState<'feed' | 'authority_post'>('feed');
  const [filterType, setFilterType] = useState<'all' | UtilityServiceType>('all');
  const [toast, setToast] = useState<string | null>(null);

  // Authority notice publisher form state
  const [serviceType, setServiceType] = useState<UtilityServiceType>('bescom_power');
  const [wardNumber, setWardNumber] = useState<number>(29);
  const [feederOrProvider, setFeederOrProvider] = useState('F-04 Vidyanagara 11kV Feeder');
  const [title, setTitle] = useState('');
  const [affectedAreasText, setAffectedAreasText] = useState('Vidyanagara 4th Cross, BIET Road');
  const [reason, setReason] = useState('');
  const [expectedFixLabel, setExpectedFixLabel] = useState('Today · 05:30 PM IST');
  const [expectedFixHours, setExpectedFixHours] = useState(3);
  const [posting, setPosting] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const savedStreet = useMemo(
    () =>
      props.savedHomeStreetId
        ? DAVANGERE_WASTE_STREETS.find((s) => s.id === props.savedHomeStreetId) ?? null
        : null,
    [props.savedHomeStreetId]
  );

  const homeActiveNotices = useMemo(() => {
    if (!savedStreet) return [];
    return props.notices.filter(
      (n) => n.status !== 'restored' && n.wardNumbers.includes(savedStreet.wardNumber)
    );
  }, [props.notices, savedStreet]);

  const filteredNotices = useMemo(() => {
    if (filterType === 'all') return props.notices;
    return props.notices.filter((n) => n.serviceType === filterType);
  }, [props.notices, filterType]);

  const activePowerCount = props.notices.filter(
    (n) => n.serviceType === 'bescom_power' && n.status !== 'restored'
  ).length;
  const activeNetCount = props.notices.filter(
    (n) => n.serviceType === 'internet_fiber' && n.status !== 'restored'
  ).length;

  const handleDialOrCopy = async (num: string, label: string) => {
    try {
      await navigator.clipboard?.writeText(num);
      showToast(`Copied ${num} (${label}) · Opening dialer`);
    } catch {
      showToast(`Call ${num} (${label})`);
    }
    if (typeof window !== 'undefined') {
      window.location.href = `tel:${num.replace(/[^+\d]/g, '')}`;
    }
  };

  const handleCorroborate = async (id: string) => {
    const res = await fetch('/api/utilities', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'corroborate', id }),
    });
    const json = (await res.json()) as { notice?: UtilityOutageNotice };
    if (res.ok && json.notice) {
      props.onNoticeUpdated(json.notice);
      showToast('Updated "Still Down" resident count for utility crew.');
    }
  };

  const handleMarkRestored = async (id: string) => {
    const res = await fetch('/api/utilities', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_status',
        id,
        status: 'restored',
        expectedFixLabel: 'Restored ✓',
      }),
    });
    const json = (await res.json()) as { notice?: UtilityOutageNotice };
    if (res.ok && json.notice) {
      props.onNoticeUpdated(json.notice);
      showToast('Notice marked RESTORED live!');
    }
  };

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setPosting(true);
    try {
      const res = await fetch('/api/utilities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceType,
          authorityName:
            serviceType === 'bescom_power'
              ? 'BESCOM Davangere Division (Official Notice)'
              : 'Davangere Fiber / Telecom Maintenance Desk',
          feederOrProvider,
          title,
          affectedAreasText,
          wardNumber,
          reason,
          expectedFixLabel,
          expectedFixHoursFromNow: expectedFixHours,
          status: 'under_maintenance',
          helpline: serviceType === 'bescom_power' ? '1912' : '1800-425-6020',
        }),
      });
      const json = (await res.json()) as { notice?: UtilityOutageNotice; error?: string };
      if (res.ok && json.notice) {
        props.onNoticeCreated(json.notice);
        props.onLocateOutage(json.notice);
        setTitle('');
        setReason('');
        setMode('feed');
        showToast(`Published official notice #${json.notice.officialRefId} & highlighted 3D zone!`);
      } else {
        showToast(json.error ?? 'Could not publish notice.');
      }
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Header Banner */}
      <div className="overflow-hidden rounded-xl border border-amber-400/45 bg-amber-950/25">
        <div className="relative h-24 w-full bg-slate-950">
          <img
            src="/real-media/portal-davangere-transit.jpg"
            alt="Davangere Utility & Power Corridor"
            className="h-full w-full object-cover opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-amber-900/20" />
          <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                <Zap className="h-3.5 w-3.5" />
                BESCOM &amp; INTERNET OUTAGE HUB
              </div>
              <div className="text-xs font-extrabold text-white leading-tight">
                Power Cuts, Maintenance &amp; Fiber Restoration ETA
              </div>
            </div>
            <span className="hud-mono rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950">
              DEMO + 1912
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-black/40 p-1.5">
          <button
            type="button"
            onClick={() => setMode('feed')}
            className={`h-7 rounded-lg text-[10px] font-extrabold ${
              mode === 'feed'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            Active Outages ({activePowerCount + activeNetCount})
          </button>
          <button
            type="button"
            onClick={() => setMode('authority_post')}
            className={`h-7 rounded-lg text-[10px] font-extrabold ${
              mode === 'authority_post'
                ? 'bg-cyan-400 text-slate-950'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            + Authority Post Notice
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1.5 text-[10px] font-bold text-emerald-200">
          <Check className="mr-1 inline h-3.5 w-3.5" />
          {toast}
        </div>
      )}

      {/* Auto-Check Resident's Saved Home Ward */}
      {savedStreet && (
        <div
          className={`rounded-xl border p-2.5 text-[10px] ${
            homeActiveNotices.length > 0
              ? 'border-rose-400/55 bg-rose-950/35 text-rose-100'
              : 'border-emerald-400/45 bg-emerald-950/30 text-emerald-100'
          }`}
        >
          {homeActiveNotices.length > 0 ? (
            <div className="space-y-1">
              <div className="font-extrabold text-rose-300">
                <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                Active Maintenance in Your Saved Ward ({savedStreet.wardName})!
              </div>
              {homeActiveNotices.map((hn) => (
                <div key={hn.id} className="text-[10px]">
                  • <strong>{hn.title}</strong> — Expected Fix:{' '}
                  <span className="font-extrabold text-amber-300">{hn.expectedFixLabel}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="font-bold text-emerald-200">
              <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-emerald-400" />
              Your Saved Ward ({savedStreet.wardName}): Power &amp; Fiber ALL CLEAR!
            </div>
          )}
        </div>
      )}

      {/* Verified Official BESCOM Channels */}
      <div className="rounded-xl border border-white/10 bg-white/5 p-2.5 space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-bold text-amber-200">Official BESCOM Davangere Channels</span>
          <a
            href="https://bescom.karnataka.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-bold text-cyan-300 hover:underline"
          >
            BESCOM Portal <ExternalLink className="h-3 w-3" />
          </a>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => handleDialOrCopy('1912', 'BESCOM 24x7 Power Helpline')}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-amber-500 text-[10px] font-extrabold text-slate-950 hover:bg-amber-400"
          >
            <PhoneCall className="h-3.5 w-3.5" /> Call BESCOM 1912
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard?.writeText('9483191212');
              } catch {
                // ignore
              }
              showToast('Copied BESCOM Safety WhatsApp: 9483191212');
            }}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/10 text-[10px] font-bold text-white hover:bg-white/20"
          >
            <Copy className="h-3 w-3" /> WhatsApp 9483191212
          </button>
        </div>
      </div>

      {/* ==================== MODE 1: ACTIVE OUTAGES & RESTORATION TIMERS ==================== */}
      {mode === 'feed' && (
        <>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/35 p-1">
            {(
              [
                ['all', `All (${props.notices.length})`],
                ['bescom_power', `BESCOM (${activePowerCount})`],
                ['internet_fiber', `Internet (${activeNetCount})`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterType(k)}
                className={`h-7 rounded-lg text-[10px] font-bold ${
                  filterType === k
                    ? 'bg-white text-slate-950'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {filteredNotices.map((n) => {
              const isPower = n.serviceType === 'bescom_power';
              const isRestored = n.status === 'restored';
              return (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3 space-y-2 ${
                    isRestored
                      ? 'border-emerald-400/40 bg-emerald-950/20'
                      : isPower
                      ? 'border-amber-400/45 bg-amber-950/20'
                      : 'border-purple-400/45 bg-purple-950/25'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[9px]">
                    <span
                      className={`hud-mono inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-extrabold uppercase ${
                        isPower
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-purple-400 text-slate-950'
                      }`}
                    >
                      {isPower ? <Zap className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                      {isPower ? 'BESCOM POWER' : 'INTERNET / FIBER'}
                    </span>
                    <span
                      className={`hud-mono rounded px-1.5 py-0.5 font-extrabold uppercase ${
                        isRestored
                          ? 'bg-emerald-500 text-slate-950'
                          : n.status === 'fault_restoring'
                          ? 'bg-rose-600 text-white'
                          : 'bg-white/15 text-amber-200'
                      }`}
                    >
                      {n.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div>
                    <div className="font-extrabold text-white text-xs leading-snug">{n.title}</div>
                    <div className="mt-0.5 text-[10px] font-semibold text-cyan-300">
                      {n.feederOrProvider}
                    </div>
                  </div>

                  {/* Expected Restoration Time Callout */}
                  <div className="flex items-center justify-between rounded-lg border border-white/10 bg-slate-950/85 px-2.5 py-1.5">
                    <span className="inline-flex items-center gap-1 text-[10px] text-slate-300">
                      <Clock className="h-3.5 w-3.5 text-emerald-400" />
                      Expected Fix:
                    </span>
                    <span className="hud-mono text-[11px] font-extrabold text-emerald-300">
                      {n.expectedFixLabel}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {n.affectedAreas.map((area) => (
                      <span
                        key={area}
                        className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-semibold text-slate-200"
                      >
                        📍 {area}
                      </span>
                    ))}
                  </div>

                  <p className="text-[10px] leading-relaxed text-slate-300">{n.reason}</p>

                  <div className="flex items-center justify-between text-[9px] text-slate-400">
                    <span>Ref: {n.officialRefId}</span>
                    <span>{n.isDemo ? 'DEMO NOTICE' : 'OFFICIAL UPDATE'}</span>
                  </div>

                  <div className="grid grid-cols-3 gap-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => props.onLocateOutage(n)}
                      className="inline-flex h-7 items-center justify-center gap-1 rounded-lg bg-cyan-500/20 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/35"
                    >
                      <Crosshair className="h-3 w-3" /> 3D Area
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCorroborate(n.id)}
                      className="inline-flex h-7 items-center justify-center gap-1 rounded-lg bg-white/10 text-[10px] font-bold text-slate-200 hover:bg-amber-500/25"
                    >
                      <ThumbsUp className="h-3 w-3 text-amber-300" /> Down ({n.stillDownReports})
                    </button>
                    {!isRestored ? (
                      <button
                        type="button"
                        onClick={() => handleMarkRestored(n.id)}
                        className="inline-flex h-7 items-center justify-center gap-1 rounded-lg bg-emerald-500/20 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/35"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Fixed
                      </button>
                    ) : (
                      <span className="inline-flex h-7 items-center justify-center rounded-lg bg-emerald-500/20 text-[10px] font-extrabold text-emerald-300">
                        Restored ✓
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ==================== MODE 2: AUTHORITY NOTICE PUBLISHER (BESCOM / TELECOM) ==================== */}
      {mode === 'authority_post' && (
        <form
          onSubmit={handlePublishNotice}
          className="rounded-xl border border-cyan-400/40 bg-slate-950/90 p-3 space-y-2"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-cyan-300">
            <Megaphone className="h-4 w-4" />
            <span>Publish Official BESCOM / Internet Maintenance Notice</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setServiceType('bescom_power');
                setFeederOrProvider('F-04 Vidyanagara 11kV Feeder');
              }}
              className={`h-8 rounded-lg text-[10px] font-extrabold ${
                serviceType === 'bescom_power'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/10 text-slate-300'
              }`}
            >
              ⚡ BESCOM Power Cut
            </button>
            <button
              type="button"
              onClick={() => {
                setServiceType('internet_fiber');
                setFeederOrProvider('BSNL / Local Fiber Trunk Corridor');
              }}
              className={`h-8 rounded-lg text-[10px] font-extrabold ${
                serviceType === 'internet_fiber'
                  ? 'bg-purple-400 text-slate-950'
                  : 'bg-white/10 text-slate-300'
              }`}
            >
              📶 Internet / Fiber Cut
            </button>
          </div>

          <select
            aria-label="Affected Davangere Ward"
            value={wardNumber}
            onChange={(e) => {
              const wn = Number(e.target.value);
              setWardNumber(wn);
              const match = DAVANGERE_WASTE_STREETS.find((s) => s.wardNumber === wn);
              if (match) setAffectedAreasText(`${match.locality}, ${match.streetName}`);
            }}
            className="h-8 w-full rounded-lg border border-white/15 bg-slate-900 px-2 text-xs text-white"
          >
            {Array.from(new Map(DAVANGERE_WASTE_STREETS.map((s) => [s.wardNumber, s])).values()).map(
              (w) => (
                <option key={w.wardNumber} value={w.wardNumber}>
                  {w.wardName}
                </option>
              )
            )}
          </select>

          <input
            required
            minLength={3}
            value={feederOrProvider}
            onChange={(e) => setFeederOrProvider(e.target.value)}
            placeholder="Feeder / Substation or ISP Corridor"
            className="h-8 w-full rounded-lg border border-white/15 bg-slate-900 px-2 text-xs text-white"
          />
          <input
            required
            minLength={5}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              serviceType === 'bescom_power'
                ? 'e.g. 11kV Transformer Maintenance Shutdown'
                : 'e.g. Broadband Fiber Cut — Optical Splice Repair'
            }
            className="h-8 w-full rounded-lg border border-white/15 bg-slate-900 px-2 text-xs text-white"
          />
          <input
            required
            minLength={3}
            value={affectedAreasText}
            onChange={(e) => setAffectedAreasText(e.target.value)}
            placeholder="Affected areas (comma-separated)"
            className="h-8 w-full rounded-lg border border-white/15 bg-slate-900 px-2 text-xs text-white"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <input
              required
              value={expectedFixLabel}
              onChange={(e) => setExpectedFixLabel(e.target.value)}
              placeholder="Expected fix (e.g. Today 5:30 PM)"
              className="h-8 rounded-lg border border-emerald-400/40 bg-slate-900 px-2 text-xs text-white"
            />
            <input
              type="number"
              min={0.5}
              max={48}
              step={0.5}
              value={expectedFixHours}
              onChange={(e) => setExpectedFixHours(Number(e.target.value))}
              placeholder="Hours to fix"
              className="h-8 rounded-lg border border-white/15 bg-slate-900 px-2 text-xs text-white"
            />
          </div>
          <textarea
            required
            minLength={10}
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain exact maintenance work & crew status..."
            className="w-full rounded-lg border border-white/15 bg-slate-900 p-2 text-xs text-white"
          />
          <button
            type="submit"
            disabled={posting}
            className="h-9 w-full rounded-lg bg-emerald-500 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {posting ? 'Publishing Official Notice...' : 'Publish Notice & Alert Ward Residents'}
          </button>
        </form>
      )}
    </div>
  );
}
