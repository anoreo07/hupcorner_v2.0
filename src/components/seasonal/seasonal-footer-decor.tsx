'use client';

import { useSeasonal } from './seasonal-context';

/**
 * Editorial SVG illustrations tucked into the footer corner (non-intrusive, pointer-events-none).
 * Every event has custom original SVG artwork matching the paper/ink/editorial palette.
 */
export function SeasonalFooterDecor() {
  const { active } = useSeasonal();
  if (!active || !active.event.decor_config.footerDecor) return null;

  const key = active.event.event_key;

  if (key === 'christmas') {
    return (
      <div aria-hidden="true" className="pointer-events-none select-none flex items-end justify-end">
        <svg viewBox="0 0 110 86" className="w-24 md:w-28 h-auto">
          <polygon
            points="44,4 46.5,11 54,11 48,15.5 50.2,22.5 44,18 37.8,22.5 40,15.5 34,11 41.5,11"
            fill="#EAB308"
            stroke="#111111"
            strokeWidth="1.2"
          />
          <polygon points="44,18 26,42 62,42" fill="#1F6F4A" stroke="#111111" strokeWidth="1.5" strokeLinejoin="round" />
          <polygon points="44,32 21,58 67,58" fill="#185C3C" stroke="#111111" strokeWidth="1.5" strokeLinejoin="round" />
          <polygon points="44,46 16,74 72,74" fill="#144E32" stroke="#111111" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="40" cy="36" r="2.3" fill="#D43B2C" />
          <circle cx="50" cy="48" r="2.3" fill="#EAB308" />
          <circle cx="34" cy="54" r="2.3" fill="#F7F5F1" />
          <circle cx="54" cy="64" r="2.5" fill="#D43B2C" />
          <circle cx="38" cy="67" r="2.3" fill="#EAB308" />
          <rect x="39" y="74" width="10" height="10" fill="#6B4423" stroke="#111111" strokeWidth="1.4" />
          <rect x="68" y="64" width="22" height="20" fill="#D43B2C" stroke="#111111" strokeWidth="1.5" />
          <line x1="79" y1="64" x2="79" y2="84" stroke="#F7F5F1" strokeWidth="2.5" />
          <line x1="68" y1="74" x2="90" y2="74" stroke="#F7F5F1" strokeWidth="2.5" />
          <path d="M79,64 C75,58 72,62 79,64 C86,62 83,58 79,64" fill="none" stroke="#111111" strokeWidth="1.4" />
          <rect x="92" y="71" width="14" height="13" fill="#EAB308" stroke="#111111" strokeWidth="1.4" />
          <line x1="99" y1="71" x2="99" y2="84" stroke="#D43B2C" strokeWidth="2" />
          <line x1="92" y1="77" x2="106" y2="77" stroke="#D43B2C" strokeWidth="2" />
        </svg>
      </div>
    );
  }

  if (key === 'winter') {
    // Steaming hot tea cup for Hanoi winter
    return (
      <div aria-hidden="true" className="pointer-events-none select-none flex items-end justify-end">
        <svg viewBox="0 0 84 74" className="w-20 h-auto">
          {/* Gentle steam */}
          <path d="M30 22 Q26 14 32 8" fill="none" stroke="#4A5D73" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M40 20 Q36 11 42 4" fill="none" stroke="#4A5D73" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M50 22 Q46 14 52 8" fill="none" stroke="#4A5D73" strokeWidth="1.6" strokeLinecap="round" />
          {/* Cup body */}
          <path d="M20 28 L60 28 L56 58 Q55 62 40 62 Q25 62 24 58 Z" fill="#F7F5F1" stroke="#111111" strokeWidth="1.6" />
          <rect x="23" y="31" width="34" height="5" fill="#A16207" opacity="0.65" />
          {/* Handle */}
          <path d="M59 34 C71 34, 71 52, 57 52" fill="none" stroke="#111111" strokeWidth="2" />
          {/* Saucer */}
          <ellipse cx="40" cy="64" rx="28" ry="4" fill="#E8E4DE" stroke="#111111" strokeWidth="1.5" />
        </svg>
      </div>
    );
  }

  if (key === 'summer') {
    // Ocean waves illustration
    return (
      <div aria-hidden="true" className="pointer-events-none select-none flex items-end justify-end">
        <svg viewBox="0 0 130 42" className="w-32 h-auto">
          <circle cx="106" cy="12" r="8" fill="#F59E0B" stroke="#111111" strokeWidth="1.3" />
          <path
            d="M2 28 Q16 18 30 28 T58 28 T86 28 T114 28 L128 28 L128 40 L2 40 Z"
            fill="#0284C7"
            fillOpacity="0.22"
            stroke="#0369A1"
            strokeWidth="1.5"
          />
          <path
            d="M6 34 Q20 26 34 34 T62 34 T90 34 T118 34"
            fill="none"
            stroke="#0284C7"
            strokeWidth="1.4"
          />
        </svg>
      </div>
    );
  }

  if (key === 'mid_autumn') {
    // Mooncake illustration
    return (
      <div aria-hidden="true" className="pointer-events-none select-none flex items-end justify-end">
        <svg viewBox="0 0 84 64" className="w-20 h-auto">
          <ellipse cx="42" cy="54" rx="34" ry="6" fill="#E8E4DE" stroke="#111111" strokeWidth="1.4" />
          <rect x="20" y="18" width="44" height="34" rx="10" fill="#C26D1F" stroke="#111111" strokeWidth="1.6" />
          <rect x="25" y="23" width="34" height="24" rx="6" fill="none" stroke="#FDE68A" strokeWidth="1.3" />
          <circle cx="42" cy="35" r="7" fill="none" stroke="#FDE68A" strokeWidth="1.3" />
          <text x="42" y="38.5" textAnchor="middle" fontSize="9" fill="#FDE68A" fontFamily="serif" fontWeight="bold">
            Thu
          </text>
        </svg>
      </div>
    );
  }

  if (key === 'national_day') {
    // Dignified Lotus flower illustration
    return (
      <div aria-hidden="true" className="pointer-events-none select-none flex items-end justify-end">
        <svg viewBox="0 0 100 66" className="w-24 h-auto">
          {/* Leaves */}
          <ellipse cx="50" cy="56" rx="36" ry="7" fill="#15803D" fillOpacity="0.3" stroke="#14532D" strokeWidth="1.3" />
          {/* Outer petals */}
          <path d="M50 52 C28 50, 14 34, 20 24 C30 28, 42 38, 50 52 Z" fill="#F472B6" stroke="#111111" strokeWidth="1.3" />
          <path d="M50 52 C72 50, 86 34, 80 24 C70 28, 58 38, 50 52 Z" fill="#F472B6" stroke="#111111" strokeWidth="1.3" />
          {/* Inner petals */}
          <path d="M50 52 C36 42, 32 22, 38 14 C44 22, 48 34, 50 52 Z" fill="#EC4899" stroke="#111111" strokeWidth="1.3" />
          <path d="M50 52 C64 42, 68 22, 62 14 C56 22, 52 34, 50 52 Z" fill="#EC4899" stroke="#111111" strokeWidth="1.3" />
          {/* Center petal */}
          <path d="M50 52 C42 36, 44 16, 50 8 C56 16, 58 36, 50 52 Z" fill="#FBCFE8" stroke="#111111" strokeWidth="1.3" />
          {/* Golden stamen */}
          <circle cx="50" cy="44" r="4" fill="#FFCD00" stroke="#111111" strokeWidth="1" />
        </svg>
      </div>
    );
  }

  if (key === 'lunar_new_year') {
    // Mini Banh Chung & apricot blossom branch
    return (
      <div aria-hidden="true" className="pointer-events-none select-none flex items-end justify-end">
        <svg viewBox="0 0 88 66" className="w-20 h-auto">
          <rect x="20" y="18" width="44" height="40" fill="#1F6F4A" stroke="#111111" strokeWidth="1.6" />
          <line x1="20" y1="31" x2="64" y2="31" stroke="#EAB308" strokeWidth="2.2" />
          <line x1="20" y1="45" x2="64" y2="45" stroke="#EAB308" strokeWidth="2.2" />
          <line x1="34" y1="18" x2="34" y2="58" stroke="#EAB308" strokeWidth="2.2" />
          <line x1="50" y1="18" x2="50" y2="58" stroke="#EAB308" strokeWidth="2.2" />
          <circle cx="72" cy="24" r="5" fill="#FACC15" stroke="#B83020" strokeWidth="1.2" />
          <circle cx="78" cy="36" r="4" fill="#F48FB1" stroke="#B83020" strokeWidth="1.2" />
        </svg>
      </div>
    );
  }

  return null;
}
