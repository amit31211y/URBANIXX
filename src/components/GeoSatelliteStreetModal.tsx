'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Box,
  Camera,
  CheckCircle2,
  Compass,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  Map as MapIcon,
  MapPin,
  Satellite,
  X,
} from 'lucide-react';
import { formatWgs84Readout } from '@/domain/geoProjection';
import {
  buildEsriSatelliteTileUrl,
  buildExactRoadMapEmbedUrl,
  buildExactSatelliteEmbedUrl,
  buildOfficialGoogleSatelliteUrl,
  buildOfficialGoogleStreetViewUrl,
  formatCompassBearing,
  type StreetViewResolutionResult,
} from '@/domain/streetViewResolver';
import type { LngLat } from '@/domain/types';

export interface GeoInspectionTarget {
  coordinate: LngLat;
  label: string;
  subtitle?: string;
  initialMode?: 'sv' | 'k' | 'm';
}

interface GeoSatelliteStreetModalProps {
  target: GeoInspectionTarget | null;
  onClose: () => void;
  showFly3dLink?: boolean;
  onReturnTo3D?: (coord: LngLat) => void;
}

/**
 * Geographically Verified 360° Street View, HD Satellite & Roads Inspection Modal.
 *
 * Strictly enforces:
 *  - Exact WGS84 [lng, lat] -> (lat, lng) coordinate ordering (never swapped).
 *  - ZERO legacy keyless `output=svembed` URLs (which ignored coordinates and opened random places).
 *  - Live `/api/streetview` metadata resolution returning exact nearest capture coordinates,
 *    geodesic distance in meters, viewing compass bearing toward the landmark, and honest
 *    availability status.
 *  - Smooth Return-to-3D flow preserving the selected landmark and camera state.
 */
export function GeoSatelliteStreetModal({
  target,
  onClose,
  showFly3dLink = true,
  onReturnTo3D,
}: GeoSatelliteStreetModalProps) {
  const [mapType, setMapType] = useState<'sv' | 'k' | 'm'>(target?.initialMode ?? 'sv');
  const [googleApiKey, setGoogleApiKey] = useState<string>(
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? ''
  );
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  const [resolution, setResolution] = useState<StreetViewResolutionResult | null>(null);
  const [loadingSv, setLoadingSv] = useState(false);

  const targetLng = target?.coordinate[0] ?? null;
  const targetLat = target?.coordinate[1] ?? null;
  const targetLabel = target?.label ?? '';
  const targetInitialMode = target?.initialMode;

  useEffect(() => {
    if (targetLat !== null && targetLng !== null) {
      setMapType(targetInitialMode ?? 'sv');
    }
  }, [targetInitialMode, targetLat, targetLng]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('dvg_google_maps_api_key');
      if (saved && !process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) {
        setGoogleApiKey(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (targetLat === null || targetLng === null) {
      setResolution(null);
      return;
    }

    const controller = new AbortController();
    setLoadingSv(true);
    setResolution(null);

    const params = new URLSearchParams({
      lat: targetLat.toFixed(6),
      lng: targetLng.toFixed(6),
      label: targetLabel,
      radius: '350',
    });

    const headers: Record<string, string> = {};
    if (googleApiKey.trim()) {
      headers['x-google-maps-key'] = googleApiKey.trim();
    }

    fetch(`/api/streetview?${params.toString()}`, {
      signal: controller.signal,
      headers,
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data: StreetViewResolutionResult) => {
        if (!controller.signal.aborted) {
          setResolution(data);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          const fallbackCoord: LngLat = [targetLng, targetLat];
          setResolution({
            requestedCoordinate: fallbackCoord,
            label: targetLabel,
            available: false,
            provider: 'unavailable',
            providerLabel: 'Metadata Service Offline',
            searchRadiusMeters: 350,
            headingDeg: 0,
            officialGoogleMapsUrl: buildOfficialGoogleStreetViewUrl(fallbackCoord, 0),
            officialSatelliteUrl: buildOfficialGoogleSatelliteUrl(fallbackCoord),
            unavailableReason:
              'Unable to contact street-level metadata provider right now. Exact coordinates are preserved below — no random fallback location will be displayed.',
          });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingSv(false);
        }
      });

    return () => controller.abort();
  }, [targetLat, targetLng, targetLabel, googleApiKey]);

  if (!target) return null;

  const coord = target.coordinate;
  const lat = coord[1];
  const lng = coord[0];
  const key = googleApiKey.trim();

  const satelliteEmbedUrl = buildExactSatelliteEmbedUrl(coord, key || undefined);
  const roadEmbedUrl = buildExactRoadMapEmbedUrl(coord, key || undefined);
  const officialSvUrl =
    resolution?.officialGoogleMapsUrl ?? buildOfficialGoogleStreetViewUrl(coord, 0);
  const officialSatUrl =
    resolution?.officialSatelliteUrl ?? buildOfficialGoogleSatelliteUrl(coord);
  const esriTile = buildEsriSatelliteTileUrl(coord, 18);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-[96vw] max-w-6xl overflow-hidden rounded-2xl border border-emerald-400/35 bg-[#0E1111] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-400/30">
              <MapPin className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="hud-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                VERIFIED COORDINATE STREET VIEW &amp; HD SATELLITE · DAVANGERE
              </div>
              <div className="truncate text-sm font-extrabold text-white">{target.label}</div>
              {target.subtitle && (
                <div className="truncate text-[11px] text-zinc-400">{target.subtitle}</div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {onReturnTo3D && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReturnTo3D(coord);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Return to 3D Map</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close satellite and street view modal"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode Switcher Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-black/40 px-4 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMapType('sv')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
                mapType === 'sv'
                  ? 'bg-[#34D399] text-[#08100D]'
                  : 'bg-white/[0.06] text-zinc-200 hover:bg-white/10'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>360° Street View</span>
            </button>
            <button
              type="button"
              onClick={() => setMapType('k')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
                mapType === 'k'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-white/[0.06] text-zinc-200 hover:bg-white/10'
              }`}
            >
              <Satellite className="h-3.5 w-3.5" />
              <span>HD Satellite (Exact GPS)</span>
            </button>
            <button
              type="button"
              onClick={() => setMapType('m')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
                mapType === 'm'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-white/[0.06] text-zinc-200 hover:bg-white/10'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span>Roads &amp; Lanes Map</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setKeyDraft(googleApiKey);
                setShowKeyBox((v) => !v);
              }}
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold ${
                googleApiKey
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
              }`}
            >
              <KeyRound className="h-3 w-3" />
              <span>{googleApiKey ? 'Google Key Active' : 'Add Google API Key'}</span>
            </button>
            {showFly3dLink && !onReturnTo3D && (
              <Link
                href="/"
                onClick={onClose}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
              >
                <Box className="h-3.5 w-3.5" />
                <span>3D City</span>
              </Link>
            )}
          </div>
        </div>

        {/* Exact Coordinate & Panorama Telemetry Strip */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-white/[0.08] bg-[#101517] px-4 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="hud-mono text-zinc-300">
              <strong className="text-cyan-300">Requested:</strong> {formatWgs84Readout(coord, 5)}
            </span>
            {resolution?.panoCoordinate && (
              <span className="hud-mono text-zinc-300">
                <strong className="text-emerald-300">Nearest Capture:</strong>{' '}
                {formatWgs84Readout(resolution.panoCoordinate, 5)}
              </span>
            )}
            {typeof resolution?.distanceMeters === 'number' && (
              <span className="hud-mono rounded bg-emerald-500/15 px-1.5 py-0.5 font-bold text-emerald-300">
                {resolution.distanceMeters === 0
                  ? 'Exact Location (0 m)'
                  : `${resolution.distanceMeters} m from target`}
              </span>
            )}
            {resolution && (
              <span className="hud-mono inline-flex items-center gap-1 text-zinc-300">
                <Compass className="h-3 w-3 text-cyan-300" />
                Heading: {formatCompassBearing(resolution.headingDeg)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {loadingSv ? (
              <span className="inline-flex items-center gap-1 text-cyan-300">
                <Loader2 className="h-3 w-3 animate-spin" />
                Resolving exact panorama...
              </span>
            ) : resolution?.available ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                {resolution.providerLabel}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                <AlertCircle className="h-3 w-3" />
                No Embedded Panorama (Exact GPS Preserved)
              </span>
            )}
          </div>
        </div>

        {showKeyBox && (
          <div className="border-b border-white/[0.08] bg-[#131819] px-4 py-2.5 space-y-1.5 text-[11px]">
            <div className="font-bold text-emerald-300">
              Enable Live Embedded 360° Google Street View (Google Maps Embed + Street View Metadata API):
            </div>
            <div className="flex gap-1.5">
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="Paste Google Maps API key (AIza...) — stored locally in browser only"
                className="hud-mono h-8 flex-1 rounded-lg border border-white/15 bg-black/60 px-2.5 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = keyDraft.trim();
                  setGoogleApiKey(trimmed);
                  try {
                    if (trimmed) window.localStorage.setItem('dvg_google_maps_api_key', trimmed);
                    else window.localStorage.removeItem('dvg_google_maps_api_key');
                  } catch {
                    // ignore storage error
                  }
                  setShowKeyBox(false);
                }}
                className="h-8 rounded-lg bg-[#34D399] px-3 text-xs font-extrabold text-[#08100D]"
              >
                Save Key
              </button>
            </div>
            <div className="text-[10px] text-zinc-400">
              Or configure a Referer-restricted{' '}
              <code className="text-cyan-300">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> in{' '}
              <code className="text-cyan-300">.env.local</code>. Legacy keyless{' '}
              <code className="text-zinc-300">output=svembed</code> is disabled because it ignored
              coordinates and opened random locations.
            </div>
          </div>
        )}

        {/* Large Interactive Viewport */}
        <div className="relative h-[66vh] min-h-[420px] max-h-[760px] w-full bg-[#070A0B]">
          {mapType === 'k' ? (
            <iframe
              key={satelliteEmbedUrl}
              title={`Davangere HD Satellite - ${target.label}`}
              src={satelliteEmbedUrl}
              className="h-full w-full border-0"
              loading="lazy"
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
            />
          ) : mapType === 'm' ? (
            <iframe
              key={roadEmbedUrl}
              title={`Davangere Roads Map - ${target.label}`}
              src={roadEmbedUrl}
              className="h-full w-full border-0"
              loading="lazy"
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
            />
          ) : loadingSv ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-zinc-300">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
              <div className="text-sm font-bold text-white">
                Querying nearest verified panorama for {target.label}
              </div>
              <div className="hud-mono text-xs text-zinc-400">
                Locked to {formatWgs84Readout(coord, 5)} · Zero random fallback
              </div>
            </div>
          ) : resolution?.embedUrl &&
            (resolution.provider === 'google_street_view' || resolution.provider === 'mapillary') ? (
            <iframe
              key={resolution.embedUrl}
              title={`360° Street View - ${target.label}`}
              src={resolution.embedUrl}
              className="h-full w-full border-0"
              loading="lazy"
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
            />
          ) : resolution?.provider === 'wikimedia_geotagged' && resolution.photoUrl ? (
            <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-black">
              <img
                src={resolution.photoUrl}
                alt={`${resolution.photoTitle ?? target.label} near ${target.label}`}
                className="h-full w-full object-contain bg-black"
              />
              <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/85 via-black/45 to-transparent p-4">
                <div className="pointer-events-auto flex flex-wrap items-start justify-between gap-2">
                  <div className="rounded-xl border border-emerald-400/35 bg-black/75 px-3 py-2 backdrop-blur-md">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      <Camera className="h-3.5 w-3.5" />
                      Verified Geotagged Ground Photo · {resolution.distanceMeters} m from{' '}
                      {target.label}
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-white">
                      {resolution.photoTitle}
                    </div>
                    {resolution.attribution && (
                      <div className="mt-0.5 text-[10px] text-zinc-300">
                        Photo: {resolution.attribution.author} ({resolution.attribution.license}) ·{' '}
                        <a
                          href={resolution.attribution.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-cyan-300 underline hover:text-cyan-200"
                        >
                          Wikimedia Commons Source
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="absolute inset-x-0 bottom-0 border-t border-white/10 bg-black/85 px-4 py-3 backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="max-w-xl text-[11px] text-zinc-300">
                    {resolution.unavailableReason}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMapType('k')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
                    >
                      <Satellite className="h-3.5 w-3.5" />
                      <span>HD Satellite Here</span>
                    </button>
                    <a
                      href={officialSvUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#34D399] px-3.5 text-xs font-extrabold text-[#08100D] hover:bg-emerald-300"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open Interactive 360° Google Street View</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Honest Unavailable State — Exact Coordinate Context + Satellite Tile + Direct 360° Launcher */
            <div className="flex h-full w-full items-center justify-center p-6">
              <div className="grid w-full max-w-3xl gap-5 rounded-2xl border border-amber-400/30 bg-[#111618] p-5 md:grid-cols-[240px_1fr]">
                <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black">
                  <img
                    src={esriTile.tileUrl}
                    alt={`Esri HD Satellite tile at ${formatWgs84Readout(coord, 5)}`}
                    className="h-56 w-full object-cover md:h-full"
                  />
                  <div className="absolute inset-0 pointer-events-none">
                    <span
                      style={{
                        left: `${esriTile.offsetXPercent}%`,
                        top: `${esriTile.offsetYPercent}%`,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-emerald-300 bg-emerald-500/30 shadow-lg"
                    >
                      <span className="h-2 w-2 rounded-full bg-emerald-300" />
                    </span>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 bg-black/75 px-2.5 py-1.5 hud-mono text-[10px] text-cyan-200">
                    Esri z18 Tile · {formatWgs84Readout(coord, 5)}
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Embedded 360° Street View Unavailable Here
                    </div>
                    <h3 className="text-base font-extrabold text-white">{target.label}</h3>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      {resolution?.unavailableReason ??
                        'Embedded 360° Street View requires a Google Maps API key. Rather than loading a random location, DAVANGERE ONE locks strictly to your selected coordinates.'}
                    </p>
                    <div className="rounded-xl border border-white/10 bg-black/40 p-2.5 hud-mono text-[11px] text-zinc-300 space-y-1">
                      <div>
                        <span className="text-zinc-500">Target GPS:</span>{' '}
                        <span className="text-emerald-300">{formatWgs84Readout(coord, 6)}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500">Search Radius:</span>{' '}
                        {resolution?.searchRadiusMeters ?? 350} m ·{' '}
                        <span className="text-zinc-500">Status:</span> Verified Unavailable
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={officialSvUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#34D399] px-4 text-xs font-extrabold text-[#08100D] hover:bg-emerald-300"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open Exact 360° in Google Maps</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setMapType('k')}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
                    >
                      <Satellite className="h-3.5 w-3.5" />
                      <span>Switch to HD Satellite</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setKeyDraft(googleApiKey);
                        setShowKeyBox(true);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs font-bold text-zinc-200 hover:bg-white/10"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Add API Key</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Coordinates + Direct Launch */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#0B0E0F] px-4 py-2.5">
          <div className="hud-mono text-[11px] text-zinc-400">
            Exact WGS84: {lat.toFixed(5)}° N, {lng.toFixed(5)}° E · Davangere, Karnataka
            {resolution?.captureDate ? ` · Capture ${resolution.captureDate}` : ''}
          </div>
          <div className="flex items-center gap-2">
            <a
              href={officialSatUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-[11px] font-bold text-white hover:bg-white/15"
            >
              <Satellite className="h-3.5 w-3.5 text-cyan-300" />
              <span>Open Google Satellite</span>
            </a>
            <a
              href={officialSvUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#34D399] px-3.5 text-[11px] font-extrabold text-[#08100D] hover:bg-emerald-300"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Full 360° Street View</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
