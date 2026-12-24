'use client';

import dynamic from 'next/dynamic';
import { useSeasonal } from './seasonal-context';

// Lazy-load canvas particle code ONLY when a seasonal event is active & animated
const LazySeasonalCanvas = dynamic(() => import('./seasonal-canvas'), {
  ssr: false,
  loading: () => null,
});

export function SeasonalOverlay() {
  const { active, shouldAnimate } = useSeasonal();

  if (!active || !shouldAnimate) return null;
  if (!active.event.decor_config.particles) return null;

  return (
    <LazySeasonalCanvas
      eventKey={active.event.event_key}
      decor={active.event.decor_config}
    />
  );
}
