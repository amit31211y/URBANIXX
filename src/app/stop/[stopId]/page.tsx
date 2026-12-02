import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Bus, Clock, MapPin } from 'lucide-react';
import { BUS_ROUTES, BUS_STOP_PASSPORTS } from '@/data/davangereGeo';

export const dynamic = 'force-dynamic';

export default async function BusStopBoardPage({
  params,
}: {
  params: Promise<{ stopId: string }>;
}) {
  const { stopId } = await params;
  const stop =
    BUS_STOP_PASSPORTS.find((s) => s.id === stopId) ?? BUS_STOP_PASSPORTS[0]!;
  const routes = BUS_ROUTES.filter((r) => r.stopIds.includes(stop.id));
  const displayRoutes = routes.length > 0 ? routes : BUS_ROUTES.slice(0, 4);

  return (
    <div className="urbanix-app min-h-screen bg-[#f7f9fa] px-4 py-6 text-[#1f3038]">
      <div className="mx-auto max-w-lg space-y-4">
        <Link
          href="/"
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-white px-3.5 text-sm font-semibold text-[#1f3038] ring-1 ring-slate-200 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to URBANIX
        </Link>

        <section className="rounded-2xl bg-[#0d7480] p-5 text-white">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase">
              <MapPin className="h-3.5 w-3.5" />
              QR Bus-Stop Arrival Board
            </span>
            <span className="rounded-full bg-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-slate-950">
              DEMO SIM
            </span>
          </div>
          <h1 className="mt-3 text-2xl font-bold">{stop.name}</h1>
          <p className="mt-0.5 text-sm text-blue-100">{stop.corridor} • Davangere</p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Upcoming City Buses Serving This Stop
          </h2>
          {displayRoutes.map((r, idx) => (
            <div
              key={r.id}
              className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
                  <Bus className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="hud-mono rounded-md bg-[#2563EB] px-2 py-0.5 text-xs font-bold text-white">
                      {r.routeNumber}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{r.name}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    Est. Stage Fare: ₹10 – ₹25 • {r.stopIds.length} stops
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="hud-mono inline-flex items-center gap-1 text-base font-bold text-emerald-700">
                  <Clock className="h-4 w-4" />
                  {3 + idx * 4} min
                </div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Simulated</div>
              </div>
            </div>
          ))}
        </section>

        <p className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs text-slate-600">
          <strong>Honest Disclosure:</strong> Timings shown are simulated until Davangere bus operators connect an authorized AIS-140 / GTFS-Realtime feed.
        </p>
      </div>
    </div>
  );
}
