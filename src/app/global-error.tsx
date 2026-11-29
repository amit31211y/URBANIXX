'use client';

import React from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex h-screen w-screen items-center justify-center bg-[#090D16] p-6 text-slate-100 font-sans">
        <div className="w-full max-w-lg rounded-2xl border border-rose-500/50 bg-slate-900 p-6 shadow-2xl space-y-4">
          <h2 className="text-base font-extrabold text-rose-300">
            DAVANGERE ONE — Diagnostic Error Capture
          </h2>
          <p className="text-xs text-slate-300">
            Exact client error caught before fallback:
          </p>
          <pre className="max-h-60 overflow-auto rounded-xl border border-white/10 bg-black/60 p-3 font-mono text-[11px] text-amber-200 whitespace-pre-wrap break-words">
            {error?.name}: {error?.message}
            {error?.stack ? `\n\n${error.stack}` : ''}
          </pre>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-9 flex-1 rounded-xl bg-cyan-400 px-4 text-xs font-extrabold text-slate-950"
            >
              Hard Reload
            </button>
            <button
              type="button"
              onClick={() => reset()}
              className="h-9 rounded-xl border border-white/20 px-4 text-xs font-bold text-white"
            >
              Retry
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
