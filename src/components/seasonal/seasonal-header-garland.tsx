'use client';

import Link from 'next/link';
import { Eye, X } from 'lucide-react';
import { useSeasonal } from './seasonal-context';

/**
 * Dignified Vietnamese National Flag SVG strictly adhering to 2:3 ratio (width 30, height 20)
 * with an upright 5-pointed gold star (#FFCD00) centered on red field (#DA251D).
 */
function VietnamFlagSvg({ x, y, width = 30 }: { x: number; y: number; width?: number }) {
  const height = (width * 2) / 3; // Exact 2:3 aspect ratio
  const cx = x + width / 2;
  const cy = y + height / 2;
  const outerR = height * 0.3;
  const innerR = outerR * 0.382;
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    // Start at -90 deg so top point points strictly upward
    const rad = ((-90 + i * 36) * Math.PI) / 180;
    points.push(`${(cx + r * Math.cos(rad)).toFixed(2)},${(cy + r * Math.sin(rad)).toFixed(2)}`);
  }

  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill="#DA251D" stroke="#111111" strokeWidth="0.6" />
      <polygon points={points.join(' ')} fill="#FFCD00" />
    </g>
  );
}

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
                  style={shouldAnimate ? { animationDelay: `${(idx % 4) * 0.65}s` } : undefined}
                />
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  if (key === 'lunar_new_year') {
    // Red traditional lanterns at both top corners below header
    const lantern = (
      <svg viewBox="0 0 40 52" className="w-8 md:w-10 h-auto">
        <line x1="20" y1="0" x2="20" y2="8" stroke="#111111" strokeWidth="1.5" />
        <rect x="13" y="8" width="14" height="4" fill="#EAB308" stroke="#111111" strokeWidth="1" />
        <ellipse cx="20" cy="24" rx="14" ry="12" fill="#C62828" stroke="#111111" strokeWidth="1.4" />
        <ellipse cx="20" cy="24" rx="7" ry="12" fill="none" stroke="#EAB308" strokeWidth="1" />
        <rect x="13" y="36" width="14" height="4" fill="#EAB308" stroke="#111111" strokeWidth="1" />
        <line x1="17" y1="40" x2="17" y2="50" stroke="#C62828" strokeWidth="1.6" />
        <line x1="20" y1="40" x2="20" y2="52" stroke="#EAB308" strokeWidth="1.6" />
        <line x1="23" y1="40" x2="23" y2="50" stroke="#C62828" strokeWidth="1.6" />
      </svg>
    );
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none relative w-full h-0 overflow-visible z-20"
      >
        <div className="absolute left-3 md:left-6 top-0">{lantern}</div>
        <div className="absolute right-3 md:right-6 top-0">{lantern}</div>
      </div>
    );
  }

  if (key === 'reunification' || key === 'national_day') {
    // Dignified bunting with exact 2:3 Vietnamese national flags (upright star, unobstructed)
    const flagPositions = [40, 180, 320, 460, 600, 740, 880, 1020, 1130];
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none w-full overflow-hidden h-8 relative bg-paper/95 border-t border-ink/15"
      >
        <svg viewBox="0 0 1200 32" preserveAspectRatio="xMidYMid meet" className="w-full h-full">
          <line x1="0" y1="4" x2="1200" y2="4" stroke="#111111" strokeWidth="1.2" />
          {flagPositions.map((fx) => (
            <g key={fx}>
              <line x1={fx + 15} y1="4" x2={fx + 15} y2="7" stroke="#111111" strokeWidth="1" />
              <VietnamFlagSvg x={fx} y={7} width={30} />
            </g>
          ))}
        </svg>
      </div>
    );
  }

  if (key === 'new_year') {
    // Minimal editorial gold-red pennant strip
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none w-full overflow-hidden h-4 relative"
      >
        <svg viewBox="0 0 1200 18" preserveAspectRatio="none" className="w-full h-full">
          <line x1="0" y1="2" x2="1200" y2="2" stroke="#111111" strokeWidth="1.2" />
          {Array.from({ length: 24 }, (_, idx) => {
            const x = idx * 50 + 8;
            const fill = idx % 2 === 0 ? '#C88A1E' : '#D43B2C';
            return (
              <polygon
                key={idx}
                points={`${x},2 ${x + 30},2 ${x + 15},15`}
                fill={fill}
                stroke="#111111"
                strokeWidth="0.8"
              />
            );
          })}
        </svg>
      </div>
    );
  }

  if (key === 'mid_autumn') {
    // Warm star lantern accents at both corners
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none relative w-full h-0 overflow-visible z-20"
      >
        {['left-4 md:left-8', 'right-4 md:right-8'].map((pos, idx) => (
          <div key={idx} className={`absolute ${pos} top-0`}>
            <svg viewBox="0 0 36 44" className="w-7 md:w-8 h-auto">
              <line x1="18" y1="0" x2="18" y2="8" stroke="#111111" strokeWidth="1.2" />
              <circle cx="18" cy="22" r="13" fill="#FFFBEB" stroke="#C26D1F" strokeWidth="1.4" />
              <polygon
                points="18,10 21,18 29,18.5 22.8,23.5 24.8,31.5 18,27 11.2,31.5 13.2,23.5 7,18.5 15,18"
                fill="#EAB308"
                stroke="#B83020"
                strokeWidth="1.2"
              />
            </svg>
          </div>
        ))}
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
