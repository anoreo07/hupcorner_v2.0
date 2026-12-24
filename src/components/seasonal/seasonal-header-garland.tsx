'use client';

import Link from 'next/link';
import { Eye, X } from 'lucide-react';
import { useSeasonal } from './seasonal-context';

/**
 * Renders decorative garland below the main header bar & snow cap on top edge of ticker,
 * plus a private Admin Preview notice banner when previewing.
 */
export function SeasonalHeaderGarland() {
  const { active, shouldAnimate } = useSeasonal();
  if (!active || !active.event.decor_config.headerGarland) return null;

  const key = active.event.event_key;

  if (key === 'christmas') {
    const bulbs = [
      '#D43B2C', '#EAB308', '#15803D', '#2563EB', '#D43B2C',
      '#EAB308', '#15803D', '#D43B2C', '#2563EB', '#EAB308',
      '#15803D', '#D43B2C', '#EAB308', '#15803D', '#2563EB',
      '#D43B2C',
    ];
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none w-full overflow-hidden h-5 relative -mt-px z-10"
      >
        <svg viewBox="0 0 1200 24" preserveAspectRatio="none" className="w-full h-full">
          {/* Gentle scalloped wire */}
          <path
            d="M0,2 Q75,14 150,2 T300,2 T450,2 T600,2 T750,2 T900,2 T1050,2 T1200,2"
            fill="none"
            stroke="#222222"
            strokeWidth="1.5"
          />
          {bulbs.map((color, idx) => {
            const x = 38 + idx * 74;
            const y = idx % 2 === 0 ? 11 : 8;
            return (
              <g key={idx}>
                <rect x={x - 2} y={y - 3} width="4" height="3" fill="#222222" />
                <circle
                  cx={x}
                  cy={y + 3}
                  r="4"
                  fill={color}
                  stroke="#111111"
                  strokeWidth="0.8"
                  className={shouldAnimate ? 'seasonal-motion seasonal-twinkle' : ''}
                  style={
                    shouldAnimate
                      ? { animationDelay: `${(idx % 4) * 0.65}s` }
                      : undefined
                  }
                />
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  return null;
}

export function SeasonalTickerSnowCap() {
  const { active } = useSeasonal();
  if (!active || !active.event.decor_config.tickerSnow) return null;
  if (active.event.event_key !== 'christmas') return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute top-0 left-0 right-0 h-[7px] overflow-hidden z-10"
    >
      <svg viewBox="0 0 1200 10" preserveAspectRatio="none" className="w-full h-full">
        <path
          d="M0,0 L1200,0 L1200,4 Q1160,9 1120,4 T1040,5 T960,3 T880,6 T800,3 T720,7 T640,4 T560,6 T480,3 T400,6 T320,4 T240,7 T160,3 T80,6 T0,4 Z"
          fill="#FFFFFF"
          fillOpacity="0.92"
        />
      </svg>
    </div>
  );
}

export function SeasonalAdminPreviewBanner() {
  const { rawActive, isPreview, exitPreview } = useSeasonal();
  if (!isPreview || !rawActive) return null;

  return (
    <div className="bg-ink text-paper border-b border-red px-4 py-2 text-xs font-mono flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <Eye size={14} className="text-red shrink-0" />
        <span className="uppercase tracking-[0.12em]">
          Chế độ xem trước Admin: <strong className="text-red-light">{rawActive.event.name}</strong> (chỉ bạn thấy)
        </span>
      </div>
      <div className="flex items-center gap-3">
        <Link
          href="/admin/events"
          className="underline underline-offset-4 hover:text-red-light transition-colors uppercase tracking-wider"
        >
          Quay lại Mùa sự kiện
        </Link>
        <button
          type="button"
          onClick={exitPreview}
          className="inline-flex items-center gap-1 px-2 py-0.5 border border-paper/40 hover:border-red hover:text-red-light transition-colors uppercase tracking-wider"
        >
          <X size={12} /> Thoát xem trước
        </button>
      </div>
    </div>
  );
}
