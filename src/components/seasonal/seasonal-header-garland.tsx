'use client';

import Link from 'next/link';
import { Eye, X } from 'lucide-react';
import { useSeasonal } from './seasonal-context';
import { PixelSprite } from './pixel-sprite';

const BULB_PALETTE = ['#D43B2C', '#C9A227', '#2F6B4F'];
const BULB_DURATIONS = ['3.4s', '4.3s', '3.9s', '4.9s', '3.6s'];

/**
 * Zero-height absolute garland suspended flush along the bottom edge of the black ticker bar.
 * 100% data-driven from active.resolvedScene (no event-name checks).
 * If a preset has no scene garland configured, falls back to classic 3-color bulbs when headerGarland is true.
 */
export function SeasonalHeaderGarland() {
  const { active, shouldAnimate } = useSeasonal();
  if (!active) return null;

  const scene = active.resolvedScene;
  const garlandSprites = scene?.garland ?? [];
  const garlandPattern = scene?.garlandPattern ?? [];
  const style = scene?.garlandStyle;
  const hasSceneGarland = Boolean(style || garlandSprites.length > 0 || garlandPattern.length > 0);

  if (!hasSceneGarland && !active.event.decor_config.headerGarland) {
    return null;
  }

  // Mode 0: Mixed sprite + alternating bulb rhythm (e.g. star, bell, red bulb, star, pill, green bulb)
  if (style === 'pattern' && garlandPattern.length > 0) {
    const count = 36;
    let bulbOrder = 0;
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute left-0 right-0 top-full h-[26px] overflow-hidden z-20 flex flex-nowrap items-start"
      >
        {Array.from({ length: count }, (_, idx) => {
          const item = garlandPattern[idx % garlandPattern.length];
          const isBulb = item.kind === 'bulb';
          const currentBulbIdx = isBulb ? bulbOrder++ : 0;

          return (
            <div key={idx} className="relative w-[62px] h-[26px] shrink-0 flex justify-center">
              <svg
                viewBox="0 0 62 14"
                className="absolute left-0 top-0 w-[62px] h-[14px] overflow-visible"
              >
                <path
                  d="M0,1 Q31,9 62,1"
                  fill="none"
                  stroke="#222222"
                  strokeWidth="1.05"
                  strokeOpacity="0.72"
                />
                {isBulb && (
                  <>
                    <rect x="29.5" y="4.2" width="3" height="2.4" fill="#222222" />
                    <circle
                      cx="31"
                      cy="9.2"
                      r="3.1"
                      fill={item.color}
                      className={shouldAnimate ? 'seasonal-motion seasonal-bulb-slow' : ''}
                      style={
                        shouldAnimate
                          ? {
                              animationDuration: '4.6s',
                              animationDelay: currentBulbIdx % 2 === 0 ? '0s' : '2.3s',
                            }
                          : undefined
                      }
                    />
                  </>
                )}
              </svg>
              {!isBulb && (
                <div className="relative z-10 mt-[3px]">
                  <PixelSprite name={item.sprite} scale={2} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // Mode 1: CSS red/gold triangular pennants (2/9 National Day — never repeats national flag)
  if (style === 'pennant-vn') {
    const count = 48;
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute left-0 right-0 top-full h-[16px] overflow-hidden z-20 flex flex-nowrap items-start"
      >
        <div className="absolute left-0 right-0 top-0 h-[1.5px] bg-[#222222]/80" />
        {Array.from({ length: count }, (_, idx) => {
          const isRed = idx % 2 === 0;
          return (
            <div key={idx} className="w-[44px] h-[16px] shrink-0 flex justify-center pt-[1px]">
              <span
                className="block w-[20px] h-[12px]"
                style={{
                  backgroundColor: isRed ? '#DA251D' : '#FFCD00',
                  clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
                }}
              />
            </div>
          );
        })}
      </div>
    );
  }

  // Mode 2: Pixel sprites alternating with CSS red/gold pennants (30/4)
  if (style === 'hibiscus-pennant') {
    const count = 34;
    const spriteName = garlandSprites[0];
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute left-0 right-0 top-full h-[24px] overflow-hidden z-20 flex flex-nowrap items-start"
      >
        <div className="absolute left-0 right-0 top-0 h-[1.5px] bg-[#222222]/80" />
        {Array.from({ length: count }, (_, idx) => {
          const showSprite = spriteName && idx % 3 === 1;
          const isRed = idx % 2 === 0;
          return (
            <div key={idx} className="w-[64px] h-[24px] shrink-0 flex justify-center pt-[2px]">
              {showSprite ? (
                <PixelSprite name={spriteName} scale={2} />
              ) : (
                <span
                  className="block w-[20px] h-[12px]"
                  style={{
                    backgroundColor: isRed ? '#DA251D' : '#FFCD00',
                    clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // Mode 3: Pure pixel sprite garland (New Year, Lunar New Year, Mid-Autumn, Summer, Winter)
  if (style === 'sprites' && garlandSprites.length > 0) {
    const count = 32;
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute left-0 right-0 top-full h-[28px] overflow-hidden z-20 flex flex-nowrap items-start"
      >
        {Array.from({ length: count }, (_, idx) => {
          const spriteName = garlandSprites[idx % garlandSprites.length];
          return (
            <div key={idx} className="relative w-[72px] h-[28px] shrink-0 flex justify-center">
              <svg
                viewBox="0 0 72 10"
                className="absolute left-0 right-0 top-0 w-[72px] h-[10px] overflow-visible"
              >
                <path
                  d="M0,1 Q36,8 72,1"
                  fill="none"
                  stroke="#222222"
                  strokeWidth="1"
                  strokeOpacity="0.65"
                />
              </svg>
              <div className="relative z-10 mt-[3px]">
                <PixelSprite name={spriteName} scale={2} />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Mode 4 (default & 'bulbs-with-sprites'): Classic scalloped light bulbs, optionally interspersed with sprites
  const segmentCount = 34;
  const includeSprites = style === 'bulbs-with-sprites' && garlandSprites.length > 0;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute left-0 right-0 top-full ${
        includeSprites ? 'h-[24px]' : 'h-[15px]'
      } overflow-hidden z-20 flex flex-nowrap items-start`}
    >
      {Array.from({ length: segmentCount }, (_, idx) => {
        const showSprite = includeSprites && idx % 3 === 1;
        const color = BULB_PALETTE[idx % BULB_PALETTE.length];
        const spriteName = includeSprites ? garlandSprites[idx % garlandSprites.length] : null;

        return (
          <div key={idx} className="relative w-[64px] h-full shrink-0 flex justify-center">
            <svg
              viewBox="0 0 64 15"
              className="absolute left-0 top-0 w-[64px] h-[15px] overflow-visible"
            >
              <path
                d="M0,1 Q32,10 64,1"
                fill="none"
                stroke="#222222"
                strokeWidth="1.1"
                strokeOpacity="0.82"
              />
              {!showSprite && (
                <>
                  <rect x="30.7" y="4.5" width="2.6" height="2.2" fill="#222222" />
                  <circle
                    cx="32"
                    cy="9"
                    r="2.7"
                    fill={color}
                    className={shouldAnimate ? 'seasonal-motion seasonal-twinkle' : ''}
                    style={
                      shouldAnimate
                        ? {
                            animationDuration: BULB_DURATIONS[idx % BULB_DURATIONS.length],
                            animationDelay: `${((idx * 0.79) % 4.1).toFixed(2)}s`,
                          }
                        : undefined
                    }
                  />
                </>
              )}
            </svg>
            {showSprite && spriteName && (
              <div className="relative z-10 mt-[3px]">
                <PixelSprite name={spriteName} scale={2} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function SeasonalTickerSnowCap() {
  return null;
}

export function SeasonalTickerSeparator({ fallbackColor = '#D43B2C' }: { fallbackColor?: string }) {
  const { active } = useSeasonal();
  if (active?.resolvedScene?.tickerSeparator === 'snowflake-gold') {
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
          Chế độ xem trước: <strong className="text-red-light">{rawActive.event.name}</strong>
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
