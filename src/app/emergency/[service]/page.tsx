'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Flame,
  MapPin,
  PhoneCall,
  Shield,
  ShieldAlert,
  Siren,
} from 'lucide-react';
import { DEMO_AMBULANCE_FLEET, EMERGENCY_CONTACTS } from '@/data/davangereGeo';

interface EmergencyServiceProfile {
  code: '112' | '100' | '101' | '108';
  title: string;
  subtitle: string;
  agency: string;
  themeGradient: string;
  accentBadge: string;
  whenToUse: string[];
  davangereStations: Array<{
    name: string;
    address: string;
    phone: string;
    coordinate: [number, number];
  }>;
}

const SERVICE_PROFILES: Record<string, EmergencyServiceProfile> = {
  '112': {
    code: '112',
    title: '112 Universal Emergency Portal',
    subtitle: 'Single pan-India ERSS helpline connecting Police, Fire & Medical Ambulance in Karnataka',
    agency: 'Emergency Response Support System (ERSS) · Govt. of Karnataka',
    themeGradient: 'from-rose-600/35 to-amber-600/20 border-rose-500/50',
    accentBadge: 'bg-rose-600 text-white',
    whenToUse: [
      'Any life-threatening emergency when unsure whether Police, Fire, or Ambulance is needed',
      'Road highway accidents on PB Road (NH-48) or Ring Road requiring joint dispatch',
      'Women, child, or senior citizen urgent safety distress anywhere in Davangere district',
    ],
    davangereStations: [
      {
        name: 'Davangere ERSS District Emergency Control',
        address: 'SP Office & District Police Complex, PB Road, Davangere 577002',
        phone: '112',
        coordinate: [75.9125, 14.4590],
      },
      {
        name: 'District Disaster & Flood Control Room (DC Office)',
        address: 'Zilladalitha Bhavan, PB Road Karur, Davangere 577006',
        phone: '08192234640',
        coordinate: [75.8888, 14.4760],
      },
    ],
  },
  '100': {
    code: '100',
    title: '100 Davangere Police Control Room',
    subtitle: '24×7 Karnataka State Police emergency response for crime, road accidents & traffic safety',
    agency: 'Davangere District Police · Karnataka State Police',
    themeGradient: 'from-blue-600/35 to-cyan-600/20 border-blue-500/50',
    accentBadge: 'bg-blue-600 text-white',
    whenToUse: [
      'Immediate crime, theft, public disturbance, or personal safety emergency',
      'Major traffic collisions, hit-and-run incidents, or highway blockages',
      'Women safety & Vanitha Sahayavani rapid dispatch (alternate: 1091 / 181)',
    ],
    davangereStations: [
      {
        name: 'Superintendent of Police (SP) Control Room',
        address: 'PB Road, Near MCC B Block, Davangere 577002',
        phone: '100',
        coordinate: [75.9125, 14.4590],
      },
      {
        name: 'KTJ Nagar / Vidyanagara Police Station Corridor',
        address: 'Vidyanagara – Hadadi Road Junction, Davangere 577004',
        phone: '100',
        coordinate: [75.9158, 14.4365],
      },
      {
        name: 'Davangere Extension (Badavane) Police Station',
        address: 'PJ Extension / AVK Road Area, Davangere 577002',
        phone: '100',
        coordinate: [75.9183, 14.4630],
      },
    ],
  },
  '101': {
    code: '101',
    title: '101 Fire & Emergency Rescue Portal',
    subtitle: '24×7 Karnataka State Fire & Emergency Services for fire hazards, gas leaks & flood rescue',
    agency: 'Karnataka State Fire & Emergency Services · Davangere Fire Station',
    themeGradient: 'from-orange-600/35 to-amber-500/20 border-orange-500/50',
    accentBadge: 'bg-orange-600 text-white',
    whenToUse: [
      'Residential, commercial, Mandipet market, or vehicle fire emergencies',
      'LPG gas cylinder leaks, electrical transformer fires (also notify BESCOM 1912)',
      'Building collapse, trapped victims, or monsoon waterlogging rescue',
    ],
    davangereStations: [
      {
        name: 'Davangere Central Fire Station',
        address: 'Near PB Road / Stadium Road, Davangere 577001',
        phone: '101',
        coordinate: [75.9195, 14.4615],
      },
      {
        name: 'BESCOM 24×7 Live-Wire & Transformer Emergency',
        address: 'BESCOM Davangere Division (Snapped Electrical Wires)',
        phone: '1912',
        coordinate: [75.9154, 14.4638],
      },
    ],
  },
  '108': {
    code: '108',
    title: '108 Arogya Kavacha Medical Emergency',
    subtitle: 'Free 24×7 Govt. of Karnataka emergency ambulance & trauma hospital corridor',
    agency: 'Karnataka Dept. of Health & Family Welfare · 108 Arogya Kavacha',
    themeGradient: 'from-red-600/35 to-rose-600/20 border-red-500/50',
    accentBadge: 'bg-red-600 text-white',
    whenToUse: [
      'Cardiac arrest, stroke, severe trauma, maternity emergency, or unconscious patient',
      'Free government ambulance transport to Chigateri General, Bapuji, or SSIMS Hi-Tech',
      'For non-emergency doctor advice & blood bank info, dial 104 Arogyavani',
    ],
    davangereStations: [
      {
        name: 'Chigateri General (District) Hospital Casualty',
        address: 'Hospital Road, MCC B Block / PJ Extension, Davangere 577004',
        phone: '108',
        coordinate: [75.9167, 14.4570],
      },
      {
        name: 'Bapuji Hospital (JJM Medical College) Emergency',
        address: 'PJ Extension, Davangere 577004',
        phone: '108',
        coordinate: [75.9201, 14.4568],
      },
      {
        name: 'SSIMS & Hi-Tech Hospital Trauma Care',
        address: 'Jnana Shankara, NH-48 Bypass Road, Davangere 577005',
        phone: '108',
        coordinate: [75.9416, 14.4320],
      },
    ],
  },
};

export default function DedicatedEmergencyPortalPage() {
  const params = useParams<{ service?: string }>();
  const serviceKey = typeof params?.service === 'string' ? params.service : '112';
  const profile = SERVICE_PROFILES[serviceKey] ?? SERVICE_PROFILES['112']!;
  const [toast, setToast] = useState<string | null>(null);

  const triggerDialOrCopy = async (number: string, label: string) => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(number);
      }
      setToast(`Copied ${number} (${label}) & triggered dialer!`);
    } catch {
      setToast(`Dial ${number} (${label}) from your phone.`);
    }
    setTimeout(() => setToast(null), 3500);
    window.location.href = `tel:${number.replace(/[^+\d]/g, '')}`;
  };

  const ServiceIcon =
    profile.code === '100'
      ? Shield
      : profile.code === '101'
      ? Flame
      : profile.code === '108'
      ? Siren
      : ShieldAlert;

  return (
    <main className="min-h-screen bg-[#070B14] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B1120]/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-200 hover:bg-white/15"
            >
              <ArrowLeft className="h-4 w-4 text-slate-300" />
              <span>Overview</span>
            </Link>
            <Link
              href="/map"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
            >
              <span>3D City</span>
            </Link>
            <div className="hud-mono text-xs font-extrabold text-cyan-300">DAVANGERE ONE</div>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5">
            {(['112', '100', '101', '108'] as const).map((code) => (
              <Link
                key={code}
                href={`/emergency/${code}`}
                className={`hud-mono rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                  profile.code === code
                    ? 'bg-white text-slate-950'
                    : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/15'
                }`}
              >
                {code}
              </Link>
            ))}
            <Link
              href="/ambulance"
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              Ambulance Fleet ({DEMO_AMBULANCE_FLEET.length}) →
            </Link>
          </nav>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-slate-950/95 px-4 py-3 text-xs font-bold text-emerald-200 shadow-2xl">
          <Check className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {/* Dedicated Hero Portal Banner */}
        <section className={`rounded-3xl border bg-gradient-to-br p-6 shadow-2xl ${profile.themeGradient}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-black/40 px-3 py-1 text-[11px] font-bold text-white">
                <ServiceIcon className="h-4 w-4" />
                <span>{profile.agency}</span>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {profile.title}
              </h1>
              <p className="text-sm text-slate-200">{profile.subtitle}</p>
            </div>

            <div className="flex flex-col items-stretch gap-2 min-w-[210px]">
              <button
                type="button"
                onClick={() => triggerDialOrCopy(profile.code, profile.title)}
                className={`inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-6 text-base font-extrabold shadow-lg ${profile.accentBadge} hover:opacity-95`}
              >
                <PhoneCall className="h-5 w-5" />
                <span>DIAL {profile.code} NOW</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard?.writeText(profile.code);
                  } catch {
                    // ignore
                  }
                  setToast(`Copied emergency number ${profile.code}`);
                  setTimeout(() => setToast(null), 3000);
                }}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-black/35 text-xs font-bold text-white hover:bg-black/50"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy {profile.code} Number</span>
              </button>
            </div>
          </div>

          {profile.code === '108' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/45 bg-slate-950/75 p-4">
              <div>
                <div className="text-xs font-extrabold text-emerald-300">
                  INSPECT INDIVIDUAL DAVANGERE AMBULANCE UNITS ({DEMO_AMBULANCE_FLEET.length} UNITS)
                </div>
                <div className="text-xs text-slate-300">
                  Check Empty vs Engaged demo ambulances, crew equipment, and individual direct unit numbers.
                </div>
              </div>
              <Link
                href="/ambulance"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                <Siren className="h-4 w-4" />
                <span>Open Ambulance Command Portal →</span>
              </Link>
            </div>
          )}
        </section>

        {/* When to Call + Local Davangere Stations */}
        <div className="grid gap-5 md:grid-cols-2">
          <section className="rounded-2xl border border-white/10 bg-slate-900/75 p-5 space-y-3">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-cyan-300">
              When to Call {profile.code}
            </h2>
            <ul className="space-y-2.5 text-xs text-slate-200">
              {profile.whenToUse.map((item) => (
                <li key={item} className="flex items-start gap-2 rounded-xl bg-white/5 p-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-[11px] text-amber-200">
              <strong>Important Honesty Note:</strong> DAVANGERE ONE provides verified public emergency
              numbers and local station directions. Always call {profile.code} directly from your phone —
              this app does not dispatch government emergency vehicles.
            </p>
          </section>

          <section className="rounded-2xl border border-white/10 bg-slate-900/75 p-5 space-y-3">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-cyan-300">
              Davangere Local Stations &amp; Dispatch Points
            </h2>
            <div className="space-y-2.5">
              {profile.davangereStations.map((st) => (
                <div key={st.name} className="rounded-xl border border-white/10 bg-black/30 p-3.5 space-y-2">
                  <div className="font-bold text-white text-sm">{st.name}</div>
                  <div className="flex items-start gap-1.5 text-xs text-slate-300">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>{st.address}</span>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => triggerDialOrCopy(st.phone, st.name)}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-rose-600 text-xs font-bold text-white hover:bg-rose-500"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      <span>Dial {st.phone}</span>
                    </button>
                    <a
                      href={`https://www.google.com/maps?q=${st.coordinate[1]},${st.coordinate[0]}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-bold text-cyan-200 hover:bg-white/15"
                    >
                      <span>Google Maps</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Verified Supporting Karnataka Helplines */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
            Other Verified Davangere &amp; Karnataka Helplines
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {EMERGENCY_CONTACTS.filter((c) => c.phone && c.phone !== profile.code).map((c) => (
              <div key={c.id} className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1.5">
                <div className="font-bold text-white text-xs">{c.name}</div>
                <div className="text-[11px] text-slate-400">{c.note}</div>
                <button
                  type="button"
                  onClick={() => triggerDialOrCopy(c.phone ?? '112', c.name)}
                  className="hud-mono inline-flex h-7 items-center gap-1 rounded-lg bg-white/10 px-2.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-400 hover:text-slate-950"
                >
                  <PhoneCall className="h-3 w-3" /> {c.phone}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
