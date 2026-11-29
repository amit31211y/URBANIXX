'use client';

import React from 'react';
import {
  Building2,
  ExternalLink,
  MapPin,
  PhoneCall,
  ShieldAlert,
} from 'lucide-react';
import { EMERGENCY_CONTACTS } from '@/data/davangereGeo';
import type { LngLat } from '@/domain/types';
import { useLocale } from '@/i18n/LocaleContext';
import { DataStatusBadge } from './ui/StatusBadge';

interface EmergencyViewProps {
  onLocateOnMap: (coord: LngLat) => void;
}

export function EmergencyView({ onLocateOnMap }: EmergencyViewProps) {
  const { locale, t } = useLocale();

  const displayName = (c: (typeof EMERGENCY_CONTACTS)[number]) => {
    if (locale === 'kn') return c.knName;
    if (locale === 'hi') return c.hiName;
    return c.name;
  };

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
      <div className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight text-[#172B3A]">
          {t.emergency.title}
        </h1>
        <p className="mt-1 text-sm text-[#4A5B68]">{t.emergency.subtitle}</p>
      </div>

      {/* Hard Honesty Banner */}
      <div className="mb-6 flex items-start gap-3 rounded-2xl border-2 border-[#B42318] bg-[#FDECEA] p-4 text-sm text-[#172B3A]">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#B42318]" aria-hidden="true" />
        <p className="font-semibold leading-relaxed">{t.emergency.honestyBanner}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {EMERGENCY_CONTACTS.map((contact) => (
          <article
            key={contact.id}
            className="flex flex-col justify-between rounded-2xl border border-[#D5DBD6] bg-white p-5 shadow-sm"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#4A5B68]">
                  {contact.type === 'hospital' ? (
                    <Building2 className="h-4 w-4 text-[#B42318]" />
                  ) : (
                    <PhoneCall className="h-4 w-4 text-[#14705F]" />
                  )}
                  {contact.type.replace('_', ' ')}
                </span>
                <DataStatusBadge status={contact.statusLabel} compact />
              </div>

              <h2 className="mt-3 text-lg font-bold text-[#172B3A]">{displayName(contact)}</h2>
              <p className="mt-1 text-xs text-[#4A5B68]">{contact.address}</p>
              <p className="mt-2.5 text-xs leading-relaxed text-[#172B3A]">{contact.note}</p>
            </div>

            <div className="mt-4 space-y-2.5 border-t border-[#D5DBD6] pt-3.5">
              <div className="text-[11px] text-[#4A5B68]">
                <div>
                  <strong>{t.emergency.sourceLabel}:</strong> {contact.sourceName}
                </div>
                <div>
                  <strong>{t.emergency.lastVerified}:</strong> {contact.lastVerifiedDate}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {contact.phone ? (
                  <a
                    href={`tel:${contact.phone}`}
                    className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#B42318] px-4 py-2 text-sm font-bold text-white hover:bg-[#911C13]"
                  >
                    <PhoneCall className="h-4 w-4" />
                    <span>
                      {t.emergency.callNow} {contact.phone}
                    </span>
                  </a>
                ) : (
                  <a
                    href="tel:108"
                    className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#172B3A] px-3 py-2 text-xs font-semibold text-white hover:opacity-90"
                  >
                    <PhoneCall className="h-4 w-4" />
                    <span>{t.emergency.verifyDesk}</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => onLocateOnMap(contact.coordinate)}
                  className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-[#D5DBD6] bg-[#F4F5F1] px-3.5 py-2 text-xs font-semibold text-[#172B3A] hover:bg-[#E3F1EE]"
                >
                  <MapPin className="h-4 w-4 text-[#14705F]" />
                  <span>3D Map</span>
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Official Civic Services (DVG Smart Help) */}
      <div className="mt-8 rounded-2xl border border-[#D5DBD6] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-lg font-bold text-[#172B3A]">{t.emergency.civicServicesTitle}</h2>
            <p className="mt-1 text-sm text-[#4A5B68]">{t.emergency.civicServicesNote}</p>
          </div>
          <a
            href="https://dvg.karnatakasmartcity.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#14705F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F594B]"
          >
            <span>{t.emergency.openDvgSmartHelp}</span>
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
