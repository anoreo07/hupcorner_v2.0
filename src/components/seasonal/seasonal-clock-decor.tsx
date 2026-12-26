'use client';

import { useEffect, useState } from 'react';
import { useSeasonal } from './seasonal-context';
import { PixelSprite } from './pixel-sprite';

function NewYearCountdown({ targetYear }: { targetYear: number }) {
  const [remaining, setRemaining] = useState<{ d: number; h: number; m: number; s: number } | null>(null);

  useEffect(() => {
    // Target is 00:00:00 Jan 1 of targetYear in Asia/Ho_Chi_Minh (GMT+7)
    const targetMs = Date.UTC(targetYear, 0, 1, -7, 0, 0);

    const update = () => {
      const diff = targetMs - Date.now();
      if (diff <= 0) {
        setRemaining(null);
        return;
      }
      const totalSec = Math.floor(diff / 1000);
      const d = Math.floor(totalSec / 86400);
      const h = Math.floor((totalSec % 86400) / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      setRemaining({ d, h, m, s });
    };

    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [targetYear]);

  // Automatically hides once 00:00 Jan 1 passes (never renders negative values)
  if (!remaining) return null;

  const hh = String(remaining.h).padStart(2, '0');
  const mm = String(remaining.m).padStart(2, '0');
  const ss = String(remaining.s).padStart(2, '0');

  return (
    <div className="mt-3 px-3 py-2 border border-ink/25 bg-paper-light text-center">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-red">
        Đếm ngược 00:00 ngày 1/1/{targetYear}
      </p>
      <p className="font-serif font-bold text-lg text-ink tracking-tight mt-0.5 tabular-nums">
        {remaining.d > 0 ? `${remaining.d} ngày ` : ''}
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
  const { active } = useSeasonal();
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
      {active.showDec31Countdown && <NewYearCountdown targetYear={active.vnYear} />}
    </div>
  );
}
