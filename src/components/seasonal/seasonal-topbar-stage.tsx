'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSeasonal } from './seasonal-context';
import { PixelSprite } from './pixel-sprite';
import type { SceneActor, SceneProp } from '@/lib/seasonal/types';

interface SeasonalTopbarStageProps {
  barRef: React.RefObject<HTMLDivElement | null>;
  leftRef: React.RefObject<HTMLDivElement | null>;
  rightRef: React.RefObject<HTMLDivElement | null>;
}

interface ActorRuntime {
  id: string;
  spec: SceneActor;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: -1 | 1; // -1 = left (native sprite facing), +1 = right (scaleX(-1))
  phase: number;
  width: number;
  height: number;
  dragging: boolean;
  falling: boolean;
  dragOffsetX: number;
  dragOffsetY: number;
  baseY: number;
  minX: number;
  maxX: number;
}

const MIN_STAGE_WIDTH = 80;
const STAGE_PADDING = 10;

function estimateActorSize(spec: SceneActor): { width: number; height: number } {
  const visualCount = spec.convoy?.length === 2 ? 2 : 1 + (spec.convoy?.length ?? 0);
  return {
    width: visualCount * 32,
    height: 30,
  };
}

function PropItem({
  prop,
  shouldAnimate,
}: {
  prop: SceneProp;
  shouldAnimate: boolean;
}) {
  const anchorClass =
    prop.anchor === 'left'
      ? 'left-2'
      : prop.anchor === 'right'
      ? 'right-2'
      : 'left-1/2 -translate-x-1/2';

  if (prop.flagpole) {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none select-none absolute bottom-0 ${anchorClass} flex items-end z-20`}
      >
        <div className="relative flex items-start">
          {/* Crisp flagpole */}
          <div className="w-[2px] h-[44px] bg-[#222222] relative shrink-0">
            <span className="block w-[4px] h-[4px] bg-[#C9A227] -ml-[1px] -mt-[2px]" />
          </div>
          {/* Dignified 3:2 national flag mounted flush to pole top */}
          <div className="mt-[2px] -ml-[1px] shadow-[0_1px_2px_rgba(0,0,0,0.18)]">
            <PixelSprite name={prop.sprite} vectorHeight={20} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute bottom-0 ${anchorClass} flex flex-col items-center z-10`}
    >
      {/* Pixel steam above hot drink */}
      {prop.pixelSteam && shouldAnimate && (
        <div className="flex items-end gap-[3px] mb-[2px]" aria-hidden="true">
          <span className="w-[3px] h-[3px] bg-[#8FA9C4]/70 seasonal-pixel-steam" />
          <span
            className="w-[3px] h-[3px] bg-[#8FA9C4]/60 seasonal-pixel-steam"
            style={{ animationDelay: '0.45s' }}
          />
          <span
            className="w-[3px] h-[3px] bg-[#8FA9C4]/55 seasonal-pixel-steam"
            style={{ animationDelay: '0.9s' }}
          />
        </div>
      )}

      {/* Optional soft aura for full moon on Rằm tháng 8 */}
      <div
        className="relative"
        style={
          prop.glow
            ? {
                filter: 'drop-shadow(0 0 8px rgba(250, 204, 21, 0.85))',
              }
            : undefined
        }
      >
        <PixelSprite name={prop.sprite} scale={prop.scale} />
      </div>
    </div>
  );
}

/**
 * Topbar pixel stage occupying ONLY the measured empty space between the logo cluster
 * and the right action buttons. Zero added topbar height.
 * 100% data-driven from resolvedScene (no event-name checks).
 */
export function SeasonalTopbarStage({ barRef, leftRef, rightRef }: SeasonalTopbarStageProps) {
  const { active, shouldAnimate } = useSeasonal();
  const scene = active?.resolvedScene;

  const [bounds, setBounds] = useState<{ left: number; width: number; height: number; isMobile: boolean }>({
    left: 0,
    width: 0,
    height: 0,
    isMobile: false,
  });

  // Measure real gap between logo cluster & right buttons on mount and resize
  useEffect(() => {
    const measure = () => {
      const bar = barRef.current;
      const leftEl = leftRef.current;
      const rightEl = rightRef.current;
      if (!bar || !leftEl || !rightEl) return;

      const barRect = bar.getBoundingClientRect();
      const leftRect = leftEl.getBoundingClientRect();
      const rightRect = rightEl.getBoundingClientRect();

      const gapLeft = Math.max(0, leftRect.right - barRect.left + STAGE_PADDING);
      const gapRight = Math.max(gapLeft, rightRect.left - barRect.left - STAGE_PADDING);
      const gapWidth = Math.max(0, Math.floor(gapRight - gapLeft));
      const isMobile = window.innerWidth < 768;

      setBounds((prev) =>
        prev.left === Math.round(gapLeft) &&
        prev.width === gapWidth &&
        prev.height === Math.round(barRect.height) &&
        prev.isMobile === isMobile
          ? prev
          : {
              left: Math.round(gapLeft),
              width: gapWidth,
              height: Math.round(barRect.height),
              isMobile,
            }
      );
    };

    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) {
      if (barRef.current) ro.observe(barRef.current);
      if (leftRef.current) ro.observe(leftRef.current);
      if (rightRef.current) ro.observe(rightRef.current);
    }
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [barRef, leftRef, rightRef, active?.event.event_key]);

  // Expand actor specs into renderable instances (mobile caps to max 1 actor, non-draggable)
  const actorSpecs: Array<{ id: string; spec: SceneActor; index: number }> = [];
  if (scene && shouldAnimate && bounds.width >= MIN_STAGE_WIDTH) {
    let idx = 0;
    for (const actor of scene.actors) {
      const count = bounds.isMobile ? Math.min(1, actor.count) : actor.count;
      for (let i = 0; i < count; i++) {
        if (bounds.isMobile && actorSpecs.length >= 1) break;
        actorSpecs.push({
          id: `${active.event.event_key}-${actor.sprite}-${idx}`,
          spec: bounds.isMobile ? { ...actor, draggable: false } : actor,
          index: idx,
        });
        idx += 1;
      }
      if (bounds.isMobile && actorSpecs.length >= 1) break;
    }
  }

  const runtimeRef = useRef<ActorRuntime[]>([]);
  const nodeMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const flipMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const stageElRef = useRef<HTMLDivElement | null>(null);

  // Key identifying current actor set & stage dimensions
  const actorSignature = `${active?.event.event_key || ''}|${actorSpecs.map((a) => a.id).join(',')}|${bounds.width}|${bounds.height}|${shouldAnimate}`;

  // Shared single requestAnimationFrame loop for all topbar actors
  useEffect(() => {
    if (!shouldAnimate || actorSpecs.length === 0 || bounds.width < MIN_STAGE_WIDTH) {
      runtimeRef.current = [];
      return;
    }

    const stageW = bounds.width;
    const stageH = Math.max(56, bounds.height);

    const runtimes: ActorRuntime[] = actorSpecs.map(({ id, spec, index }) => {
      const { width, height } = estimateActorSize(spec);
      let minX = 6;
      let maxX = Math.max(minX + 4, stageW - width - 6);

      // Keep flying doves clear of solemn national flag pole zone
      if (spec.avoidFlagZone === 'left') {
        minX = Math.min(Math.max(58, Math.round(stageW * 0.16)), maxX);
      } else if (spec.avoidFlagZone === 'center' && stageW > 260) {
        const half = Math.floor(stageW / 2);
        if (index % 2 === 0) {
          minX = 8;
          maxX = Math.max(minX + 10, half - 46 - width);
        } else {
          minX = Math.min(half + 46, maxX);
          maxX = Math.max(minX + 10, stageW - width - 8);
        }
      }

      const span = Math.max(10, maxX - minX);
      const startX = minX + ((index + 0.5) / Math.max(1, actorSpecs.length)) * span;
      const groundY = Math.max(0, stageH - height - 2);
      const isAir = spec.motion === 'fly' || spec.motion === 'drift';
      const baseY = isAir
        ? Math.max(6, Math.min(groundY - 12, 8 + (index % 3) * 8))
        : groundY;

      const baseSpeed = (spec.speed ?? 0.5) * (0.88 + (index % 3) * 0.12);
      const dir: -1 | 1 = index % 2 === 0 ? 1 : -1;

      return {
        id,
        spec,
        x: Math.max(minX, Math.min(maxX, startX)),
        y: baseY,
        vx: baseSpeed * dir,
        vy: 0,
        dir,
        phase: index * 1.7,
        width,
        height,
        dragging: false,
        falling: false,
        dragOffsetX: 0,
        dragOffsetY: 0,
        baseY,
        minX,
        maxX,
      };
    });

    runtimeRef.current = runtimes;

    let rafId = 0;
    let paused = document.hidden;

    const applyTransform = (rt: ActorRuntime) => {
      const el = nodeMapRef.current.get(rt.id);
      if (el) {
        el.style.transform = `translate3d(${Math.round(rt.x)}px, ${Math.round(rt.y)}px, 0)`;
      }
      const flipEl = flipMapRef.current.get(rt.id);
      if (flipEl) {
        // Sideways (crab) and symmetrical non-animal items (balloon, red-envelope) don't need mirror flip
        const shouldFlip =
          rt.spec.motion !== 'sideways' &&
          rt.spec.motion !== 'drift' &&
          rt.dir === 1;
        flipEl.style.transform = shouldFlip ? 'scaleX(-1)' : 'scaleX(1)';
      }
    };

    for (const rt of runtimes) applyTransform(rt);

    const tick = () => {
      if (paused) return;
      const groundFloor = Math.max(0, stageH - 32);

      for (const rt of runtimes) {
        if (rt.dragging) {
          applyTransform(rt);
          continue;
        }

        const isAir = rt.spec.motion === 'fly' || rt.spec.motion === 'drift';

        if (rt.falling) {
          rt.vy += 0.55;
          rt.y += rt.vy;
          if (rt.y >= rt.baseY) {
            rt.y = rt.baseY;
            rt.vy = 0;
            rt.falling = false;
          }
          applyTransform(rt);
          continue;
        }

        rt.phase += rt.spec.motion === 'hop' ? 0.085 : 0.055;
        rt.x += rt.vx;

        if (rt.x <= rt.minX) {
          rt.x = rt.minX;
          rt.vx = Math.abs(rt.vx);
          rt.dir = 1;
        } else if (rt.x >= rt.maxX) {
          rt.x = rt.maxX;
          rt.vx = -Math.abs(rt.vx);
          rt.dir = -1;
        }

        if (rt.spec.motion === 'hop') {
          // Quantized pixel hop arc (3px steps = 1 native pixel at x3)
          const hopHeight = Math.round((Math.abs(Math.sin(rt.phase)) * 12) / 3) * 3;
          rt.y = Math.max(2, rt.baseY - hopHeight);
        } else if (isAir) {
          const driftAmp = rt.spec.motion === 'drift' ? 5 : 4;
          const offset = Math.round((Math.sin(rt.phase) * driftAmp) / 2) * 2;
          rt.y = Math.max(4, Math.min(groundFloor, rt.baseY + offset));
        } else {
          rt.y = rt.baseY;
        }

        applyTransform(rt);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actorSignature]);

  if (!active || !scene || bounds.width < MIN_STAGE_WIDTH) {
    return null;
  }

  // Filter props for mobile (max 1 prop on < 768px)
  const visibleProps = bounds.isMobile
    ? scene.props.filter((p) => !p.hideOnMobile).slice(0, 1)
    : scene.props;

  const findRuntime = (id: string) => runtimeRef.current.find((r) => r.id === id);

  const handlePointerDown = (id: string, e: React.PointerEvent<HTMLDivElement>) => {
    const rt = findRuntime(id);
    if (!rt || !rt.spec.draggable || bounds.isMobile) return;
    const stageRect = stageElRef.current?.getBoundingClientRect();
    if (!stageRect) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }

    rt.dragging = true;
    rt.falling = false;
    rt.vy = 0;
    rt.dragOffsetX = e.clientX - stageRect.left - rt.x;
    rt.dragOffsetY = e.clientY - stageRect.top - rt.y;
  };

  const handlePointerMove = (id: string, e: React.PointerEvent<HTMLDivElement>) => {
    const rt = findRuntime(id);
    if (!rt || !rt.dragging) return;
    const stageRect = stageElRef.current?.getBoundingClientRect();
    if (!stageRect) return;

    const rawX = e.clientX - stageRect.left - rt.dragOffsetX;
    const rawY = e.clientY - stageRect.top - rt.dragOffsetY;
    rt.x = Math.max(0, Math.min(Math.max(0, bounds.width - rt.width), rawX));
    rt.y = Math.max(0, Math.min(Math.max(0, bounds.height - rt.height), rawY));
  };

  const releaseDrag = (id: string, e: React.PointerEvent<HTMLDivElement>) => {
    const rt = findRuntime(id);
    if (!rt || !rt.dragging) return;
    rt.dragging = false;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const isAir = rt.spec.motion === 'fly' || rt.spec.motion === 'drift';
    if (isAir) {
      // Flying/drifting actors stay at drop Y and resume gliding
      rt.baseY = rt.y;
      rt.falling = false;
    } else if (rt.y < rt.baseY - 2) {
      // Ground actors fall back cleanly to bottom edge then resume walking
      rt.falling = true;
      rt.vy = 0;
    }
  };

  return (
    <div
      ref={stageElRef}
      aria-hidden="true"
      className="pointer-events-none select-none absolute top-0 bottom-0 overflow-hidden z-10"
      style={{
        left: `${bounds.left}px`,
        width: `${bounds.width}px`,
      }}
    >
      {/* Static Standing Props (kept visible even when "Tắt hiệu ứng" or reduced-motion is active) */}
      {visibleProps.map((prop, idx) => (
        <PropItem
          key={`${prop.sprite}-${prop.anchor}-${idx}`}
          prop={prop}
          shouldAnimate={shouldAnimate}
        />
      ))}

      {/* Moving Actors (disabled when "Tắt hiệu ứng" or prefers-reduced-motion is active) */}
      {shouldAnimate &&
        actorSpecs.map(({ id, spec }) => {
          const canDrag = spec.draggable && !bounds.isMobile;
          const isConvoy = Boolean(spec.convoy && spec.convoy.length > 0);
          const bounceClass =
            spec.motion === 'walk' || spec.motion === 'sideways'
              ? 'seasonal-pixel-bounce'
              : '';

          return (
            <div
              key={id}
              ref={(el) => {
                if (el) nodeMapRef.current.set(id, el);
                else nodeMapRef.current.delete(id);
              }}
              onPointerDown={canDrag ? (e) => handlePointerDown(id, e) : undefined}
              onPointerMove={canDrag ? (e) => handlePointerMove(id, e) : undefined}
              onPointerUp={canDrag ? (e) => releaseDrag(id, e) : undefined}
              onPointerCancel={canDrag ? (e) => releaseDrag(id, e) : undefined}
              onLostPointerCapture={canDrag ? (e) => releaseDrag(id, e) : undefined}
              className={`absolute top-0 left-0 will-change-transform z-20 ${
                canDrag
                  ? 'pointer-events-auto cursor-grab active:cursor-grabbing touch-none'
                  : 'pointer-events-none'
              }`}
            >
              <div
                ref={(el) => {
                  if (el) flipMapRef.current.set(id, el);
                  else flipMapRef.current.delete(id);
                }}
              >
                <div className={`flex items-end ${bounceClass}`}>
                  {/* Lead sprite (faces left natively; parent flips cleanly when moving right) */}
                  <PixelSprite name={spec.sprite} scale={3} />

                  {/* Convoy trailers (e.g. sled carrying santa trailing behind reindeer) */}
                  {isConvoy && spec.convoy && (
                    <div className="relative flex items-end -ml-1">
                      {spec.convoy.length === 2 ? (
                        <div className="relative flex items-end">
                          <PixelSprite name={spec.convoy[0]} scale={3} />
                          <div className="absolute -top-[10px] left-[2px]">
                            <PixelSprite name={spec.convoy[1]} scale={2} />
                          </div>
                        </div>
                      ) : (
                        spec.convoy.map((trailer, tIdx) => (
                          <PixelSprite key={`${trailer}-${tIdx}`} name={trailer} scale={3} />
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
    </div>
  );
}
