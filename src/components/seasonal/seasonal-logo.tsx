'use client';

import React from 'react';
import { useSeasonal } from './seasonal-context';

interface SeasonalLogoProps {
  children: React.ReactNode;
}

/**
 * Non-destructive wrapper around <AnimatedLogo />.
 * Positions seasonal SVG accessories by percentage so they align on desktop & mobile,
 * with pointer-events-none and aria-hidden so clicking the logo always navigates home.
 */
export function SeasonalLogo({ children }: SeasonalLogoProps) {
  const { active } = useSeasonal();
  const eventKey = active?.event.event_key;
  const showAccessory = Boolean(active && active.event.decor_config.logoAccessory);

  return (
    <div className="relative inline-flex items-center overflow-visible">
      {children}

      {showAccessory && eventKey === 'christmas' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 44 36"
          className="pointer-events-none select-none absolute -top-[42%] -left-[6%] w-[24%] min-w-[26px] max-w-[36px] h-auto -rotate-[16deg] drop-shadow-[0_1px_1px_rgba(17,17,17,0.25)]"
        >
          {/* Santa hat body */}
          <path
            d="M7 25 C10 10, 23 4, 35 12 C31 15, 29 19, 30 25 Z"
            fill="#D43B2C"
            stroke="#111111"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* White fur trim */}
          <rect
            x="4"
            y="23"
            width="28"
            height="7"
            rx="3.5"
            fill="#FFFFFF"
            stroke="#111111"
            strokeWidth="1.5"
          />
          {/* Pom-pom */}
          <circle
            cx="37"
            cy="14"
            r="4.5"
            fill="#FFFFFF"
            stroke="#111111"
            strokeWidth="1.5"
          />
        </svg>
      )}
    </div>
  );
}
