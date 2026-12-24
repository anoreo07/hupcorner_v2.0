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
    const palette = ['#D43B2C', '#C9A227', '#2F6B4F'];
    const durations = ['3.4s', '4.3s', '3.9s', '4.9s', '3.6s'];
    const segmentCount = 34; // 34 * 64px = 2176px, clipped cleanly to viewport width (375 / 768 / 1440+)

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute left-0 right-0 top-full h-[15px] overflow-hidden z-20 flex flex-nowrap"
      >
        {Array.from({ length: segmentCount }, (_, idx) => {
          const color = palette[idx % 3];
          return (
            <svg
              key={idx}
              viewBox="0 0 64 15"
              className="w-[64px] h-[15px] shrink-0 overflow-visible"
            >
              {/* Delicate scalloped wire flush against bottom edge of black ticker */}
              <path
                d="M0,1 Q32,10 64,1"
                fill="none"
                stroke="#222222"
                strokeWidth="1.1"
                strokeOpacity="0.82"
              />
              {/* Socket */}
              <rect x="30.7" y="4.5" width="2.6" height="2.2" fill="#222222" />
              {/* Small round bulb (never stretched at any viewport width) */}
              <circle
                cx="32"
                cy="9"
                r="2.7"
                fill={color}
                className={shouldAnimate ? 'seasonal-motion seasonal-twinkle' : ''}
                style={
                  shouldAnimate
                    ? {
                        animationDuration: durations[idx % durations.length],
                        animationDelay: `${((idx * 0.79) % 4.1).toFixed(2)}s`,
                      }
                    : undefined
                }
              />
            </svg>
          );
        })}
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
  // Intentionally removed white snow overlay on top of the black ticker bar for Christmas
  return null;
}

export function SeasonalTickerSeparator({ fallbackColor = '#D43B2C' }: { fallbackColor?: string }) {
  const { active } = useSeasonal();
  if (active && active.event.event_key === 'christmas') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="inline-block w-3 h-3 shrink-0"
      >
        <g stroke="#C9A227" strokeWidth="1.35" strokeLinecap="round">
          <line x1="8" y1="1.5" x2="8" y2="14.5" />
          <line x1="2.4" y1="4.75" x2="13.6" y2="11.25" />
          <line x1="13.6" y1="4.75" x2="2.4" y2="11.25" />
          <line x1="6.4" y1="3.4" x2="8" y2="4.8" />
          <line x1="9.6" y1="3.4" x2="8" y2="4.8" />
          <line x1="6.4" y1="12.6" x2="8" y2="11.2" />
          <line x1="9.6" y1="12.6" x2="8" y2="11.2" />
        </g>
      </svg>
    );
  }
  return <span style={{ color: fallbackColor }}>■</span>;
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
