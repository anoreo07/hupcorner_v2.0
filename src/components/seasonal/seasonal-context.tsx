'use client';

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { DEFAULT_SEASONAL_EVENTS } from '@/lib/seasonal/presets';
import {
  buildResolvedPayload,
  findMatchingWindow,
  getPrimaryDisplayWindow,
  getVietnamDateParts,
  resolveActiveEvent,
} from '@/lib/seasonal/resolver';
import {
  computeClockOffsetMs,
  createClock,
  parsePreviewTimestamp,
} from '@/lib/seasonal/clock';
import { SEASONAL_EVENT_KEYS } from '@/lib/seasonal/types';
import type { ResolvedSeasonalEvent, SeasonalEventConfig, SeasonalEventKey } from '@/lib/seasonal/types';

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
  /** Unified Vietnam-aware time source (synced once to server time, or ticking from dev preview time) */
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

  // Track dev preview mode so crossing midnight (e.g. 03/01 -> 04/01) seamlessly transitions events
  const previewStateRef = useRef<{
    mode: 'none' | 'date-auto' | 'event-explicit';
    preset: SeasonalEventConfig | null;
    startedInsideWindow: boolean;
  }>({ mode: 'none', preset: null, startedInsideWindow: false });

  const lastResolvedIsoRef = useRef<string | null>(null);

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
    // Strictly disabled in production so normal users always see real server-synced time.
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
        lastResolvedIsoRef.current = getVietnamDateParts(refDate).isoDate;

        if (matchedPreset) {
          previewStateRef.current = {
            mode: 'event-explicit',
            preset: matchedPreset,
            startedInsideWindow: Boolean(findMatchingWindow(matchedPreset, refDate)),
          };
          setRawActive(buildResolvedPayload(matchedPreset, refDate, { isPreview: true }));
          return;
        }
        if (devDate) {
          previewStateRef.current = {
            mode: 'date-auto',
            preset: null,
            startedInsideWindow: false,
          };
          const resolved = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, refDate);
          setRawActive(resolved ? { ...resolved, isPreview: true } : null);
          return;
        }
      }
    }

    previewStateRef.current = { mode: 'none', preset: null, startedInsideWindow: false };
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
            lastResolvedIsoRef.current = previewJson.active.vnDateIso ?? null;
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

    // 2. Fetch public active event & one-shot server timestamp to compute device clock offset
    const reqStartMs = Date.now();
    try {
      const res = await fetch('/api/seasonal/active', { cache: 'no-store' });
      if (res.ok) {
        const reqEndMs = Date.now();
        const json = await res.json();
        if (typeof json?.serverTimeMs === 'number') {
          const offsetMs = computeClockOffsetMs(json.serverTimeMs, reqEndMs, reqEndMs - reqStartMs);
          clockRef.current = createClock(null, reqEndMs, () => Date.now(), offsetMs);
        }
        lastResolvedIsoRef.current = getVietnamDateParts(clockRef.current.getNow()).isoDate;
        setRawActive(json?.active ?? null);
        return;
      }
    } catch {
      // fallback below using local device clock
    }

    const now = clockRef.current.getNow();
    lastResolvedIsoRef.current = getVietnamDateParts(now).isoDate;
    const fallback = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, now);
    setRawActive(fallback);
  }, []);

  useEffect(() => {
    loadSeasonal();
  }, [loadSeasonal, pathname]);

  // Watch for Vietnam date rollover (00:00:00 GMT+7) so events transition cleanly live
  // (e.g., 2026-12-31 -> 2027-01-01 updates vnDateIso, and 2027-01-03 -> 2027-01-04 switches to Winter)
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = clockRef.current.getNow();
      const iso = getVietnamDateParts(now).isoDate;
      if (!lastResolvedIsoRef.current) {
        lastResolvedIsoRef.current = iso;
        return;
      }
      if (iso === lastResolvedIsoRef.current) return;
      lastResolvedIsoRef.current = iso;

      const pv = previewStateRef.current;
      if (pv.mode === 'date-auto') {
        const resolved = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, now);
        setRawActive(resolved ? { ...resolved, isPreview: true } : null);
        return;
      }
      if (pv.mode === 'event-explicit' && pv.preset) {
        // If preview started inside the event's natural date range and just crossed past its end date,
        // transition naturally to whatever AUTO event takes over (e.g. Jan 3 -> Jan 4 switches to Winter).
        if (pv.startedInsideWindow && !findMatchingWindow(pv.preset, now)) {
          previewStateRef.current = { mode: 'date-auto', preset: null, startedInsideWindow: false };
          const resolved = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, now);
          setRawActive(resolved ? { ...resolved, isPreview: true } : null);
        } else {
          setRawActive(buildResolvedPayload(pv.preset, now, { isPreview: true }));
        }
        return;
      }

      // Normal production rollover: re-fetch active event once for the new day
      loadSeasonal();
    }, 1000);

    return () => clearInterval(id);
  }, [loadSeasonal]);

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
    previewStateRef.current = { mode: 'none', preset: null, startedInsideWindow: false };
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
