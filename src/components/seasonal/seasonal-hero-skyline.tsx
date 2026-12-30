'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSeasonal } from './seasonal-context';
import { PixelSprite } from './pixel-sprite';
import { getNewYearPhase } from '@/lib/seasonal/clock';
import { getSpriteBottomTrim, getSpriteSrc } from '@/lib/seasonal/sprites';

interface SeasonalHeroSkylineProps {
  sectionRef: React.RefObject<HTMLElement | null>;
  clockRef: React.RefObject<HTMLDivElement | null>;
}

interface WindowSlot {
  x: number; // native pixel x inside 160x34 city-tile
  y: number; // native pixel y inside 160x34 city-tile
  initiallyLit: boolean;
}

// Exact building layout matching scripts/make-newyear-sprites.mjs so CSS window pixels align 1:1
const CITY_BUILDINGS: Array<[number, number, number]> = [
  [0, 14, 16],
  [14, 10, 24],
  [24, 16, 13],
  [40, 9, 28],
  [49, 13, 18],
  [62, 11, 22],
  [73, 17, 12],
  [90, 10, 26],
  [100, 14, 15],
  [114, 9, 21],
  [123, 15, 11],
  [138, 10, 25],
  [148, 12, 17],
];

const TILE_WINDOWS: WindowSlot[] = (() => {
  const slots: WindowSlot[] = [];
  CITY_BUILDINGS.forEach(([bx, bw, bh], i) => {
    const by = 34 - bh;
    for (let yy = by + 3, r = 0; yy < 32; yy += 4, r++) {
      for (let xx = bx + 2, k = 0; xx < bx + bw - 2; xx += 3, k++) {
        slots.push({
          x: xx,
          y: yy,
          initiallyLit: (r * 5 + k * 3 + i) % 4 === 0,
        });
      }
    }
  });
  return slots;
})();

const DIM_WINDOW_INDICES = TILE_WINDOWS.map((w, i) => (!w.initiallyLit ? i : -1)).filter((i) => i >= 0);

interface DraggableCatState {
  x: number;
  y: number;
  baseX: number;
  minX: number;
  maxX: number;
  vx: number;
  dir: -1 | 1;
  dragging: boolean;
  falling: boolean;
  vy: number;
  dragOffsetX: number;
  dragOffsetY: number;
}

/**
 * Hanoi New Year Eve pixel skyline & party stage flush at the bottom of the Home hero section.
 * - 100% data-driven from `active.resolvedScene.heroSkyline` (zero event-name conditionals).
 * - Kill-switch: setting `heroSkyline.enabled = false` in presets.ts disables the entire skyline cleanly.
 * - Background skyline (city tiles, Long Bien bridge behind clock, Khue Van Cac, Thap Rua, year board)
 *   sits at z-[1], strictly behind hero text & clock card (z-10).
 * - Foreground party characters & interactive gift button sit flush along the bottom edge (z-[11])
 *   in carefully measured clear zones that never overlap hero text, buttons, clock card, or the floating AI CTA.
 */
export function SeasonalHeroSkyline({ sectionRef, clockRef }: SeasonalHeroSkylineProps) {
  const { active, shouldAnimate, getNow } = useSeasonal();
  const skyline = active?.resolvedScene?.heroSkyline;
  const wishModal = active?.resolvedScene?.wishModal;
  const enabled = Boolean(active && skyline?.enabled);

  const [dims, setDims] = useState<{
    width: number;
    height: number;
    isMobile: boolean;
    bridgeLeft: number;
    bridgeWidth: number;
  }>({
    width: 1280,
    height: 600,
    isMobile: false,
    bridgeLeft: 660,
    bridgeWidth: 432,
  });

  const [boardYear, setBoardYear] = useState<number>(() => getNewYearPhase(getNow()).boardYear);
  const [flippingDigits, setFlippingDigits] = useState(false);
  const [glowingBoard, setGlowingBoard] = useState(false);
  const [extraLitRatio, setExtraLitRatio] = useState(0);
  const [twinkleSet, setTwinkleSet] = useState<number[]>([]);
  const [celebrating, setCelebrating] = useState(false);
  const [giftShaking, setGiftShaking] = useState(false);
  const [owlBlink, setOwlBlink] = useState(false);
  const [noteTick, setNoteTick] = useState(0);

  const prevBoardYearRef = useRef<number | null>(null);
  const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const glowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const celebTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pacingCatElRef = useRef<HTMLDivElement | null>(null);
  const pacingCatFlipRef = useRef<HTMLDivElement | null>(null);
  const bandCatElRef = useRef<HTMLDivElement | null>(null);
  const bandCatFlipRef = useRef<HTMLDivElement | null>(null);
  const owlElRef = useRef<HTMLDivElement | null>(null);

  const catsRef = useRef<{ pacing: DraggableCatState; band: DraggableCatState }>({
    pacing: {
      x: 280,
      y: 0,
      baseX: 280,
      minX: 274,
      maxX: 332,
      vx: 0.32,
      dir: 1,
      dragging: false,
      falling: false,
      vy: 0,
      dragOffsetX: 0,
      dragOffsetY: 0,
    },
    band: {
      x: 420,
      y: 0,
      baseX: 420,
      minX: 390,
      maxX: 455,
      vx: 0,
      dir: -1,
      dragging: false,
      falling: false,
      vy: 0,
      dragOffsetX: 0,
      dragOffsetY: 0,
    },
  });

  // Measure hero & clock card geometry for exact Long Bien bridge placement behind the clock card
  useEffect(() => {
    if (!enabled || !skyline) return;
    const sec = sectionRef.current;
    if (!sec) return;

    const measure = () => {
      const secRect = sec.getBoundingClientRect();
      const w = Math.max(320, Math.round(secRect.width));
      const h = Math.max(240, Math.round(secRect.height));
      const isMobile = window.innerWidth < 768;
      const bridgeW = 48 * 3 * skyline.bridge.spans; // 3 spans * 144px = 432px

      let bridgeLeft = Math.round(w * 0.56);
      const clockEl = clockRef.current;
      if (clockEl && !isMobile) {
        const cRect = clockEl.getBoundingClientRect();
        const cCenter = cRect.left - secRect.left + cRect.width / 2;
        bridgeLeft = Math.round(Math.max(w * 0.48, Math.min(w - bridgeW - 12, cCenter - bridgeW / 2)));
      }

      setDims((prev) =>
        prev.width === w &&
        prev.height === h &&
        prev.isMobile === isMobile &&
        prev.bridgeLeft === bridgeLeft &&
        prev.bridgeWidth === bridgeW
          ? prev
          : { width: w, height: h, isMobile, bridgeLeft, bridgeWidth: bridgeW }
      );
    };

    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) {
      ro.observe(sec);
      if (clockRef.current) ro.observe(clockRef.current);
    }
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [enabled, skyline, sectionRef, clockRef]);

  // Sync board year & 23:00–23:59 progressive window illumination from unified getNow()
  useEffect(() => {
    if (!enabled) return;

    const syncTime = () => {
      const info = getNewYearPhase(getNow());
      setExtraLitRatio((prev) => (Math.abs(prev - info.extraWindowLitRatio) > 0.02 ? info.extraWindowLitRatio : prev));
      setBoardYear((prev) => {
        if (prevBoardYearRef.current !== null && prevBoardYearRef.current !== info.boardYear) {
          // Year just flipped (e.g. 2026 -> 2027)! Trigger sequential flip + 2 slow glows
          if (shouldAnimate) {
            setFlippingDigits(true);
            if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
            if (glowTimerRef.current) clearTimeout(glowTimerRef.current);
            flipTimerRef.current = setTimeout(() => {
              setFlippingDigits(false);
              setGlowingBoard(true);
              glowTimerRef.current = setTimeout(() => setGlowingBoard(false), 1850);
            }, 1050);
          }
        }
        prevBoardYearRef.current = info.boardYear;
        return prev !== info.boardYear ? info.boardYear : prev;
      });
    };

    syncTime();
    const id = setInterval(syncTime, 500);
    return () => {
      clearInterval(id);
      if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
      if (glowTimerRef.current) clearTimeout(glowTimerRef.current);
    };
  }, [enabled, getNow, shouldAnimate]);

  // Listen for midnight celebration signal (cats jump excitedly)
  useEffect(() => {
    if (!enabled) return;
    const onCelebrate = (e: Event) => {
      const detail = (e as CustomEvent<{ durationMs?: number }>).detail;
      const dur = detail?.durationMs ?? 25000;
      setCelebrating(true);
      if (celebTimerRef.current) clearTimeout(celebTimerRef.current);
      celebTimerRef.current = setTimeout(() => setCelebrating(false), dur);
    };
    window.addEventListener('hup-new-year-celebrate', onCelebrate);
    return () => {
      window.removeEventListener('hup-new-year-celebrate', onCelebrate);
      if (celebTimerRef.current) clearTimeout(celebTimerRef.current);
    };
  }, [enabled]);

  // Living city windows twinkle (2–3 windows toggle every 2–4 seconds), owl blink & music notes
  useEffect(() => {
    if (!enabled || !shouldAnimate) {
      setTwinkleSet([]);
      setOwlBlink(false);
      return;
    }

    let winTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleTwinkle = () => {
      const wait = 2000 + Math.random() * 2000;
      winTimer = setTimeout(() => {
        if (!document.hidden) {
          const count = 2 + Math.floor(Math.random() * 2); // 2–3 windows
          const picked: number[] = [];
          for (let i = 0; i < count; i++) {
            picked.push(Math.floor(Math.random() * TILE_WINDOWS.length));
          }
          setTwinkleSet(picked);
        }
        scheduleTwinkle();
      }, wait);
    };
    scheduleTwinkle();

    const owlTimer = setInterval(() => {
      if (document.hidden) return;
      setOwlBlink(true);
      setTimeout(() => setOwlBlink(false), 180);
    }, 3600);

    const noteTimer = setInterval(() => {
      if (document.hidden) return;
      setNoteTick((t) => (t + 1) % 6);
    }, 2400);

    return () => {
      if (winTimer) clearTimeout(winTimer);
      clearInterval(owlTimer);
      clearInterval(noteTimer);
    };
  }, [enabled, shouldAnimate]);

  // Reset character anchor X positions whenever desktop viewport width changes
  useEffect(() => {
    if (!enabled || dims.isMobile) return;
    const w = dims.width;
    // Year board sits at left: 16px, width = 4*60 + 3*4 = 252px -> ends at 268px
    const pacingMin = 278;
    const pacingMax = Math.min(Math.max(pacingMin + 34, Math.round(w * 0.28) - 24), pacingMin + 72);
    catsRef.current.pacing.minX = pacingMin;
    catsRef.current.pacing.maxX = pacingMax;
    if (!catsRef.current.pacing.dragging) {
      catsRef.current.pacing.x = Math.min(pacingMax, Math.max(pacingMin, catsRef.current.pacing.x));
      catsRef.current.pacing.baseX = pacingMin + 10;
    }

    const bandX = Math.max(pacingMax + 34, Math.round(w * 0.32));
    catsRef.current.band.baseX = bandX;
    catsRef.current.band.minX = Math.max(pacingMax + 24, bandX - 40);
    catsRef.current.band.maxX = Math.min(Math.round(w * 0.48), bandX + 40);
    if (!catsRef.current.band.dragging) {
      catsRef.current.band.x = bandX;
    }
  }, [enabled, dims.width, dims.isMobile]);

  // Single shared requestAnimationFrame loop for skyline character motion + drag gravity,
  // paused automatically when tab hidden or hero scrolled out of view.
  useEffect(() => {
    if (!enabled || dims.isMobile) return;
    const sec = sectionRef.current;
    if (!sec) return;

    const applyPositions = (jumpY: number, owlHopY: number) => {
      const pacing = catsRef.current.pacing;
      if (pacingCatElRef.current) {
        const py = pacing.dragging || pacing.falling ? pacing.y : jumpY;
        pacingCatElRef.current.style.transform = `translate3d(${Math.round(pacing.x)}px, ${Math.round(py)}px, 0)`;
      }
      if (pacingCatFlipRef.current) {
        pacingCatFlipRef.current.style.transform = pacing.dir === 1 ? 'scaleX(-1)' : 'scaleX(1)';
      }

      const band = catsRef.current.band;
      if (bandCatElRef.current) {
        const by = band.dragging || band.falling ? band.y : jumpY;
        bandCatElRef.current.style.transform = `translate3d(${Math.round(band.x)}px, ${Math.round(by)}px, 0)`;
      }
      if (bandCatFlipRef.current) {
        bandCatFlipRef.current.style.transform = band.dir === 1 ? 'scaleX(-1)' : 'scaleX(1)';
      }

      if (owlElRef.current) {
        owlElRef.current.style.transform = `translate3d(0, ${Math.round(owlHopY)}px, 0)`;
      }
    };

    if (!shouldAnimate) {
      applyPositions(0, 0);
      return;
    }

    let rafId = 0;
    let inView = true;
    let paused = document.hidden;
    let phase = 0;

    const tick = () => {
      if (paused || !inView) return;
      phase += 0.06;

      // 1. Pacing orange cat next to year board
      const p = catsRef.current.pacing;
      if (!p.dragging) {
        if (p.falling) {
          p.vy += 0.65;
          p.y += p.vy;
          if (p.y >= 0) {
            p.y = 0;
            p.vy = 0;
            p.falling = false;
          }
        } else {
          p.x += p.vx;
          if (p.x <= p.minX) {
            p.x = p.minX;
            p.vx = Math.abs(p.vx);
            p.dir = 1;
          } else if (p.x >= p.maxX) {
            p.x = p.maxX;
            p.vx = -Math.abs(p.vx);
            p.dir = -1;
          }
        }
      }

      // 2. Band black cat drop gravity after desktop drag
      const b = catsRef.current.band;
      if (!b.dragging && b.falling) {
        b.vy += 0.65;
        b.y += b.vy;
        if (b.y >= 0) {
          b.y = 0;
          b.vy = 0;
          b.falling = false;
        }
      }

      const celebJump = celebrating
        ? -Math.round((Math.abs(Math.sin(phase * 2.1)) * 12) / 3) * 3
        : 0;
      const owlCycle = phase % 14;
      const owlHopY =
        owlCycle > 12.6 ? -Math.round((Math.sin(((owlCycle - 12.6) / 1.4) * Math.PI) * 6) / 3) * 3 : 0;

      applyPositions(celebJump, owlHopY);
      rafId = requestAnimationFrame(tick);
    };

    const resumeIfReady = () => {
      if (!paused && inView) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(rafId);
      }
    };

    const onVisibility = () => {
      paused = document.hidden;
      resumeIfReady();
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              inView = entries[0]?.isIntersecting ?? true;
              resumeIfReady();
            },
            { threshold: 0.01 }
          )
        : null;
    io?.observe(sec);
    document.addEventListener('visibilitychange', onVisibility);
    resumeIfReady();

    return () => {
      cancelAnimationFrame(rafId);
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, dims.isMobile, shouldAnimate, celebrating, sectionRef]);

  // Compute tile repeat count and active window overlay pixels
  const tileScale = dims.isMobile ? 2 : 3;
  const tileW = 160 * tileScale;
  const tileH = 34 * tileScale;
  const tileCount = Math.ceil(dims.width / tileW) + 1;

  const extraLitCount = Math.round(extraLitRatio * DIM_WINDOW_INDICES.length);
  const extraLitSet = useMemo(() => {
    const s = new Set<number>();
    for (let i = 0; i < extraLitCount; i++) {
      // Deterministic spread across buildings (stride coprime with length)
      const idx = DIM_WINDOW_INDICES[(i * 17) % DIM_WINDOW_INDICES.length];
      s.add(idx);
    }
    return s;
  }, [extraLitCount]);

  if (!enabled || !skyline) return null;

  const yearDigits = String(boardYear).padStart(4, '0').split('');
  const boardScale = dims.isMobile ? skyline.yearBoard.mobileScale : skyline.yearBoard.desktopScale;

  // Desktop character drag handlers (Part B3 — strictly confined inside skyline strip)
  const makeCatDragHandlers = (key: 'pacing' | 'band', canDrag: boolean) => {
    if (!canDrag || dims.isMobile) return {};
    return {
      onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
        const secRect = sectionRef.current?.getBoundingClientRect();
        if (!secRect) return;
        const cat = catsRef.current[key];
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        cat.dragging = true;
        cat.falling = false;
        cat.vy = 0;
        cat.dragOffsetX = e.clientX - secRect.left - cat.x;
        cat.dragOffsetY = e.clientY - secRect.bottom - cat.y;
      },
      onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
        const cat = catsRef.current[key];
        if (!cat.dragging) return;
        const secRect = sectionRef.current?.getBoundingClientRect();
        if (!secRect) return;
        const rawX = e.clientX - secRect.left - cat.dragOffsetX;
        const rawY = e.clientY - secRect.bottom - cat.dragOffsetY;
        cat.x = Math.max(24, Math.min(dims.width - 48, rawX));
        cat.y = Math.max(-110, Math.min(0, rawY));
        const el = key === 'pacing' ? pacingCatElRef.current : bandCatElRef.current;
        if (el) {
          el.style.transform = `translate3d(${Math.round(cat.x)}px, ${Math.round(cat.y)}px, 0)`;
        }
      },
      onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
        const cat = catsRef.current[key];
        if (!cat.dragging) return;
        cat.dragging = false;
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {}
        if (cat.y < -2) {
          cat.falling = true;
          cat.vy = 0;
        } else {
          cat.y = 0;
        }
      },
      onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
        const cat = catsRef.current[key];
        if (!cat.dragging) return;
        cat.dragging = false;
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {}
        cat.y = 0;
        cat.falling = false;
      },
      onLostPointerCapture: () => {
        const cat = catsRef.current[key];
        if (!cat.dragging) return;
        cat.dragging = false;
        cat.y = 0;
        cat.falling = false;
      },
    };
  };

  const handleGiftClick = (triggerEl: HTMLElement) => {
    if (!wishModal) return;
    setGiftShaking(true);
    window.setTimeout(() => {
      setGiftShaking(false);
      window.dispatchEvent(new CustomEvent(wishModal.eventName, { detail: { trigger: triggerEl } }));
    }, shouldAnimate ? 200 : 0);
  };

  const bridgeStart = dims.bridgeLeft;
  const bridgeEnd = dims.bridgeLeft + dims.bridgeWidth;
  const bandX = Math.max(365, Math.round(dims.width * 0.32));
  const partyPropsX = Math.max(bandX + 94, Math.round(dims.width * 0.42));
  // Place Owl neatly next to the left side of Tháp Rùa (82%) so it is 100% clear of the floating bottom-right AI button
  const owlLeftPercent = 76;

  return (
    <>
      {/* BACKGROUND SKYLINE LAYER (z-[1], strictly behind hero text & clock card at z-10) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-x-0 bottom-0 h-[132px] overflow-hidden z-[1]"
      >
        {/* 1. City skyline tile repeated horizontally at 45% opacity, masked cleanly behind Long Bien bridge on desktop */}
        {dims.isMobile ? (
          <div
            className="absolute inset-x-0 bottom-0 opacity-45"
            style={{
              height: `${tileH}px`,
              backgroundImage: `url(${getSpriteSrc(skyline.cityTile)})`,
              backgroundRepeat: 'repeat-x',
              backgroundPosition: 'left bottom',
              backgroundSize: `${tileW}px ${tileH}px`,
              imageRendering: 'pixelated',
            }}
          />
        ) : (
          <>
            <div
              className="absolute left-0 bottom-0 opacity-45 overflow-hidden"
              style={{
                width: `${Math.max(0, bridgeStart)}px`,
                height: `${tileH}px`,
                backgroundImage: `url(${getSpriteSrc(skyline.cityTile)})`,
                backgroundRepeat: 'repeat-x',
                backgroundPosition: 'left bottom',
                backgroundSize: `${tileW}px ${tileH}px`,
                imageRendering: 'pixelated',
              }}
            />
            <div
              className="absolute bottom-0 opacity-45 overflow-hidden"
              style={{
                left: `${bridgeEnd}px`,
                right: 0,
                height: `${tileH}px`,
                backgroundImage: `url(${getSpriteSrc(skyline.cityTile)})`,
                backgroundRepeat: 'repeat-x',
                backgroundPosition: `-${bridgeEnd % tileW}px bottom`,
                backgroundSize: `${tileW}px ${tileH}px`,
                imageRendering: 'pixelated',
              }}
            />
          </>
        )}

        {/* Living CSS window lights aligned strictly to city-tile native pixel grid */}
        {(twinkleSet.length > 0 || extraLitSet.size > 0) && (
          <div className="absolute inset-x-0 bottom-0" style={{ height: `${tileH}px` }}>
            {Array.from({ length: tileCount }, (_, tIdx) => {
              const tileOffset = tIdx * tileW;
              return TILE_WINDOWS.map((slot, wIdx) => {
                const wx = tileOffset + slot.x * tileScale;
                if (wx > dims.width) return null;
                if (!dims.isMobile && wx >= bridgeStart - 4 && wx <= bridgeEnd + 4) return null;

                const isTwinkling = twinkleSet.includes(wIdx) && (tIdx + wIdx) % 2 === 0;
                const isExtraLit = extraLitSet.has(wIdx);
                if (!isTwinkling && !isExtraLit) return null;

                const lit = isExtraLit ? true : !slot.initiallyLit;
                return (
                  <span
                    key={`${tIdx}-${wIdx}`}
                    className="absolute block"
                    style={{
                      left: `${wx}px`,
                      top: `${slot.y * tileScale}px`,
                      width: `${tileScale}px`,
                      height: `${tileScale * 2}px`,
                      backgroundColor: lit ? '#f2bd2c' : '#b3ab99',
                      opacity: lit ? 0.85 : 0.45,
                    }}
                  />
                );
              });
            })}
          </div>
        )}

        {/* 2. Long Bien bridge (3 spans x3) positioned behind the clock card on desktop */}
        {!dims.isMobile && (
          <div
            className="absolute bottom-0 flex items-end z-[2] opacity-85"
            style={{ left: `${bridgeStart}px` }}
          >
            {Array.from({ length: skyline.bridge.spans }, (_, idx) => (
              <PixelSprite key={idx} name={skyline.bridge.sprite} scale={3} />
            ))}
          </div>
        )}

        {/* 3. Hanoi Landmarks: Khue Van Cac (23%, desktop) & Thap Rua (82%, desktop & mobile) */}
        {skyline.landmarks.map((lm) => {
          if (dims.isMobile && !lm.showOnMobile) return null;
          return (
            <div
              key={lm.sprite}
              className="absolute bottom-0 -translate-x-1/2 z-[3]"
              style={{ left: `${lm.leftPercent}%` }}
            >
              <PixelSprite name={lm.sprite} scale={dims.isMobile ? 2 : 3} />
            </div>
          );
        })}

        {/* 4. Pixel LED Year Board at left margin (x5 desktop, x3 mobile), flips at 00:00:00 */}
        <div
          className={`absolute bottom-0 left-3 md:left-4 z-[4] flex items-end gap-[4px] ${
            glowingBoard ? 'seasonal-year-glow' : ''
          }`}
        >
          {yearDigits.map((digit, idx) => (
            <div
              key={idx}
              className={flippingDigits ? 'seasonal-digit-flip' : ''}
              style={
                flippingDigits
                  ? { animationDelay: `${idx * 180}ms` }
                  : undefined
              }
            >
              <PixelSprite name={`digit-${digit}`} scale={boardScale} />
            </div>
          ))}
        </div>
      </div>

      {/* FOREGROUND PARTY CHARACTERS LAYER (z-[11], pointer-events-none except draggable cats & gift button) */}
      <div className="pointer-events-none select-none absolute inset-x-0 bottom-0 h-[120px] overflow-visible z-[11]">
        {dims.isMobile ? (
          /* Mobile (<768px): single orange cat wearing party hat beside year board (non-draggable) */
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-[176px] flex items-end"
          >
            <div className={`relative ${shouldAnimate ? 'seasonal-pixel-bounce' : ''}`}>
              <div className="absolute -top-[12px] left-[2px] pointer-events-none">
                <PixelSprite name={skyline.characters.pacingCat.hat} scale={2} />
              </div>
              <PixelSprite name={skyline.characters.pacingCat.sprite} scale={2} />
            </div>
          </div>
        ) : (
          <>
            {/* Character 1: Pacing orange cat wearing party-hat next to Year Board (draggable on desktop) */}
            <div
              ref={pacingCatElRef}
              aria-hidden="true"
              className={`absolute bottom-0 left-0 will-change-transform ${
                skyline.characters.pacingCat.draggable
                  ? 'pointer-events-auto cursor-grab active:cursor-grabbing touch-none'
                  : 'pointer-events-none'
              }`}
              style={{ transform: `translate3d(${Math.round(catsRef.current.pacing.x)}px, 0px, 0)` }}
              {...makeCatDragHandlers('pacing', skyline.characters.pacingCat.draggable)}
            >
              <div ref={pacingCatFlipRef}>
                <div className={`relative ${shouldAnimate ? 'seasonal-pixel-bounce' : ''}`}>
                  <div className="absolute -top-[16px] left-[1px] pointer-events-none">
                    <PixelSprite name={skyline.characters.pacingCat.hat} scale={2} />
                  </div>
                  <PixelSprite name={skyline.characters.pacingCat.sprite} scale={3} />
                </div>
              </div>
            </div>

            {/* Character 2: Band — black cat with party-hat (draggable) + trumpet + drum + floating music-notes */}
            <div
              ref={bandCatElRef}
              aria-hidden="true"
              className={`absolute bottom-0 left-0 will-change-transform ${
                skyline.characters.band.draggable
                  ? 'pointer-events-auto cursor-grab active:cursor-grabbing touch-none'
                  : 'pointer-events-none'
              }`}
              style={{ transform: `translate3d(${bandX}px, 0px, 0)` }}
              {...makeCatDragHandlers('band', skyline.characters.band.draggable)}
            >
              <div ref={bandCatFlipRef}>
                <div className={`relative ${shouldAnimate ? 'seasonal-pixel-bounce' : ''}`}>
                  <div className="absolute -top-[16px] left-[1px] pointer-events-none">
                    <PixelSprite name={skyline.characters.band.hat} scale={2} />
                  </div>
                  <PixelSprite name={skyline.characters.band.catSprite} scale={3} />
                </div>
              </div>
            </div>

            {/* Trumpet (faces right naturally, never flipped) + Drum + Floating music-notes */}
            <div
              aria-hidden="true"
              className="absolute bottom-0 flex items-end gap-[2px]"
              style={{ left: `${bandX + 28}px` }}
            >
              {shouldAnimate && noteTick % 2 === 0 && (
                <div
                  key={noteTick}
                  className="absolute -top-[28px] left-[12px] seasonal-music-float"
                >
                  <PixelSprite name={skyline.characters.band.notesSprite} scale={2} />
                </div>
              )}
              <div
                className={shouldAnimate ? 'seasonal-pixel-bounce' : ''}
                style={{
                  marginBottom: `-${getSpriteBottomTrim(skyline.characters.band.trumpetSprite) * 3}px`,
                  animationDelay: '0.14s',
                }}
              >
                <PixelSprite name={skyline.characters.band.trumpetSprite} scale={3} />
              </div>
              <div
                className={shouldAnimate ? 'seasonal-pixel-bounce' : ''}
                style={{ animationDelay: '0.26s' }}
              >
                <PixelSprite name={skyline.characters.band.drumSprite} scale={3} />
              </div>
            </div>

            {/* Character 3: Behind band — bubbling test-tube (3px bubbles) + cake + interactive gift box */}
            <div
              className="absolute bottom-0 flex items-end gap-[6px]"
              style={{ left: `${partyPropsX}px` }}
            >
              {/* Bubbling pharmacy test-tube */}
              <div aria-hidden="true" className="relative flex flex-col items-center">
                {shouldAnimate && (
                  <div className="flex items-end gap-[2px] mb-[1px]">
                    <span className="w-[3px] h-[3px] bg-[#1f8a5b] seasonal-pixel-steam" />
                    <span
                      className="w-[3px] h-[3px] bg-[#ffc933] seasonal-pixel-steam"
                      style={{ animationDelay: '0.4s' }}
                    />
                    <span
                      className="w-[3px] h-[3px] bg-[#1d5fd1] seasonal-pixel-steam"
                      style={{ animationDelay: '0.8s' }}
                    />
                  </div>
                )}
                <PixelSprite name={skyline.characters.partyProps.testTubeSprite} scale={3} />
              </div>

              {/* Cake */}
              <div
                aria-hidden="true"
                style={{
                  marginBottom: `-${getSpriteBottomTrim(skyline.characters.partyProps.cakeSprite) * 3}px`,
                }}
              >
                <PixelSprite name={skyline.characters.partyProps.cakeSprite} scale={3} />
              </div>

              {/* Gift box — real interactive <button> for Part B2 (works even when effects are OFF) */}
              {skyline.characters.partyProps.giftInteractive && wishModal ? (
                <button
                  type="button"
                  aria-label={wishModal.triggerAriaLabel}
                  onClick={(e) => handleGiftClick(e.currentTarget)}
                  className="pointer-events-auto cursor-pointer min-w-[40px] min-h-[40px] -ml-1 flex items-end justify-center bg-transparent border-0 p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red"
                >
                  <div
                    className={giftShaking ? 'seasonal-envelope-shake' : ''}
                    style={{
                      marginBottom: `-${getSpriteBottomTrim(skyline.characters.partyProps.giftSprite) * 3}px`,
                    }}
                  >
                    <PixelSprite name={skyline.characters.partyProps.giftSprite} scale={3} />
                  </div>
                </button>
              ) : (
                <div
                  aria-hidden="true"
                  style={{
                    marginBottom: `-${getSpriteBottomTrim(skyline.characters.partyProps.giftSprite) * 3}px`,
                  }}
                >
                  <PixelSprite name={skyline.characters.partyProps.giftSprite} scale={3} />
                </div>
              )}
            </div>

            {/* Character 4: Owl next to Thap Rua (clear of clock card & bottom-right AI button), blinks & hops */}
            <div
              ref={owlElRef}
              aria-hidden="true"
              className="absolute bottom-0 will-change-transform"
              style={{ left: `${owlLeftPercent}%` }}
            >
              <div className="relative">
                <PixelSprite name={skyline.characters.owl.sprite} scale={3} />
                {/* Subtle 1-native-pixel (3px) eyelid blink overlay */}
                {owlBlink && (
                  <span
                    className="absolute block bg-[#6e4c32]"
                    style={{ top: '9px', left: '6px', width: '15px', height: '3px' }}
                  />
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
