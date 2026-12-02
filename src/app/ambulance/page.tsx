'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  Globe,
  Hospital,
  MapPin,
  PhoneCall,
  Satellite,
  Search,
  ShieldCheck,
  Siren,
} from 'lucide-react';
import {
  DEMO_AMBULANCE_FLEET,
  EMERGENCY_CONTACTS,
  type DemoAmbulanceUnit,
} from '@/data/davangereGeo';
import type { LngLat } from '@/domain/types';
import {
  GeoSatelliteStreetModal,
  type GeoInspectionTarget,
} from '@/components/GeoSatelliteStreetModal';
import {
  PortalSatelliteMap,
  type PortalMapMarker,
} from '@/components/PortalSatelliteMap';

export default function AmbulancePortalPage() {
  const [filter, setFilter] = useState<'all' | 'empty' | 'engaged'>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(DEMO_AMBULANCE_FLEET[0]!.id);
  const [customPhones, setCustomPhones] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [draftPhone, setDraftPhone] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [streetModalTarget, setStreetModalTarget] = useState<GeoInspectionTarget | null>(null);
  const [mapFocus, setMapFocus] = useState<{ coord: LngLat; zoom?: number; seq: number } | null>(null);

  const openGeoView = (coord: LngLat, label: string, initialMode: 'sv' | 'k' | 'm' = 'sv') => {
    setStreetModalTarget({ coordinate: [...coord], label, initialMode });
  };

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('dvg_custom_amb_phones');
      if (saved) setCustomPhones(JSON.parse(saved) as Record<string, string>);
      const params = new URLSearchParams(window.location.search);
      const unitParam = params.get('unit');
      if (unitParam && DEMO_AMBULANCE_FLEET.some((a) => a.id === unitParam)) {
        setSelectedId(unitParam);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const filteredFleet = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DEMO_AMBULANCE_FLEET.filter((unit) => {
      if (filter !== 'all' && unit.demoStatus !== filter) return false;
      if (!q) return true;
      return (
        unit.regNumber.toLowerCase().includes(q) ||
        unit.unitCode.toLowerCase().includes(q) ||
        unit.baseHospital.toLowerCase().includes(q) ||
        unit.currentArea.toLowerCase().includes(q) ||
        unit.serviceClass.toLowerCase().includes(q)
      );
    });
  }, [filter, query]);

  const activeUnit: DemoAmbulanceUnit =
    DEMO_AMBULANCE_FLEET.find((u) => u.id === selectedId) ?? DEMO_AMBULANCE_FLEET[0]!;
  const activeDirectNumber = customPhones[activeUnit.id] || activeUnit.directDemoNumber;
  const emptyCount = DEMO_AMBULANCE_FLEET.filter((u) => u.demoStatus === 'empty').length;
  const engagedCount = DEMO_AMBULANCE_FLEET.filter((u) => u.demoStatus === 'engaged').length;

  const ambulanceMapMarkers = useMemo<PortalMapMarker[]>(() => {
    const unitMarkers: PortalMapMarker[] = DEMO_AMBULANCE_FLEET.map((u) => ({
      id: u.id,
      label: u.regNumber,
      subtitle: `${u.currentArea} · ${u.demoStatus.toUpperCase()}`,
      coordinate: u.coordinate,
      color: u.demoStatus === 'engaged' ? '#E11D48' : '#059669',
      badge: '🚑',
      active: u.id === activeUnit.id,
    }));
    const hospMarkers: PortalMapMarker[] = EMERGENCY_CONTACTS.filter((c) => c.type === 'hospital').map(
      (h) => ({
        id: h.id,
        label: h.name.slice(0, 18),
        subtitle: h.address,
        coordinate: h.coordinate,
        color: '#0284C7',
        badge: '🏥',
      })
    );
    return [...unitMarkers, ...hospMarkers];
  }, [activeUnit.id]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleSaveDirectPhone = () => {
    const cleaned = draftPhone.trim();
    if (cleaned.length < 3) return;
    const next = { ...customPhones, [activeUnit.id]: cleaned };
    setCustomPhones(next);
    try {
      window.localStorage.setItem('dvg_custom_amb_phones', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    setEditing(false);
    showToast(`Saved direct number ${cleaned} for ${activeUnit.regNumber}`);
  };

  const handleCopyAndDial = async (phoneNumber: string, label: string) => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(phoneNumber);
      }
      showToast(`Copied ${phoneNumber} (${label}) — opening phone dialer...`);
    } catch {
      showToast(`Dial ${phoneNumber} (${label})`);
    }
    window.location.href = `tel:${phoneNumber.replace(/[^+\d]/g, '')}`;
  };

  return (
    <main className="architectural-grid min-h-screen bg-[#090A0B] text-[#F2F4F6]">
      {/* Studio Top Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.075] bg-[#090A0B]/88 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-3 text-xs font-medium text-[#E6E9EC] hover:bg-white/[0.1]"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#22C58B]" />
              <span>3D City &amp; Transit</span>
            </Link>
            <Link
              href="/waste"
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-3 text-xs font-medium text-[#E6E9EC] hover:bg-white/[0.1]"
            >
              <span>Waste (AM)</span>
            </Link>
            <Link
              href="/pitch"
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-3 text-xs font-medium text-[#E6E9EC] hover:bg-white/[0.1]"
            >
              <span>Pitch</span>
            </Link>
            <div className="pl-1">
              <div className="flex items-center gap-2">
                <Siren className="h-4 w-4 text-[#E5484D]" />
                <h1 className="text-sm font-semibold tracking-[-0.02em] text-[#F2F4F6] sm:text-base">
                  DAVANGERE 108 AMBULANCE COMMAND PORTAL
                </h1>
              </div>
              <p className="text-[11px] text-[#67707B]">
                Dedicated 8-Unit Fleet Inspector · Direct Unit Numbers · Satellite &amp; 360° Street View
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['112', '100', '101', '108'] as const).map((svc) => (
              <Link
                key={svc}
                href={`/emergency/${svc}`}
                className="hud-mono rounded-[9px] border border-white/[0.09] bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-[#E6E9EC] hover:bg-[#E5484D] hover:text-white"
              >
                {svc} Portal
              </Link>
            ))}
          </div>
        </div>
      </header>

      <div
        role="alert"
        className="border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-center text-xs font-extrabold text-amber-200"
      >
        Demo only. Call{' '}
        <a href="tel:108" className="underline text-white">
          108
        </a>{' '}
        directly in an emergency.
      </div>

      {toast && (
        <div className="studio-panel fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-[14px] px-4 py-3 text-xs font-medium text-[#F2F4F6]">
          <Check className="h-4 w-4 text-[#22C58B]" />
          <span>{toast}</span>
        </div>
      )}

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-7">
        {/* Honesty Banner + Clean Obsidian Fleet Stats */}
        <div className="grid gap-3 md:grid-cols-4">
          <div className="studio-card rounded-[16px] p-4 md:col-span-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F2F4F6]">
              <ShieldCheck className="h-4 w-4 text-[#E5484D]" />
              <span>OFFICIAL EMERGENCY DISCLOSURE &amp; DIRECT UNIT DEMO</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#9DA4AE]">
              Fleet locations &amp; unit statuses are <strong className="text-[#F2F4F6]">DEMO SIMULATED</strong> across Davangere&apos;s
              major corridors. Each ambulance has its own editable direct line for hackathon/live demos.
              For any real medical emergency in Karnataka, always dial <strong className="text-[#F2F4F6]">108</strong> or{' '}
              <strong className="text-[#F2F4F6]">112</strong>.
            </p>
          </div>
          <div className="studio-card rounded-[16px] p-4 flex flex-col justify-between">
            <span className="text-[10.5px] font-medium uppercase tracking-wider text-[#67707B]">
              Available / Standby
            </span>
            <div className="hud-mono text-3xl font-semibold text-[#22C58B]">{emptyCount} / 8</div>
            <span className="text-[11px] text-[#8B949E]">Ready across Davangere</span>
          </div>
          <div className="studio-card rounded-[16px] p-4 flex flex-col justify-between">
            <span className="text-[10.5px] font-medium uppercase tracking-wider text-[#67707B]">
              Engaged / On Call
            </span>
            <div className="hud-mono text-3xl font-semibold text-[#E5484D]">{engagedCount} / 8</div>
            <span className="text-[11px] text-[#8B949E]">Active hospital transfers</span>
          </div>
        </div>

        {/* LIVE 108 SATELLITE + EVERY-LANE + 360° STREET VIEW COMMAND MAP */}
        <PortalSatelliteMap
          title="DAVANGERE 108 FLEET · Live Satellite, Hospitals & Every-Lane Street View"
          markers={ambulanceMapMarkers}
          focusCoord={mapFocus}
          heightClass="h-[360px]"
          onSelectMarker={(m) => {
            if (DEMO_AMBULANCE_FLEET.some((u) => u.id === m.id)) {
              setSelectedId(m.id);
              setEditing(false);
            }
            setMapFocus({ coord: m.coordinate, zoom: 16.2, seq: Date.now() });
          }}
          onOpenStreetView={(coord, label, mode) => openGeoView(coord, label, mode ?? 'sv')}
        />

        {/* Main 2-Column Split: Left 8-Unit Fleet List | Right Selected Unit Command Card */}
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search ambulance plate, hospital, or area (BIET, SSIMS, CG)..."
                  className="h-9 w-full rounded-xl border border-white/15 bg-slate-900 pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-cyan-400 focus-visible:outline-2 focus-visible:outline-[#0d7480]"
                />
              </div>
              <div className="flex rounded-xl bg-slate-900 p-1 border border-white/10">
                {(
                  [
                    ['all', `All (${DEMO_AMBULANCE_FLEET.length})`],
                    ['empty', `Empty (${emptyCount})`],
                    ['engaged', `Engaged (${engagedCount})`],
                  ] as const
                ).map(([key, lbl]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                      filter === key ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {filteredFleet.map((unit) => {
                const isSelected = unit.id === activeUnit.id;
                const isEngaged = unit.demoStatus === 'engaged';
                const unitPhone = customPhones[unit.id] || unit.directDemoNumber;
                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(unit.id);
                      setEditing(false);
                      setMapFocus({ coord: unit.coordinate, zoom: 16.2, seq: Date.now() });
                    }}
                    className={`rounded-2xl border p-3.5 text-left transition-all ${
                      isSelected
                        ? 'border-cyan-400 bg-cyan-950/40 shadow-lg shadow-cyan-500/10'
                        : 'border-white/10 bg-slate-900/70 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="hud-mono rounded bg-white px-2 py-0.5 text-xs font-extrabold text-slate-950">
                        {unit.regNumber}
                      </span>
                      <span
                        className={`hud-mono inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          isEngaged
                            ? 'bg-rose-600/30 text-rose-300 border border-rose-500/50'
                            : 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isEngaged ? 'bg-rose-400 animate-ping' : 'bg-emerald-400'
                          }`}
                        />
                        {isEngaged ? 'ENGAGED' : 'AVAILABLE'}
                      </span>
                    </div>
                    <div className="mt-2 text-xs font-bold text-white">{unit.serviceClass}</div>
                    <div className="mt-0.5 text-[11px] text-cyan-300">{unit.currentArea}</div>
                    <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                      <Hospital className="h-3 w-3 shrink-0" />
                      <span className="truncate">{unit.baseHospital}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 text-[10px]">
                      <span className="hud-mono font-bold text-emerald-300">{unitPhone}</span>
                      <span className="text-slate-400">Tap for details →</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right Detailed Command Panel for Selected Ambulance */}
          <aside className="lg:col-span-5">
            <div className="sticky top-20 rounded-2xl border border-cyan-400/40 bg-slate-900/90 p-5 space-y-4 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="hud-mono rounded-lg bg-white px-2.5 py-1 text-sm font-extrabold text-slate-950">
                      {activeUnit.regNumber}
                    </span>
                    <span className="hud-mono rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      {activeUnit.unitCode} · DEMO
                    </span>
                  </div>
                  <h2 className="mt-2 text-base font-extrabold text-white">{activeUnit.provider}</h2>
                  <p className="text-xs text-cyan-300">{activeUnit.driverLabel}</p>
                </div>
                <span
                  className={`hud-mono shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                    activeUnit.demoStatus === 'engaged'
                      ? 'bg-rose-600 text-white'
                      : 'bg-emerald-500 text-slate-950'
                  }`}
                >
                  {activeUnit.demoStatus === 'engaged' ? '● ENGAGED' : '● AVAILABLE'}
                </span>
              </div>

              <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-1.5 text-xs">
                <div className="font-semibold text-white">{activeUnit.statusSummary}</div>
                <div className="text-slate-300">
                  <strong className="text-slate-400">Base Hospital:</strong> {activeUnit.baseHospital}
                </div>
                <div className="text-slate-300">
                  <strong className="text-slate-400">Active Corridor:</strong> {activeUnit.currentArea}
                </div>
                <div className="hud-mono text-[11px] text-slate-400">
                  GPS: {activeUnit.coordinate[1].toFixed(4)}° N, {activeUnit.coordinate[0].toFixed(4)}° E
                </div>
              </div>

              {/* Direct Unit Personal Line (Editable + Copy + Dial!) */}
              <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/35 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                    Direct Ambulance Number ({activeUnit.regNumber})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing((v) => !v);
                      setDraftPhone(activeDirectNumber);
                    }}
                    className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-bold text-cyan-200 hover:bg-white/20"
                  >
                    {editing ? 'Cancel' : 'Edit Direct #'}
                  </button>
                </div>

                {editing ? (
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      value={draftPhone}
                      onChange={(e) => setDraftPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="hud-mono h-9 flex-1 rounded-lg border border-cyan-400/50 bg-slate-950 px-3 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={handleSaveDirectPhone}
                      className="h-9 rounded-lg bg-emerald-500 px-3 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <div className="hud-mono text-lg font-extrabold text-white">
                    {activeDirectNumber}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyAndDial(activeDirectNumber, activeUnit.regNumber)}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                  >
                    <PhoneCall className="h-4 w-4" />
                    <span>Call Unit Direct</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard?.writeText(activeDirectNumber);
                      } catch {
                        // ignore clipboard failure
                      }
                      showToast(`Copied ${activeDirectNumber} to clipboard`);
                    }}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white hover:bg-white/15"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Number</span>
                  </button>
                </div>
              </div>

              {/* Onboard Medical Equipment */}
              <div>
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Onboard Life-Support Equipment
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeUnit.equipment.map((eq) => (
                    <span
                      key={eq}
                      className="rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200"
                    >
                      ✦ {eq}
                    </span>
                  ))}
                </div>
              </div>

              {/* Action Buttons: Official 108 + Locate in 3D + Real Google Maps */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopyAndDial('108', 'Official 108 Arogya Kavacha')}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-rose-600 text-xs font-extrabold text-white hover:bg-rose-500"
                >
                  <PhoneCall className="h-4 w-4" />
                  <span>Dial Official 108</span>
                </button>
                <Link
                  href={`/?ambulance=${encodeURIComponent(activeUnit.id)}`}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-cyan-400 text-xs font-extrabold text-slate-950 hover:bg-cyan-300"
                >
                  <Crosshair className="h-4 w-4" />
                  <span>Locate in 3D City</span>
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openGeoView(
                      activeUnit.coordinate,
                      `${activeUnit.regNumber} · ${activeUnit.currentArea}`,
                      'sv'
                    )
                  }
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#34D399] text-xs font-extrabold text-[#08100D] hover:bg-emerald-300"
                >
                  <Globe className="h-4 w-4" />
                  <span>360° Street View</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openGeoView(
                      activeUnit.coordinate,
                      `${activeUnit.regNumber} · ${activeUnit.currentArea}`,
                      'k'
                    )
                  }
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <Satellite className="h-4 w-4" />
                  <span>HD Satellite</span>
                </button>
              </div>

              <a
                href={`https://www.google.com/maps?q=${activeUnit.coordinate[1]},${activeUnit.coordinate[0]}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                <MapPin className="h-3.5 w-3.5 text-amber-400" />
                <span>Open Unit Area in Real Google Maps</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </aside>
        </div>
      </div>
      <GeoSatelliteStreetModal
        target={streetModalTarget}
        onClose={() => setStreetModalTarget(null)}
      />
    </main>
  );
}
