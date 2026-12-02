'use client';
/* eslint-disable @next/next/no-img-element */

import React from 'react';
import { useTheme } from '@/i18n/ThemeContext';

interface UrbanixLogoProps {
  size?: number;
  className?: string;
  /** Force dark-ink or light-ink monogram regardless of theme (e.g. on fixed dark surfaces). */
  tone?: 'auto' | 'dark' | 'light';
}

/**
 * Exact user-supplied URBANIX geometric hexagonal-U architectural monogram.
 * Automatically renders crisp Obsidian ink in Light mode and Pure White ink in Dark mode.
 */
export function UrbanixLogo({ size = 34, className = '', tone = 'auto' }: UrbanixLogoProps) {
  const { isDark } = useTheme();
  const useLightInk = tone === 'light' || (tone === 'auto' && isDark);
  const src = useLightInk ? '/urbanix-monogram-light.png' : '/urbanix-monogram-dark.png';

  return (
    <span
      className={`urbanix-logo-badge inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg transition-colors ${
        useLightInk
          ? 'bg-white/[0.06] ring-1 ring-white/15'
          : 'bg-[#1f3038]/[0.05] ring-1 ring-[#1f3038]/12'
      } ${className}`}
      style={{ width: size, height: size, padding: Math.max(3, Math.round(size * 0.12)) }}
    >
      <img
        src={src}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        className="h-full w-full object-contain"
      />
    </span>
  );
}
