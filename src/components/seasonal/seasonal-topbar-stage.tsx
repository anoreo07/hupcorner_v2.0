'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSeasonal } from './seasonal-context';
import { PixelSprite } from './pixel-sprite';
import { getSpriteBottomTrim, getSpriteNativeSize } from '@/lib/seasonal/sprites';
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
  startClientX: number;
  startClientY: number;
  maxMoveDist: number;
  baseY: number;
  minX: number;
  maxX: number;
}

const MIN_STAGE_WIDTH = 80;
const STAGE_PADDING = 10;
const DRAG_CLICK_THRESHOLD_PX = 5;

function estimateActorSize(spec: SceneActor): { width: number; height: number } {
  const nativeSvg = getSpriteNativeSize(spec.sprite);
  const baseH = nativeSvg ? nativeSvg.height * 3 : 30;
  const baseW = nativeSvg ? nativeSvg.width * 3 : 32;
  const visualCount = spec.convoy?.length === 2 ? 2 : 1 + (spec.convoy?.length ?? 0);
  const isButton = spec.interactiveAction === 'lucky-envelope';
  return {
    width: Math.max(isButton ? 40 : 0, visualCount * baseW),
    height: Math.max(isButton ? 40 : 0, baseH),
  };
}

function PropGraphic({
  prop,
  shouldAnimate,
}: {
  prop: SceneProp;
  shouldAnimate: boolean;
}) {
  if (prop.flagpole) {
    const flagH = prop.flagHeight ?? 20;
    const poleH = Math.min(58, Math.max(44, flagH + 22));
    return (
      <div className="relative flex items-start">
        <div
          className="w-[2px] bg-[#222222] relative shrink-0"
          style={{ height: `${poleH}px` }}
        >
          <span className="block w-[4px] h-[4px] bg-[#C9A227] -ml-[1px] -mt-[2px]" />
        </div>
        <div className="mt-[2px] -ml-[1px] shadow-[0_1px_2px_rgba(0,0,0,0.18)]">
          <PixelSprite name={prop.sprite} vectorHeight={flagH} />
        </div>
      </div>
    );
  }

  const bottomTrim = prop.placement === 'sky' ? 0 : getSpriteBottomTrim(prop.sprite) * prop.scale;

  return (
    <div
      className="flex flex-col items-center leading-none"
      style={bottomTrim > 0 ? { marginBottom: `-${bottomTrim}px` } : undefined}
    >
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

      <div
        className="relative leading-none"
        style={
          prop.glow
            ? {
                filter: 'drop-shadow(0 0 9px rgba(250, 204, 21, 0.92))',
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
 * 100% data-driven from resolvedScene (zero event-name checks).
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
  const [shakingId, setShakingId] = useState<string | null>(null);
  const [shootingKey, setShootingKey] = useState<number>(0);
  const [shootingVisible, setShootingVisible] = useState(false);

  // Occasional shooting star streaking across topbar (A4: every 20–30s when configured)
  useEffect(() => {
    const cfg = scene?.shootingStar;
    if (!cfg || !shouldAnimate || bounds.isMobile || bounds.width < MIN_STAGE_WIDTH) {
      setShootingVisible(false);
      return;
    }

    let waitTimer: ReturnType<typeof setTimeout> | null = null;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = (initialDelay?: number) => {
      const wait =
        initialDelay ??
        cfg.minIntervalMs + Math.random() * Math.max(0, cfg.maxIntervalMs - cfg.minIntervalMs);
      waitTimer = setTimeout(() => {
        if (!document.hidden) {
          setShootingKey((k) => k + 1);
          setShootingVisible(true);
          hideTimer = setTimeout(() => setShootingVisible(false), 1600);
        }
        scheduleNext();
      }, wait);
    };

    scheduleNext(6500);
    return () => {
      if (waitTimer) clearTimeout(waitTimer);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, [scene?.shootingStar, shouldAnimate, bounds.isMobile, bounds.width]);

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

  // Expand animated actor specs (mobile caps to max 1 non-draggable actor)
  const actorSpecs: Array<{ id: string; spec: SceneActor; index: number; instanceIdx: number }> = [];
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
          instanceIdx: i,
        });
        idx += 1;
      }
      if (bounds.isMobile && actorSpecs.length >= 1) break;
    }
  }

  // Interactive actors (e.g. lucky envelope) remain stationary and clickable even when effects/motion are OFF
  const staticInteractiveActors =
    scene && !shouldAnimate && !bounds.isMobile && bounds.width >= MIN_STAGE_WIDTH
      ? scene.actors.filter((a) => Boolean(a.interactiveAction))
      : [];

  const runtimeRef = useRef<ActorRuntime[]>([]);
  const nodeMapRef = useRef<Map<string, HTMLElement>>(new Map());
  const flipMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const stageElRef = useRef<HTMLDivElement | null>(null);
  const leftGroundRef = useRef<HTMLDivElement | null>(null);
  const rightGroundRef = useRef<HTMLDivElement | null>(null);
  const skipNextClickIdRef = useRef<string | null>(null);

  const actorSignature = `${active?.event.event_key || ''}|${actorSpecs.map((a) => a.id).join(',')}|${bounds.width}|${bounds.height}|${shouldAnimate}`;

  useEffect(() => {
    if (!shouldAnimate || actorSpecs.length === 0 || bounds.width < MIN_STAGE_WIDTH) {
      runtimeRef.current = [];
      return;
    }

    const stageW = bounds.width;
    const stageH = Math.max(56, bounds.height);

    const leftProps = (scene?.props ?? []).filter(
      (p) => (p.placement ?? 'ground') === 'ground' && p.anchor === 'left' && !(bounds.isMobile && p.hideOnMobile)
    );
    const rightProps = (scene?.props ?? []).filter(
      (p) => (p.placement ?? 'ground') === 'ground' && p.anchor === 'right' && !(bounds.isMobile && p.hideOnMobile)
    );
    const hasRightSkyProp = (scene?.props ?? []).some(
      (p) => p.placement === 'sky' && p.anchor === 'right' && !(bounds.isMobile && p.hideOnMobile)
    );

    const calcClusterW = (props: SceneProp[]) =>
      props.reduce((sum, p) => {
        const nat = getSpriteNativeSize(p.sprite);
        const w = p.flagpole ? Math.round(((p.flagHeight ?? 20) * 3) / 2) + 8 : (nat ? nat.width : 11) * p.scale;
        return sum + w + 6;
      }, 0);

    const leftClusterW = Math.max(
      leftGroundRef.current?.getBoundingClientRect().width ?? 0,
      calcClusterW(leftProps)
    );
    const rightClusterW = Math.max(
      rightGroundRef.current?.getBoundingClientRect().width ?? 0,
      calcClusterW(rightProps)
    );

    const runtimes: ActorRuntime[] = actorSpecs.map(({ id, spec, index }) => {
      const { width, height } = estimateActorSize(spec);
      let minX = 6;
      let maxX = Math.max(minX + 4, stageW - width - 6);

      if (spec.avoidGroundProps) {
        const safeMin = leftClusterW > 0 ? Math.ceil(leftClusterW) + 16 : 8;
        const rightGuard = Math.max(
          rightClusterW > 0 ? Math.ceil(rightClusterW) + 16 : 8,
          hasRightSkyProp && spec.motion === 'hop' ? 56 : 0
        );
        const safeMax = stageW - rightGuard - width;
        if (safeMax > safeMin + 24) {
          minX = safeMin;
          maxX = safeMax;
        }
      }

      if (spec.avoidFlagZone === 'left') {
        minX = Math.min(Math.max(82, Math.round(stageW * 0.18)), maxX);
      } else if (spec.avoidFlagZone === 'center' && stageW > 260) {
        const half = Math.floor(stageW / 2);
        if (index % 2 === 0) {
          minX = 8;
          maxX = Math.max(minX + 10, half - 58 - width);
        } else {
          minX = Math.min(half + 58, maxX);
          maxX = Math.max(minX + 10, stageW - width - 8);
        }
      }

      const span = Math.max(10, maxX - minX);
      const startX = minX + ((index + 0.5) / Math.max(1, actorSpecs.length)) * span;
      const groundY = Math.max(0, stageH - height);
      const isAir = spec.motion === 'fly' || spec.motion === 'drift';
      const upperMaxY = Math.max(4, Math.floor(stageH * 0.45) - Math.round(height * 0.4));
      const baseY = isAir
        ? spec.upperHalfOnly
          ? Math.max(2, Math.min(upperMaxY, 3 + (index % 3) * 5))
          : Math.max(4, Math.min(groundY - 12, 6 + (index % 3) * 8))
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
        startClientX: 0,
        startClientY: 0,
        maxMoveDist: 0,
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
        const shouldFlip =
          rt.spec.motion !== 'sideways' &&
          rt.spec.motion !== 'drift' &&
          rt.spec.interactiveAction !== 'lucky-envelope' &&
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
          const hopHeight = Math.round((Math.abs(Math.sin(rt.phase)) * 9) / 3) * 3;
          rt.y = Math.max(2, rt.baseY - hopHeight);
        } else if (isAir) {
          const driftAmp = rt.spec.motion === 'drift' ? 4 : 4;
          const offset = Math.round((Math.sin(rt.phase) * driftAmp) / 2) * 2;
          const maxAirY = rt.spec.upperHalfOnly
            ? Math.max(6, Math.floor(stageH * 0.5) - Math.round(rt.height * 0.45))
            : groundFloor;
          rt.y = Math.max(2, Math.min(maxAirY, rt.baseY + offset));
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

  const visibleProps = bounds.isMobile
    ? scene.props.filter((p) => !p.hideOnMobile).slice(0, 1)
    : scene.props;

  const groundLeft = visibleProps.filter((p) => (p.placement ?? 'ground') === 'ground' && p.anchor === 'left');
  const groundCenter = visibleProps.filter((p) => (p.placement ?? 'ground') === 'ground' && p.anchor === 'center');
  const groundRight = visibleProps.filter((p) => (p.placement ?? 'ground') === 'ground' && p.anchor === 'right');
  const skyProps = visibleProps.filter((p) => p.placement === 'sky');

  const findRuntime = (id: string) => runtimeRef.current.find((r) => r.id === id);

  const triggerLuckyEnvelope = (id: string, triggerEl: HTMLElement | null) => {
    setShakingId(id);
    window.setTimeout(() => {
      setShakingId((cur) => (cur === id ? null : cur));
      window.dispatchEvent(new CustomEvent('hup-open-lucky-envelope', { detail: { trigger: triggerEl } }));
    }, shouldAnimate ? 220 : 0);
  };

  const handlePointerDown = (id: string, e: React.PointerEvent<HTMLElement>) => {
    const rt = findRuntime(id);
    if (!rt || !rt.spec.draggable || bounds.isMobile) return;
    const stageRect = stageElRef.current?.getBoundingClientRect();
    if (!stageRect) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    rt.dragging = true;
    rt.falling = false;
    rt.vy = 0;
    rt.startClientX = e.clientX;
    rt.startClientY = e.clientY;
    rt.maxMoveDist = 0;
    rt.dragOffsetX = e.clientX - stageRect.left - rt.x;
    rt.dragOffsetY = e.clientY - stageRect.top - rt.y;
  };

  const handlePointerMove = (id: string, e: React.PointerEvent<HTMLElement>) => {
    const rt = findRuntime(id);
    if (!rt || !rt.dragging) return;
    const stageRect = stageElRef.current?.getBoundingClientRect();
    if (!stageRect) return;

    const dist = Math.hypot(e.clientX - rt.startClientX, e.clientY - rt.startClientY);
    if (dist > rt.maxMoveDist) rt.maxMoveDist = dist;

    // Only start displacing interactive buttons once drag threshold (>= 5px) is crossed
    if (rt.spec.interactiveAction && rt.maxMoveDist < DRAG_CLICK_THRESHOLD_PX) {
      return;
    }

    const rawX = e.clientX - stageRect.left - rt.dragOffsetX;
    const rawY = e.clientY - stageRect.top - rt.dragOffsetY;
    rt.x = Math.max(0, Math.min(Math.max(0, bounds.width - rt.width), rawX));
    rt.y = Math.max(0, Math.min(Math.max(0, bounds.height - rt.height), rawY));
  };

  const releaseDrag = (id: string, e: React.PointerEvent<HTMLElement>, isCancel = false) => {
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

    const wasDragged = rt.maxMoveDist >= DRAG_CLICK_THRESHOLD_PX;
    if (rt.spec.interactiveAction === 'lucky-envelope' && !isCancel) {
      if (wasDragged) {
        // Suppress the trailing native click after a >=5px drag
        skipNextClickIdRef.current = id;
        window.setTimeout(() => {
          if (skipNextClickIdRef.current === id) skipNextClickIdRef.current = null;
        }, 120);
      }
    }

    const isAir = rt.spec.motion === 'fly' || rt.spec.motion === 'drift';
    if (isAir) {
      rt.baseY = rt.y;
      rt.falling = false;
    } else if (rt.y < rt.baseY - 2) {
      rt.falling = true;
      rt.vy = 0;
    }
  };

  return (
    <div
      ref={stageElRef}
      className="pointer-events-none select-none absolute top-0 bottom-0 overflow-hidden z-10"
      style={{
        left: `${bounds.left}px`,
        width: `${bounds.width}px`,
      }}
    >
      {/* Static Ground Props grouped cleanly by anchor, touching the exact bottom edge */}
      {groundLeft.length > 0 && (
        <div
          ref={leftGroundRef}
          aria-hidden="true"
          className="pointer-events-none select-none absolute bottom-0 left-2 flex items-end gap-[6px] z-10"
        >
          {groundLeft.map((prop, idx) => (
            <PropGraphic key={`gl-${prop.sprite}-${idx}`} prop={prop} shouldAnimate={shouldAnimate} />
          ))}
        </div>
      )}
      {groundCenter.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute bottom-0 left-1/2 -translate-x-1/2 flex items-end gap-[6px] z-20"
        >
          {groundCenter.map((prop, idx) => (
            <PropGraphic key={`gc-${prop.sprite}-${idx}`} prop={prop} shouldAnimate={shouldAnimate} />
          ))}
        </div>
      )}
      {groundRight.length > 0 && (
        <div
          ref={rightGroundRef}
          aria-hidden="true"
          className="pointer-events-none select-none absolute bottom-0 right-2 flex items-end gap-[6px] z-10"
        >
          {groundRight.map((prop, idx) => (
            <PropGraphic key={`gr-${prop.sprite}-${idx}`} prop={prop} shouldAnimate={shouldAnimate} />
          ))}
        </div>
      )}

      {/* Sky Props floating cleanly near top edge */}
      {skyProps.map((prop, idx) => {
        const anchorClass =
          prop.anchor === 'left'
            ? 'left-3'
            : prop.anchor === 'right'
            ? 'right-3'
            : 'left-1/2 -translate-x-1/2';
        return (
          <div
            key={`sky-${prop.sprite}-${idx}`}
            aria-hidden="true"
            className={`pointer-events-none select-none absolute top-1 ${anchorClass} z-10`}
          >
            <PropGraphic prop={prop} shouldAnimate={shouldAnimate} />
          </div>
        );
      })}

      {/* Static interactive actors (e.g. lucky envelope remains focusable & clickable even when effects are OFF) */}
      {staticInteractiveActors.map((actor, idx) => {
        const id = `static-${actor.sprite}-${idx}`;
        return (
          <button
            key={id}
            type="button"
            aria-label="Mở bao lì xì"
            onClick={(e) => triggerLuckyEnvelope(id, e.currentTarget)}
            className="pointer-events-auto cursor-pointer absolute bottom-0 right-4 min-w-[40px] min-h-[40px] flex items-end justify-center z-20 bg-transparent border-0 p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red"
          >
            <PixelSprite name={actor.sprite} scale={3} />
          </button>
        );
      })}

      {/* Occasional Shooting Star streaking across topbar (A4) */}
      {shootingVisible && scene.shootingStar && (
        <div
          key={shootingKey}
          aria-hidden="true"
          className="pointer-events-none select-none absolute top-[6px] left-0 z-10 seasonal-shooting-star"
        >
          <PixelSprite name={scene.shootingStar.sprite} scale={2} />
        </div>
      )}

      {/* Moving Actors (disabled when "Tắt hiệu ứng" or prefers-reduced-motion is active) */}
      {shouldAnimate &&
        actorSpecs.map(({ id, spec, instanceIdx }) => {
          const canDrag = spec.draggable && !bounds.isMobile;
          const isConvoy = Boolean(spec.convoy && spec.convoy.length > 0);
          const isLuckyButton = spec.interactiveAction === 'lucky-envelope';
          const tintFilter =
            spec.tintFilters && spec.tintFilters.length > 0
              ? spec.tintFilters[instanceIdx % spec.tintFilters.length]
              : undefined;
          const bounceClass =
            spec.motion === 'walk' || spec.motion === 'sideways'
              ? 'seasonal-pixel-bounce'
              : '';
          const shakeClass = shakingId === id ? 'seasonal-envelope-shake' : '';

          const spriteContent = (
            <div
              ref={(el) => {
                if (el) flipMapRef.current.set(id, el);
                else flipMapRef.current.delete(id);
              }}
            >
              <div className={`flex items-end ${bounceClass} ${shakeClass}`}>
                <PixelSprite
                  name={spec.sprite}
                  scale={3}
                  style={tintFilter && tintFilter !== 'none' ? { filter: tintFilter } : undefined}
                />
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
          );

          if (isLuckyButton) {
            return (
              <button
                key={id}
                type="button"
                aria-label="Mở bao lì xì"
                ref={(el) => {
                  if (el) nodeMapRef.current.set(id, el);
                  else nodeMapRef.current.delete(id);
                }}
                onPointerDown={canDrag ? (e) => handlePointerDown(id, e) : undefined}
                onPointerMove={canDrag ? (e) => handlePointerMove(id, e) : undefined}
                onPointerUp={canDrag ? (e) => releaseDrag(id, e, false) : undefined}
                onPointerCancel={canDrag ? (e) => releaseDrag(id, e, true) : undefined}
                onLostPointerCapture={canDrag ? (e) => releaseDrag(id, e, true) : undefined}
                onClick={(e) => {
                  if (skipNextClickIdRef.current === id) {
                    skipNextClickIdRef.current = null;
                    return;
                  }
                  triggerLuckyEnvelope(id, e.currentTarget);
                }}
                className="absolute top-0 left-0 will-change-transform z-20 pointer-events-auto cursor-pointer min-w-[40px] min-h-[40px] flex items-end justify-center bg-transparent border-0 p-0 touch-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-red"
              >
                {spriteContent}
              </button>
            );
          }

          return (
            <div
              key={id}
              aria-hidden="true"
              ref={(el) => {
                if (el) nodeMapRef.current.set(id, el);
                else nodeMapRef.current.delete(id);
              }}
              onPointerDown={canDrag ? (e) => handlePointerDown(id, e) : undefined}
              onPointerMove={canDrag ? (e) => handlePointerMove(id, e) : undefined}
              onPointerUp={canDrag ? (e) => releaseDrag(id, e, false) : undefined}
              onPointerCancel={canDrag ? (e) => releaseDrag(id, e, true) : undefined}
              onLostPointerCapture={canDrag ? (e) => releaseDrag(id, e, true) : undefined}
              className={`absolute top-0 left-0 will-change-transform z-20 ${
                canDrag
                  ? 'pointer-events-auto cursor-grab active:cursor-grabbing touch-none'
                  : 'pointer-events-none'
              }`}
            >
              {spriteContent}
            </div>
          );
        })}
    </div>
  );
}
