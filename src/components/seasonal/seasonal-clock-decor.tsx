'use client';

import { useSeasonal } from './seasonal-context';

/**
 * Enhances the "Giờ Hà Nội" clock card on /home with seasonal border/greeting
 * without altering the core clock mechanics.
 */
export function SeasonalClockTopBorder() {
  const { active } = useSeasonal();
  if (!active || !active.event.decor_config.clockDecor) return null;

  if (active.event.event_key === 'christmas') {
    return (
      <div aria-hidden="true" className="pointer-events-none select-none -mx-8 -mt-8 mb-5 overflow-hidden">
        <svg viewBox="0 0 400 18" preserveAspectRatio="none" className="w-full h-4">
          <rect width="400" height="4" fill="#B83020" />
          <path
            d="M0,4 L400,4 L400,10 Q370,17 340,10 T280,12 T220,9 T160,14 T100,9 T40,13 T0,10 Z"
            fill="#FFFFFF"
            stroke="#111111"
            strokeWidth="0.9"
          />
        </svg>
      </div>
    );
  }

  return null;
}

export function SeasonalClockGreeting() {
  const { active } = useSeasonal();
  if (!active || !active.event.decor_config.clockDecor) return null;
  if (!active.resolvedGreeting) return null;

  return (
    <div
      className="mt-5 pt-4 border-t border-ink/15 text-center"
      style={{ borderTopColor: `${active.event.accent_color}40` }}
    >
      <p
        className="font-mono text-[10px] uppercase tracking-[0.14em] mb-1"
        style={{ color: active.event.accent_color }}
      >
        {active.event.name}
      </p>
      <p className="font-sans text-body-sm text-ink leading-relaxed">
        {active.resolvedGreeting}
      </p>
    </div>
  );
}
