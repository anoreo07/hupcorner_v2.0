'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSeasonal } from './seasonal-context';
import { PixelSprite } from './pixel-sprite';
import { getSpriteBottomTrim } from '@/lib/seasonal/sprites';

/**
 * Mobile (<768px) seasonal mascot perched on the top outer edge of the "Giờ Hà Nội" card.
 * - Feet touch the exact card top edge (or stand on top of the snow drift when clockSnow is active).
 * - Never covers text inside the card, never draggable (so vertical page scrolling is never blocked).
 * - 100% data-driven from active.resolvedScene.mobileClockMascot (zero event-name checks).
 */
export function SeasonalMobileClockMascot() {
  const { active, shouldAnimate } = useSeasonal();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const mascotRef = useRef<HTMLDivElement | null>(null);
  const flipRef = useRef<HTMLDivElement | null>(null);
  const [shaking, setShaking] = useState(false);

  const mascot = active?.resolvedScene?.mobileClockMascot;
  const hasSnow = Boolean(active?.resolvedScene?.clockSnow);
  const hasCompanion = Boolean(mascot?.rightCompanion);

  useEffect(() => {
    if (!mascot) return;
    const isMoving =
      shouldAnimate &&
      (mascot.motion === 'walk' || mascot.motion === 'hop' || mascot.motion === 'sideways');

    const el = mascotRef.current;
    const flipEl = flipRef.current;
    if (!el) return;

    if (!isMoving) {
      el.style.transform = 'translate3d(14px, 0px, 0)';
      if (flipEl) flipEl.style.transform = 'scaleX(1)';
      return;
    }

    let x = 16;
    let dir: -1 | 1 = 1;
    let phase = 0;
    const speed = mascot.motion === 'hop' ? 0.45 : 0.36;
    let rafId = 0;
    let paused = document.hidden;

    const tick = () => {
      if (paused) return;
      const trackW = trackRef.current?.clientWidth || 260;
      const rightMargin = hasCompanion ? 56 : 16;
      const maxX = Math.max(20, trackW - rightMargin - 24);
      const minX = 12;

      x += speed * dir;
      if (x <= minX) {
        x = minX;
        dir = 1;
      } else if (x >= maxX) {
        x = maxX;
        dir = -1;
      }

      phase += mascot.motion === 'hop' ? 0.09 : 0.06;
      const hopY =
        mascot.motion === 'hop'
          ? -Math.round((Math.abs(Math.sin(phase)) * 8) / 2) * 2
          : 0;

      el.style.transform = `translate3d(${Math.round(x)}px, ${hopY}px, 0)`;
      if (flipEl) {
        const shouldFlip = mascot.motion !== 'sideways' && dir === 1;
        flipEl.style.transform = shouldFlip ? 'scaleX(-1)' : 'scaleX(1)';
      }

      rafId = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(rafId);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    if (!paused) rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [mascot, shouldAnimate, hasCompanion]);

  if (!active || !mascot || !active.event.decor_config.clockDecor) return null;

  // Stand flush on top border, or perched on top of the snow drift when clockSnow is true
  const bottomPosClass = hasSnow ? 'bottom-[calc(100%+5px)]' : 'bottom-full';
  const bounceClass =
    shouldAnimate && (mascot.motion === 'bounce' || mascot.motion === 'walk' || mascot.motion === 'sideways')
      ? 'seasonal-pixel-bounce'
      : '';

  const openEnvelope = (triggerEl: HTMLElement) => {
    setShaking(true);
    window.setTimeout(() => {
      setShaking(false);
      window.dispatchEvent(new CustomEvent('hup-open-lucky-envelope', { detail: { trigger: triggerEl } }));
    }, shouldAnimate ? 220 : 0);
  };

  const bottomTrim = getSpriteBottomTrim(mascot.sprite) * 2;

  return (
    <div
      ref={trackRef}
      className={`md:hidden pointer-events-none select-none absolute left-0 right-0 ${bottomPosClass} h-[38px] overflow-visible z-20`}
    >
      {/* Primary mobile mascot perched on card top edge */}
      {mascot.flagpole ? (
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-4 flex items-start"
        >
          <div className="w-[2px] h-[34px] bg-[#222222] relative shrink-0">
            <span className="block w-[4px] h-[4px] bg-[#C9A227] -ml-[1px] -mt-[2px]" />
          </div>
          <div className="mt-[2px] -ml-[1px] shadow-[0_1px_2px_rgba(0,0,0,0.18)]">
            <PixelSprite name={mascot.sprite} vectorHeight={18} />
          </div>
        </div>
      ) : (
        <div
          ref={mascotRef}
          aria-hidden="true"
          className="absolute bottom-0 left-0 will-change-transform"
          style={{
            transform: 'translate3d(16px, 0px, 0)',
            marginBottom: bottomTrim > 0 ? `-${bottomTrim}px` : undefined,
          }}
        >
          <div ref={flipRef}>
            <div className={`relative ${bounceClass}`}>
              {mascot.hat && (
                <div className="absolute -top-[12px] left-[2px] pointer-events-none">
                  <PixelSprite name={mascot.hat} scale={2} />
                </div>
              )}
              <PixelSprite name={mascot.sprite} scale={2} />
            </div>
          </div>
        </div>
      )}

      {/* Optional static right-corner companion (e.g. clickable lucky red envelope for Lunar New Year) */}
      {mascot.rightCompanion && (
        mascot.rightCompanion.interactiveAction === 'lucky-envelope' ? (
          <button
            type="button"
            aria-label="Mở bao lì xì"
            onClick={(e) => openEnvelope(e.currentTarget)}
            className="pointer-events-auto cursor-pointer absolute bottom-0 right-2 min-w-[40px] min-h-[40px] flex items-end justify-center bg-transparent border-0 p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red"
          >
            <div className={shaking ? 'seasonal-envelope-shake' : ''}>
              <PixelSprite name={mascot.rightCompanion.sprite} scale={2} />
            </div>
          </button>
        ) : (
          <div aria-hidden="true" className="absolute bottom-0 right-3">
            <PixelSprite name={mascot.rightCompanion.sprite} scale={2} />
          </div>
        )
      )}
    </div>
  );
}
