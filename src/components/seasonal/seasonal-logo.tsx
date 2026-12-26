'use client';

import React from 'react';
import { useSeasonal } from './seasonal-context';
import { PixelSprite } from './pixel-sprite';
import type { SceneLogoAccent } from '@/lib/seasonal/types';

interface SeasonalLogoProps {
  children: React.ReactNode;
}

function renderLogoAccent(accent: SceneLogoAccent): React.ReactNode {
  if (accent.kind === 'santa-hat') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 44 36"
        className="pointer-events-none select-none absolute -top-[42%] -left-[6%] w-[24%] min-w-[26px] max-w-[36px] h-auto -rotate-[16deg] drop-shadow-[0_1px_1px_rgba(17,17,17,0.25)]"
      >
        <path
          d="M7 25 C10 10, 23 4, 35 12 C31 15, 29 19, 30 25 Z"
          fill="#D43B2C"
          stroke="#111111"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <rect x="4" y="23" width="28" height="7" rx="3.5" fill="#FFFFFF" stroke="#111111" strokeWidth="1.5" />
        <circle cx="37" cy="14" r="4.5" fill="#FFFFFF" stroke="#111111" strokeWidth="1.5" />
      </svg>
    );
  }

  if (accent.kind === 'beside-vector') {
    // Dignified small vector emblem (e.g. 3:2 flag-vn) placed beside logo — hidden on <640px so it never collides with right buttons
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none select-none ml-2 hidden sm:inline-flex items-center shrink-0"
      >
        <PixelSprite name={accent.sprite} vectorHeight={16} />
      </span>
    );
  }

  // beside-pixel: crisp x2 pixel sprite beside logo (hidden on <640px to prevent narrow-screen collision)
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none select-none ml-1.5 hidden sm:inline-flex items-center shrink-0"
    >
      <PixelSprite name={accent.sprite} scale={2} />
    </span>
  );
}

/**
 * 100% data-driven logo accessory wrapper (zero event-name checks).
 * Never mutates AnimatedLogo or public/logo.html.
 */
export function SeasonalLogo({ children }: SeasonalLogoProps) {
  const { active } = useSeasonal();
  const accent = active?.resolvedScene?.logoAccent;
  const showAccessory = Boolean(active && active.event.decor_config.logoAccessory && accent);

  return (
    <div className="relative inline-flex items-center overflow-visible">
      {children}
      {showAccessory && accent ? renderLogoAccent(accent) : null}
    </div>
  );
}
