'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('DAVANGERE ONE Runtime Error:', error);
  }, [error]);

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-[#090D16] p-6 text-slate-100">
      <div className="w-full max-w-lg rounded-2xl border border-rose-500/40 bg-slate-900/95 p-6 shadow-2xl space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-white">DAVANGERE ONE — Recovery Mode</h2>
            <p className="text-xs text-slate-400">
              A client error occurred (often caused by a stale browser cache after rebuilding).
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/50 p-3 font-mono text-xs text-rose-300 break-words">
          {error?.message || 'Unknown client-side error'}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-400 px-4 text-xs font-extrabold text-slate-950 hover:bg-cyan-300"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Hard Reload App
          </button>
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-bold text-slate-200 hover:bg-white/10"
          >
            Retry Render
          </button>
        </div>
      </div>
    </div>
  );
}
