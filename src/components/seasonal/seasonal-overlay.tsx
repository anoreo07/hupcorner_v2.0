'use client';

import dynamic from 'next/dynamic';
import { useSeasonal } from './seasonal-context';
import { SeasonalLuckyEnvelope } from './seasonal-lucky-envelope';

// Lazy-load canvas particle code ONLY when a seasonal event is active & animated
const LazySeasonalCanvas = dynamic(() => import('./seasonal-canvas'), {
  ssr: false,
  loading: () => null,
});

export function SeasonalOverlay() {
  const { active, shouldAnimate } = useSeasonal();

  if (!active) return null;

  const { event, vnYear, vnDateIso } = active;
  const decor = event.decor_config;

  return (
    <>
      {/* Canvas particles (only when animations allowed & particles enabled) */}
      {shouldAnimate && decor.particles && (
        <LazySeasonalCanvas
          eventKey={event.event_key}
          decor={decor}
          vnDateIso={vnDateIso}
        />
      )}

      {/* Subtle screen-edge frost mist for Hanoi winter */}
      {decor.screenFrost && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30"
          style={{
            boxShadow: 'inset 0 0 48px rgba(148, 175, 205, 0.28)',
          }}
        />
      )}

      {/* Interactive Lunar New Year lucky envelope */}
      {event.event_key === 'lunar_new_year' && decor.luckyEnvelope && (
        <SeasonalLuckyEnvelope
          wishes={decor.luckyWishes}
          vnYear={vnYear}
        />
      )}
    </>
  );
}
