'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Bus,
  Compass,
  Globe,
  Layers,
  PhoneCall,
  Recycle,
  Satellite,
  Search,
  Trophy,
  X,
} from 'lucide-react';
import { searchDavangereAtlas } from '@/data/davangereAtlas';
import { DAVANGERE_LANDMARKS } from '@/data/davangereGeo';
import type { BusVehicleState, LngLat } from '@/domain/types';

interface SpotlightItem {
  id: string;
  group: 'Portals' | 'Davangere Areas & Lanes' | 'Landmarks' | 'Live Buses';
  title: string;
  subtitle: string;
  badge?: string;
  coordinate?: LngLat;
  href?: string;
  onSelect: () => void;
  onStreetView?: () => void;
  onSatellite?: () => void;
}

interface CommandSpotlightProps {
  open: boolean;
  onClose: () => void;
  vehicles: BusVehicleState[];
  onFlyTo: (coord: LngLat, zoom?: number, pitch?: number, bearing?: number) => void;
  onOpenSatelliteAt: (coord: LngLat, zoom?: number) => void;
  onOpenStreetView: (coord: LngLat, label: string) => void;
  onInspectLandmark: (landmarkId: string) => void;
  onSelectBus: (busId: string) => void;
  onOpenAtlas: () => void;
}

/**
 * Raycast / Linear-grade Universal Command Palette (Ctrl+K / Cmd+K).
 * Instant keyboard-first navigation across all 36 Davangere layouts, 150+ lanes,
 * 30 landmarks, 24 buses, and all dedicated smart city portals.
 */
export function CommandSpotlight({
  open,
  onClose,
  vehicles,
  onFlyTo,
  onOpenSatelliteAt,
  onOpenStreetView,
  onInspectLandmark,
  onSelectBus,
  onOpenAtlas,
}: CommandSpotlightProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return;
    }
    const id = setTimeout(() => inputRef.current?.focus(), 25);
    return () => clearTimeout(id);
  }, [open]);

  const items = useMemo<SpotlightItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: SpotlightItem[] = [];

    const portals: Array<{
      id: string;
      title: string;
      subtitle: string;
      href: string;
      badge: string;
    }> = [
      {
        id: 'p-waste',
        title: 'Waste Collection Radar (AM Shift)',
        subtitle: '3D, Satellite, 360° Street View & AI Doorstep ETA · 6:30–11 AM',
        href: '/waste',
        badge: 'PORTAL',
      },
      {
        id: 'p-citypulse',
        title: 'CityPulse Open-Data Audit',
        subtitle: 'CAG Report No. 11 closure matrix, SLA scorecards & Open CSV',
        href: '/citypulse',
        badge: 'AUDIT',
      },
      {
        id: 'p-ambulance',
        title: '108 Ambulance Fleet Command',
        subtitle: '8 ambulances, hospital corridors, direct lines & Street View',
        href: '/ambulance',
        badge: '108',
      },
      {
        id: 'p-pitch',
        title: '1st-Place Stage Pitch Presenter',
        subtitle: '5:00 countdown deck, live Before/After slider & judge Q&A',
        href: '/pitch',
        badge: 'STAGE',
      },
    ];

    for (const p of portals) {
      if (!q || p.title.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q)) {
        list.push({
          id: p.id,
          group: 'Portals',
          title: p.title,
          subtitle: p.subtitle,
          badge: p.badge,
          href: p.href,
          onSelect: () => {
            onClose();
            if (typeof window !== 'undefined') {
              window.location.assign(p.href);
            }
          },
        });
      }
    }

    const matchingAreas = searchDavangereAtlas(q, 'All').slice(0, q ? 8 : 5);
    for (const a of matchingAreas) {
      list.push({
        id: a.id,
        group: 'Davangere Areas & Lanes',
        title: a.name,
        subtitle: `${a.wardLabel} · PIN ${a.pincode} · ${a.mainRoads.slice(0, 2).join(', ')}`,
        badge: `W${a.wardNumber}`,
        coordinate: a.coordinate,
        onSelect: () => {
          onFlyTo(a.coordinate, a.zoom, 58, -16);
          onOpenAtlas();
          onClose();
        },
        onSatellite: () => {
          onOpenSatelliteAt(a.coordinate, a.zoom);
          onClose();
        },
        onStreetView: () => {
          onOpenStreetView(a.coordinate, `${a.name} (${a.wardLabel})`);
          onClose();
        },
      });
    }

    if (q) {
      const matchingLandmarks = DAVANGERE_LANDMARKS.filter(
        (lm) =>
          lm.name.toLowerCase().includes(q) ||
          lm.address.toLowerCase().includes(q) ||
          lm.subtitle.toLowerCase().includes(q)
      ).slice(0, 5);
      for (const lm of matchingLandmarks) {
        list.push({
          id: `lm-${lm.id}`,
          group: 'Landmarks',
          title: lm.name,
          subtitle: lm.address,
          badge: lm.category.toUpperCase(),
          coordinate: lm.coordinate,
          onSelect: () => {
            onInspectLandmark(lm.id);
            onClose();
          },
          onSatellite: () => {
            onOpenSatelliteAt(lm.coordinate, lm.zoom);
            onClose();
          },
          onStreetView: () => {
            onOpenStreetView(lm.coordinate, lm.name);
            onClose();
          },
        });
      }

      const matchingBuses = vehicles
        .filter(
          (b) =>
            b.busNumber.toLowerCase().includes(q) ||
            b.routeNumber.toLowerCase().includes(q) ||
            b.destination.toLowerCase().includes(q)
        )
        .slice(0, 4);
      for (const b of matchingBuses) {
        list.push({
          id: `bus-${b.vehicleId}`,
          group: 'Live Buses',
          title: `${b.busNumber} · ${b.routeNumber}`,
          subtitle: `Towards ${b.destination} · ${Math.round(b.speedKmh ?? 22)} km/h`,
          badge: 'BUS',
          coordinate: b.coordinate,
          onSelect: () => {
            onSelectBus(b.vehicleId);
            onFlyTo(b.coordinate, 16.4, 62, b.headingDeg);
            onClose();
          },
        });
      }
    }

    return list;
  }, [
    query,
    vehicles,
    onClose,
    onFlyTo,
    onOpenSatelliteAt,
    onOpenStreetView,
    onInspectLandmark,
    onSelectBus,
    onOpenAtlas,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(Math.max(0, items.length - 1), i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex]!.onSelect();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  const renderIcon = (item: SpotlightItem) => {
    if (item.id === 'p-waste') return <Recycle className="h-4 w-4 text-[#22C58B]" />;
    if (item.id === 'p-citypulse') return <Activity className="h-4 w-4 text-[#22C58B]" />;
    if (item.id === 'p-ambulance') return <PhoneCall className="h-4 w-4 text-[#E5484D]" />;
    if (item.id === 'p-pitch') return <Trophy className="h-4 w-4 text-[#E5A93B]" />;
    if (item.group === 'Landmarks') return <Compass className="h-4 w-4 text-[#9DA4AE]" />;
    if (item.group === 'Live Buses') return <Bus className="h-4 w-4 text-[#22C58B]" />;
    return <Layers className="h-4 w-4 text-[#22C58B]" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="studio-panel w-full max-w-[600px] overflow-hidden rounded-[20px] text-[#F2F4F6]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Spotlight Search Input */}
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[#67707B]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any of 36 Davangere layouts, lanes, buses, landmarks, or portals..."
            className="w-full bg-transparent text-sm text-[#F2F4F6] placeholder:text-[#67707B] focus-visible:outline-2 focus-visible:outline-[#0d7480]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Command Spotlight"
            className="rounded-lg p-1 text-[#67707B] hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div className="hud-scroll max-h-[56vh] overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#67707B]">
              No Davangere locality, lane, bus, or portal matches &ldquo;{query}&rdquo;.
            </div>
          ) : (
            items.map((item, idx) => {
              const selected = idx === activeIndex;
              const prevGroup = idx > 0 ? items[idx - 1]?.group : null;
              return (
                <React.Fragment key={item.id}>
                  {item.group !== prevGroup && (
                    <div className="px-3 pt-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#67707B]">
                      {item.group}
                    </div>
                  )}
                  <div
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`flex items-center justify-between gap-2 rounded-[12px] px-3 py-2.5 transition-colors ${
                      selected
                        ? 'bg-[#1C2025] ring-1 ring-white/[0.08]'
                        : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={item.onSelect}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.04] ring-1 ring-white/[0.06]">
                        {renderIcon(item)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-[#F2F4F6]">
                          {item.title}
                        </span>
                        <span className="block truncate text-[11px] text-[#8B949E]">
                          {item.subtitle}
                        </span>
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {item.onSatellite && (
                        <button
                          type="button"
                          onClick={item.onSatellite}
                          title="Open in HD Satellite"
                          className="inline-flex h-7 items-center gap-1 rounded-[8px] border border-white/[0.08] bg-white/[0.04] px-2 text-[10px] font-medium text-[#C9D1D9] hover:bg-white/[0.1]"
                        >
                          <Satellite className="h-3 w-3" />
                          <span>Sat</span>
                        </button>
                      )}
                      {item.onStreetView && (
                        <button
                          type="button"
                          onClick={item.onStreetView}
                          title="Open 360° Google Street View"
                          className="inline-flex h-7 items-center gap-1 rounded-[8px] bg-[#22C58B] px-2 text-[10px] font-semibold text-[#06120D] hover:bg-[#2BD99B]"
                        >
                          <Globe className="h-3 w-3" />
                          <span>360°</span>
                        </button>
                      )}
                      {item.href && (
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#67707B]" />
                      )}
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-white/[0.07] bg-[#0B0D0F] px-4 py-2 text-[10px] text-[#67707B]">
          <span>Use ↑↓ to navigate · Enter to jump · Esc to close</span>
          <span className="hud-mono">DAVANGERE ONE · 36 LAYOUTS</span>
        </div>
      </div>
    </div>
  );
}
