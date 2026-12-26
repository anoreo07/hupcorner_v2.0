'use client';

import React from 'react';
import { useSeasonal } from './seasonal-context';
import { PixelSprite } from './pixel-sprite';

/**
 * Renders a x4 (40px) pixel mascot for empty states and the 404 page when a seasonal event is active.
 * Renders `fallback` (or null) when no event is active so original icons stay untouched.
 */
export function SeasonalEmptyMascot({
  className = '',
  fallback = null,
}: {
  className?: string;
  fallback?: React.ReactNode;
}) {
  const { active } = useSeasonal();
  const mascot = active?.resolvedScene?.emptyMascot;
  if (!mascot) return <>{fallback}</>;

  return (
    <div aria-hidden="true" className={`inline-flex items-center justify-center ${className}`}>
      <PixelSprite name={mascot} scale={4} />
    </div>
  );
}
