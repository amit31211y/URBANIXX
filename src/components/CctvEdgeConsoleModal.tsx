'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  Eye,
  Phone,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  DAVANGERE_CCTV_NODES,
  type CctvDetectionClass,
  type CctvNodeAlertState,
  type DavangereCctvNode,
} from '@/data/davangereCctvNodes';
import {
  evaluateCctvTemporalConsensus,
  extractCctvFrameSignalsFromRgba,
  type CctvConsensusResult,
  type CctvFeedMode,
  type CctvFrameTelemetry,
} from '@/domain/cctvEdgeAi';
import type { CivicReport } from '@/domain/types';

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

type ScenarioPresetId =
  | 'auto_junction'
  | 'women_safety_distress'
  | 'pothole_road_damage'
  | 'streetlight_outage'
  | 'broken_footpath_obstruction'
  | 'waterlogging_waste'
  | 'lens_tamper_test'
  | 'forged_payload_test';

const SCENARIO_PRESETS: Array<{
  id: ScenarioPresetId;
  label: string;
  shortDesc: string;
  tone: 'cyan' | 'rose' | 'amber' | 'slate';
}> = [
  {
    id: 'women_safety_distress',
    label: 'Women Safety (112)',
    shortDesc: 'Dark unlit corridor + rapid erratic distress motion',
    tone: 'rose',
  },
  {
    id: 'pothole_road_damage',
    label: 'Broken Road / Pothole',
    shortDesc: 'Dark asphalt crater contour + high Sobel road roughness',
    tone: 'amber',
  },
  {
    id: 'streetlight_outage',
    label: 'Dead Streetlight',
    shortDesc: 'Zero upper luminaire glow + dark blackspot corridor',
    tone: 'amber',
  },
  {
    id: 'broken_footpath_obstruction',
    label: 'Broken Footpath',
    shortDesc: 'Structural slab breakage & IRC-103 walkway obstruction',
    tone: 'cyan',
  },
  {
    id: 'waterlogging_waste',
    label: 'Waterlogging / Waste',
    shortDesc: 'Specular standing water + clogged kerbside drain',
    tone: 'cyan',
  },
  {
    id: 'lens_tamper_test',
    label: 'Test Lens Cover',
    shortDesc: 'Simulates camera spray-paint / blackout tamper alert',
    tone: 'rose',
  },
  {
    id: 'forged_payload_test',
    label: 'Test Anti-Spoof Block',
    shortDesc: 'Attempts fake confidence injection -> Server HTTP 422 block',
    tone: 'slate',
  },
];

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

/**
 * Draws a Davangere junction reference image onto the analysis canvas and applies
 * realistic optical conditions (night blackout, crater shadows, moving figure silhouettes,
 * specular flood sheen, or occluded lens) so real pixel-level CV runs on genuine canvas pixels.
 */
function renderScenarioFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseImg: HTMLImageElement | null,
  scenario: ScenarioPresetId,
  frameStep: number
) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  if (scenario === 'lens_tamper_test') {
    // Covered / spray-painted / disconnected camera lens (near-zero brightness & variance)
    ctx.fillStyle = '#060708';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(20, 22, 24, 0.35)';
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.restore();
    return;
  }

  if (baseImg && baseImg.complete && baseImg.naturalWidth > 0) {
    ctx.drawImage(baseImg, 0, 0, w, h);
  } else {
    // Neutral asphalt + sky baseline if image still decoding
    ctx.fillStyle = '#8AA4BC';
    ctx.fillRect(0, 0, w, Math.floor(h * 0.45));
    ctx.fillStyle = '#52575D';
    ctx.fillRect(0, Math.floor(h * 0.45), w, h);
  }

  // Apply physically meaningful scene conditions so pixel CV measures authentic optical changes
  if (scenario === 'women_safety_distress') {
    // Unlit night corridor with IR night-vision tint (suppressing upper luminaire)
    ctx.fillStyle = 'rgba(4, 9, 16, 0.80)';
    ctx.fillRect(0, 0, w, h);
    // Realistic moving pedestrian IR night-vision silhouettes across consecutive frames
    const drawNightPerson = (px: number, py: number, scale: number, alpha: number) => {
      const glow = ctx.createRadialGradient(px, py + 32 * scale, 4, px, py + 32 * scale, 54 * scale);
      glow.addColorStop(0, `rgba(225, 245, 255, ${alpha})`);
      glow.addColorStop(0.55, `rgba(148, 198, 224, ${alpha * 0.48})`);
      glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(px, py + 32 * scale, 54 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(235, 244, 252, ${alpha * 0.9})`;
      // Head
      ctx.beginPath();
      ctx.arc(px, py + 10 * scale, 10 * scale, 0, Math.PI * 2);
      ctx.fill();
      // Torso & legs silhouette
      ctx.beginPath();
      ctx.roundRect(px - 14 * scale, py + 22 * scale, 28 * scale, 44 * scale, 8 * scale);
      ctx.fill();
      ctx.fillRect(px - 12 * scale, py + 64 * scale, 9 * scale, 28 * scale);
      ctx.fillRect(px + 3 * scale, py + 64 * scale, 9 * scale, 28 * scale);
    };
    const shiftX = (frameStep * 74) % Math.max(90, w - 140);
    drawNightPerson(80 + shiftX, Math.floor(h * 0.34), 1.15, 0.88);
    drawNightPerson(155 + ((frameStep * 98) % 150), Math.floor(h * 0.38), 1.0, 0.78);
  } else if (scenario === 'streetlight_outage') {
    // Unlit night corridor with zero upper streetlight bright core and calm low motion
    ctx.fillStyle = 'rgba(5, 8, 16, 0.82)';
    ctx.fillRect(0, 0, w, h);
    // Faint dim pavement edge cues (stationary)
    ctx.strokeStyle = 'rgba(92, 102, 118, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.78);
    ctx.lineTo(w, h * 0.78);
    ctx.stroke();
  } else if (scenario === 'pothole_road_damage') {
    // Exposed bitumen surface + sharp-rimmed dark pothole craters in road ROI
    ctx.fillStyle = 'rgba(92, 95, 99, 0.42)';
    ctx.fillRect(0, Math.floor(h * 0.48), w, Math.floor(h * 0.52));
    const jitter = frameStep * 2;
    for (let i = 0; i < 4; i += 1) {
      const cx = Math.floor(w * (0.22 + i * 0.19)) + jitter;
      const cy = Math.floor(h * (0.64 + (i % 2) * 0.14));
      ctx.fillStyle = '#181A1E';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 38, 17, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#D1D5DB';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  } else if (scenario === 'waterlogging_waste') {
    // Specular rainwater sheet across lower carriageway + kerbside edge clutter
    const grad = ctx.createLinearGradient(0, h * 0.52, w, h * 0.94);
    grad.addColorStop(0, 'rgba(135, 178, 214, 0.68)');
    grad.addColorStop(0.5, 'rgba(175, 212, 238, 0.76)');
    grad.addColorStop(1, 'rgba(110, 152, 188, 0.65)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, Math.floor(h * 0.52), w, Math.floor(h * 0.44));
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2;
    for (let r = 0; r < 6; r += 1) {
      const ry = Math.floor(h * (0.58 + r * 0.06));
      ctx.beginPath();
      ctx.moveTo(18 + frameStep * 4, ry);
      ctx.lineTo(w - 24, ry + 3);
      ctx.stroke();
    }
  } else if (scenario === 'broken_footpath_obstruction') {
    // High-frequency fractured concrete slab edges across pedestrian strip
    ctx.fillStyle = 'rgba(128, 126, 122, 0.45)';
    ctx.fillRect(0, Math.floor(h * 0.5), w, Math.floor(h * 0.5));
    ctx.strokeStyle = '#1F2429';
    ctx.lineWidth = 3;
    for (let k = 0; k < 14; k += 1) {
      const x0 = ((k * 37 + frameStep * 3) % (w - 20)) + 10;
      const y0 = Math.floor(h * 0.54 + ((k * 29) % Math.floor(h * 0.36)));
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + 26, y0 + 18);
      ctx.lineTo(x0 - 12, y0 + 30);
      ctx.stroke();
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 - 4, y0 - 4, 24, 16);
      ctx.strokeStyle = '#1F2429';
      ctx.lineWidth = 3;
    }
  } else if (scenario === 'forged_payload_test') {
    // Clean normal bright daylight street scene (we will deliberately send a forged women_safety claim!)
    ctx.fillStyle = 'rgba(245, 248, 252, 0.14)';
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();
}

export function CctvEdgeConsoleModal({
  initialNode,
  isDark,
  onClose,
  onAlertDispatched,
}: CctvEdgeConsoleModalProps) {
  const [selectedNode, setSelectedNode] = useState<DavangereCctvNode>(initialNode);
  const [feedMode, setFeedMode] = useState<CctvFeedMode>('junction_feed_demo');
  const [scenario, setScenario] = useState<ScenarioPresetId>(initialNode.defaultScenario);
  const [webcamActive, setWebcamActive] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [localConsensus, setLocalConsensus] = useState<CctvConsensusResult | null>(null);
  const [serverResult, setServerResult] = useState<{
    ok: boolean;
    status: number;
    message: string;
    hmacSignature?: string;
    cloudProvider?: string;
    cloudNote?: string;
    dispatchedReportId?: string;
    manipulationBlocked?: boolean;
  } | null>(null);
  const [lastFrameTelemetry, setLastFrameTelemetry] = useState<CctvFrameTelemetry | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);

  // Preload reference junction image for selected pole
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src =
      scenario === 'forged_payload_test'
        ? selectedNode.referenceNormalImage
        : selectedNode.referenceIssueImage;
    img.onload = () => {
      loadedImgRef.current = img;
      if (feedMode === 'junction_feed_demo' && canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        if (ctx) {
          renderScenarioFrameToCanvas(
            ctx,
            canvasRef.current.width,
            canvasRef.current.height,
            img,
            scenario,
            0
          );
        }
      }
    };
  }, [feedMode, scenario, selectedNode]);

  const stopWebcam = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    setWebcamActive(false);
  }, []);

  useEffect(() => {
    return () => stopWebcam();
  }, [stopWebcam]);

  const startLiveWebcam = async () => {
    setWebcamError(null);
    setServerResult(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setWebcamError('Live browser camera API is unavailable on this device.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 360 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setFeedMode('live_webcam');
      setWebcamActive(true);
    } catch (err) {
      setWebcamError(
        err instanceof Error
          ? `Camera permission denied or unavailable (${err.message}). Using Davangere Junction Feed mode.`
          : 'Camera access unavailable.'
      );
    }
  };

  // Live preview render loop (keeps CCTV feed crisp & displays live HUD overlays)
  useEffect(() => {
    let rafId = 0;
    let step = 0;
    let lastDraw = 0;
    const drawLoop = (now: number) => {
      rafId = requestAnimationFrame(drawLoop);
      if (now - lastDraw < 140) return;
      lastDraw = now;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      if (feedMode === 'live_webcam' && webcamActive && videoRef.current?.readyState === 4) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      } else if (feedMode === 'junction_feed_demo') {
        step = (step + 1) % 3;
        renderScenarioFrameToCanvas(ctx, canvas.width, canvas.height, loadedImgRef.current, scenario, step);
      }
    };
    rafId = requestAnimationFrame(drawLoop);
    return () => cancelAnimationFrame(rafId);
  }, [feedMode, scenario, webcamActive]);

  const runThreeFrameEdgeScanAndDispatch = async (autoDispatch: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    setScanning(true);
    setServerResult(null);

    try {
      const w = canvas.width;
      const h = canvas.height;
      const frames: CctvFrameTelemetry[] = [];
      let prevLuma: Float32Array | null = null;

      // Capture 3 real sequential frames (220ms spacing for temporal consensus & motion delta)
      for (let i = 0; i < 3; i += 1) {
        if (feedMode === 'live_webcam' && webcamActive && videoRef.current?.readyState === 4) {
          ctx.drawImage(videoRef.current, 0, 0, w, h);
        } else {
          renderScenarioFrameToCanvas(ctx, w, h, loadedImgRef.current, scenario, i);
        }
        const imgData = ctx.getImageData(0, 0, w, h);
        const extracted = extractCctvFrameSignalsFromRgba({
          rgba: imgData.data,
          width: w,
          height: h,
          frameIndex: i,
          capturedAtMs: Date.now(),
          previousLuma: prevLuma,
        });
        prevLuma = extracted.luma;
        frames.push(extracted.telemetry);
        if (i < 2) {
          await new Promise((r) => setTimeout(r, 180));
        }
      }

      setLastFrameTelemetry(frames[frames.length - 1] ?? null);

      const frameDataUrl = canvas.toDataURL('image/jpeg', 0.82);
      const frameSha256 = await sha256HexBrowser(frameDataUrl);

      // Compute local deterministic preview
      const preview = evaluateCctvTemporalConsensus({
        poleCode: selectedNode.poleCode,
        cameraName: selectedNode.name,
        feedMode,
        womenSafetyZone: selectedNode.womenSafetyZone,
        frames,
      });
      setLocalConsensus(preview);

      // If testing Anti-Manipulation defense, deliberately inject a forged client claim!
      const isForgedAttackTest =
        feedMode === 'junction_feed_demo' && scenario === 'forged_payload_test';
      const claimedClass: CctvDetectionClass | undefined = isForgedAttackTest
        ? 'women_safety_distress'
        : preview.verdict;
      const claimedScore = isForgedAttackTest ? 99 : preview.deterministicScore;

      const res = await fetch('/api/cctv/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cameraId: selectedNode.id,
          feedMode,
          frames,
          frameDataUrl,
          frameSha256,
          claimedClass,
          claimedScore,
          autoDispatchToAdmin: autoDispatch,
        }),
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

      if (data.consensus) {
        setLocalConsensus(data.consensus);
      }

      if (!res.ok) {
        setServerResult({
          ok: false,
          status: res.status,
          message: data.error ?? 'Server rejected CCTV submission.',
          manipulationBlocked: Boolean(data.manipulationDetected || res.status === 422),
        });
        return;
      }

      const v = data.consensus?.verdict ?? preview.verdict;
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
          ? `Server-verified & dispatched to Admin ICCC as Ticket ${data.dispatchedReport.id} (${data.consensus?.suggestedDepartment}).`
          : '3-frame scan verified: corridor clear, no false alert dispatched.',
        hmacSignature: data.hmacSignature,
        cloudProvider: data.cloudVerification?.provider,
        cloudNote: data.cloudVerification?.note,
        dispatchedReportId: data.dispatchedReport?.id,
      });
    } catch (err) {
      setServerResult({
        ok: false,
        status: 500,
        message: err instanceof Error ? err.message : 'Edge AI scan error.',
      });
    } finally {
      setScanning(false);
    }
  };

  const panelBg = isDark
    ? 'border-white/15 bg-[#0b131a] text-[#eef3f5]'
    : 'border-[#1f3038]/15 bg-white text-[#1f3038]';
  const subCls = isDark
    ? 'border-white/10 bg-[#101c26] text-slate-200'
    : 'border-[#1f3038]/12 bg-[#f4f7f9] text-[#1f3038]';
  const mutedCls = isDark ? 'text-slate-400' : 'text-[#54656e]';

  const boxes = localConsensus?.boundingBoxes ?? lastFrameTelemetry?.boundingBoxes ?? [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="URBANIX Smart CCTV Edge AI Console"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${panelBg}`}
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
                  URBANIX Smart CCTV Edge AI — {selectedNode.poleCode}
                </h2>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-500">
                  ANTI-TAMPER · 3-FRAME CONSENSUS
                </span>
              </div>
              <p className={`text-[11px] ${mutedCls}`}>
                {selectedNode.name} · {selectedNode.wardLabel} ({selectedNode.coordinate[1].toFixed(4)}
                °N, {selectedNode.coordinate[0].toFixed(4)}°E)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close CCTV Console"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-current/15 hover:bg-rose-500/15 hover:text-rose-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* CAMERA POLE SELECTOR BAR (ALL 6 DAVANGERE SMART POLES) */}
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-current/10 px-4 py-2">
          {DAVANGERE_CCTV_NODES.map((node) => {
            const active = node.id === selectedNode.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => {
                  setSelectedNode(node);
                  setScenario(node.defaultScenario);
                  setLocalConsensus(null);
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

        {/* MAIN SPLIT BODY: LIVE OPTICAL VIEWPORT + ANTI-TAMPER AI TELEMETRY */}
        <div className="fast-scroll grid flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
          {/* LEFT: LIVE CAMERA / JUNCTION CANVAS + BOUNDING BOXES */}
          <div className="space-y-3 lg:col-span-7">
            {/* FEED MODE SWITCHER */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className={`inline-flex rounded-xl border p-1 ${subCls}`}>
                <button
                  type="button"
                  onClick={() => {
                    stopWebcam();
                    setFeedMode('junction_feed_demo');
                    setServerResult(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    feedMode === 'junction_feed_demo'
                      ? 'bg-[#0d7480] text-white'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Davangere Junction Feed (Demo)
                </button>
                <button
                  type="button"
                  onClick={webcamActive ? stopWebcam : startLiveWebcam}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    feedMode === 'live_webcam' && webcamActive
                      ? 'bg-emerald-600 text-white'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {webcamActive ? <VideoOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
                  {webcamActive ? 'Stop Live Camera' : 'Use Real Live Camera'}
                </button>
              </div>
              <span className={`hud-mono text-[10.5px] font-bold ${mutedCls}`}>
                FOV {selectedNode.fovDeg}° · Azimuth {selectedNode.azimuthDeg}° · {selectedNode.rangeMeters}m
              </span>
            </div>

            {webcamError && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/12 px-3 py-2 text-xs font-semibold text-amber-600 dark:text-amber-300">
                {webcamError}
              </div>
            )}

            {/* OPTICAL CCTV CANVAS + LIVE BOUNDING BOX OVERLAYS */}
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-cyan-500/35 bg-black shadow-lg">
              <video ref={videoRef} playsInline muted className="hidden" />
              <canvas
                ref={canvasRef}
                width={480}
                height={270}
                className="h-full w-full object-cover"
              />

              {/* Live CCTV Corner HUD */}
              <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-2 rounded-lg bg-black/75 px-2.5 py-1 text-[10.5px] font-bold text-white backdrop-blur-xs">
                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                <span className="hud-mono">{selectedNode.poleCode}</span>
                <span className="text-cyan-300">
                  {feedMode === 'live_webcam' ? 'LIVE HARDWARE CAM' : 'JUNCTION FEED DEMO'}
                </span>
              </div>
              <div className="pointer-events-none absolute right-2.5 top-2.5 rounded-lg bg-black/75 px-2.5 py-1 text-[10px] font-bold text-emerald-300 backdrop-blur-xs">
                {selectedNode.womenSafetyZone ? 'WOMEN SAFETY CORRIDOR' : 'CIVIC MONITOR'}
              </div>

              {/* Real Pixel-Computed ROI Bounding Boxes */}
              {boxes.map((b, idx) => (
                <div
                  key={`${b.label}-${idx}`}
                  style={{
                    left: `${b.x * 100}%`,
                    top: `${b.y * 100}%`,
                    width: `${b.w * 100}%`,
                    height: `${b.h * 100}%`,
                  }}
                  className={`pointer-events-none absolute rounded-md border-2 ${
                    b.severity === 'critical'
                      ? 'border-rose-500 bg-rose-500/12'
                      : 'border-amber-400 bg-amber-400/12'
                  }`}
                >
                  <span
                    className={`absolute -top-5 left-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] font-extrabold text-white ${
                      b.severity === 'critical' ? 'bg-rose-600' : 'bg-amber-600'
                    }`}
                  >
                    {b.label}
                  </span>
                </div>
              ))}

              <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between rounded-lg bg-black/70 px-2.5 py-1 text-[10px] text-slate-200 backdrop-blur-xs">
                <span className="hud-mono">
                  {selectedNode.coordinate[1].toFixed(5)}°N, {selectedNode.coordinate[0].toFixed(5)}°E
                </span>
                <span className="hud-mono">
                  {lastFrameTelemetry
                    ? `Luma ${lastFrameTelemetry.meanBrightness} · Sobel ${lastFrameTelemetry.edgeRoughnessScore} · Dark ${Math.round(lastFrameTelemetry.nightDarkRatio * 100)}%`
                    : 'Ready for 3-Frame Edge Scan'}
                </span>
              </div>
            </div>

            {/* SCENARIO TEST PRESETS (IN JUNCTION FEED DEMO MODE) */}
            {feedMode === 'junction_feed_demo' && (
              <div className="space-y-1.5">
                <div className={`text-[11px] font-extrabold uppercase tracking-wider ${mutedCls}`}>
                  Test Detection &amp; Anti-Manipulation Scenarios (Real Pixel CV on Canvas)
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {SCENARIO_PRESETS.map((preset) => {
                    const active = scenario === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setScenario(preset.id);
                          setLocalConsensus(null);
                          setServerResult(null);
                        }}
                        className={`rounded-xl border p-2 text-left transition ${
                          active
                            ? preset.tone === 'rose'
                              ? 'border-rose-500 bg-rose-500/15 text-rose-500'
                              : preset.tone === 'amber'
                              ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                              : 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                            : `${subCls} hover:border-cyan-500/50`
                        }`}
                      >
                        <div className="text-[11px] font-extrabold leading-tight">
                          {preset.label}
                        </div>
                        <div className={`mt-0.5 line-clamp-2 text-[9.5px] leading-snug ${mutedCls}`}>
                          {preset.shortDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* PRIMARY ACTION BUTTONS */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={scanning}
                onClick={() => runThreeFrameEdgeScanAndDispatch(true)}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0d7480] px-4 text-xs font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
              >
                {scanning ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>
                  {scanning
                    ? 'Running 3-Frame Anti-Tamper Edge Scan...'
                    : scenario === 'forged_payload_test' && feedMode === 'junction_feed_demo'
                    ? 'Test Forged Payload -> Watch Server Block It'
                    : 'Run 3-Frame AI Scan & Dispatch to Admin'}
                </span>
              </button>
              <button
                type="button"
                disabled={scanning}
                onClick={() => runThreeFrameEdgeScanAndDispatch(false)}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold ${subCls} hover:border-cyan-500 disabled:opacity-60`}
              >
                <Cpu className="h-4 w-4 text-cyan-500" />
                <span>Verify Only</span>
              </button>
            </div>
          </div>

          {/* RIGHT: ANTI-MANIPULATION VERIFICATION & ADMIN DISPATCH STATUS */}
          <div className="flex flex-col space-y-3 lg:col-span-5">
            {/* HONEST EMERGENCY & PROTOTYPE DISCLOSURE */}
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-[11px]">
              <div className="flex items-center justify-between gap-2 font-extrabold text-rose-500">
                <span className="flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  Women Safety &amp; Emergency Notice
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
                Smart CCTV Edge AI runs real pixel telemetry + server consensus, but in a real
                emergency always call <strong>112</strong> (Police) or <strong>108</strong>{' '}
                (Ambulance) directly.
              </p>
            </div>

            {/* SERVER RESPONSE BANNER */}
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
                      ? 'MANIPULATION BLOCKED (HTTP 422 · LOGGED TO AUDIT)'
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
                {serverResult.cloudNote && (
                  <div className="text-[10.5px] opacity-90">
                    <strong>{serverResult.cloudProvider}:</strong> {serverResult.cloudNote}
                  </div>
                )}
                {serverResult.dispatchedReportId && (
                  <div className="pt-1">
                    <Link
                      href="/admin"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-500"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Inspect Live Ticket in Admin Portal →
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* ANTI-TAMPER 4-GATE VERIFICATION BREAKDOWN */}
            <div className={`space-y-2.5 rounded-xl border p-3.5 ${subCls}`}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-extrabold">
                  <Sparkles className="h-3.5 w-3.5 text-cyan-500" />
                  Non-Manipulable Edge AI Verification
                </span>
                {localConsensus && (
                  <span className="hud-mono rounded-md bg-cyan-500/15 px-2 py-0.5 text-[10px] font-extrabold text-cyan-500">
                    {localConsensus.consensusCount}/{localConsensus.totalFrames} FRAMES
                  </span>
                )}
              </div>

              {localConsensus ? (
                <div className="space-y-2">
                  <div className="rounded-lg border border-current/10 bg-black/15 p-2.5 text-xs">
                    <div className="font-extrabold">
                      Verdict: {localConsensus.verdict.replace(/_/g, ' ').toUpperCase()}
                    </div>
                    <div className={`mt-0.5 text-[11px] ${mutedCls}`}>
                      Priority <strong>{localConsensus.priorityScore}/100</strong> · Deterministic
                      Signal <strong>{localConsensus.deterministicScore}/100</strong> · Dept:{' '}
                      <strong>{localConsensus.suggestedDepartment}</strong>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {localConsensus.antiTamperChecks.map((chk) => (
                      <div
                        key={chk.gate}
                        className="flex items-start gap-2 rounded-lg border border-current/10 px-2.5 py-1.5 text-[11px]"
                      >
                        {chk.passed ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        ) : (
                          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                        )}
                        <div className="min-w-0">
                          <div className="font-bold">{chk.gate}</div>
                          <div className={`text-[10.5px] leading-snug ${mutedCls}`}>
                            {chk.detail}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className={`space-y-2 text-[11px] leading-relaxed ${mutedCls}`}>
                  <p>
                    Click <strong>Run 3-Frame AI Scan &amp; Dispatch to Admin</strong> to analyze 3
                    consecutive optical frames through our deterministic anti-manipulation pipeline:
                  </p>
                  <ul className="list-disc space-y-1 pl-4">
                    <li>
                      <strong>3-Frame Temporal Consensus:</strong> Blocks single-frame glitches.
                    </li>
                    <li>
                      <strong>Lens Tamper &amp; Spoof Guard:</strong> Flags covered/blacked-out
                      lenses and frozen screen-replay attacks.
                    </li>
                    <li>
                      <strong>Server Deterministic Re-Scoring:</strong> Client confidence values are
                      never trusted — forged claims trigger HTTP 422 + Admin Security Audit Log.
                    </li>
                    <li>
                      <strong>SHA-256 + HMAC-SHA256 Signing:</strong> Every dispatched alert is
                      cryptographically bound to its captured frame.
                    </li>
                  </ul>
                </div>
              )}
            </div>

            {/* MEASURED PIXEL TELEMETRY GRID */}
            {lastFrameTelemetry && (
              <div className={`grid grid-cols-3 gap-1.5 rounded-xl border p-2.5 text-center ${subCls}`}>
                <div>
                  <div className={`text-[9.5px] uppercase ${mutedCls}`}>Mean Luma</div>
                  <div className="hud-mono text-xs font-extrabold">
                    {lastFrameTelemetry.meanBrightness}
                  </div>
                </div>
                <div>
                  <div className={`text-[9.5px] uppercase ${mutedCls}`}>Sobel Rough</div>
                  <div className="hud-mono text-xs font-extrabold">
                    {lastFrameTelemetry.edgeRoughnessScore}
                  </div>
                </div>
                <div>
                  <div className={`text-[9.5px] uppercase ${mutedCls}`}>Dark Pocket</div>
                  <div className="hud-mono text-xs font-extrabold">
                    {(lastFrameTelemetry.darkPocketRatio * 100).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className={`text-[9.5px] uppercase ${mutedCls}`}>Night Dark</div>
                  <div className="hud-mono text-xs font-extrabold">
                    {(lastFrameTelemetry.nightDarkRatio * 100).toFixed(0)}%
                  </div>
                </div>
                <div>
                  <div className={`text-[9.5px] uppercase ${mutedCls}`}>Motion Δ</div>
                  <div className="hud-mono text-xs font-extrabold">
                    {(lastFrameTelemetry.motionScore * 100).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className={`text-[9.5px] uppercase ${mutedCls}`}>64-Bit dHash</div>
                  <div className="hud-mono truncate text-[10px] font-bold text-cyan-500">
                    {lastFrameTelemetry.dHash.slice(0, 8)}…
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
