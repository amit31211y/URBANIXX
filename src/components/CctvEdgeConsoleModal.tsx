'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Globe,
  Phone,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import {
  DAVANGERE_CCTV_NODES,
  type CctvNodeAlertState,
  type DavangereCctvNode,
} from '@/data/davangereCctvNodes';
import type { CctvConsensusResult, CctvFeedMode, CctvFrameTelemetry } from '@/domain/cctvEdgeAi';
import type { LiveTrackerSummary } from '@/domain/liveObjectTracker';
import type { CivicReport } from '@/domain/types';
import { LiveAiCctvStream, type LiveStreamCapturePayload } from './LiveAiCctvStream';

interface LivePublicCameraItem {
  id: string;
  streamType: 'hls' | 'mp4';
  hlsUrl?: string;
  tflId?: string;
  name: string;
  provider: string;
  qualityBadge: string;
  proxyVideoUrl: string;
}

interface CctvEdgeConsoleModalProps {
  initialNode: DavangereCctvNode;
  isDark: boolean;
  onClose: () => void;
  onAlertDispatched: (
    nodeId: string,
    alertState: CctvNodeAlertState,
    report: CivicReport | null
  ) => void;
}

async function sha256HexBrowser(text: string): Promise<string | null> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return null;
    const enc = new TextEncoder().encode(text);
    const hashBuf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

export function CctvEdgeConsoleModal({
  initialNode,
  isDark,
  onClose,
  onAlertDispatched,
}: CctvEdgeConsoleModalProps) {
  const [selectedNode, setSelectedNode] = useState<DavangereCctvNode>(initialNode);
  const [catalogFeeds, setCatalogFeeds] = useState<LivePublicCameraItem[]>([]);
  const [selectedCatalogFeed, setSelectedCatalogFeed] = useState<LivePublicCameraItem | null>(null);
  const [hlsInput, setHlsInput] = useState('');
  const [customHlsUrl, setCustomHlsUrl] = useState<string | undefined>(undefined);

  const [liveSummary, setLiveSummary] = useState<LiveTrackerSummary | null>(null);
  const [livePixel, setLivePixel] = useState<CctvFrameTelemetry | null>(null);
  const [liveNeuralFps, setLiveNeuralFps] = useState(0);
  const [liveDisplayFps, setLiveDisplayFps] = useState(60);
  const [liveVideoRes, setLiveVideoRes] = useState('800×600');
  const [liveBackend, setLiveBackend] = useState('webgl');
  const [liveFeedMode, setLiveFeedMode] = useState<CctvFeedMode>('custom_hls_stream');

  const [dispatching, setDispatching] = useState(false);
  const [serverResult, setServerResult] = useState<{
    ok: boolean;
    status: number;
    message: string;
    hmacSignature?: string;
    cloudProvider?: string;
    cloudNote?: string;
    dispatchedReportId?: string;
    manipulationBlocked?: boolean;
    consensus?: CctvConsensusResult;
  } | null>(null);

  const captureRef = useRef<(() => Promise<LiveStreamCapturePayload | null>) | null>(null);

  // Load real live HD HLS + TfL public traffic cameras from /api/cctv/live-catalog
  useEffect(() => {
    let mounted = true;
    fetch('/api/cctv/live-catalog')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { feeds?: LivePublicCameraItem[] } | null) => {
        if (mounted && Array.isArray(d?.feeds)) {
          setCatalogFeeds(d.feeds);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const submitLiveCaptureToServer = async (testForgedAttack = false) => {
    setDispatching(true);
    setServerResult(null);
    try {
      const captured = await captureRef.current?.();
      if (!captured || captured.frames.length < 3) {
        setServerResult({
          ok: false,
          status: 400,
          message:
            'Wait 1 second for the live HD video stream to finish buffering before capturing 3 live frames.',
        });
        return;
      }

      const frameSha256 = await sha256HexBrowser(captured.frameDataUrl);
      const bodyPayload: Record<string, unknown> = {
        cameraId: selectedNode.id,
        feedMode: captured.feedMode,
        frames: captured.frames,
        neuralSummary: captured.neuralSummary,
        frameDataUrl: captured.frameDataUrl,
        frameSha256,
        autoDispatchToAdmin: true,
      };

      if (testForgedAttack) {
        bodyPayload.claimedClass = 'women_safety_distress';
        bodyPayload.claimedScore = 99;
      }

      const res = await fetch('/api/cctv/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        manipulationDetected?: boolean;
        consensus?: CctvConsensusResult;
        hmacSignature?: string;
        cloudVerification?: { used: boolean; provider: string; note: string };
        dispatchedReport?: CivicReport | null;
      };

      if (!res.ok) {
        setServerResult({
          ok: false,
          status: res.status,
          message: data.error ?? 'Server rejected manipulated payload.',
          manipulationBlocked: Boolean(data.manipulationDetected || res.status === 422),
          consensus: data.consensus,
        });
        return;
      }

      const v = data.consensus?.verdict ?? 'normal_clear';
      const nextNodeState: CctvNodeAlertState =
        v === 'women_safety_distress'
          ? 'women_safety_alert'
          : v === 'camera_tamper_attempt'
          ? 'tamper_alert'
          : v === 'normal_clear'
          ? 'monitoring'
          : 'civic_defect';

      onAlertDispatched(selectedNode.id, nextNodeState, data.dispatchedReport ?? null);

      setServerResult({
        ok: true,
        status: res.status,
        message: data.dispatchedReport
          ? `Server-verified 3 live HD frames & dispatched Ticket ${data.dispatchedReport.id} to Admin ICCC (${data.consensus?.suggestedDepartment}).`
          : `Server-verified 3 live HD frames (${captured.neuralSummary.persons} person, ${captured.neuralSummary.vehicles} vehicles tracked): corridor illumination & pavement normal — zero false alert dispatched!`,
        hmacSignature: data.hmacSignature,
        cloudProvider: data.cloudVerification?.provider,
        cloudNote: data.cloudVerification?.note,
        dispatchedReportId: data.dispatchedReport?.id,
        consensus: data.consensus,
      });
    } catch (err) {
      setServerResult({
        ok: false,
        status: 500,
        message: err instanceof Error ? err.message : 'Server verification error.',
      });
    } finally {
      setDispatching(false);
    }
  };

  const panelBg = isDark
    ? 'border-white/15 bg-[#091017] text-[#eef3f5]'
    : 'border-[#1f3038]/15 bg-white text-[#1f3038]';
  const subCls = isDark
    ? 'border-white/10 bg-[#101a24] text-slate-200'
    : 'border-[#1f3038]/12 bg-[#f4f7f9] text-[#1f3038]';
  const mutedCls = isDark ? 'text-slate-400' : 'text-[#54656e]';

  const activeTracks = liveSummary?.activeTracks ?? [];
  const resolvedHlsOverride =
    customHlsUrl ||
    (selectedCatalogFeed?.streamType === 'hls' ? selectedCatalogFeed.hlsUrl : undefined);
  const resolvedTflOverride =
    !customHlsUrl && selectedCatalogFeed?.streamType === 'mp4'
      ? selectedCatalogFeed.tflId
      : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="URBANIX Real-Time HD Neural AI CCTV Command Console"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[93vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${panelBg}`}
      >
        {/* TOP COMMAND HEADER */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-current/10 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-400 ring-1 ring-cyan-400/40">
              <Video className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-extrabold tracking-tight">
                  URBANIX Live HD Neural AI Surveillance — {selectedNode.poleCode}
                </h2>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-500">
                  CONTINUOUS HD HLS ({liveVideoRes} · {liveDisplayFps} FPS) · COCO-SSD + IOU TRACKER
                </span>
              </div>
              <p className={`text-[11px] ${mutedCls}`}>
                {selectedNode.name} · {selectedNode.wardLabel} · Continuous open-source HD HLS
                (Statens Vegvesen / DOT) + 1080p 60fps WebRTC camera
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Live CCTV Console"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-current/15 hover:bg-rose-500/15 hover:text-rose-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* DAVANGERE SMART POLE BAR */}
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-current/10 px-4 py-2">
          {DAVANGERE_CCTV_NODES.map((node) => {
            const active = node.id === selectedNode.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => {
                  setSelectedNode(node);
                  setSelectedCatalogFeed(null);
                  setCustomHlsUrl(undefined);
                  setServerResult(null);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                  active
                    ? 'border-cyan-500 bg-cyan-600 text-white'
                    : `${subCls} hover:border-cyan-500/60`
                }`}
              >
                <Radio className="h-3 w-3" />
                <span>{node.poleCode}</span>
                <span className="hidden opacity-80 sm:inline">· Ward {node.wardNumber}</span>
              </button>
            );
          })}
        </div>

        {/* MAIN SPLIT BODY */}
        <div className="fast-scroll grid flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
          {/* LEFT 7 COLS: REAL LIVE HD VIDEO STREAM + TENSORFLOW.JS TRACKING + OPEN-SOURCE FEED SWITCHER */}
          <div className="space-y-3 lg:col-span-7">
            <LiveAiCctvStream
              node={selectedNode}
              customHlsUrl={resolvedHlsOverride}
              tflIdOverride={resolvedTflOverride}
              feedLabelOverride={selectedCatalogFeed?.name}
              captureRef={captureRef}
              onLiveTelemetry={(t) => {
                setLiveSummary(t.summary);
                setLivePixel(t.pixelTelemetry);
                setLiveNeuralFps(t.neuralFps);
                setLiveDisplayFps(t.displayFps);
                setLiveVideoRes(t.videoResolution);
                setLiveBackend(t.backend);
                setLiveFeedMode(t.feedMode);
              }}
            />

            {/* LIVE PUBLIC OPEN-SOURCE HD HLS + STREET CAMERA PICKER */}
            <div className={`space-y-2 rounded-xl border p-3 ${subCls}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-cyan-500">
                  <Globe className="h-3.5 w-3.5" />
                  Live Open-Source HD HLS &amp; Traffic Streams ({catalogFeeds.length || 16} Online)
                </span>
                <span className={`text-[10px] ${mutedCls}`}>
                  Continuous live MPEG-TS HLS video · Zero fixed images
                </span>
              </div>

              {catalogFeeds.length > 0 && (
                <select
                  aria-label="Choose a live public HD traffic camera stream"
                  value={selectedCatalogFeed?.id ?? ''}
                  onChange={(e) => {
                    const found = catalogFeeds.find((f) => f.id === e.target.value) ?? null;
                    setSelectedCatalogFeed(found);
                    setCustomHlsUrl(undefined);
                    setServerResult(null);
                  }}
                  className={`h-9 w-full rounded-lg border px-2.5 text-xs font-semibold ${
                    isDark
                      ? 'border-white/15 bg-[#070e15] text-white'
                      : 'border-slate-300 bg-white text-slate-900'
                  }`}
                >
                  <option value="">
                    DEFAULT HD HLS · {selectedNode.liveHlsLabel}
                  </option>
                  {catalogFeeds.map((cam) => (
                    <option key={cam.id} value={cam.id}>
                      [{cam.qualityBadge}] {cam.name} — {cam.provider}
                    </option>
                  ))}
                </select>
              )}

              {/* Optional Custom Allowlisted Public DOT HLS (.m3u8) Input */}
              <div className="flex gap-1.5">
                <input
                  type="url"
                  value={hlsInput}
                  onChange={(e) => setHlsInput(e.target.value)}
                  placeholder="Optional allowlisted public DOT .m3u8 HLS URL (Vegvesen / Caltrans)..."
                  className={`h-8 flex-1 rounded-lg border px-2.5 text-[11px] ${
                    isDark
                      ? 'border-white/12 bg-[#070e15] text-white placeholder:text-slate-500'
                      : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (hlsInput.trim().startsWith('https://')) {
                      setCustomHlsUrl(hlsInput.trim());
                      setSelectedCatalogFeed(null);
                    }
                  }}
                  className="h-8 rounded-lg bg-cyan-600 px-3 text-[11px] font-bold text-white hover:bg-cyan-500"
                >
                  Connect HLS
                </button>
              </div>
            </div>

            {/* REAL 3-FRAME ANTI-TAMPER CAPTURE & ADMIN DISPATCH ACTIONS */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={dispatching}
                onClick={() => submitLiveCaptureToServer(false)}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0d7480] px-4 text-xs font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
              >
                {dispatching ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>
                  {dispatching
                    ? 'Verifying 3 Live HD Frames Server-Side...'
                    : 'Capture 3 Live Frames · Verify & Dispatch to Admin'}
                </span>
              </button>
              <button
                type="button"
                disabled={dispatching}
                onClick={() => submitLiveCaptureToServer(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/10 px-3.5 text-xs font-bold text-rose-500 hover:bg-rose-500 hover:text-white disabled:opacity-60"
              >
                <ShieldAlert className="h-4 w-4" />
                <span>Test Anti-Spoof (422)</span>
              </button>
            </div>
          </div>

          {/* RIGHT 5 COLS: LIVE MULTI-OBJECT TRACKER TABLE + WOMEN SAFETY & SERVER ANTI-TAMPER RESULTS */}
          <div className="flex flex-col space-y-3 lg:col-span-5">
            {/* LIVE NEURAL OBJECT TRACKER STATS */}
            <div className={`space-y-2.5 rounded-xl border p-3.5 ${subCls}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-extrabold">
                  <Cpu className="h-4 w-4 text-cyan-500" />
                  Real-Time Neural Multi-Object Tracker
                </span>
                <span className="hud-mono rounded bg-cyan-500/15 px-2 py-0.5 text-[10px] font-extrabold text-cyan-500">
                  {liveBackend.toUpperCase()} · {liveDisplayFps} FPS / {liveNeuralFps || 10} Hz AI
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5 text-center">
                <div className="rounded-lg border border-current/10 bg-black/15 py-1.5">
                  <div className={`text-[9.5px] font-bold uppercase ${mutedCls}`}>Persons</div>
                  <div className="hud-mono text-base font-extrabold text-emerald-400">
                    {liveSummary?.counts.persons ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-current/10 bg-black/15 py-1.5">
                  <div className={`text-[9.5px] font-bold uppercase ${mutedCls}`}>Cars/Bus</div>
                  <div className="hud-mono text-base font-extrabold text-sky-400">
                    {(liveSummary?.counts.cars ?? 0) +
                      (liveSummary?.counts.buses ?? 0) +
                      (liveSummary?.counts.trucks ?? 0)}
                  </div>
                </div>
                <div className="rounded-lg border border-current/10 bg-black/15 py-1.5">
                  <div className={`text-[9.5px] font-bold uppercase ${mutedCls}`}>2-Wheel</div>
                  <div className="hud-mono text-base font-extrabold text-amber-400">
                    {liveSummary?.counts.twoWheelers ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-current/10 bg-black/15 py-1.5">
                  <div className={`text-[9.5px] font-bold uppercase ${mutedCls}`}>Tracks</div>
                  <div className="hud-mono text-base font-extrabold text-cyan-400">
                    {liveSummary?.totalUniqueTracksSeen ?? 0}
                  </div>
                </div>
              </div>

              {/* LIVE TRACKED OBJECTS TABLE (PERSISTENT TRK-01..NN IDS!) */}
              <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                {activeTracks.length === 0 ? (
                  <div className={`py-2 text-center text-[11px] ${mutedCls}`}>
                    Running TensorFlow.js COCO-SSD on live HD video frames...
                  </div>
                ) : (
                  activeTracks.slice(0, 8).map((tr) => (
                    <div
                      key={tr.trackId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-current/10 bg-black/10 px-2.5 py-1 text-[11px]"
                    >
                      <div className="flex items-center gap-2">
                        <span className="hud-mono font-extrabold text-cyan-400">{tr.trackId}</span>
                        <span className="font-bold uppercase">{tr.className}</span>
                        <span className={`hud-mono text-[10px] ${mutedCls}`}>
                          {Math.round(tr.score * 100)}%
                        </span>
                      </div>
                      <span className={`hud-mono text-[10px] ${mutedCls}`}>
                        {Math.round(tr.speedPxPerSec)} px/s · {tr.dwellSeconds}s
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* LIVE WOMEN SAFETY & STREETLIGHT MONITOR */}
            <div
              className={`rounded-xl border p-3 text-[11px] ${
                liveSummary?.womenSafetyRisk === 'alert'
                  ? 'border-rose-500/50 bg-rose-500/15'
                  : liveSummary?.womenSafetyRisk === 'watch'
                  ? 'border-amber-500/45 bg-amber-500/12'
                  : 'border-emerald-500/35 bg-emerald-500/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-extrabold">
                <span className="flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5" />
                  Women Safety &amp; Illumination Watch
                </span>
                <a
                  href="tel:112"
                  className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white"
                >
                  <Phone className="h-3 w-3" />
                  Dial 112
                </a>
              </div>
              <p className={`mt-1 leading-relaxed ${mutedCls}`}>
                {liveSummary?.womenSafetyNote ??
                  'Evaluating real tracked pedestrian motion & illumination on live HD stream.'}{' '}
                (In a real emergency always call <strong>112</strong> or <strong>108</strong> directly.)
              </p>
            </div>

            {/* SERVER ANTI-TAMPER VERIFICATION RESULT */}
            {serverResult && (
              <div
                className={`space-y-1.5 rounded-xl border p-3 text-xs ${
                  serverResult.ok
                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-200'
                    : 'border-rose-500/45 bg-rose-500/12 text-rose-700 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center gap-1.5 font-extrabold">
                  {serverResult.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
                  )}
                  <span>
                    {serverResult.manipulationBlocked
                      ? 'MANIPULATION BLOCKED (HTTP 422 · AUDIT LOGGED)'
                      : serverResult.ok
                      ? 'VERIFIED BY SERVER ANTI-TAMPER GUARD'
                      : `SERVER REJECTED (HTTP ${serverResult.status})`}
                  </span>
                </div>
                <p className="leading-relaxed">{serverResult.message}</p>
                {serverResult.hmacSignature && (
                  <div className="hud-mono text-[10px] opacity-85">
                    HMAC-SHA256: {serverResult.hmacSignature.slice(0, 28)}…
                  </div>
                )}
                {serverResult.dispatchedReportId && (
                  <div className="pt-1">
                    <Link
                      href="/admin"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-500"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Open Verified Ticket in Admin Portal →
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* REAL PIXEL TELEMETRY STRIP */}
            <div className={`space-y-1.5 rounded-xl border p-3 ${subCls}`}>
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-cyan-500" />
                  Measured Optical &amp; Road Surface Telemetry
                </span>
                <span className="hud-mono text-[10px] opacity-75">{liveFeedMode}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded bg-black/15 py-1">
                  <div className={`text-[9px] uppercase ${mutedCls}`}>Mean Luma</div>
                  <div className="hud-mono text-xs font-extrabold">
                    {livePixel?.meanBrightness ?? '--'}
                  </div>
                </div>
                <div className="rounded bg-black/15 py-1">
                  <div className={`text-[9px] uppercase ${mutedCls}`}>Sobel Rough</div>
                  <div className="hud-mono text-xs font-extrabold">
                    {livePixel?.edgeRoughnessScore ?? '--'}
                  </div>
                </div>
                <div className="rounded bg-black/15 py-1">
                  <div className={`text-[9px] uppercase ${mutedCls}`}>Night Dark</div>
                  <div className="hud-mono text-xs font-extrabold">
                    {livePixel ? `${Math.round(livePixel.nightDarkRatio * 100)}%` : '--'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
