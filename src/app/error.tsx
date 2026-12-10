'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('URBANIX route error boundary caught:', error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#090f14] p-6 text-[#eef3f5]">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-amber-500/35 bg-[#101a23] p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-extrabold">URBANIX Recovered From a View Glitch</h1>
        <p className="text-xs leading-relaxed text-slate-300">
          A temporary rendering error interrupted this screen. Your submitted reports and municipal
          records remain safely stored.
        </p>
        {error?.digest && (
          <div className="hud-mono rounded-lg bg-black/35 px-3 py-1.5 text-[10px] text-slate-400">
            Ref: {error.digest}
          </div>
        )}
        <div className="flex items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0d7480] px-4 text-xs font-extrabold text-white hover:opacity-90"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reload View
          </button>
          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-bold text-slate-200 hover:bg-white/10"
          >
            <Home className="h-3.5 w-3.5" />
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
