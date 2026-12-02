'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioWaveform,
  Compass,
  Globe,
  Layers,
  Mic,
  MicOff,
  Send,
  X,
} from 'lucide-react';
import { formatWgs84Readout } from '@/domain/geoProjection';
import { parseSwaramCommand, type SwaramCommandIntent } from '@/domain/swaramCommandParser';
import type { Locale } from '@/domain/types';

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SwaramVoiceNavigatorProps {
  locale: Locale;
  activeLabel: string;
  onExecuteIntent: (intent: SwaramCommandIntent) => string;
}

const QUICK_SWARAM_PROMPTS = [
  'District Stadium',
  'CG Hospital',
  'Bapuji Hospital',
  'Railway Station',
  'Glass House',
  'Street View Railway Station',
  'Top-Down 90°',
  'GIS Audit',
];

/**
 * SWARAM Voice & Command Navigator for DAVANGERE ONE.
 * Uses the browser's native Web Speech API (with instant typed-command fallback)
 * and resolves every navigation/Street View intent strictly against verified OSM coordinates.
 */
export function SwaramVoiceNavigator({
  locale,
  activeLabel,
  onExecuteIntent,
}: SwaramVoiceNavigatorProps) {
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [commandDraft, setCommandDraft] = useState('');
  const [statusMessage, setStatusMessage] = useState<string>(
    'Ready — say or type any Davangere landmark, "Top-Down", "GIS Audit", or "Street View".'
  );
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    setSpeechSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop errors on unmount
      }
    };
  }, []);

  const runCommand = useCallback(
    (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) return;
      const intent = parseSwaramCommand(trimmed);
      if (intent.type === 'inspect_landmark') {
        const msg = onExecuteIntent(intent);
        setStatusMessage(
          msg ||
            `SWARAM → ${intent.landmark.name} (${formatWgs84Readout(
              intent.landmark.coordinate,
              5
            )})`
        );
      } else if (intent.type === 'unrecognized') {
        setStatusMessage(
          `No verified Davangere landmark matched "${trimmed}". Try "District Stadium", "CG Hospital", "Glass House", "Top-Down", or "GIS Audit".`
        );
      } else {
        const msg = onExecuteIntent(intent);
        setStatusMessage(msg);
      }
      setCommandDraft('');
    },
    [onExecuteIntent]
  );

  const toggleListening = useCallback(() => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    if (typeof window === 'undefined') return;
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setStatusMessage(
        'Browser microphone speech recognition unavailable here — use the command box or quick chips below.'
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = locale === 'kn' ? 'kn-IN' : locale === 'hi' ? 'hi-IN' : 'en-IN';
      rec.continuous = false;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript ?? '';
        if (transcript) {
          setCommandDraft(transcript);
          runCommand(transcript);
        }
      };
      rec.onerror = (event) => {
        setListening(false);
        setStatusMessage(
          `Voice capture paused (${event.error}). Type any landmark or tap a chip below.`
        );
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      setStatusMessage(`Listening (${rec.lang}) — speak a Davangere landmark or view command...`);
      rec.start();
    } catch {
      setListening(false);
      setStatusMessage('Microphone unavailable — type a command below.');
    }
  }, [listening, locale, runCommand]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="SWARAM Voice & Verified Coordinate Command Navigator"
        className={`inline-flex h-7 items-center gap-1 rounded-[9px] px-2 text-[11px] font-semibold transition-colors ${
          open || listening
            ? 'bg-emerald-500 text-[#06120D]'
            : 'border border-emerald-400/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
        }`}
      >
        {listening ? (
          <AudioWaveform className="h-3.5 w-3.5 animate-pulse" />
        ) : (
          <Mic className="h-3.5 w-3.5" />
        )}
        <span>SWARAM</span>
      </button>

      {open && (
        <div className="studio-panel fixed right-3 top-14 z-40 w-[340px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-emerald-400/35 p-3 text-xs text-slate-100 shadow-2xl">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                <AudioWaveform className="h-4 w-4" />
              </span>
              <div>
                <div className="hud-mono text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                  SWARAM VOICE &amp; COMMAND
                </div>
                <div className="text-[10px] text-zinc-400">
                  Active Target: <span className="text-zinc-200">{activeLabel}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                if (listening) toggleListening();
              }}
              aria-label="Close SWARAM navigator"
              className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runCommand(commandDraft);
            }}
            className="mt-2.5 flex items-center gap-1.5"
          >
            <button
              type="button"
              onClick={toggleListening}
              title={
                speechSupported
                  ? 'Start or stop microphone listening'
                  : 'Web Speech API not supported in this browser; type below'
              }
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors ${
                listening
                  ? 'bg-rose-500 text-white animate-pulse'
                  : speechSupported
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'bg-white/10 text-zinc-400'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={commandDraft}
              onChange={(e) => setCommandDraft(e.target.value)}
              placeholder='Try "District Stadium" or "Street View Glass House"'
              className="h-8 flex-1 rounded-xl border border-white/15 bg-black/50 px-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-emerald-400/50 focus-visible:outline-2 focus-visible:outline-[#0d7480]"
            />
            <button
              type="submit"
              aria-label="Execute SWARAM command"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-400 text-slate-950 hover:bg-cyan-300"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>

          <div className="mt-2 rounded-xl border border-white/[0.08] bg-black/40 px-2.5 py-2 text-[11px] leading-snug text-emerald-200">
            {statusMessage}
          </div>

          <div className="mt-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wider text-zinc-400">
              <span>Verified Quick Commands</span>
              <span className="hud-mono text-cyan-300">Zero Random GPS</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {QUICK_SWARAM_PROMPTS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => runCommand(cmd)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-[10px] font-semibold text-zinc-200 hover:border-emerald-400/40 hover:bg-emerald-500/15 hover:text-emerald-200"
                >
                  {cmd.startsWith('Street View') ? (
                    <Globe className="h-2.5 w-2.5 text-emerald-300" />
                  ) : cmd.includes('GIS') ? (
                    <Layers className="h-2.5 w-2.5 text-cyan-300" />
                  ) : (
                    <Compass className="h-2.5 w-2.5 text-cyan-300" />
                  )}
                  <span>{cmd}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
