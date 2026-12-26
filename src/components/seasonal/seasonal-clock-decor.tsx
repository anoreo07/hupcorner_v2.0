'use client';

import { useEffect, useRef, useState } from 'react';
import { useSeasonal } from './seasonal-context';
import { PixelSprite } from './pixel-sprite';
import { getCountdownToNewYear, type CountdownState } from '@/lib/seasonal/clock';

function NewYearCountdown({
  targetYear,
  getNow,
}: {
  targetYear: number;
  getNow: () => Date;
}) {
  const [state, setState] = useState<CountdownState | null>(null);
  const [justCelebrated, setJustCelebrated] = useState(false);
  const wasCountingRef = useRef(false);

  useEffect(() => {
    wasCountingRef.current = false;
    setJustCelebrated(false);

    const update = () => {
      const next = getCountdownToNewYear(getNow(), targetYear);
      if (!next.expired) {
        wasCountingRef.current = true;
        setState(next);
      } else {
        setState(next);
        if (wasCountingRef.current) {
          wasCountingRef.current = false;
          setJustCelebrated(true);
          window.dispatchEvent(new CustomEvent('hup-new-year-midnight', { detail: { year: targetYear } }));
        }
      }
    };

    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [targetYear, getNow]);

  if (!state) return null;

  if (state.expired) {
    if (!justCelebrated) return null;
    return (
      <div
        role="status"
        aria-live="polite"
        className="mt-3 px-3 py-2.5 border-2 border-red bg-red/5 text-center"
      >
        <p className="font-serif font-bold text-base text-red">
          Chúc mừng năm mới {targetYear}
        </p>
      </div>
    );
  }

  const hh = String(state.hours).padStart(2, '0');
  const mm = String(state.minutes).padStart(2, '0');
  const ss = String(state.seconds).padStart(2, '0');

  return (
    <div className="mt-3 px-3 py-2 border border-ink/25 bg-paper-light text-center">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-red">
        Đếm ngược 00:00 ngày 1/1/{targetYear}
      </p>
      <p className="font-serif font-bold text-lg text-ink tracking-tight mt-0.5 tabular-nums">
        {state.days > 0 ? `${state.days} ngày ` : ''}
        {hh}:{mm}:{ss}
      </p>
    </div>
  );
}

/**
 * Top border snow drift perched strictly along the top outer edge of the "Giờ Hà Nội" card.
 * Shown ONLY when `resolvedScene.clockSnow === true` (Christmas & Hanoi Winter).
 * Zero layout shift, never covers clock or text.
 */
export function SeasonalClockTopBorder() {
  const { active } = useSeasonal();
  if (!active || !active.event.decor_config.clockDecor) return null;
  if (!active.resolvedScene?.clockSnow) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute -top-[10px] -left-[2px] -right-[2px] h-[18px] overflow-visible z-10"
    >
      <svg viewBox="0 0 420 22" preserveAspectRatio="none" className="w-full h-full overflow-visible">
        <path
          d="M4,11 C12,3 32,2 48,7 C62,11 76,3 98,5 C120,7 132,1 158,4 C182,7 196,2 222,5 C248,8 264,2 290,5 C312,8 326,2 350,6 C370,9 388,2 406,6 C414,8 417,11 416,13 C408,16 394,14 382,16 C366,18 352,13 332,16 C310,19 294,13 272,16 C250,18 234,13 212,16 C188,19 170,13 148,16 C126,18 110,13 88,16 C64,19 46,13 26,16 C14,17 4,15 4,11 Z"
          fill="#FFFFFF"
          stroke="#8FA9C4"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

/**
 * Single crisp pixel sprite tucked into the top-right corner of the "Giờ Hà Nội" card.
 * Never overlaps the analog clock, digital time, or labels.
 */
export function SeasonalClockCornerSprite() {
  const { active } = useSeasonal();
  if (!active || !active.event.decor_config.clockDecor) return null;
  const sprite = active.resolvedScene?.cardCorner;
  if (!sprite) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute top-5 right-5 z-10"
    >
      <PixelSprite name={sprite} scale={2} />
    </div>
  );
}

export function SeasonalClockGreeting() {
  const { active, getNow } = useSeasonal();
  if (!active || !active.event.decor_config.clockDecor) return null;

  return (
    <div
      className="mt-5 pt-4 border-t border-ink/15 text-center"
      style={{ borderTopColor: `${active.event.accent_color}45` }}
    >
      <p
        className="font-mono text-[10px] uppercase tracking-[0.14em] mb-1"
        style={{ color: active.event.accent_color }}
      >
        {active.event.name}
      </p>
      {active.resolvedGreeting && (
        <p className="font-sans text-body-sm text-ink leading-relaxed">
          {active.resolvedGreeting}
        </p>
      )}
      {active.showDec31Countdown && (
        <NewYearCountdown targetYear={active.vnYear} getNow={getNow} />
      )}
    </div>
  );
}
