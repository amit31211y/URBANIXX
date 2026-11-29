'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Box,
  ExternalLink,
  Globe,
  Map as MapIcon,
  MapPin,
  Satellite,
  X,
} from 'lucide-react';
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
}

/**
 * Universal Zero-Key-Ready Google 360° Street View, HD Satellite & Detailed Lane Map Modal.
 * Works immediately across ALL DAVANGERE ONE portals (/waste, /citypulse, /ambulance, /pitch, /).
 */
export function GeoSatelliteStreetModal({
  target,
  onClose,
  showFly3dLink = true,
}: GeoSatelliteStreetModalProps) {
  const [mapType, setMapType] = useState<'sv' | 'k' | 'm'>(target?.initialMode ?? 'sv');
  const [googleApiKey, setGoogleApiKey] = useState<string>(
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? ''
  );
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');

  useEffect(() => {
    if (target?.initialMode) {
      setMapType(target.initialMode);
    }
  }, [target]);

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

  if (!target) return null;

  const lat = target.coordinate[1];
  const lng = target.coordinate[0];
  const key = googleApiKey.trim();

  let iframeSrc = '';
  if (mapType === 'sv') {
    iframeSrc = key
      ? `https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(key)}&location=${lat},${lng}&heading=0&pitch=0&fov=85`
      : `https://maps.google.com/maps?q=&layer=c&cbll=${lat},${lng}&cbp=11,0,0,0,0&ie=UTF8&output=svembed`;
  } else if (mapType === 'k') {
    iframeSrc = key
      ? `https://www.google.com/maps/embed/v1/view?key=${encodeURIComponent(key)}&center=${lat},${lng}&zoom=19&maptype=satellite`
      : `https://maps.google.com/maps?q=${lat},${lng}&t=k&z=19&ie=UTF8&iwloc=&output=embed`;
  } else {
    iframeSrc = key
      ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${lat},${lng}&zoom=18`
      : `https://maps.google.com/maps?q=${lat},${lng}&t=m&z=18&ie=UTF8&iwloc=&output=embed`;
  }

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
                REAL GOOGLE 360° STREET VIEW &amp; HD SATELLITE · DAVANGERE
              </div>
              <div className="truncate text-sm font-extrabold text-white">{target.label}</div>
              {target.subtitle && (
                <div className="truncate text-[11px] text-zinc-400">{target.subtitle}</div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close satellite and street view modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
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
              <span>HD Satellite (Every Roof &amp; Lane)</span>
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
              className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-[11px] font-bold ${
                googleApiKey
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
              }`}
            >
              {googleApiKey ? 'API Key Active' : 'Optional API Key'}
            </button>
            {showFly3dLink && (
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

        {showKeyBox && (
          <div className="border-b border-white/[0.08] bg-[#131819] px-4 py-2.5 space-y-1.5 text-[11px]">
            <div className="font-bold text-emerald-300">
              Zero-Key Mode Active — Paste an optional Google Maps Embed Key only if needed:
            </div>
            <div className="flex gap-1.5">
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="Optional: AIza..."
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
          </div>
        )}

        {/* Large Interactive Viewport */}
        <div className="relative h-[70vh] min-h-[430px] max-h-[800px] w-full bg-black">
          <iframe
            key={iframeSrc}
            title={`Davangere Satellite and Street View - ${target.label}`}
            src={iframeSrc}
            className="h-full w-full border-0"
            loading="lazy"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>

        {/* Footer Coordinates + Direct Launch */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#0B0E0F] px-4 py-2.5">
          <div className="hud-mono text-[11px] text-zinc-400">
            GPS: {lat.toFixed(5)}° N, {lng.toFixed(5)}° E · Davangere, Karnataka
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`https://www.google.com/maps/@${lat},${lng},18z/data=!3m1!1e3`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-[11px] font-bold text-white hover:bg-white/15"
            >
              <Satellite className="h-3.5 w-3.5 text-cyan-300" />
              <span>Open Google Earth / Sat</span>
            </a>
            <a
              href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`}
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
