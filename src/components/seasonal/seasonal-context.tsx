'use client';

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { DEFAULT_SEASONAL_EVENTS } from '@/lib/seasonal/presets';
import { resolveActiveEvent } from '@/lib/seasonal/resolver';
import type { ResolvedSeasonalEvent } from '@/lib/seasonal/types';

const EFFECTS_DISABLED_STORAGE_KEY = 'hup_corner_seasonal_disabled';

interface SeasonalContextValue {
  /** Active resolved event for the current route (null on /admin or /documents viewer) */
  active: ResolvedSeasonalEvent | null;
  /** Raw active event regardless of user's effectsDisabled toggle */
  rawActive: ResolvedSeasonalEvent | null;
  /** True when route allows decorations (not /admin/* and not /documents/*) */
  isDecorAllowedRoute: boolean;
  /** True when user clicked "Tắt hiệu ứng" */
  effectsDisabled: boolean;
  /** True when OS prefers-reduced-motion is active */
  reducedMotion: boolean;
  /** True when animated effects (canvas/blinking/etc.) should run */
  shouldAnimate: boolean;
  toggleEffectsDisabled: () => void;
  exitPreview: () => void;
}

const SeasonalContext = createContext<SeasonalContextValue>({
  active: null,
  rawActive: null,
  isDecorAllowedRoute: true,
  effectsDisabled: false,
  reducedMotion: false,
  shouldAnimate: false,
  toggleEffectsDisabled: () => {},
  exitPreview: () => {},
});

export function SeasonalProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [rawActive, setRawActive] = useState<ResolvedSeasonalEvent | null>(null);
  const [effectsDisabled, setEffectsDisabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Exclude /admin/* and document viewer (/documents/[id], not affecting others)
  const isDecorAllowedRoute = useMemo(() => {
    if (!pathname) return true;
    if (pathname.startsWith('/admin')) return false;
    if (pathname.startsWith('/documents/')) return false;
    return true;
  }, [pathname]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(EFFECTS_DISABLED_STORAGE_KEY);
      if (saved === '1') setEffectsDisabled(true);
    } catch {
      // ignore
    }

    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReducedMotion(mq.matches);
      const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
  }, []);

  // Phase 1a: resolve active event directly from code presets by Vietnam date (01/12-27/12 = Christmas)
  useEffect(() => {
    const resolved = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, new Date());
    setRawActive(resolved);
  }, []);

  const toggleEffectsDisabled = useCallback(() => {
    setEffectsDisabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(EFFECTS_DISABLED_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const exitPreview = useCallback(() => {
    // Wired in Phase 1b for Admin preview
  }, []);

  const active = isDecorAllowedRoute && !effectsDisabled ? rawActive : null;
  const shouldAnimate = Boolean(active && !reducedMotion && !effectsDisabled);

  const value = useMemo(
    () => ({
      active,
      rawActive: isDecorAllowedRoute ? rawActive : null,
      isDecorAllowedRoute,
      effectsDisabled,
      reducedMotion,
      shouldAnimate,
      toggleEffectsDisabled,
      exitPreview,
    }),
    [
      active,
      rawActive,
      isDecorAllowedRoute,
      effectsDisabled,
      reducedMotion,
      shouldAnimate,
      toggleEffectsDisabled,
      exitPreview,
    ]
  );

  return <SeasonalContext.Provider value={value}>{children}</SeasonalContext.Provider>;
}

export function useSeasonal() {
  return useContext(SeasonalContext);
}
