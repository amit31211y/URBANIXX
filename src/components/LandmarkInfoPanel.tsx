'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useEffect, useState } from 'react';
import {
  Building2,
  Bus,
  Camera,
  CheckCircle2,
  Crosshair,
  ExternalLink,
  Globe,
  GraduationCap,
  HeartPulse,
  Landmark,
  MapPin,
  Satellite,
  ShoppingBag,
  TrainFront,
  Trees,
  Trophy,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  BUS_STOP_PASSPORTS,
  getLandmarkGeoAccuracy,
  type LandmarkCategory,
  type LandmarkFlyTo,
} from '@/data/davangereGeo';
import { formatWgs84Readout } from '@/domain/geoProjection';
import { buildEsriSatelliteTileUrl } from '@/domain/streetViewResolver';
import type { LngLat, Locale } from '@/domain/types';

interface LandmarkInfoPanelProps {
  landmark: LandmarkFlyTo;
  locale: Locale;
  labels: {
    nearestBusStopLabel: string;
    fly3dBtn: string;
    realMapBtn: string;
    planTripHereBtn: string;
  };
  onClose: () => void;
  onFly3D: (landmarkId: string) => void;
  onOpenStreetView: (coord: LngLat, label: string, subtitle?: string) => void;
  onOpenSatellite: (coord: LngLat, label: string, subtitle?: string) => void;
  onPlanBusTrip: (nearestStopId: string) => void;
}

function renderCategoryIcon(category: LandmarkCategory, landmarkId: string) {
  if (landmarkId === 'fly-stadium') return <Trophy className="h-4 w-4" />;
  if (landmarkId === 'fly-railway') return <TrainFront className="h-4 w-4" />;
  switch (category) {
    case 'health':
      return <HeartPulse className="h-4 w-4" />;
    case 'education':
      return <GraduationCap className="h-4 w-4" />;
    case 'transit':
      return <Bus className="h-4 w-4" />;
    case 'nature':
      return <Trees className="h-4 w-4" />;
    case 'food':
      return <UtensilsCrossed className="h-4 w-4" />;
    case 'shopping':
      return <ShoppingBag className="h-4 w-4" />;
    case 'civic':
      return <Building2 className="h-4 w-4" />;
    default:
      return <Landmark className="h-4 w-4" />;
  }
}

function buildOsmElementUrl(osmId: string): string | null {
  const clean = osmId.trim();
  const match = clean.match(/^(way|node|relation)\/(\d+)$/i);
  if (!match) return null;
  return `https://www.openstreetmap.org/${match[1]!.toLowerCase()}/${match[2]}`;
}

/**
 * Geographically Verified Right-Side Landmark Information Panel.
 * Displays authentic local Wikimedia Commons photographs with full attribution
 * (or an honest Esri HD Satellite footprint view when no verified CC photo exists),
 * genuine official institutional emblems where available, exact WGS84 coordinates,
 * OSM element provenance, and synced 3D / 360° Street View / Bus Trip actions.
 */
export function LandmarkInfoPanel({
  landmark,
  locale,
  labels,
  onClose,
  onFly3D,
  onOpenStreetView,
  onOpenSatellite,
  onPlanBusTrip,
}: LandmarkInfoPanelProps) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);

  useEffect(() => {
    setPhotoFailed(false);
    setEmblemFailed(false);
  }, [landmark.id]);

  const displayName =
    locale === 'kn' ? landmark.knName : locale === 'hi' ? landmark.hiName : landmark.name;
  const accuracy = getLandmarkGeoAccuracy(landmark);
  const isOuterDistrict = landmark.inUrban3DScene === false || accuracy === 'district_showcase_relocated';
  const nearStop = BUS_STOP_PASSPORTS.find((s) => s.id === landmark.nearestStopId);
  const osmUrl = landmark.osmId ? buildOsmElementUrl(landmark.osmId) : null;
  const esriTile = buildEsriSatelliteTileUrl(landmark.coordinate, isOuterDistrict ? 15 : 18);

  const hasVerifiedPhoto = Boolean(landmark.photo?.url) && !photoFailed;
  const hasOfficialEmblem = Boolean(landmark.emblem?.url) && !emblemFailed;

  const footprintBadge =
    landmark.footprintVerified === 'osm_polygon'
      ? { text: 'OSM Verified Polygon', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35' }
      : landmark.footprintVerified === 'osm_node'
      ? { text: 'OSM Verified GPS', cls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/35' }
      : { text: 'Outer-District GPS', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/35' };

  return (
    <aside
      aria-label={`Landmark details for ${displayName}`}
      className="hud-glass hud-scroll fixed right-4 top-16 z-30 max-h-[calc(100vh-5.5rem)] w-[360px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-cyan-400/40 text-xs text-slate-100 shadow-2xl"
    >
      {/* Hero Visual Header: Verified Wikimedia Photograph OR Honest Esri Satellite Footprint */}
      <div className="relative h-40 w-full overflow-hidden bg-[#0B1014]">
        {hasVerifiedPhoto && landmark.photo ? (
          <>
            <img
              src={landmark.photo.url}
              alt={landmark.photo.caption}
              onError={() => setPhotoFailed(true)}
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090D16] via-[#090D16]/25 to-black/35" />
            <div className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-black/70 px-2 py-0.5 text-[9.5px] font-bold text-emerald-300 backdrop-blur-sm">
              <Camera className="h-2.5 w-2.5" />
              <span>Verified Photograph</span>
            </div>
          </>
        ) : (
          <>
            <img
              src={esriTile.tileUrl}
              alt={`Esri World Imagery satellite footprint of ${displayName}`}
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090D16] via-[#090D16]/25 to-black/35" />
            <div className="pointer-events-none absolute inset-0">
              <span
                style={{
                  left: `${esriTile.offsetXPercent}%`,
                  top: `${esriTile.offsetYPercent}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-cyan-300 bg-cyan-400/20 shadow-lg"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />
              </span>
            </div>
            <div className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-black/70 px-2 py-0.5 text-[9.5px] font-bold text-cyan-200 backdrop-blur-sm">
              <Satellite className="h-2.5 w-2.5" />
              <span>Live Esri Satellite Roof View</span>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label="Close landmark details"
          className="absolute right-2.5 top-2.5 rounded-lg bg-black/65 p-1.5 text-slate-200 backdrop-blur-sm hover:bg-black/85 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Bottom Caption / Attribution Overlay */}
        <div className="absolute inset-x-2.5 bottom-2 flex items-end justify-between gap-2">
          {hasVerifiedPhoto && landmark.photo ? (
            <a
              href={landmark.photo.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="truncate rounded-md bg-black/65 px-2 py-0.5 text-[9px] text-slate-200 backdrop-blur-sm hover:text-cyan-200"
              title={`${landmark.photo.caption} — Photo by ${landmark.photo.author} (${landmark.photo.license})`}
            >
              Photo: {landmark.photo.author} · {landmark.photo.license} ↗
            </a>
          ) : (
            <span className="rounded-md bg-black/65 px-2 py-0.5 text-[9px] text-slate-300 backdrop-blur-sm">
              Esri z{esriTile.zoom} Satellite · No Wikimedia CC photo on file
            </span>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="p-3.5">
        {/* Identity Header with Official Emblem (when genuinely available) or Rich Landmark Crest Medallion */}
        <div className="flex items-start gap-2.5">
          {hasOfficialEmblem && landmark.emblem ? (
            <a
              href={landmark.emblem.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={landmark.emblem.label}
              className="mt-0.5 flex h-12 min-w-[48px] max-w-[92px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/25 bg-white px-1.5 py-1 shadow-md"
            >
              <img
                src={landmark.emblem.url}
                alt={landmark.emblem.label}
                onError={() => setEmblemFailed(true)}
                className="h-full w-full object-contain"
              />
            </a>
          ) : hasVerifiedPhoto && landmark.photo ? (
            <div className="mt-0.5 h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-emerald-400/40 bg-black shadow-md">
              <img
                src={landmark.photo.url}
                alt={displayName}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="mt-0.5 flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-amber-400/40 bg-gradient-to-br from-slate-800 via-slate-900 to-cyan-950 text-amber-300 shadow-md">
              {renderCategoryIcon(landmark.category, landmark.id)}
              <span className="hud-mono mt-0.5 text-[7.5px] font-extrabold uppercase tracking-wider text-cyan-200">
                DVG
              </span>
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1">
              <span className="hud-mono rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-cyan-300">
                {landmark.category}
              </span>
              <span className="hud-mono rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                {landmark.established}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[9px] font-bold ${footprintBadge.cls}`}
              >
                <CheckCircle2 className="h-2.5 w-2.5" />
                {footprintBadge.text}
              </span>
            </div>
            <h2 className="mt-1 text-sm font-extrabold leading-snug text-white">{displayName}</h2>
            {hasOfficialEmblem && landmark.emblem && (
              <div className="mt-0.5 text-[9.5px] text-emerald-300/90">
                {landmark.emblem.label}
              </div>
            )}
          </div>
        </div>

        {/* Verified Coordinate & OSM Provenance Box */}
        <div className="mt-2.5 rounded-xl border border-white/10 bg-black/35 px-2.5 py-2 space-y-1">
          <div className="flex items-start gap-1.5 text-[10.5px] font-semibold text-cyan-200">
            <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
            <span>{landmark.address}</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
            <span className="hud-mono text-[10px] text-slate-300">
              WGS84: {formatWgs84Readout(landmark.coordinate, 5)}
            </span>
            {landmark.osmId &&
              (osmUrl ? (
                <a
                  href={osmUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hud-mono inline-flex items-center gap-0.5 rounded bg-white/10 px-1.5 py-0.5 text-[9.5px] font-semibold text-cyan-200 hover:bg-white/20"
                >
                  <span>OSM {landmark.osmId}</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              ) : (
                <span className="hud-mono rounded bg-white/10 px-1.5 py-0.5 text-[9.5px] text-slate-300">
                  {landmark.osmId}
                </span>
              ))}
          </div>
        </div>

        {isOuterDistrict && (
          <div className="mt-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-2.5 py-2 text-[10.5px] leading-snug text-amber-200">
            Located outside the Davangere urban 3D tile mesh — never faked onto an urban plot.
            Inspect its exact true location in <strong>360° Street View</strong> or{' '}
            <strong>HD Satellite</strong> below.
          </div>
        )}

        <p className="mt-2.5 text-[11px] leading-relaxed text-slate-200">
          {landmark.description}
        </p>

        <div className="mt-2 flex flex-wrap gap-1">
          {landmark.highlights.map((hl) => (
            <span
              key={hl}
              className="rounded-md border border-emerald-400/30 bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-200"
            >
              ✦ {hl}
            </span>
          ))}
        </div>

        {nearStop && (
          <div className="mt-2.5 flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-1.5 text-[10px]">
            <span className="text-slate-400">{labels.nearestBusStopLabel}:</span>
            <span className="font-bold text-white">{nearStop.name}</span>
          </div>
        )}

        {/* Primary Synchronized Actions */}
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          {!isOuterDistrict ? (
            <button
              type="button"
              onClick={() => onFly3D(landmark.id)}
              className="inline-flex h-8 items-center justify-center gap-1 rounded-xl bg-cyan-400 text-[11px] font-extrabold text-slate-950 hover:bg-cyan-300"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>{labels.fly3dBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenSatellite(landmark.coordinate, displayName, landmark.address)}
              className="inline-flex h-8 items-center justify-center gap-1 rounded-xl bg-cyan-400 text-[11px] font-extrabold text-slate-950 hover:bg-cyan-300"
            >
              <Satellite className="h-3.5 w-3.5" />
              <span>HD Satellite</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenStreetView(landmark.coordinate, displayName, landmark.address)}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-xl bg-emerald-500 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>360° Street View</span>
          </button>
        </div>

        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {!isOuterDistrict ? (
            <button
              type="button"
              onClick={() => onOpenSatellite(landmark.coordinate, displayName, landmark.address)}
              className="inline-flex h-8 items-center justify-center gap-1 rounded-xl border border-cyan-400/40 bg-cyan-500/10 text-[10.5px] font-bold text-cyan-200 hover:bg-cyan-500/20"
            >
              <Satellite className="h-3.5 w-3.5" />
              <span>{labels.realMapBtn}</span>
            </button>
          ) : (
            <a
              href={`https://www.google.com/maps/@${landmark.coordinate[1].toFixed(6)},${landmark.coordinate[0].toFixed(6)},16z`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center justify-center gap-1 rounded-xl border border-cyan-400/40 bg-cyan-500/10 text-[10.5px] font-bold text-cyan-200 hover:bg-cyan-500/20"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open Google Maps</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => onPlanBusTrip(landmark.nearestStopId)}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-xl border border-amber-400/45 bg-amber-500/15 text-[10.5px] font-bold text-amber-200 hover:bg-amber-500/25"
          >
            <Bus className="h-3.5 w-3.5" />
            <span>{labels.planTripHereBtn}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
