'use client';

import { useEffect } from 'react';

const KIT_MODULES = [
  '/assets/system.js',
  '/assets/motion/motion.js',
  '/assets/layout/layout.js',
];

/**
 * Loads Taste Skill's unmodified runtime modules (/assets/system.js, motion.js, layout.js)
 * after Next.js App Router client hydration so nav toggles, hero entrance, hover micro-motion,
 * and scroll moments (line-carries-colour) bind reliably to the hydrated DOM.
 */
export function TasteSkillRuntime() {
  useEffect(() => {
    const html = document.documentElement;
    if (!html.classList.contains('m-enter-done')) {
      html.classList.add('m-enter');
    }
    html.classList.add('mo-js');

    const added: HTMLScriptElement[] = [];
    for (const src of KIT_MODULES) {
      if (document.querySelector(`script[data-ts-kit="${src}"]`)) continue;
      const el = document.createElement('script');
      el.type = 'module';
      el.src = src;
      el.dataset.tsKit = src;
      document.body.appendChild(el);
      added.push(el);
    }

    const enterGuard = window.setTimeout(() => {
      html.classList.add('m-enter-done');
    }, 900);
    const moGuard = window.setTimeout(() => {
      html.classList.add('mo-safe');
    }, 2500);

    return () => {
      window.clearTimeout(enterGuard);
      window.clearTimeout(moGuard);
      for (const el of added) el.remove();
    };
  }, []);

  return null;
}
