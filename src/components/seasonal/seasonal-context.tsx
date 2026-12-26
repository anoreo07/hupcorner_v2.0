'use client';

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { DEFAULT_SEASONAL_EVENTS } from '@/lib/seasonal/presets';
import { buildResolvedPayload, getPrimaryDisplayWindow, resolveActiveEvent } from '@/lib/seasonal/resolver';
import { createClock, parsePreviewTimestamp } from '@/lib/seasonal/clock';
import { SEASONAL_EVENT_KEYS } from '@/lib/seasonal/types';
import type { ResolvedSeasonalEvent, SeasonalEventKey } from '@/lib/seasonal/types';

export const EFFECTS_DISABLED_STORAGE_KEY = 'hup_corner_seasonal_disabled';
export const ADMIN_PREVIEW_STORAGE_KEY = 'hup_admin_seasonal_preview';

interface SeasonalContextValue {
  active: ResolvedSeasonalEvent | null;
  rawActive: ResolvedSeasonalEvent | null;
  isDecorAllowedRoute: boolean;
  effectsDisabled: boolean;
  reducedMotion: boolean;
  shouldAnimate: boolean;
  isPreview: boolean;
  /** Unified Vietnam-aware time source (ticks normally from preview time when previewing in dev) */
  getNow: () => Date;
  isSimulatedTime: boolean;
  toggleEffectsDisabled: () => void;
  exitPreview: () => void;
}

const defaultGetNow = () => new Date();

const SeasonalContext = createContext<SeasonalContextValue>({
  active: null,
  rawActive: null,
  isDecorAllowedRoute: true,
  effectsDisabled: false,
  reducedMotion: false,
  shouldAnimate: false,
  isPreview: false,
  getNow: defaultGetNow,
  isSimulatedTime: false,
  toggleEffectsDisabled: () => {},
  exitPreview: () => {},
});

export function SeasonalProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [rawActive, setRawActive] = useState<ResolvedSeasonalEvent | null>(null);
  const [effectsDisabled, setEffectsDisabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isSimulatedTime, setIsSimulatedTime] = useState(false);
  const clockRef = useRef(createClock(null));

  const getNow = useCallback(() => clockRef.current.getNow(), []);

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

  const loadSeasonal = useCallback(async () => {
    const isDev = process.env.NODE_ENV === 'development';

    // 0. Dev-only URL preview: ?event=<id>&date=YYYY-MM-DD&time=HH:MM:SS
    // Strictly disabled in production so normal users always see real wall-clock time.
    if (isDev && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const devEvent = params.get('event');
      const devDate = params.get('date');
      const devTime = params.get('time');

      if (devEvent || devDate || devTime) {
        const matchedPreset =
          devEvent && (SEASONAL_EVENT_KEYS as readonly string[]).includes(devEvent)
            ? DEFAULT_SEASONAL_EVENTS.find((e) => e.event_key === devEvent) ?? null
            : null;

        let effectiveDateStr = devDate;
        if (!effectiveDateStr && matchedPreset) {
          const win = getPrimaryDisplayWindow(matchedPreset, new Date());
          effectiveDateStr = win?.startIso ?? null;
        }

        const previewStartMs = parsePreviewTimestamp(effectiveDateStr, devTime, true);
        const clock = createClock(previewStartMs);
        clockRef.current = clock;
        setIsSimulatedTime(clock.isSimulated);

        const refDate = clock.getNow();
        if (matchedPreset) {
          setRawActive(buildResolvedPayload(matchedPreset, refDate, { isPreview: true }));
          return;
        }
        if (devDate) {
          const resolved = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, refDate);
          setRawActive(resolved ? { ...resolved, isPreview: true } : null);
          return;
        }
      }
    }

    // Reset clock to real wall-clock time unless an Admin preview specifies an event date
    clockRef.current = createClock(null);
    setIsSimulatedTime(false);

    // 1. Check if Admin requested a private preview (validated strictly via /api/admin/events/preview)
    let previewKey: SeasonalEventKey | null = null;
    try {
      const stored = sessionStorage.getItem(ADMIN_PREVIEW_STORAGE_KEY);
      if (stored) previewKey = stored as SeasonalEventKey;
    } catch {
      // ignore
    }

    if (previewKey) {
      try {
        const previewRes = await fetch(
          `/api/admin/events/preview?event=${encodeURIComponent(previewKey)}`,
          { cache: 'no-store' }
        );
        if (previewRes.ok) {
          const previewJson = await previewRes.json();
          if (previewJson?.active) {
            setRawActive(previewJson.active);
            return;
          }
        } else {
          try {
            sessionStorage.removeItem(ADMIN_PREVIEW_STORAGE_KEY);
          } catch {}
        }
      } catch {
        // fall through to normal public load
      }
    }

    // 2. Fetch public active event from server; fallback to code presets if API fails
    try {
      const res = await fetch('/api/seasonal/active', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setRawActive(json?.active ?? null);
        return;
      }
    } catch {
      // fallback below
    }

    const fallback = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, clockRef.current.getNow());
    setRawActive(fallback);
  }, []);

  useEffect(() => {
    loadSeasonal();
  }, [loadSeasonal, pathname]);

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
    try {
      sessionStorage.removeItem(ADMIN_PREVIEW_STORAGE_KEY);
    } catch {}
    if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('event') || url.searchParams.has('date') || url.searchParams.has('time')) {
        url.searchParams.delete('event');
        url.searchParams.delete('date');
        url.searchParams.delete('time');
        window.history.replaceState({}, '', url.toString());
      }
    }
    clockRef.current = createClock(null);
    setIsSimulatedTime(false);
    loadSeasonal();
  }, [loadSeasonal]);

  const active = isDecorAllowedRoute ? rawActive : null;
  const shouldAnimate = Boolean(active && !reducedMotion && !effectsDisabled);
  const isPreview = Boolean(rawActive?.isPreview);

  const value = useMemo(
    () => ({
      active,
      rawActive: isDecorAllowedRoute ? rawActive : null,
      isDecorAllowedRoute,
      effectsDisabled,
      reducedMotion,
      shouldAnimate,
      isPreview,
      getNow,
      isSimulatedTime,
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
      isPreview,
      getNow,
      isSimulatedTime,
      toggleEffectsDisabled,
      exitPreview,
    ]
  );

  return <SeasonalContext.Provider value={value}>{children}</SeasonalContext.Provider>;
}

export function useSeasonal() {
  return useContext(SeasonalContext);
}
