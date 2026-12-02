'use client';

import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, MapPin, Search, X } from 'lucide-react';

export interface StopOptionItem {
  id: string;
  label: string;
  sublabel?: string;
}

interface SearchableStopSelectProps {
  ariaLabel: string;
  prefix: string;
  value: string;
  options: StopOptionItem[];
  onChange: (id: string) => void;
  borderClassName?: string;
  placeholder?: string;
}

/**
 * Clean, lightweight searchable station picker for Boarding & Destination stops.
 * Works identically for both Plan Trip (all 26 stops) and Conveyance (bus stops).
 */
export function SearchableStopSelect({
  ariaLabel,
  prefix,
  value,
  options,
  onChange,
  borderClassName = 'border-emerald-400/40',
  placeholder = 'Type stop name to search...',
}: SearchableStopSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedOption = options.find((o) => o.id === value) ?? options[0] ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q))
    );
  }, [options, query]);

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
        }}
        className={`flex h-9 w-full items-center justify-between gap-1.5 rounded-lg border ${borderClassName} bg-slate-950 px-2.5 text-left text-xs font-medium text-white hover:bg-slate-900`}
      >
        <span className="truncate">
          <span className="font-bold text-slate-400">{prefix}:</span>{' '}
          <span>{selectedOption?.label ?? 'Select stop'}</span>
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-10 z-50 overflow-hidden rounded-xl border border-cyan-400/45 bg-[#090F1E] shadow-2xl">
          <div className="relative border-b border-white/10 p-1.5">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-3.5 w-3.5 text-cyan-400" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="h-8 w-full rounded-lg border border-white/15 bg-slate-950 pl-8 pr-7 text-[11px] text-white placeholder:text-slate-400 focus:border-cyan-400 focus-visible:outline-2 focus-visible:outline-[#0d7480]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-3 top-3.5 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-48 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="px-2.5 py-2 text-[11px] text-amber-300">
                No station matches &ldquo;{query}&rdquo;
              </div>
            ) : (
              filtered.map((opt) => {
                const active = opt.id === value;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChange(opt.id);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] transition-colors ${
                      active
                        ? 'bg-cyan-400/25 font-bold text-cyan-200'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <MapPin className="h-3 w-3 shrink-0 text-cyan-400" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{opt.label}</div>
                      {opt.sublabel && (
                        <div className="truncate text-[9px] text-slate-400">{opt.sublabel}</div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
