'use client';

import React from 'react';
import { useSeasonal } from './seasonal-context';
import type { SeasonalEventKey } from '@/lib/seasonal/types';

interface SeasonalLogoProps {
  children: React.ReactNode;
}

/**
 * Declarative logo accessory registry.
 * Never mutates AnimatedLogo or public/logo.html.
 * Strictly respects 30/4 and 2/9 dignity rules: NEVER puts national flag as a hat on logo.
 */
function renderLogoAccessory(eventKey: SeasonalEventKey): React.ReactNode {
  switch (eventKey) {
    case 'christmas':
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

    case 'new_year':
      // Pointed party hat tilted on top-left
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 40 40"
          className="pointer-events-none select-none absolute -top-[52%] -left-[5%] w-[22%] min-w-[24px] max-w-[32px] h-auto -rotate-[18deg]"
        >
          <polygon
            points="20,4 6,34 34,34"
            fill="#C88A1E"
            stroke="#111111"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <line x1="14" y1="18" x2="29" y2="23" stroke="#F7F5F1" strokeWidth="2.2" />
          <line x1="10" y1="27" x2="31" y2="30" stroke="#D43B2C" strokeWidth="2.2" />
          <circle cx="20" cy="4" r="3.4" fill="#D43B2C" stroke="#111111" strokeWidth="1.3" />
        </svg>
      );

    case 'lunar_new_year':
      // Peach blossom sprig beside logo
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 42 36"
          className="pointer-events-none select-none absolute -top-[28%] -right-[22%] w-[24%] min-w-[24px] max-w-[34px] h-auto"
        >
          <path d="M4 30 Q16 18 36 8" fill="none" stroke="#5C3A21" strokeWidth="2" strokeLinecap="round" />
          <path d="M16 20 Q20 12 24 6" fill="none" stroke="#5C3A21" strokeWidth="1.4" strokeLinecap="round" />
          {/* Peach blossoms */}
          {[
            { cx: 24, cy: 8, r: 4.5 },
            { cx: 33, cy: 10, r: 4 },
            { cx: 16, cy: 20, r: 3.6 },
          ].map((b, i) => (
            <g key={i}>
              <circle cx={b.cx} cy={b.cy} r={b.r} fill="#F48FB1" stroke="#B83020" strokeWidth="1" />
              <circle cx={b.cx} cy={b.cy} r={b.r * 0.35} fill="#FACC15" />
            </g>
          ))}
        </svg>
      );

    case 'summer':
      // Sunglasses & sun rays
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 44 30"
          className="pointer-events-none select-none absolute -top-[34%] -right-[20%] w-[24%] min-w-[24px] max-w-[34px] h-auto"
        >
          {/* Sun & rays */}
          <circle cx="32" cy="10" r="5" fill="#F59E0B" stroke="#111111" strokeWidth="1.2" />
          <g stroke="#D9531E" strokeWidth="1.3" strokeLinecap="round">
            <line x1="32" y1="1.5" x2="32" y2="3.5" />
            <line x1="39.5" y1="10" x2="41.5" y2="10" />
            <line x1="37.5" y1="4.5" x2="39" y2="3" />
            <line x1="37.5" y1="15.5" x2="39" y2="17" />
          </g>
          {/* Mini sunglasses */}
          <rect x="3" y="16" width="12" height="8" rx="2" fill="#111111" />
          <rect x="19" y="16" width="12" height="8" rx="2" fill="#111111" />
          <line x1="15" y1="19" x2="19" y2="19" stroke="#111111" strokeWidth="2" />
          <line x1="5" y1="19" x2="9" y2="18" stroke="#F7F5F1" strokeWidth="1" />
          <line x1="21" y1="19" x2="25" y2="18" stroke="#F7F5F1" strokeWidth="1" />
        </svg>
      );

    case 'winter':
      // Knitted beanie hat on top-left + scarf accent
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 44 36"
          className="pointer-events-none select-none absolute -top-[40%] -left-[5%] w-[24%] min-w-[26px] max-w-[34px] h-auto -rotate-[12deg]"
        >
          <path
            d="M8 24 C8 12, 34 12, 34 24 Z"
            fill="#4A5D73"
            stroke="#111111"
            strokeWidth="1.6"
          />
          <rect x="6" y="23" width="30" height="7" rx="2" fill="#D43B2C" stroke="#111111" strokeWidth="1.5" />
          <line x1="12" y1="23" x2="12" y2="30" stroke="#F7F5F1" strokeWidth="1.2" />
          <line x1="20" y1="23" x2="20" y2="30" stroke="#F7F5F1" strokeWidth="1.2" />
          <line x1="28" y1="23" x2="28" y2="30" stroke="#F7F5F1" strokeWidth="1.2" />
          <circle cx="21" cy="10" r="4" fill="#F7F5F1" stroke="#111111" strokeWidth="1.4" />
        </svg>
      );

    case 'mid_autumn':
      // Five-pointed star lantern hanging beside logo
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 36 44"
          className="pointer-events-none select-none absolute -top-[18%] -right-[20%] w-[20%] min-w-[22px] max-w-[30px] h-auto"
        >
          <line x1="18" y1="0" x2="18" y2="8" stroke="#111111" strokeWidth="1.4" />
          <circle cx="18" cy="22" r="14" fill="none" stroke="#C26D1F" strokeWidth="1.4" />
          <polygon
            points="18,9 21.5,17.5 30.5,18.2 23.6,24 25.7,32.8 18,28 10.3,32.8 12.4,24 5.5,18.2 14.5,17.5"
            fill="#EAB308"
            stroke="#B83020"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <line x1="18" y1="36" x2="18" y2="43" stroke="#D43B2C" strokeWidth="2" />
        </svg>
      );

    case 'reunification':
      // Dignified crimson ribbon placed beside logo (NOT a flag on logo)
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 28 32"
          className="pointer-events-none select-none absolute -top-[14%] -right-[16%] w-[16%] min-w-[18px] max-w-[24px] h-auto"
        >
          <path
            d="M7 4 L21 4 L21 28 L14 22 L7 28 Z"
            fill="#DA251D"
            stroke="#111111"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <line x1="10.5" y1="4" x2="10.5" y2="24" stroke="#FFCD00" strokeWidth="1.2" />
          <line x1="17.5" y1="4" x2="17.5" y2="24" stroke="#FFCD00" strokeWidth="1.2" />
        </svg>
      );

    case 'national_day':
      // Small dignified golden 5-pointed star upright beside logo
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 28 28"
          className="pointer-events-none select-none absolute -top-[16%] -right-[16%] w-[15%] min-w-[18px] max-w-[23px] h-auto"
        >
          <polygon
            points="14,2 17.2,10.2 26,10.8 19.2,16.4 21.4,25 14,20.2 6.6,25 8.8,16.4 2,10.8 10.8,10.2"
            fill="#FFCD00"
            stroke="#DA251D"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );

    default:
      return null;
  }
}

export function SeasonalLogo({ children }: SeasonalLogoProps) {
  const { active } = useSeasonal();
  const showAccessory = Boolean(active && active.event.decor_config.logoAccessory);

  return (
    <div className="relative inline-flex items-center overflow-visible">
      {children}
      {showAccessory && active ? renderLogoAccessory(active.event.event_key) : null}
    </div>
  );
}
