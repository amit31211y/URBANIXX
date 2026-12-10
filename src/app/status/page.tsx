import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Database,
  FileCheck2,
  FlaskConical,
  Image as ImageIcon,
  ShieldAlert,
} from 'lucide-react';
import { sbHealthCheck } from '@/lib/supabaseDb';
import { UrbanixLogo } from '@/components/UrbanixLogo';

export const dynamic = 'force-dynamic';

const PHOTO_CREDITS = [
  {
    file: 'dscl-mandipet-2024.jpg · dscl-mg-road-2024.jpg · dscl-chowkipete-2024.jpg · dscl-ksrtc-pb-road.jpg · dscl-iccc-command.jpg',
    source: 'Davanagere Smart City Limited (DSCL) Public Portal',
    licence: 'Public Municipal Project Documentation (Attribution Credit)',
    usage: 'Davangere smart-road & civic infrastructure reference baselines',
  },
  {
    file: 'wm-kundavada-lake.jpg · wm-nh48-karnataka.jpg · wm-karnataka-road-damage-1.jpg · feed-*.jpg · footpath-after-clean.jpg',
    source: 'Wikimedia Commons Contributors',
    licence: 'Creative Commons CC BY-SA 4.0',
    usage: 'Road distress & Karnataka street reference imagery (never represented as live user submissions)',
  },
  {
    file: 'Live WebRTC / DSLR Uploads (Supabase Storage)',
    source: 'Citizen / Field Officer On-Site Capture',
    licence: 'Submitted under DPDP Consent Notice (90-day raw media retention)',
    usage: 'Live defect reporting & post-repair verification proofs',
  },
];

const PILOT_BUDGET = [
  { item: 'Cloud Hosting (Vercel Pro / Municipal VPS)', phase: '3-Ward Pilot (6 Months)', estInr: '₹12,000 – ₹18,000' },
  { item: 'Database & Object Storage (Supabase Postgres + PostGIS + Storage)', phase: '3-Ward Pilot (6 Months)', estInr: '₹14,000 – ₹22,000' },
  { item: 'Field Data Collection & YOLO Fine-Tuning (500+ Davangere Photos + GPU)', phase: 'Month 1–2', estInr: '₹15,000 – ₹25,000' },
  { item: 'Ward Engineer Onboarding, QR Signage & Citizen Feedback Outreach (3 Wards)', phase: 'Month 2–6', estInr: '₹20,000 – ₹35,000' },
  { item: 'Estimated Total 6-Month 3-Ward Davangere Pilot', phase: 'End-to-End Pilot', estInr: '₹61,000 – ₹1,00,000' },
];

export default async function StatusAndPilotPage() {
  const dbHealth = await sbHealthCheck();

  return (
    <div className="min-h-screen bg-[#090f14] text-[#eef3f5]">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#090f14]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 text-xs font-bold hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to CityPulse
            </Link>
            <div className="flex items-center gap-2">
              <UrbanixLogo size={26} />
              <span className="text-sm font-extrabold">URBANIX · Honest Status &amp; Pilot Plan</span>
            </div>
          </div>
          <Link
            href="/admin"
            className="rounded-lg border border-teal-500/40 bg-teal-500/15 px-3 py-1.5 text-xs font-bold text-teal-300 hover:bg-teal-500/25"
          >
            Admin Console
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        {/* Live Persistence Status */}
        <section className="rounded-2xl border border-white/12 bg-[#111b23] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold">
                Transparency Disclosure: Built vs. Demo Data vs. Planned
              </h1>
              <p className="mt-1 text-xs text-slate-400">
                This page states plainly what works in production code today, what uses simulated
                demo data, what limitations exist, and what a 3-ward Davangere pilot costs.
              </p>
            </div>
            <div
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
                dbHealth.mode === 'supabase_postgres_postgis' && dbHealth.connected
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
              }`}
            >
              <Database className="h-4 w-4" />
              <span>
                Persistence:{' '}
                {dbHealth.mode === 'supabase_postgres_postgis' && dbHealth.connected
                  ? `Supabase Postgres + PostGIS (${dbHealth.latencyMs}ms)`
                  : 'Local Dev Fallback (Add SUPABASE_URL & KEY for multi-device Postgres)'}
              </span>
            </div>
          </div>
        </section>

        {/* 3-Column Built / Demo / Planned */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-2.5 rounded-2xl border border-emerald-500/30 bg-[#111b23] p-4">
            <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              Built &amp; Working Now
            </h2>
            <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
              <li>• CityPulse road defect intake with DPDP privacy consent, face/plate blur toggle &amp; 90-day media retention notice.</li>
              <li>• Supabase Postgres + PostGIS (`ST_DWithin`) &amp; Storage adapter ready via env vars (`supabase/schema.sql`).</li>
              <li>• Environment-only admin auth (`HttpOnly` HMAC-SHA256 cookies, JTI revocation on logout, server-gated `/admin`).</li>
              <li>• 6-Gate On-Site &amp; External DSLR EXIF verification + server-signed resolution token (`HTTP 422` without token).</li>
              <li>• Closed-loop Citizen Post-Repair Confirmation (`Yes — Fixed` / `No — Not Fixed` auto-reopen).</li>
              <li>• 120m Duplicate Detection with Officer Merge/Keep decision + transparent weighted Priority Score formula.</li>
              <li>• Live God&apos;s-Eye Spatial Intel (`/api/live-intel`): keyless Open-Meteo Weather &amp; CAMS AQI, `adsb.lol` overhead flights, USGS Seismic &amp; CelesTrak ISS orbit (45s server cache).</li>
              <li>• Live HD Continuous HLS CCTV (`Statens Vegvesen` + `TfL` fallback + 1080p 60fps WebRTC) with browser TensorFlow.js COCO-SSD WebGL multi-object tracking &amp; anti-tamper 3-frame server guard.</li>
              <li>• 2D-first lightweight mobile map default with optional 3D City Twin (`STD / OPS / NVG / FLIR`).</li>
            </ul>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-amber-500/30 bg-[#111b23] p-4">
            <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-400">
              <FlaskConical className="h-4 w-4" />
              Demo / Simulated Data
            </h2>
            <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
              <li>• <strong>108 Emergency &amp; Smart Bus:</strong> Explicitly marked <em>Demo only — call 108 directly in an emergency</em>; vehicle positions are simulated.</li>
              <li>• <strong>Waste Radar:</strong> Simulated auto-tipper routes &amp; schedules for demonstration.</li>
              <li>• <strong>Contractor Records:</strong> Anonymised (`Contractor A`–`I`); public named-firm leaderboard removed.</li>
              <li>• <strong>Warranty / DLP:</strong> Demo work-order dates shown; actual warranty applies strictly <em>as per each individual signed work order</em>.</li>
              <li>• <strong>GPS &amp; EXIF Honesty:</strong> Client GPS and JPEG EXIF can be spoofed by determined actors; mitigated by citizen confirmation &amp; auto-reopen.</li>
            </ul>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-sky-500/30 bg-[#111b23] p-4">
            <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-sky-400">
              <Clock className="h-4 w-4" />
              Planned Next (Field Pilot)
            </h2>
            <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
              <li>• Collect 20–50+ real Davangere pothole photos across 3 pilot wards and interview ward engineers.</li>
              <li>• Fine-tune a YOLO-family road-damage detector on public RDD2022 + Davangere field photos; publish measured precision, recall &amp; failure cases on a held-out test set.</li>
              <li>• Connect real DCC / KPPP work-order APIs once municipal MoU is signed.</li>
              <li>• Full DPDP Act (May 2027 core duties) audit: automated 90-day media purge cron &amp; data-deletion request workflow.</li>
            </ul>
          </div>
        </section>

        {/* 3-Ward Davangere Pilot Roadmap & Cost Estimate */}
        <section className="space-y-3 rounded-2xl border border-white/12 bg-[#111b23] p-5">
          <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-teal-400">
            <FileCheck2 className="h-4 w-4" />
            3-Ward Davangere Pilot Roadmap &amp; Cost Estimate (6 Months)
          </h2>
          <p className="text-xs text-slate-400">
            Recommended pilot scope: Ward 14 (MCC A Block), Ward 11 (PB Road / KSRTC), and Ward 22
            (Shamanur / BIET) — testing CityPulse road reporting, officer verification, and citizen
            post-repair confirmation before city-wide rollout.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[11px] uppercase text-slate-400">
                  <th className="py-2 pr-3">Pilot Line Item</th>
                  <th className="py-2 pr-3">Timeline</th>
                  <th className="py-2 text-right">Estimated Cost (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {PILOT_BUDGET.map((row) => (
                  <tr key={row.item} className="last:font-extrabold last:text-emerald-300">
                    <td className="py-2.5 pr-3">{row.item}</td>
                    <td className="py-2.5 pr-3 text-slate-400">{row.phase}</td>
                    <td className="hud-mono py-2.5 text-right">{row.estInr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Photo Licences & Attribution Credits */}
        <section className="space-y-3 rounded-2xl border border-white/12 bg-[#111b23] p-5">
          <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-amber-400">
            <ImageIcon className="h-4 w-4" />
            Photo Licences &amp; Source Attribution Credits
          </h2>
          <div className="space-y-2">
            {PHOTO_CREDITS.map((c) => (
              <div
                key={c.source}
                className="rounded-xl border border-white/10 bg-[#0b1319] p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-white">{c.source}</span>
                  <span className="rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-bold text-teal-300">
                    {c.licence}
                  </span>
                </div>
                <div className="hud-mono mt-1 text-[10.5px] text-slate-400">{c.file}</div>
                <div className="mt-1 text-[11px] text-slate-300">{c.usage}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Safety Notice */}
        <section className="flex items-center gap-2.5 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
          <ShieldAlert className="h-5 w-5 shrink-0 text-rose-400" />
          <span>
            <strong>Emergency Notice:</strong> The 108 Ambulance &amp; Smart Bus modules inside
            URBANIX are demonstration prototypes only. In any real medical emergency, call{' '}
            <strong>108</strong> directly.
          </span>
        </section>
      </main>
    </div>
  );
}
