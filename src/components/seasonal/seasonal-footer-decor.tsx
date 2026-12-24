'use client';

import { useSeasonal } from './seasonal-context';

/**
 * Editorial SVG illustrations tucked into the footer corner (non-intrusive, pointer-events-none).
 */
export function SeasonalFooterDecor() {
  const { active } = useSeasonal();
  if (!active || !active.event.decor_config.footerDecor) return null;

  const key = active.event.event_key;

  if (key === 'christmas') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none flex items-end justify-end gap-2"
      >
        {/* Small Christmas Tree + Gift Boxes */}
        <svg viewBox="0 0 110 86" className="w-24 md:w-28 h-auto">
          {/* Star */}
          <polygon
            points="44,4 46.5,11 54,11 48,15.5 50.2,22.5 44,18 37.8,22.5 40,15.5 34,11 41.5,11"
            fill="#EAB308"
            stroke="#111111"
            strokeWidth="1.2"
          />
          {/* Tree layers */}
          <polygon points="44,18 26,42 62,42" fill="#1F6F4A" stroke="#111111" strokeWidth="1.5" strokeLinejoin="round" />
          <polygon points="44,32 21,58 67,58" fill="#185C3C" stroke="#111111" strokeWidth="1.5" strokeLinejoin="round" />
          <polygon points="44,46 16,74 72,74" fill="#144E32" stroke="#111111" strokeWidth="1.5" strokeLinejoin="round" />
          {/* Ornaments */}
          <circle cx="40" cy="36" r="2.3" fill="#D43B2C" />
          <circle cx="50" cy="48" r="2.3" fill="#EAB308" />
          <circle cx="34" cy="54" r="2.3" fill="#F7F5F1" />
          <circle cx="54" cy="64" r="2.5" fill="#D43B2C" />
          <circle cx="38" cy="67" r="2.3" fill="#EAB308" />
          {/* Trunk */}
          <rect x="39" y="74" width="10" height="10" fill="#6B4423" stroke="#111111" strokeWidth="1.4" />
          {/* Gift box 1 (red) */}
          <rect x="68" y="64" width="22" height="20" fill="#D43B2C" stroke="#111111" strokeWidth="1.5" />
          <line x1="79" y1="64" x2="79" y2="84" stroke="#F7F5F1" strokeWidth="2.5" />
          <line x1="68" y1="74" x2="90" y2="74" stroke="#F7F5F1" strokeWidth="2.5" />
          <path d="M79,64 C75,58 72,62 79,64 C86,62 83,58 79,64" fill="none" stroke="#111111" strokeWidth="1.4" />
          {/* Gift box 2 (gold) */}
          <rect x="92" y="71" width="14" height="13" fill="#EAB308" stroke="#111111" strokeWidth="1.4" />
          <line x1="99" y1="71" x2="99" y2="84" stroke="#D43B2C" strokeWidth="2" />
          <line x1="92" y1="77" x2="106" y2="77" stroke="#D43B2C" strokeWidth="2" />
        </svg>
      </div>
    );
  }

  return null;
}
