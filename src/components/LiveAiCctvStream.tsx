'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Maximize2,
  RefreshCw,
  Send,
  ShieldAlert,
  VideoOff,
  X,
} from 'lucide-react';
import {
  DAVANGERE_CCTV_NODES,
  type DavangereCctvNode,
} from '@/data/davangereCctvNodes';
import {
  extractCctvFrameSignalsFromRgba,
  type CctvFeedMode,
  type CctvFrameTelemetry,
} from '@/domain/cctvEdgeAi';
import {
  MultiObjectIouTracker,
  extrapolateTrackBboxForFrame,
  type LiveTrackerSummary,
  type RawNeuralDetection,
} from '@/domain/liveObjectTracker';

type OpticalFilter = 'normal' | 'night_ir' | 'thermal_hud';

interface CocoPrediction {
  bbox: [number, number, number, number];
  class: string;
  score: number;
}

interface CocoModelLike {
  detect: (input: HTMLVideoElement | HTMLCanvasElement, maxNumBoxes?: number) => Promise<CocoPrediction[]>;
}

// Global singleton so TensorFlow.js + COCO-SSD only loads ONCE across 2D HUD, 3D HUD, Full Console & Admin!
let cocoModelPromise: Promise<{ model: CocoModelLike; backend: string }> | null = null;

async function getSharedCocoModel(): Promise<{ model: CocoModelLike; backend: string }> {
  if (!cocoModelPromise) {
    cocoModelPromise = (async () => {
      const tf = await import('@tensorflow/tfjs');
      try {
        await tf.setBackend('webgl');
      } catch {
        await tf.setBackend('cpu');
      }
      await tf.ready();
      const cocoSsd = await import('@tensorflow-models/coco-ssd');
      const model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
      return { model: model as unknown as CocoModelLike, backend: tf.getBackend() || 'cpu' };
    })().catch((err) => {
      cocoModelPromise = null;
      throw err;
    });
  }
  return cocoModelPromise;
}

export interface LiveStreamCapturePayload {
  frames: CctvFrameTelemetry[];
  frameDataUrl: string;
  feedMode: CctvFeedMode;
  neuralSummary: {
    model: string;
    persons: number;
    vehicles: number;
    twoWheelers: number;
    uniqueTracks: number;
    sourceLabel: string;
  };
}

interface LiveAiCctvStreamProps {
  node: DavangereCctvNode;
  /** Override public TfL JamCam stream ID (used when user explicitly selects a TfL MP4 feed) */
  tflIdOverride?: string;
  feedLabelOverride?: string;
  /** Override allowlisted public DOT HD HLS .m3u8 URL (defaults to node.liveHlsUrl) */
  customHlsUrl?: string;
  /** Compact floating Picture-in-Picture HUD directly inside 2D/3D Map */
  compact?: boolean;
  onChangeNode?: (node: DavangereCctvNode) => void;
  onExpandFull?: () => void;
  onClose?: () => void;
  onLiveTelemetry?: (data: {
    summary: LiveTrackerSummary;
    pixelTelemetry: CctvFrameTelemetry | null;
    neuralFps: number;
    displayFps: number;
    videoResolution: string;
    backend: string;
    feedMode: CctvFeedMode;
  }) => void;
  captureRef?: React.MutableRefObject<(() => Promise<LiveStreamCapturePayload | null>) | null>;
  onQuickDispatch?: (payload: LiveStreamCapturePayload) => void;
}

function colorForCategory(cat: string, isAlert: boolean): string {
  if (isAlert && cat === 'person') return '#F43F5E';
  if (cat === 'person') return '#10B981';
  if (cat === 'vehicle') return '#38BDF8';
  if (cat === 'two_wheeler') return '#F59E0B';
  return '#A78BFA';
}

export const LiveAiCctvStream = React.memo(function LiveAiCctvStream({
  node,
  tflIdOverride,
  feedLabelOverride,
  customHlsUrl,
  compact = false,
  onChangeNode,
  onExpandFull,
  onClose,
  onLiveTelemetry,
  captureRef,
  onQuickDispatch,
}: LiveAiCctvStreamProps) {
  // Default to high-resolution continuous HLS live video unless caller specifically pinned a TfL MP4 ID
  const [feedMode, setFeedMode] = useState<CctvFeedMode>(
    tflIdOverride && !customHlsUrl ? 'live_public_stream' : 'custom_hls_stream'
  );
  const [opticalFilter, setOpticalFilter] = useState<OpticalFilter>('normal');
  const [modelStatus, setModelStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [tfBackend, setTfBackend] = useState<string>('webgl');
  const [streamError, setStreamError] = useState<string | null>(null);
  const [streamReady, setStreamReady] = useState(false);
  const [streamNotice, setStreamNotice] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [neuralFps, setNeuralFps] = useState(0);
  const [displayFps, setDisplayFps] = useState(60);
  const [videoRes, setVideoRes] = useState<{ w: number; h: number }>({ w: 800, h: 600 });
  const [summary, setSummary] = useState<LiveTrackerSummary | null>(null);
  const [pixelTelemetry, setPixelTelemetry] = useState<CctvFrameTelemetry | null>(null);
  const [capturing, setCapturing] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const hlsInstanceRef = useRef<{ destroy: () => void } | null>(null);
  const modelRef = useRef<CocoModelLike | null>(null);
  const trackerRef = useRef<MultiObjectIouTracker>(new MultiObjectIouTracker());
  const latestSummaryRef = useRef<LiveTrackerSummary | null>(null);
  const latestPixelRef = useRef<CctvFrameTelemetry | null>(null);
  const prevLumaRef = useRef<Float32Array | null>(null);
  const onLiveTelemetryRef = useRef(onLiveTelemetry);
  onLiveTelemetryRef.current = onLiveTelemetry;

  const activeHlsUrl = customHlsUrl || node.liveHlsUrl;
  const activeTflId = tflIdOverride || node.livePublicTflId;
  const activeFeedLabel =
    feedMode === 'live_webcam'
      ? 'Live Local 1080p 60fps Device Camera (WebRTC)'
      : feedMode === 'custom_hls_stream'
      ? feedLabelOverride || node.liveHlsLabel
      : feedLabelOverride || node.livePublicFeedLabel;

  // Sync mode cleanly when caller switches between HLS and TfL MP4 in the picker
  useEffect(() => {
    if (customHlsUrl && customHlsUrl.trim().length > 8) {
      setFeedMode('custom_hls_stream');
      setStreamNotice(null);
    } else if (tflIdOverride) {
      setFeedMode('live_public_stream');
      setStreamNotice(null);
    } else {
      setFeedMode('custom_hls_stream');
      setStreamNotice(null);
    }
  }, [customHlsUrl, tflIdOverride, node.id]);

  // Reset tracker trails when camera switches
  useEffect(() => {
    trackerRef.current.reset();
    prevLumaRef.current = null;
    latestSummaryRef.current = null;
    setSummary(null);
  }, [activeHlsUrl, activeTflId, feedMode, node.id]);

  // 1. Load TensorFlow.js COCO-SSD neural model once globally
  useEffect(() => {
    let mounted = true;
    setModelStatus('loading');
    getSharedCocoModel()
      .then(({ model, backend }) => {
        if (!mounted) return;
        modelRef.current = model;
        setTfBackend(backend);
        setModelStatus('ready');
      })
      .catch(() => {
        if (!mounted) return;
        setModelStatus('error');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const stopActiveStreams = useCallback(() => {
    if (webcamStreamRef.current) {
      for (const tr of webcamStreamRef.current.getTracks()) tr.stop();
      webcamStreamRef.current = null;
    }
    if (hlsInstanceRef.current) {
      try {
        hlsInstanceRef.current.destroy();
      } catch {
        // ignore teardown error
      }
      hlsInstanceRef.current = null;
    }
    const vid = videoRef.current;
    if (vid) {
      vid.pause();
      vid.srcObject = null;
      vid.removeAttribute('src');
      vid.load();
    }
  }, []);

  // 2. Attach real live video feed (HD Continuous HLS -> automatic TfL fallback OR 1080p 60fps WebRTC)
  useEffect(() => {
    let cancelled = false;
    let stallTimer: number | null = null;
    setStreamError(null);
    setStreamReady(false);
    stopActiveStreams();

    const vid = videoRef.current;
    if (!vid) return () => stopActiveStreams();

    const markReady = () => {
      if (cancelled) return;
      if (stallTimer !== null) {
        window.clearTimeout(stallTimer);
        stallTimer = null;
      }
      if (vid.videoWidth > 0 && vid.videoHeight > 0) {
        setVideoRes({ w: vid.videoWidth, h: vid.videoHeight });
      }
      setStreamReady(true);
    };

    const attach = async () => {
      if (feedMode === 'live_webcam') {
        if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
          setStreamError('Browser camera API unavailable on this device.');
          return;
        }
        try {
          // Request full native 1080p 60 FPS from device camera!
          const stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: 'environment',
              width: { ideal: 1920, min: 640 },
              height: { ideal: 1080, min: 360 },
              frameRate: { ideal: 60, min: 24 },
            },
            audio: false,
          });
          if (cancelled) {
            for (const tr of stream.getTracks()) tr.stop();
            return;
          }
          webcamStreamRef.current = stream;
          vid.srcObject = stream;
          vid.onloadedmetadata = markReady;
          await vid.play();
          markReady();
        } catch (err) {
          if (!cancelled) {
            setStreamError(
              err instanceof Error
                ? `Camera unavailable (${err.message}). Click "HD Live Cam" to stream live traffic video.`
                : 'Camera permission denied.'
            );
          }
        }
        return;
      }

      if (feedMode === 'custom_hls_stream' && activeHlsUrl) {
        const proxyHls = `/api/cctv/live-media?hlsUrl=${encodeURIComponent(activeHlsUrl)}`;
        // Auto-fallback to secondary TfL live stream if upstream HLS takes > 11s to decode
        stallTimer = window.setTimeout(() => {
          if (!cancelled && vid.readyState < 2) {
            setStreamNotice('HD HLS congested — auto-switched to secondary live stream');
            setFeedMode('live_public_stream');
          }
        }, 11_000);

        try {
          const HlsMod = await import('hls.js');
          const Hls = HlsMod.default;
          if (cancelled) return;
          if (Hls.isSupported()) {
            const hls = new Hls({
              lowLatencyMode: true,
              maxBufferLength: 10,
              maxMaxBufferLength: 18,
              backBufferLength: 4,
              enableWorker: true,
              startLevel: -1,
            });
            hlsInstanceRef.current = hls;
            vid.crossOrigin = 'anonymous';
            vid.muted = true;
            vid.playsInline = true;
            vid.onloadeddata = markReady;
            vid.onplaying = markReady;
            hls.loadSource(proxyHls);
            hls.attachMedia(vid);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              vid.play().catch(() => {});
            });
            hls.on(Hls.Events.ERROR, (_ev, data) => {
              if (data.fatal && !cancelled) {
                setStreamNotice('HD HLS upstream interrupted — switched to TfL Live MP4 backup');
                setFeedMode('live_public_stream');
              }
            });
          } else if (vid.canPlayType('application/vnd.apple.mpegurl')) {
            vid.crossOrigin = 'anonymous';
            vid.muted = true;
            vid.playsInline = true;
            vid.src = proxyHls;
            vid.onloadeddata = markReady;
            await vid.play().catch(() => {});
          } else {
            setFeedMode('live_public_stream');
          }
        } catch {
          if (!cancelled) setFeedMode('live_public_stream');
        }
        return;
      }

      // Secondary fallback or explicitly chosen TfL JamCams live street video
      const liveUrl = `/api/cctv/live-media?tflId=${encodeURIComponent(activeTflId)}&r=${refreshNonce}`;
      vid.crossOrigin = 'anonymous';
      vid.src = liveUrl;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.onloadeddata = () => {
        markReady();
        vid.play().catch(() => {});
      };
      vid.onerror = () => {
        if (!cancelled) {
          setStreamError('Live public camera upstream timed out — click Retry or switch to My 1080p Cam.');
        }
      };
      vid.play().catch(() => {});
    };

    attach();

    const refreshId =
      feedMode === 'live_public_stream'
        ? window.setInterval(() => {
            if (!document.hidden) setRefreshNonce((n) => n + 1);
          }, 45_000)
        : null;

    return () => {
      cancelled = true;
      if (stallTimer !== null) window.clearTimeout(stallTimer);
      if (refreshId) window.clearInterval(refreshId);
      stopActiveStreams();
    };
  }, [activeHlsUrl, activeTflId, feedMode, refreshNonce, stopActiveStreams]);

  // 3. Locked 60 FPS HiDPI Video Renderer + Smooth Extrapolated TensorFlow.js Neural Tracking Loop!
  useEffect(() => {
    let rafId = 0;
    let disposed = false;
    let inferBusy = false;
    let lastInferMs = 0;
    let lastPixelMs = 0;
    let inferCount = 0;
    let drawFrames = 0;
    let windowStart = performance.now();

    if (!analysisCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 240;
      c.height = 135;
      analysisCanvasRef.current = c;
    }

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      if (disposed || document.hidden) return;

      const vid = videoRef.current;
      const canvas = canvasRef.current;
      if (!vid || !canvas || vid.readyState < 2 || vid.videoWidth < 8) return;

      // Dynamically match crisp HD canvas dimensions to live video resolution (never blurry!)
      const targetW = compact
        ? Math.min(960, Math.max(640, vid.videoWidth))
        : Math.min(1920, Math.max(960, vid.videoWidth));
      const aspect = vid.videoHeight / Math.max(1, vid.videoWidth);
      const targetH = Math.max(360, Math.round(targetW * aspect));
      if (Math.abs(canvas.width - targetW) > 8 || Math.abs(canvas.height - targetH) > 8) {
        canvas.width = targetW;
        canvas.height = targetH;
        setVideoRes({ w: vid.videoWidth, h: vid.videoHeight });
      }

      const cw = canvas.width;
      const ch = canvas.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Draw live video frame at full 60 FPS with God's-Eye-View optical modes
      ctx.save();
      if (opticalFilter === 'night_ir') {
        ctx.filter = 'contrast(1.32) brightness(1.12) sepia(0.85) hue-rotate(85deg) saturate(1.85)';
      } else if (opticalFilter === 'thermal_hud') {
        ctx.filter = 'contrast(1.48) saturate(2.25) hue-rotate(195deg)';
      } else {
        // Subtle modern HD optical clarity enhancement
        ctx.filter = 'contrast(1.07) saturate(1.08) brightness(1.02)';
      }
      ctx.drawImage(vid, 0, 0, cw, ch);
      ctx.restore();

      // Subtle tactical reticle & scanline texture in NVG / FLIR modes
      if (opticalFilter !== 'normal') {
        ctx.save();
        ctx.strokeStyle =
          opticalFilter === 'night_ir' ? 'rgba(52, 211, 153, 0.25)' : 'rgba(251, 146, 60, 0.28)';
        ctx.lineWidth = 1;
        const cx = cw / 2;
        const cy = ch / 2;
        ctx.beginPath();
        ctx.moveTo(cx - 26, cy);
        ctx.lineTo(cx - 8, cy);
        ctx.moveTo(cx + 8, cy);
        ctx.lineTo(cx + 26, cy);
        ctx.moveTo(cx, cy - 26);
        ctx.lineTo(cx, cy - 8);
        ctx.moveTo(cx, cy + 8);
        ctx.lineTo(cx, cy + 26);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Measure real 60 FPS display cadence
      drawFrames += 1;
      const winElapsed = now - windowStart;
      if (winElapsed >= 1000) {
        const measuredDisplayFps = Math.min(120, Math.round((drawFrames * 1000) / winElapsed));
        const measuredNeuralFps = Math.round((inferCount * 1000) / winElapsed);
        setDisplayFps(measuredDisplayFps);
        setNeuralFps(measuredNeuralFps);
        drawFrames = 0;
        inferCount = 0;
        windowStart = now;
        if (latestSummaryRef.current) {
          onLiveTelemetryRef.current?.({
            summary: latestSummaryRef.current,
            pixelTelemetry: latestPixelRef.current,
            neuralFps: measuredNeuralFps,
            displayFps: measuredDisplayFps,
            videoResolution: `${vid.videoWidth}×${vid.videoHeight}`,
            backend: tfBackend,
            feedMode,
          });
        }
      }

      // Sample real pixel illumination & surface texture telemetry every ~850ms
      if (now - lastPixelMs >= 850 && analysisCanvasRef.current) {
        lastPixelMs = now;
        const aCanvas = analysisCanvasRef.current;
        const aCtx = aCanvas.getContext('2d', { willReadFrequently: true });
        if (aCtx) {
          aCtx.drawImage(vid, 0, 0, aCanvas.width, aCanvas.height);
          const imgData = aCtx.getImageData(0, 0, aCanvas.width, aCanvas.height);
          const extracted = extractCctvFrameSignalsFromRgba({
            rgba: imgData.data,
            width: aCanvas.width,
            height: aCanvas.height,
            frameIndex: 0,
            capturedAtMs: Date.now(),
            previousLuma: prevLumaRef.current,
          });
          prevLumaRef.current = extracted.luma;
          latestPixelRef.current = extracted.telemetry;
          setPixelTelemetry(extracted.telemetry);
        }
      }

      // Run real TensorFlow.js COCO-SSD inference asynchronously every ~95ms (zero UI thread stall!)
      if (modelRef.current && !inferBusy && now - lastInferMs >= 95) {
        inferBusy = true;
        lastInferMs = now;
        const vw = vid.videoWidth;
        const vh = vid.videoHeight;
        modelRef.current
          .detect(vid, 20)
          .then((preds) => {
            if (disposed) return;
            const scaleX = cw / Math.max(1, vw);
            const scaleY = ch / Math.max(1, vh);
            const rawDets: RawNeuralDetection[] = preds.map((p) => ({
              className: p.class,
              score: p.score,
              bbox: [
                p.bbox[0] * scaleX,
                p.bbox[1] * scaleY,
                p.bbox[2] * scaleX,
                p.bbox[3] * scaleY,
              ],
            }));
            const nextSummary = trackerRef.current.update(rawDets, Date.now(), {
              nightDarkRatio: latestPixelRef.current?.nightDarkRatio ?? 0,
              womenSafetyZone: node.womenSafetyZone,
            });
            latestSummaryRef.current = nextSummary;
            setSummary(nextSummary);
            inferCount += 1;
          })
          .catch(() => {
            // ignore transient decode frame
          })
          .finally(() => {
            inferBusy = false;
          });
      }

      // Draw smooth 60 FPS velocity-extrapolated bounding boxes, brackets & trails!
      const liveTracks = latestSummaryRef.current?.activeTracks ?? [];
      const isWomenAlert = latestSummaryRef.current?.womenSafetyRisk === 'alert';
      const nowEpoch = Date.now();
      const fontScale = cw >= 960 ? 13 : 11;

      for (const tr of liveTracks) {
        const [bx, by, bw, bh] = extrapolateTrackBboxForFrame(tr, nowEpoch, cw, ch);
        const strokeCol = colorForCategory(tr.category, isWomenAlert);

        // Glowing motion trajectory trail
        if (tr.trail.length >= 2) {
          ctx.save();
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = Math.max(2, cw / 360);
          ctx.globalAlpha = 0.82;
          ctx.beginPath();
          ctx.moveTo(tr.trail[0]!.x, tr.trail[0]!.y);
          for (let i = 1; i < tr.trail.length; i += 1) {
            ctx.lineTo(tr.trail[i]!.x, tr.trail[i]!.y);
          }
          ctx.lineTo(bx + bw / 2, by + bh / 2);
          ctx.stroke();
          ctx.restore();
        }

        // Crisp bounding box + tactical corner brackets
        ctx.save();
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = 0.45;
        ctx.strokeRect(bx, by, bw, bh);

        const corner = Math.max(9, Math.min(22, Math.min(bw, bh) * 0.25));
        ctx.lineWidth = Math.max(2.6, cw / 320);
        ctx.globalAlpha = 1.0;
        ctx.beginPath();
        ctx.moveTo(bx, by + corner);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + corner, by);
        ctx.moveTo(bx + bw - corner, by);
        ctx.lineTo(bx + bw, by);
        ctx.lineTo(bx + bw, by + corner);
        ctx.moveTo(bx, by + bh - corner);
        ctx.lineTo(bx, by + bh);
        ctx.lineTo(bx + corner, by + bh);
        ctx.moveTo(bx + bw - corner, by + bh);
        ctx.lineTo(bx + bw, by + bh);
        ctx.lineTo(bx + bw, by + bh - corner);
        ctx.stroke();

        // Track ID + class + confidence + velocity pill
        const tag = `${tr.trackId} ${tr.className.toUpperCase()} ${Math.round(tr.score * 100)}%${
          tr.speedPxPerSec >= 12 ? ` · ${Math.round(tr.speedPxPerSec)}px/s` : ''
        }`;
        ctx.font = `700 ${fontScale}px ui-monospace,monospace`;
        const tw = ctx.measureText(tag).width + 14;
        const pillH = fontScale + 8;
        const labelY = Math.max(pillH + 2, by - 4);
        ctx.fillStyle = 'rgba(7, 13, 20, 0.88)';
        ctx.fillRect(bx, labelY - pillH, tw, pillH);
        ctx.fillStyle = strokeCol;
        ctx.fillRect(bx, labelY - pillH, 3.5, pillH);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(tag, bx + 8, labelY - 5);
        ctx.restore();
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
    };
  }, [compact, feedMode, node.womenSafetyZone, opticalFilter, tfBackend]);

  // 4. Real 3-frame capture directly from the live HD video stream for anti-tamper server verification
  const captureThreeLiveFrames = useCallback(async (): Promise<LiveStreamCapturePayload | null> => {
    const vid = videoRef.current;
    const displayCanvas = canvasRef.current;
    if (!vid || !displayCanvas || vid.readyState < 2) return null;

    setCapturing(true);
    try {
      const work = document.createElement('canvas');
      work.width = 320;
      work.height = 180;
      const wCtx = work.getContext('2d', { willReadFrequently: true });
      if (!wCtx) return null;

      const frames: CctvFrameTelemetry[] = [];
      let prev: Float32Array | null = null;
      for (let i = 0; i < 3; i += 1) {
        wCtx.drawImage(vid, 0, 0, work.width, work.height);
        const img = wCtx.getImageData(0, 0, work.width, work.height);
        const ext = extractCctvFrameSignalsFromRgba({
          rgba: img.data,
          width: work.width,
          height: work.height,
          frameIndex: i,
          capturedAtMs: Date.now(),
          previousLuma: prev,
        });
        prev = ext.luma;
        frames.push(ext.telemetry);
        if (i < 2) await new Promise((r) => setTimeout(r, 200));
      }

      // Export crisp 960px-wide JPEG proof from live HUD canvas
      const snap = document.createElement('canvas');
      snap.width = Math.min(960, displayCanvas.width);
      snap.height = Math.round((snap.width * displayCanvas.height) / Math.max(1, displayCanvas.width));
      const sCtx = snap.getContext('2d');
      if (sCtx) {
        sCtx.imageSmoothingQuality = 'high';
        sCtx.drawImage(displayCanvas, 0, 0, snap.width, snap.height);
      }
      const frameDataUrl = snap.toDataURL('image/jpeg', 0.86);
      const s = latestSummaryRef.current;
      return {
        frames,
        frameDataUrl,
        feedMode,
        neuralSummary: {
          model: `TensorFlow.js COCO-SSD (${tfBackend})`,
          persons: s?.counts.persons ?? 0,
          vehicles: (s?.counts.cars ?? 0) + (s?.counts.buses ?? 0) + (s?.counts.trucks ?? 0),
          twoWheelers: s?.counts.twoWheelers ?? 0,
          uniqueTracks: s?.totalUniqueTracksSeen ?? 0,
          sourceLabel: activeFeedLabel,
        },
      };
    } finally {
      setCapturing(false);
    }
  }, [activeFeedLabel, feedMode, tfBackend]);

  useEffect(() => {
    if (captureRef) {
      captureRef.current = captureThreeLiveFrames;
    }
  }, [captureRef, captureThreeLiveFrames]);

  const cycleNode = (delta: number) => {
    if (!onChangeNode) return;
    const idx = DAVANGERE_CCTV_NODES.findIndex((n) => n.id === node.id);
    const nextIdx = (idx + delta + DAVANGERE_CCTV_NODES.length) % DAVANGERE_CCTV_NODES.length;
    onChangeNode(DAVANGERE_CCTV_NODES[nextIdx]!);
  };

  const vehiclesCount =
    (summary?.counts.cars ?? 0) + (summary?.counts.buses ?? 0) + (summary?.counts.trucks ?? 0);

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-xl border border-cyan-400/45 bg-[#060d15]/95 text-white shadow-2xl backdrop-blur-md ${
        compact ? 'w-[350px] sm:w-[410px]' : 'w-full'
      }`}
    >
      {/* TACTICAL HEADER STRIP */}
      <div className="flex items-center justify-between gap-1.5 border-b border-white/10 bg-[#0a1522] px-2.5 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-500" />
          <span className="hud-mono shrink-0 text-[10.5px] font-extrabold text-cyan-300">
            {node.poleCode}
          </span>
          <span className="truncate text-[10.5px] font-semibold text-slate-300">
            {compact ? node.name : activeFeedLabel}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {compact && onChangeNode && (
            <>
              <button
                type="button"
                onClick={() => cycleNode(-1)}
                aria-label="Previous CCTV camera"
                className="inline-flex h-6 w-6 items-center justify-center rounded bg-white/10 hover:bg-white/20"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => cycleNode(1)}
                aria-label="Next CCTV camera"
                className="inline-flex h-6 w-6 items-center justify-center rounded bg-white/10 hover:bg-white/20"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setStreamNotice(null);
              setFeedMode((m) => (m === 'live_webcam' ? 'custom_hls_stream' : 'live_webcam'));
            }}
            title={
              feedMode === 'live_webcam'
                ? 'Switch to HD Continuous Live HLS Traffic Camera'
                : 'Use My Real 1080p 60fps Camera (WebRTC)'
            }
            className={`inline-flex h-6 items-center gap-1 rounded px-1.5 text-[10px] font-bold transition ${
              feedMode === 'live_webcam'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-white/10 text-cyan-200 hover:bg-cyan-500 hover:text-slate-950'
            }`}
          >
            {feedMode === 'live_webcam' ? <VideoOff className="h-3 w-3" /> : <Camera className="h-3 w-3" />}
            <span>{feedMode === 'live_webcam' ? 'HD HLS' : '1080p Cam'}</span>
          </button>
          {compact && onExpandFull && (
            <button
              type="button"
              onClick={onExpandFull}
              title="Open Full Neural CCTV AI Command Console"
              className="inline-flex h-6 w-6 items-center justify-center rounded bg-cyan-500/20 text-cyan-300 hover:bg-cyan-400 hover:text-slate-950"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close live camera HUD"
              className="inline-flex h-6 w-6 items-center justify-center rounded bg-white/10 hover:bg-rose-500"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* REAL LIVE HD VIDEO + LOCKED 60 FPS HIDPI NEURAL TRACKING CANVAS */}
      <div className="relative aspect-[4/3] w-full bg-black sm:aspect-video">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          crossOrigin="anonymous"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        />
        <canvas
          ref={canvasRef}
          width={compact ? 800 : 1280}
          height={compact ? 450 : 720}
          className="h-full w-full object-cover"
        />

        {/* LIVE HD RESOLUTION + 60 FPS + NEURAL STATUS OVERLAY */}
        <div className="pointer-events-none absolute left-2 top-2 flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 text-[9.5px] font-extrabold text-emerald-300 backdrop-blur-xs">
            <Cpu className="h-2.5 w-2.5" />
            {modelStatus === 'ready'
              ? `COCO-SSD ${tfBackend.toUpperCase()} · ${neuralFps || 10}Hz`
              : modelStatus === 'loading'
              ? 'LOADING NEURAL AI...'
              : 'PIXEL CV FALLBACK'}
          </span>
          <span className="hud-mono rounded bg-black/80 px-1.5 py-0.5 text-[9.5px] font-bold text-cyan-300 backdrop-blur-xs">
            {feedMode === 'live_webcam'
              ? `WEBRTC ${videoRes.w}×${videoRes.h} · ${displayFps} FPS`
              : feedMode === 'custom_hls_stream'
              ? `HD HLS ${videoRes.w}×${videoRes.h} · ${displayFps} FPS`
              : `TFL LIVE ${videoRes.w}×${videoRes.h} · ${displayFps} FPS`}
          </span>
        </div>

        {/* OPTICAL FILTER SWITCHER (GOD'S-EYE-VIEW: RGB / NVG / FLIR) */}
        <div className="absolute right-2 top-2 flex items-center gap-0.5 rounded bg-black/80 p-0.5 text-[9px] font-bold backdrop-blur-xs">
          {(
            [
              { id: 'normal', label: 'HD RGB' },
              { id: 'night_ir', label: 'NVG' },
              { id: 'thermal_hud', label: 'FLIR' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setOpticalFilter(f.id)}
              className={`rounded px-1.5 py-0.5 ${
                opticalFilter === f.id ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* FAILOVER NOTICE IF ANY */}
        {streamNotice && streamReady && (
          <div className="pointer-events-none absolute left-2 top-8 rounded bg-amber-500/85 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950">
            {streamNotice}
          </div>
        )}

        {/* LOADING / ERROR OVERLAY */}
        {!streamReady && !streamError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/75 text-center text-xs text-cyan-200">
            <RefreshCw className="h-5 w-5 animate-spin text-cyan-400" />
            <span className="font-bold">Connecting Live HD Continuous HLS Stream...</span>
            <span className="max-w-[85%] truncate text-[10px] text-slate-400">{activeFeedLabel}</span>
          </div>
        )}
        {streamError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/85 p-3 text-center text-xs text-amber-200">
            <ShieldAlert className="h-5 w-5 text-amber-400" />
            <p className="max-w-xs font-semibold leading-snug">{streamError}</p>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setStreamError(null);
                  setFeedMode('custom_hls_stream');
                  setRefreshNonce((n) => n + 1);
                }}
                className="rounded-lg bg-cyan-500 px-2.5 py-1 text-[10.5px] font-extrabold text-slate-950"
              >
                Retry HD HLS
              </button>
              <button
                type="button"
                onClick={() => setFeedMode('live_webcam')}
                className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[10.5px] font-extrabold text-slate-950"
              >
                Use My 1080p Cam
              </button>
            </div>
          </div>
        )}

        {/* LIVE OBJECT COUNT HUD BAR */}
        <div className="pointer-events-none absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-1 rounded-lg bg-black/80 px-2 py-1 text-[9.5px] font-bold backdrop-blur-xs">
          <div className="hud-mono flex items-center gap-2">
            <span className="text-emerald-300">PPL {summary?.counts.persons ?? 0}</span>
            <span className="text-sky-300">VEH {vehiclesCount}</span>
            <span className="text-amber-300">2W {summary?.counts.twoWheelers ?? 0}</span>
            <span className="text-cyan-300">TRK {summary?.totalUniqueTracksSeen ?? 0}</span>
          </div>
          <span className="hud-mono text-slate-300">
            {pixelTelemetry
              ? `LUMA ${pixelTelemetry.meanBrightness} · DARK ${Math.round(pixelTelemetry.nightDarkRatio * 100)}%`
              : 'SCANNING'}
          </span>
        </div>
      </div>

      {/* COMPACT FOOTER ACTIONS (FOR 2D / 3D FLOATING LIVE CAMERA DOCK) */}
      {compact && (
        <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#0a1522] px-2.5 py-1.5 text-[10px]">
          <div className="flex min-w-0 items-center gap-1.5 text-slate-300">
            <Activity className="h-3 w-3 shrink-0 text-emerald-400" />
            <span className="truncate">
              {summary?.womenSafetyNote ?? '60 FPS HD HLS live tracking with TensorFlow.js'}
            </span>
          </div>
          {onQuickDispatch && (
            <button
              type="button"
              disabled={capturing || !streamReady}
              onClick={async () => {
                const payload = await captureThreeLiveFrames();
                if (payload) onQuickDispatch(payload);
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-cyan-500 px-2 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              {capturing ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
              <span>Log Alert</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
});
