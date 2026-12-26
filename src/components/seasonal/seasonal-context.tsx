'use client';

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { DEFAULT_SEASONAL_EVENTS } from '@/lib/seasonal/presets';
import { buildResolvedPayload, resolveActiveEvent } from '@/lib/seasonal/resolver';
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
  isPreview: false,
  toggleEffectsDisabled: () => {},
  exitPreview: () => {},
});

function parseDevPreviewDate(rawDate: string | null): Date {
  if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    const parsed = new Date(`${rawDate}T12:00:00+07:00`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export function SeasonalProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [rawActive, setRawActive] = useState<ResolvedSeasonalEvent | null>(null);
  const [effectsDisabled, setEffectsDisabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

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
    // 0. Dev-only URL preview: ?event=<id>&date=YYYY-MM-DD (strictly disabled in production builds)
    if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const devEvent = params.get('event');
      const devDate = params.get('date');

      if (devEvent || devDate) {
        const refDate = parseDevPreviewDate(devDate);
        if (devEvent && (SEASONAL_EVENT_KEYS as readonly string[]).includes(devEvent)) {
          const preset = DEFAULT_SEASONAL_EVENTS.find((e) => e.event_key === devEvent);
          if (preset) {
            setRawActive(buildResolvedPayload(preset, refDate, { isPreview: true }));
            return;
          }
        }
        if (devDate) {
          const resolved = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, refDate);
          setRawActive(resolved ? { ...resolved, isPreview: true } : null);
          return;
        }
      }
    }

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
          // Non-admin or invalid preview key -> clear stale sessionStorage
          try {
            sessionStorage.removeItem(ADMIN_PREVIEW_STORAGE_KEY);
          } catch {}
        }
      } catch {
        // fall through to normal public load
      }
    }

    // 2. Fetch public active event from server (works for all visitors, logged-in or logged-out);
    // fallback to code presets if API fails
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

    // Fallback: code preset by Vietnam date so web still works seamlessly if API/DB unavailable
    const fallback = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, new Date());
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
      if (url.searchParams.has('event') || url.searchParams.has('date')) {
        url.searchParams.delete('event');
        url.searchParams.delete('date');
        window.history.replaceState({}, '', url.toString());
      }
    }
    loadSeasonal();
  }, [loadSeasonal]);

  // Keep active event (and static props) visible even when "Tắt hiệu ứng" or reduced-motion is enabled.
  // Motion, actors, falling particles, and fireworks are strictly gated by `shouldAnimate`.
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
      toggleEffectsDisabled,
      exitPreview,
    ]
  );

  return <SeasonalContext.Provider value={value}>{children}</SeasonalContext.Provider>;
}

export function useSeasonal() {
  return useContext(SeasonalContext);
}
