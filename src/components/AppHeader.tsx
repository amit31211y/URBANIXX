'use client';

import React from 'react';
import {
  Activity,
  Bus,
  Compass,
  Footprints,
  Globe,
  PhoneCall,
  Presentation,
  Users,
} from 'lucide-react';
import type { Locale } from '@/domain/types';
import { useLocale } from '@/i18n/LocaleContext';

export type AppView =
  | 'home'
  | 'city3d'
  | 'streetToSeat'
  | 'cityPulse'
  | 'community'
  | 'emergency';

interface AppHeaderProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  presentationOpen: boolean;
  onTogglePresentation: () => void;
}

const LOCALES: Array<{ code: Locale; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'हिन्दी' },
];

export function AppHeader({
  activeView,
  onSelectView,
  presentationOpen,
  onTogglePresentation,
}: AppHeaderProps) {
  const { locale, setLocale, t } = useLocale();

  const navItems: Array<{ id: AppView; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: t.nav.home, icon: <Compass className="w-4 h-4" aria-hidden="true" /> },
    { id: 'city3d', label: t.nav.city3d, icon: <Bus className="w-4 h-4" aria-hidden="true" /> },
    { id: 'streetToSeat', label: t.nav.streetToSeat, icon: <Footprints className="w-4 h-4" aria-hidden="true" /> },
    { id: 'cityPulse', label: t.nav.cityPulse, icon: <Activity className="w-4 h-4" aria-hidden="true" /> },
    { id: 'community', label: t.nav.community, icon: <Users className="w-4 h-4" aria-hidden="true" /> },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#D5DBD6] bg-[#FFFFFF]/95 backdrop-blur-sm">
      {/* Subtle Davangere textile weave band */}
      <div className="dvg-weave-bar h-1 w-full" aria-hidden="true" />

      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectView('home')}
          className="flex items-center gap-3 text-left rounded-lg py-1 pr-2 hover:opacity-90"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#172B3A] text-white font-bold tracking-tight">
            D1
          </span>
          <span>
            <span className="block text-base font-bold tracking-tight text-[#172B3A] leading-none">
              {t.brand.name}
            </span>
            <span className="mt-0.5 block text-xs text-[#4A5B68] leading-none">
              {t.brand.cityLabel}
            </span>
          </span>
        </button>

        {/* Main navigation */}
        <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#14705F] text-white'
                    : 'text-[#172B3A] hover:bg-[#E3F1EE] hover:text-[#14705F]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right controls: Language, Presentation Tour, One-Tap Emergency */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Language selector"
            className="inline-flex items-center rounded-lg border border-[#D5DBD6] bg-[#F4F5F1] p-0.5"
          >
            <Globe className="ml-2 mr-1 h-4 w-4 text-[#4A5B68]" aria-hidden="true" />
            {LOCALES.map((loc) => (
              <button
                key={loc.code}
                type="button"
                onClick={() => setLocale(loc.code)}
                aria-pressed={locale === loc.code}
                className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  locale === loc.code
                    ? 'bg-[#172B3A] text-white'
                    : 'text-[#172B3A] hover:bg-white'
                }`}
              >
                {loc.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onTogglePresentation}
            aria-pressed={presentationOpen}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              presentationOpen
                ? 'border-[#172B3A] bg-[#E9A23B] text-[#172B3A]'
                : 'border-[#D5DBD6] bg-white text-[#172B3A] hover:bg-[#FCF1DE]'
            }`}
          >
            <Presentation className="h-4 w-4" aria-hidden="true" />
            <span>{t.nav.presentationMode}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectView('emergency')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              activeView === 'emergency'
                ? 'bg-[#172B3A] text-white'
                : 'bg-[#B42318] text-white hover:bg-[#911C13]'
            }`}
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            <span>{t.hero.emergencyCta}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
