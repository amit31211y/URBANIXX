'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Crosshair,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { LngLat } from '@/domain/types';
import {
  formatGeoTagOverlayLines,
  resolveNearestDavangereWard,
  stampGeoTagOnCanvas,
  stampGeoTagOnFile,
  type GeoTagMetadata,
} from '@/lib/geoTagPhoto';

export interface LiveGeoCameraCaptureResult {
  file: File;
  dataUrl: string;
  meta: GeoTagMetadata;
}

interface LiveGeoCameraModalProps {
  open: boolean;
  fallbackCoordinate: LngLat;
  onClose: () => void;
  onCaptured: (result: LiveGeoCameraCaptureResult) => void;
}

/**
 * Real-time Live Camera Modal with automatic GPS coordinate locking and
 * permanent GPS Map Camera evidence stamping (exact Lat/Lng, Davangere ward,
 * and IST timestamp). Includes graceful native mobile camera fallback if
 * browser webcam stream is unavailable or blocked.
 */
export function LiveGeoCameraModal({
  open,
  fallbackCoordinate,
  onClose,
  onCaptured,
}: LiveGeoCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'ready' | 'unavailable'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [coord, setCoord] = useState<LngLat>(fallbackCoordinate);
  const [accuracyM, setAccuracyM] = useState<number | null>(null);
  const [gpsSource, setGpsSource] = useState<'live_gps' | 'pinned_davangere'>('pinned_davangere');
  const [gpsStatusText, setGpsStatusText] = useState<string>('Acquiring live GPS fix...');
  const [nowIso, setNowIso] = useState<string>(() => new Date().toISOString());
  const [capturing, setCapturing] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Keep ticking live timestamp while modal is open
  useEffect(() => {
    if (!open) return;
    setNowIso(new Date().toISOString());
    const id = window.setInterval(() => setNowIso(new Date().toISOString()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  // Acquire continuous high-accuracy GPS lock while modal is open
  useEffect(() => {
    if (!open) return;
    setCoord(fallbackCoordinate);
    setAccuracyM(null);
    setGpsSource('pinned_davangere');

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatusText('Device GPS unavailable · Using pinned Davangere coordinate');
      return;
    }

    setGpsStatusText('Locking live GPS satellites...');
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextCoord: LngLat = [pos.coords.longitude, pos.coords.latitude];
        setCoord(nextCoord);
        setAccuracyM(Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null);
        setGpsSource('live_gps');
        setGpsStatusText(
          `LIVE GPS LOCKED (±${Math.max(3, Math.round(pos.coords.accuracy || 12))}m)`
        );
      },
      () => {
        setGpsSource('pinned_davangere');
        setGpsStatusText('Location permission blocked · Using pinned Davangere GPS');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [fallbackCoordinate, open]);

  // Start live WebRTC camera stream
  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      stopStream();
      setCameraState('starting');
      setCameraError(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraState('unavailable');
        setCameraError(
          'Live browser camera API is not supported on this device. Use the Device Camera Capture button below — your photo will still be auto geo-tagged.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('ready');
      } catch (err) {
        if (cancelled) return;
        setCameraState('unavailable');
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission was blocked in your browser. Allow camera access or tap Device Camera Capture below — auto geo-tagging stays active.'
            : 'No live webcam detected on this device. Tap Device Camera Capture below to snap or pick a field photo with automatic GPS geo-tag stamp.';
        setCameraError(msg);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facingMode, open, stopStream]);

  const currentWardLabel = resolveNearestDavangereWard(coord);
  const liveMeta: GeoTagMetadata = {
    coordinate: coord,
    accuracyM,
    source: gpsSource,
    wardLabel: currentWardLabel,
    capturedAtIso: nowIso,
  };
  const overlayLines = formatGeoTagOverlayLines(liveMeta);

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;
    setCapturing(true);
    try {
      const capturedAtIso = new Date().toISOString();
      const meta: GeoTagMetadata = {
        coordinate: coord,
        accuracyM,
        source: gpsSource,
        wardLabel: resolveNearestDavangereWard(coord),
        capturedAtIso,
      };

      const maxW = 1280;
      const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
      const w = Math.max(480, Math.round(video.videoWidth * scale));
      const h = Math.max(360, Math.round(video.videoHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(video, 0, 0, w, h);
      stampGeoTagOnCanvas(canvas, meta);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88)
      );
      const file = blob
        ? new File([blob], `urbanix-live-geotag-${Date.now()}.jpg`, {
            type: 'image/jpeg',
            lastModified: Date.now(),
          })
        : new File([], `urbanix-live-geotag-${Date.now()}.jpg`, { type: 'image/jpeg' });

      stopStream();
      onCaptured({ file, dataUrl, meta });
    } finally {
      setCapturing(false);
    }
  };

  const handleNativeCameraFallback = async (files: FileList | null) => {
    const picked = files?.[0];
    if (!picked) return;
    setCapturing(true);
    try {
      const meta: GeoTagMetadata = {
        coordinate: coord,
        accuracyM,
        source: gpsSource,
        wardLabel: resolveNearestDavangereWard(coord),
        capturedAtIso: new Date().toISOString(),
      };
      const stamped = await stampGeoTagOnFile(picked, meta);
      stopStream();
      onCaptured(stamped);
    } finally {
      setCapturing(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      onClick={() => {
        stopStream();
        onClose();
      }}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-teal-500/35 bg-[#091317] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top HUD Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0d1c22] px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
              <Camera className="h-4 w-4" />
            </span>
            <div>
              <div className="flex items-center gap-2 text-sm font-bold">
                <span>Live Geo-Tag Field Camera</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  AUTO GPS STAMP
                </span>
              </div>
              <div className="text-[11px] text-slate-300">{gpsStatusText}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Close live camera"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Live Camera Viewfinder + Real-Time Geo-Tag HUD Preview */}
        <div className="relative aspect-[16/10] w-full bg-black">
          {cameraState === 'unavailable' ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-teal-500/35 bg-teal-500/15 text-teal-300">
                <Camera className="h-7 w-7" />
              </div>
              <div className="max-w-md space-y-1">
                <div className="text-sm font-bold text-white">Direct Camera Stream Unavailable</div>
                <p className="text-xs leading-relaxed text-slate-300">{cameraError}</p>
              </div>
              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                disabled={capturing}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#14B8A6] px-4 text-xs font-extrabold text-[#061314] hover:opacity-90"
              >
                <Upload className="h-4 w-4" />
                <span>Capture via Device Camera / Auto Geo-Tag Photo</span>
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted
                className="h-full w-full object-cover"
              />
              {cameraState === 'starting' && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs font-semibold text-teal-300">
                  Initializing rear camera &amp; GPS lock...
                </div>
              )}

              {/* Subtle center framing reticle */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-32 w-48 rounded-2xl border border-dashed border-teal-400/55" />
              </div>
            </>
          )}

          {/* Live GPS Map Camera Stamp Preview (Exact overlay burned onto capture) */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 border-t-2 border-[#14B8A6] bg-[#070f14]/88 px-3.5 py-2.5 backdrop-blur-xs">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-teal-400/60 bg-teal-500/15 text-teal-300">
                <Crosshair className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="hud-mono text-[9.5px] font-bold tracking-wider text-teal-300">
                  {overlayLines.header}
                </div>
                <div className="truncate text-xs font-bold text-white">
                  {overlayLines.locationLine}
                </div>
                <div className="hud-mono truncate text-[10.5px] font-bold text-sky-300">
                  {overlayLines.coordsLine}
                </div>
                <div className="hud-mono truncate text-[9.5px] text-slate-300">
                  {overlayLines.timestampLine}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Hidden Native Camera Fallback Input */}
        <input
          ref={nativeCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            void handleNativeCameraFallback(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Bottom Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 bg-[#0d1c22] px-4 py-3">
          <div className="flex items-center gap-2 text-[11px] text-slate-300">
            <MapPin className="h-3.5 w-3.5 text-teal-400" />
            <span className="hud-mono font-bold text-white">
              {coord[1].toFixed(5)}°N, {coord[0].toFixed(5)}°E
            </span>
            <span className="hidden items-center gap-1 rounded-md bg-white/5 px-2 py-0.5 text-[10px] text-emerald-300 sm:inline-flex">
              <ShieldCheck className="h-3 w-3" />
              Exact coordinates auto-stamped
            </span>
          </div>

          <div className="flex items-center gap-2">
            {cameraState === 'ready' && (
              <button
                type="button"
                onClick={() =>
                  setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                }
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-white hover:bg-white/10"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Flip
              </button>
            )}

            <button
              type="button"
              onClick={() => nativeCameraInputRef.current?.click()}
              disabled={capturing}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Device Camera</span>
            </button>

            {cameraState === 'ready' && (
              <button
                type="button"
                onClick={handleCaptureFrame}
                disabled={capturing}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#14B8A6] px-4 text-xs font-extrabold text-[#061314] shadow-md hover:opacity-90 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{capturing ? 'Stamping GPS...' : 'Capture Geo-Tagged Photo'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
