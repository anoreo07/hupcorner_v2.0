'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { X, RefreshCw } from 'lucide-react';
import { DEFAULT_LUCKY_WISHES } from '@/lib/seasonal/presets';
import { getCanChiYear } from '@/lib/seasonal/lunar';
import { pickNextLuckyWishIndex } from '@/lib/seasonal/sprites';

interface SeasonalLuckyEnvelopeProps {
  wishes?: string[];
  vnYear: number;
  eventName?: string;
  badgeLabel?: string;
  title?: string;
  anotherButtonLabel?: string;
  triggerAriaLabel?: string;
}

/**
 * Editorial Wish dialog reused for both:
 * - Lunar New Year red-envelope (`hup-open-lucky-envelope`)
 * - New Year gift box (`hup-open-newyear-gift`)
 * Fits comfortably inside 320px screens, closes via button / Esc / backdrop,
 * restores focus to the triggering button, never repeats consecutive wishes, uses aria-live="polite".
 */
export function SeasonalLuckyEnvelope({
  wishes,
  vnYear,
  eventName = 'hup-open-lucky-envelope',
  badgeLabel,
  title = 'Lời chúc đầu xuân',
  anotherButtonLabel = 'Mở bao khác',
  triggerAriaLabel = 'Mở bao lì xì',
}: SeasonalLuckyEnvelopeProps) {
  const pool = wishes && wishes.length > 0 ? wishes : DEFAULT_LUCKY_WISHES;
  const [open, setOpen] = useState(false);
  const [wishIdx, setWishIdx] = useState<number>(0);
  const triggerRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const pickNext = useCallback(() => {
    setWishIdx((prev) => pickNextLuckyWishIndex(pool.length, prev));
  }, [pool.length]);

  const handleClose = useCallback(() => {
    setOpen(false);
    const trigger = triggerRef.current;
    window.setTimeout(() => {
      if (trigger && document.contains(trigger)) {
        trigger.focus();
      } else {
        document.querySelector<HTMLButtonElement>(`button[aria-label="${triggerAriaLabel}"]`)?.focus();
      }
    }, 0);
  }, [triggerAriaLabel]);

  useEffect(() => {
    const onOpenEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ trigger?: HTMLElement | null }>).detail;
      triggerRef.current = detail?.trigger ?? (document.activeElement as HTMLElement | null);
      setWishIdx((prev) => pickNextLuckyWishIndex(pool.length, open ? prev : null));
      setOpen(true);
    };
    window.addEventListener(eventName, onOpenEvent);
    return () => window.removeEventListener(eventName, onOpenEvent);
  }, [pool.length, open, eventName]);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose]);

  if (!open) return null;

  const canChi = getCanChiYear(vnYear);
  const resolvedBadge = badgeLabel ?? `LÌ XÌ HỌC TẬP • ${canChi.toUpperCase()} ${vnYear}`;

  return (
    <div
      className="fixed inset-0 z-[120] bg-ink/50 flex items-center justify-center p-3 sm:p-4"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lucky-wish-title"
    >
      <div
        className="w-full max-w-[296px] sm:max-w-md border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-paper-light px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2 border-b-2 border-ink">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-red">
              {resolvedBadge}
            </p>
            <h3 id="lucky-wish-title" className="font-serif text-lg sm:text-xl font-bold text-ink mt-0.5">
              {title}
            </h3>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={handleClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-ink-lighter hover:text-ink border border-transparent hover:border-ink/30 shrink-0 transition-colors"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 sm:p-6 text-center space-y-4">
          <p
            aria-live="polite"
            className="font-serif text-base sm:text-lg text-ink leading-relaxed min-h-[3.5rem] flex items-center justify-center"
          >
            &ldquo;{pool[wishIdx]}&rdquo;
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={pickNext}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] border border-ink bg-paper-light px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider text-ink hover:bg-ink hover:text-paper transition-colors"
            >
              <RefreshCw size={13} /> {anotherButtonLabel}
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[40px] bg-ink text-paper border border-ink px-4 py-2 font-mono text-[11px] uppercase tracking-wider hover:bg-red hover:border-red transition-colors"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
