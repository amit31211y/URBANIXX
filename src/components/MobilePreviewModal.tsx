'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';

interface MobilePreviewModalProps {
  onClose: () => void;
}

const DEMO_STOPS: Array<[string, string]> = [
  ['City Bus Stand', '09:00'],
  ['Jayadeva Circle', '09:07'],
  ['MCC A Block', '09:14'],
  ['District Hospital', '09:19'],
  ['BIET Gate', '09:24'],
  ['Kundavada Lake', '09:30'],
];

export function MobilePreviewModal({ onClose }: MobilePreviewModalProps) {
  const [platform, setPlatform] = useState<'android' | 'ios'>('android');
  const [screen, setScreen] = useState<'home' | 'bus' | 'road'>('home');
  const [busIdx, setBusIdx] = useState(2);
  const [roadStep, setRoadStep] = useState(0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <div className="relative grid w-full max-w-4xl grid-cols-1 gap-6 rounded-3xl border border-white/15 bg-[#0F131A] p-6 text-slate-100 shadow-2xl md:grid-cols-12">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close mobile preview"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left Explainer */}
        <div className="space-y-4 md:col-span-6">
          <div>
            <span className="rounded-full bg-blue-500/20 px-3 py-1 text-xs font-bold text-blue-300">
              PWA MOBILE-FIRST PROTOTYPE
            </span>
            <h2 className="mt-2 text-2xl font-bold text-white">Android &amp; iOS Citizen App</h2>
            <p className="mt-1 text-sm text-slate-300">
              One app shell, strictly separate full-screen mini-apps. Switch between Android and iOS chrome to see how citizens use it with zero clutter.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(['android', 'ios'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlatform(p)}
                className={`h-10 rounded-full px-4 text-sm font-bold transition ${
                  platform === p
                    ? 'bg-blue-600 text-white'
                    : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {p === 'android' ? 'Android View' : 'iOS View'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'bus', label: 'Smart Bus' },
                { id: 'road', label: 'CityPulse Roads' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setScreen(s.id);
                  setRoadStep(0);
                }}
                className={`h-9 rounded-full px-3.5 text-xs font-bold transition ${
                  screen === s.id
                    ? 'bg-white text-slate-950'
                    : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <ul className="space-y-2 text-xs text-slate-300">
            <li>• Separate color, header, screens &amp; back button per mini-app.</li>
            <li>• No bus buttons in Roads, no pothole controls in Smart Bus.</li>
            <li>• Only 1 surgical link: verified Road Alert strip on the affected stop.</li>
            <li>• Every sample route/ETA is clearly labelled <strong>SAMPLE DATA</strong>.</li>
          </ul>
        </div>

        {/* Right Phone Frame */}
        <div className="flex items-center justify-center md:col-span-6">
          <div
            className={`relative h-[580px] w-[300px] bg-black p-2.5 shadow-2xl ring-1 ring-white/15 ${
              platform === 'ios' ? 'rounded-[46px]' : 'rounded-[28px]'
            }`}
          >
            {platform === 'ios' && (
              <div className="absolute left-1/2 top-4 z-10 h-5 w-20 -translate-x-1/2 rounded-full bg-black" />
            )}

            <div
              className={`flex h-full flex-col overflow-hidden bg-white text-slate-900 ${
                platform === 'ios' ? 'rounded-[38px]' : 'rounded-[20px]'
              }`}
            >
              {/* Status Bar */}
              <div
                className={`flex justify-between text-[11px] font-bold ${
                  platform === 'ios' ? 'px-6 pb-2 pt-3' : 'px-4 py-1.5'
                }`}
              >
                <span>9:41</span>
                <span>5G ▮▮▮</span>
              </div>

              {/* Screen Header */}
              {screen === 'home' ? (
                <div className="border-b border-slate-200 bg-slate-900 px-4 py-2.5 text-center text-sm font-bold text-white">
                  Davangere One
                </div>
              ) : (
                <div
                  className={`flex items-center gap-2 px-3 py-2.5 text-sm font-bold ${
                    platform === 'ios'
                      ? 'justify-center border-b border-slate-200 text-slate-900'
                      : screen === 'bus'
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#EA580C] text-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setScreen('home')}
                    className={`text-xs font-bold ${platform === 'ios' ? 'absolute left-4 text-blue-600' : ''}`}
                  >
                    {platform === 'ios' ? '‹ Home' : '←'}
                  </button>
                  <span>{screen === 'bus' ? 'Smart Bus' : 'CityPulse Roads'}</span>
                </div>
              )}

              {/* Screen Body */}
              <div className="flex-1 overflow-y-auto p-3 text-xs">
                {screen === 'home' && (
                  <div className="space-y-2.5">
                    <p className="text-[11px] text-slate-500">
                      Choose a service. Each opens full-screen as its own mini-app.
                    </p>
                    <button
                      type="button"
                      onClick={() => setScreen('road')}
                      className="w-full rounded-2xl bg-[#EA580C] p-3.5 text-left text-white shadow-sm"
                    >
                      <div className="text-sm font-bold">🛣️ CityPulse Roads</div>
                      <div className="mt-0.5 text-[11px] opacity-90">
                        Flagship 5-Gate AI pothole check, officer review &amp; RoadMemory.
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('bus')}
                      className="w-full rounded-2xl bg-[#2563EB] p-3.5 text-left text-white shadow-sm"
                    >
                      <div className="text-sm font-bold">🚌 Smart Bus</div>
                      <div className="mt-0.5 text-[11px] opacity-90">
                        Where-Is-My-Train stop timeline, fares &amp; Home Alert.
                      </div>
                    </button>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
                      Services share only identity, Davangere map &amp; notifications — never mixed screens.
                    </div>
                  </div>
                )}

                {screen === 'bus' && (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-slate-200 p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">Route DVG-101</span>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9.5px] font-bold text-amber-900">
                          SAMPLE DATA
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">City Bus Stand → Kundavada Lake</div>
                      <div className="mt-1 font-bold text-emerald-700">● On time (simulated)</div>
                    </div>

                    <div className="pl-2">
                      {DEMO_STOPS.map((st, idx) => (
                        <div
                          key={st[0]}
                          className={`relative border-l-2 pb-3 pl-4 last:border-l-transparent ${
                            idx <= busIdx ? 'border-blue-600' : 'border-slate-200'
                          }`}
                        >
                          <span
                            className={`absolute -left-[6px] top-0.5 h-2.5 w-2.5 rounded-full ${
                              idx <= busIdx ? 'bg-blue-600' : 'bg-slate-300'
                            }`}
                          />
                          <div className={`font-bold ${idx === busIdx ? 'text-blue-700' : ''}`}>
                            {st[0]} {idx === busIdx ? '🚌' : ''}
                          </div>
                          <div className="text-[10.5px] text-slate-500">
                            {idx < busIdx ? st[1] : idx === busIdx ? 'Now' : `in ~${(idx - busIdx) * 5} min`}
                          </div>
                          {idx === 2 && busIdx <= 2 && (
                            <div className="mt-1 rounded-md bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-900">
                              ⚠ Road alert from CityPulse: pothole repair nearby (sample)
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setBusIdx((i) => (i < DEMO_STOPS.length - 1 ? i + 1 : 0))}
                      className="h-10 w-full rounded-full bg-[#2563EB] font-bold text-white"
                    >
                      {busIdx < DEMO_STOPS.length - 1 ? 'Move bus to next stop' : 'Restart route'}
                    </button>
                  </div>
                )}

                {screen === 'road' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1">
                      {['1. Photo', '2. 5-Gate AI', '3. Priority', '4. Track'].map((label, idx) => (
                        <span
                          key={label}
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            roadStep === idx
                              ? 'bg-[#EA580C] text-white'
                              : 'border border-slate-200 text-slate-500'
                          }`}
                        >
                          {label}
                        </span>
                      ))}
                    </div>

                    {roadStep === 0 && (
                      <div className="space-y-2">
                        <div className="flex h-24 items-center justify-center rounded-xl bg-slate-700 text-xs font-bold text-white">
                          Live Camera Road Capture (Sample)
                        </div>
                        <button
                          type="button"
                          onClick={() => setRoadStep(1)}
                          className="h-10 w-full rounded-full bg-[#EA580C] font-bold text-white"
                        >
                          Run 5-Gate Anti-Spoof AI
                        </button>
                      </div>
                    )}
                    {roadStep === 1 && (
                      <div className="space-y-2 rounded-xl border border-slate-200 p-2.5">
                        <div className="font-bold text-emerald-700">✓ Gate 1: Davangere GPS + Blur OK</div>
                        <div className="font-bold text-emerald-700">✓ Gate 2: Outdoor Road Verified</div>
                        <div className="font-bold text-emerald-700">✓ Gate 3: D40 Pothole (Advisory)</div>
                        <div className="font-bold text-emerald-700">✓ Gate 4: DCC Roads (48h SLA)</div>
                        <button
                          type="button"
                          onClick={() => setRoadStep(2)}
                          className="mt-2 h-9 w-full rounded-full bg-[#EA580C] font-bold text-white"
                        >
                          See Priority Breakdown
                        </button>
                      </div>
                    )}
                    {roadStep === 2 && (
                      <div className="space-y-2 rounded-xl border border-slate-200 p-2.5">
                        <div className="font-bold text-amber-800">Recommended Priority: High</div>
                        {(['Severity 90%', 'Bus Corridor 75%', 'Near Hospital 60%'] as const).map((f) => (
                          <div key={f} className="text-[11px] font-semibold text-slate-700">
                            • {f}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => setRoadStep(3)}
                          className="mt-2 h-9 w-full rounded-full bg-[#EA580C] font-bold text-white"
                        >
                          Track + RoadMemory
                        </button>
                      </div>
                    )}
                    {roadStep === 3 && (
                      <div className="space-y-2 rounded-xl border border-slate-200 p-2.5">
                        <div className="font-bold text-emerald-700">✓ Officer Verified (/admin)</div>
                        <div className="font-bold text-blue-700">● After-photo uploaded — You confirm</div>
                        <div className="rounded-lg bg-orange-50 p-2 text-[11px] text-orange-950">
                          <strong>RoadMemory:</strong> 2 prior repairs on this segment — flagged for quality audit.
                        </div>
                        <button
                          type="button"
                          onClick={() => setRoadStep(0)}
                          className="h-9 w-full rounded-full bg-slate-200 font-bold text-slate-800"
                        >
                          Restart Flow
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom OS Navigation Bar */}
              <div className="flex h-6 items-center justify-center bg-slate-100 text-[11px] text-slate-500">
                {platform === 'ios' ? (
                  <span className="h-1 w-24 rounded-full bg-slate-900" />
                ) : (
                  <div className="flex w-full justify-around">
                    <span>◁</span>
                    <span>○</span>
                    <span>□</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
