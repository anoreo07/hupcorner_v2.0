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

  const { event, vnYear, resolvedScene } = active;
  const decor = event.decor_config;
  const falling = resolvedScene?.falling;

  return (
    <>
      {/* Canvas falling particles (only when animations allowed & event defines falling particles) */}
      {shouldAnimate && decor.particles && falling && (
        <LazySeasonalCanvas falling={falling} decor={decor} />
      )}

      {/* Subtle screen-edge frost mist */}
      {decor.screenFrost && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30"
          style={{
            boxShadow: 'inset 0 0 48px rgba(148, 175, 205, 0.28)',
          }}
        />
      )}

      {/* Interactive lucky envelope (100% driven by decor_config.luckyEnvelope) */}
      {decor.luckyEnvelope && (
        <SeasonalLuckyEnvelope wishes={decor.luckyWishes} vnYear={vnYear} />
      )}
    </>
  );
}
