'use client';

import React, { useEffect, useRef } from 'react';
import { useSeasonal } from './seasonal-context';
import { getNewYearPhase } from '@/lib/seasonal/clock';
import { getSpriteSrc } from '@/lib/seasonal/sprites';

interface SeasonalHeroFireworksProps {
  sectionRef: React.RefObject<HTMLElement | null>;
  textRef: React.RefObject<HTMLDivElement | null>;
  clockRef: React.RefObject<HTMLDivElement | null>;
}

interface SafeZone {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  minRadius: number;
  maxRadius: number;
  maxOpacity: number;
}

type BurstPattern = 'ring3' | 'willow' | 'star5';

interface PooledSpark {
  active: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  color: string;
  tailColor: string;
  life: number;
  maxLife: number;
  maxOpacity: number;
  size: number;
  snapGrid: number;
}

interface PooledRocket {
  active: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  targetRadius: number;
  maxOpacity: number;
  color: string;
  pattern: BurstPattern;
  trail: Array<{ x: number; y: number }>;
}

const CLEARANCE = 8;
const GARLAND_HEIGHT = 28;
const MAX_SPARK_POOL = 640;
const MAX_ROCKET_POOL = 16;

function lightenHex(hex: string): string {
  const m = hex.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return '#eab52c';
  const r = Math.min(255, parseInt(m[1], 16) + 75);
  const g = Math.min(255, parseInt(m[2], 16) + 75);
  const b = Math.min(255, parseInt(m[3], 16) + 75);
  return `rgb(${r},${g},${b})`;
}

/**
 * Pixel fireworks canvas inside the Hero section, positioned behind hero text (`z-[2]`).
 * Supports two config-driven modes (zero event-name checks):
 * - `classic` (30/4, 2/9): 4px radial bursts in measured open zones.
 * - `hanoi-newyear` (Tết Dương lịch):
 *   - Pre-allocated object pool (zero GC churn), 5px grid-snapped squares with softer tails.
 *   - 3 burst patterns: 3-layer ring, drooping willow, 5-pointed star.
 *   - Pharmacy `pill` rocket rising from the skyline leaving a 3–4px pixel trail.
 *   - Dynamic schedule by Vietnam time phase (A6), stops during final 10 seconds, 25s midnight celebration.
 *   - Adaptive particle budget: 250/80 normal, 600/180 celebration; auto-halves if avg frame > 24ms over 2s.
 *   - Pauses cleanly when tab hidden or hero scrolled out of viewport; zero missed catch-up bursts.
 *   - Part B1: Click empty sky to launch a firework (max 2/sec), never triggered on text/buttons/cards.
 */
export function SeasonalHeroFireworks({
  sectionRef,
  textRef,
  clockRef,
}: SeasonalHeroFireworksProps) {
  const { active, shouldAnimate, getNow } = useSeasonal();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const fireworksConfig = active?.resolvedScene?.fireworks;
  const skylineDisabled = Boolean(
    active?.resolvedScene?.heroSkyline && !active.resolvedScene.heroSkyline.enabled
  );
  const isHanoiMode = fireworksConfig?.mode === 'hanoi-newyear' && !skylineDisabled;
  const shouldRun = Boolean(shouldAnimate && active?.fireworksActiveToday && fireworksConfig);

  useEffect(() => {
    if (!shouldRun || !fireworksConfig) return;

    const canvas = canvasRef.current;
    const sectionEl = sectionRef.current;
    if (!canvas || !sectionEl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = sectionEl.clientWidth || window.innerWidth;
    let height = sectionEl.clientHeight || 420;
    let isMobile = window.innerWidth < 768;
    let zones: SafeZone[] = [];

    // Load pill rocket sprite ONLY when configured for this event
    let rocketImg: HTMLImageElement | null = null;
    if (isHanoiMode && fireworksConfig.rocketSprite) {
      rocketImg = new Image();
      rocketImg.src = getSpriteSrc(fireworksConfig.rocketSprite);
    }

    const computeZones = () => {
      const secRect = sectionEl.getBoundingClientRect();
      width = Math.max(1, Math.round(secRect.width));
      height = Math.max(1, Math.round(secRect.height));
      isMobile = window.innerWidth < 768;
      canvas.width = width;
      canvas.height = height;
      ctx.imageSmoothingEnabled = false;

      const textRect = textRef.current?.getBoundingClientRect();
      const clockRect = clockRef.current?.getBoundingClientRect();

      const skylineReserve = isHanoiMode ? (isMobile ? 76 : 112) : 0;
      const upperH = Math.max(120, Math.min(height - skylineReserve - 16, Math.round(height * 0.68)));
      const found: SafeZone[] = [];

      const addBox = (
        left: number,
        right: number,
        top: number,
        bottom: number,
        minR: number,
        maxR: number,
        maxOpacity: number
      ) => {
        const availW = right - left;
        const availH = bottom - top;
        const maxFitR = Math.floor(Math.min(availW, availH) / 2);
        if (maxFitR >= minR) {
          const rMax = Math.min(maxR, maxFitR);
          const pad = rMax;
          if (right - pad >= left + pad && bottom - pad >= top + pad) {
            found.push({
              xMin: left + pad,
              xMax: right - pad,
              yMin: top + pad,
              yMax: bottom - pad,
              minRadius: minR,
              maxRadius: rMax,
              maxOpacity,
            });
          }
        }
      };

      if (textRect && clockRect) {
        const tLeft = textRect.left - secRect.left;
        const tRight = textRect.right - secRect.left;
        const tTop = textRect.top - secRect.top;
        const tBottom = textRect.bottom - secRect.top;
        const cLeft = clockRect.left - secRect.left;
        const cRight = clockRect.right - secRect.left;
        const cTop = clockRect.top - secRect.top;
        const isTwoCol = cLeft > tRight + 16;

        if (isTwoCol) {
          // 1. Left margin outside hero text
          addBox(CLEARANCE, tLeft - CLEARANCE, GARLAND_HEIGHT + CLEARANCE, upperH, 42, 74, 1);
          // 2. Right margin outside clock card
          addBox(cRight + CLEARANCE, width - CLEARANCE, GARLAND_HEIGHT + CLEARANCE, upperH, 42, 74, 1);
          // 3. Center gap between hero text and clock card
          addBox(tRight + CLEARANCE, cLeft - CLEARANCE, GARLAND_HEIGHT + CLEARANCE, upperH, 40, 72, 1);
          // Also check tighter 28–48px fit in margins/gap on 1024–1366px screens
          if (found.length === 0) {
            addBox(CLEARANCE, tLeft - CLEARANCE, GARLAND_HEIGHT + CLEARANCE, upperH, 28, 48, 1);
            addBox(cRight + CLEARANCE, width - CLEARANCE, GARLAND_HEIGHT + CLEARANCE, upperH, 28, 48, 1);
            addBox(tRight + CLEARANCE, cLeft - CLEARANCE, GARLAND_HEIGHT + CLEARANCE, upperH, 28, 48, 1);
          }
          // Open sky directly above clock card if tall enough
          addBox(cLeft, cRight, GARLAND_HEIGHT + 4, cTop - CLEARANCE - 24, 24, 40, 1);
        } else {
          // Mobile (<768px) or stacked layout:
          // Strictly open strip between garland and title, OR open strip between title and clock card
          addBox(CLEARANCE, width - CLEARANCE, GARLAND_HEIGHT + 4, tTop - CLEARANCE, 20, 32, 1);
          if (cTop - tBottom > 56) {
            addBox(CLEARANCE, width - CLEARANCE, tBottom + CLEARANCE, cTop - CLEARANCE - 20, 20, 32, 1);
          }
          // Directly above skyline on mobile if space exists below clock card
          const cBottom = clockRect.bottom - secRect.top;
          if (isHanoiMode && height - skylineReserve - cBottom > 50) {
            addBox(CLEARANCE, width - CLEARANCE, cBottom + CLEARANCE, height - skylineReserve, 20, 32, 1);
          }
        }
      }

      // Classic mode keeps soft 35% fallback behind text; Hanoi New Year mobile skips if not enough space (A7)
      if (found.length === 0 && !isHanoiMode) {
        const r = 30;
        found.push({
          xMin: Math.min(width / 2, r + 12),
          xMax: Math.max(width / 2, width - r - 12),
          yMin: Math.min(upperH / 2, GARLAND_HEIGHT + r + 8),
          yMax: Math.max(GARLAND_HEIGHT + r + 8, Math.min(upperH - r, 180)),
          minRadius: 25,
          maxRadius: 35,
          maxOpacity: 0.35,
        });
      }

      zones = found;
    };

    computeZones();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(computeZones) : null;
    if (ro) {
      ro.observe(sectionEl);
      if (textRef.current) ro.observe(textRef.current);
      if (clockRef.current) ro.observe(clockRef.current);
    }

    // Pre-allocated object pools (zero per-frame heap churn)
    const sparkPool: PooledSpark[] = Array.from({ length: MAX_SPARK_POOL }, () => ({
      active: false,
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      gravity: 0.025,
      drag: 0.945,
      color: '#d7261e',
      tailColor: '#f5a5a0',
      life: 0,
      maxLife: 54,
      maxOpacity: 1,
      size: isHanoiMode ? 5 : 4,
      snapGrid: isHanoiMode ? 5 : 1,
    }));

    const rocketPool: PooledRocket[] = Array.from({ length: MAX_ROCKET_POOL }, () => ({
      active: false,
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      vx: 0,
      vy: 0,
      targetRadius: 55,
      maxOpacity: 1,
      color: '#d7261e',
      pattern: 'ring3',
      trail: [],
    }));

    let activeSparkCount = 0;
    let activeRocketCount = 0;
    let degradedHalf = false;
    let celebrationUntilMs = 0;

    const getSparkCap = () => {
      const isCeleb = Date.now() < celebrationUntilMs;
      const baseCap = isCeleb ? (isMobile ? 180 : 600) : isMobile ? 80 : 250;
      const cap = degradedHalf ? Math.floor(baseCap / 2) : baseCap;
      return Math.min(MAX_SPARK_POOL, cap);
    };

    const allocSpark = (
      x: number,
      y: number,
      vx: number,
      vy: number,
      color: string,
      maxLife: number,
      maxOpacity: number,
      gravity: number,
      drag: number
    ) => {
      if (activeSparkCount >= getSparkCap()) return;
      for (let i = 0; i < MAX_SPARK_POOL; i++) {
        const s = sparkPool[i];
        if (!s.active) {
          s.active = true;
          s.x = x;
          s.y = y;
          s.prevX = x;
          s.prevY = y;
          s.vx = vx;
          s.vy = vy;
          s.gravity = gravity;
          s.drag = drag;
          s.color = color;
          s.tailColor = lightenHex(color);
          s.life = 0;
          s.maxLife = maxLife;
          s.maxOpacity = maxOpacity;
          s.size = isHanoiMode ? 5 : 4;
          s.snapGrid = isHanoiMode ? 5 : 1;
          activeSparkCount++;
          return;
        }
      }
    };

    const palette =
      fireworksConfig.colors.length > 0
        ? fireworksConfig.colors
        : ['#d7261e', '#c77700', '#1d5fd1', '#7a2fb5', '#1f8a5b'];

    const PATTERNS: BurstPattern[] = ['ring3', 'willow', 'star5'];
    let patternCursor = 0;

    const detonateBurst = (
      cx: number,
      cy: number,
      targetRadius: number,
      color: string,
      maxOpacity: number,
      pattern: BurstPattern
    ) => {
      if (!isHanoiMode) {
        const count = 28 + Math.floor(Math.random() * 13);
        const maxLife = 54 + Math.floor(Math.random() * 14);
        const baseSpeed = targetRadius / 17.5;
        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.12;
          const radialScale = i % 3 === 0 ? 0.65 + Math.random() * 0.25 : 0.88 + Math.random() * 0.14;
          allocSpark(
            cx,
            cy,
            Math.cos(angle) * baseSpeed * radialScale,
            Math.sin(angle) * baseSpeed * radialScale,
            color,
            maxLife,
            maxOpacity,
            0.025,
            0.945
          );
        }
        return;
      }

      // Hanoi New Year 3 distinct patterns (5px grid-snapped pixel bursts)
      const secondColor = palette[(palette.indexOf(color) + 2) % palette.length];
      if (pattern === 'ring3') {
        const layers = [
          { count: 8, mult: 0.44, col: '#eab52c' },
          { count: 14, mult: 0.74, col: secondColor },
          { count: 20, mult: 1.0, col: color },
        ];
        const baseSpeed = targetRadius / 17.5;
        for (const layer of layers) {
          for (let i = 0; i < layer.count; i++) {
            const angle = (Math.PI * 2 * i) / layer.count;
            allocSpark(
              cx,
              cy,
              Math.cos(angle) * baseSpeed * layer.mult,
              Math.sin(angle) * baseSpeed * layer.mult,
              layer.col,
              54,
              maxOpacity,
              0.024,
              0.945
            );
          }
        }
      } else if (pattern === 'willow') {
        const count = isMobile ? 22 : 34;
        const baseSpeed = targetRadius / 16.5;
        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.1;
          const speed = baseSpeed * (0.55 + Math.random() * 0.5);
          allocSpark(
            cx,
            cy,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed - 0.35,
            i % 3 === 0 ? '#c77700' : color,
            72,
            maxOpacity,
            0.072, // drooping weeping-willow arc
            0.952
          );
        }
      } else {
        // 5-pointed star outline burst
        const points = 5;
        const stepsPerEdge = isMobile ? 3 : 4;
        const outerR = targetRadius / 17.2;
        const innerR = outerR * 0.42;
        const vertices: Array<{ x: number; y: number }> = [];
        for (let i = 0; i < points * 2; i++) {
          const r = i % 2 === 0 ? outerR : innerR;
          const a = -Math.PI / 2 + (i * Math.PI) / points;
          vertices.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
        }
        for (let i = 0; i < vertices.length; i++) {
          const a = vertices[i];
          const b = vertices[(i + 1) % vertices.length];
          for (let s = 0; s < stepsPerEdge; s++) {
            const t = s / stepsPerEdge;
            allocSpark(
              cx,
              cy,
              a.x + (b.x - a.x) * t,
              a.y + (b.y - a.y) * t,
              s === 0 ? '#eab52c' : color,
              58,
              maxOpacity,
              0.02,
              0.945
            );
          }
        }
      }
    };

    const launchRocketAt = (
      cx: number,
      cy: number,
      targetRadius: number,
      maxOpacity: number
    ) => {
      const color = palette[Math.floor(Math.random() * palette.length)];
      const pattern = PATTERNS[patternCursor % PATTERNS.length];
      patternCursor++;

      if (!isHanoiMode) {
        detonateBurst(cx, cy, targetRadius, color, maxOpacity, pattern);
        return;
      }

      // Launch pill rocket from the skyline bottom up to (cx, cy)
      for (let i = 0; i < MAX_ROCKET_POOL; i++) {
        const rk = rocketPool[i];
        if (!rk.active) {
          const startY = Math.max(cy + 40, height - (isMobile ? 48 : 72));
          const startX = cx + (Math.random() - 0.5) * 28;
          const frames = Math.max(16, Math.min(34, Math.round((startY - cy) / 7.5)));
          rk.active = true;
          rk.x = startX;
          rk.y = startY;
          rk.targetX = cx;
          rk.targetY = cy;
          rk.vx = (cx - startX) / frames;
          rk.vy = (cy - startY) / frames;
          rk.targetRadius = targetRadius;
          rk.maxOpacity = maxOpacity;
          rk.color = color;
          rk.pattern = pattern;
          rk.trail = [];
          activeRocketCount++;
          return;
        }
      }
    };

    const spawnBurstInZone = () => {
      if (zones.length === 0) return;
      // Mobile A7: strictly max 1 burst at a time
      if (isHanoiMode && isMobile && (activeRocketCount > 0 || activeSparkCount > 12)) return;

      const zone = zones[Math.floor(Math.random() * zones.length)];
      const cx = zone.xMin + Math.random() * Math.max(0, zone.xMax - zone.xMin);
      const cy = zone.yMin + Math.random() * Math.max(0, zone.yMax - zone.yMin);
      const targetRadius =
        zone.minRadius + Math.random() * Math.max(0, zone.maxRadius - zone.minRadius);
      launchRocketAt(cx, cy, targetRadius, zone.maxOpacity);
    };

    let salvoTimer: ReturnType<typeof setTimeout> | null = null;
    const celebrationTimers: Array<ReturnType<typeof setTimeout>> = [];

    const clearCelebrationTimers = () => {
      while (celebrationTimers.length > 0) {
        const t = celebrationTimers.pop();
        if (t) clearTimeout(t);
      }
    };

    const getWaitWindowMs = (): [number, number] => {
      if (fireworksConfig.scheduleByPhase) {
        const info = getNewYearPhase(getNow());
        return info.fireworkIntervalMs;
      }
      return [6000, 8000];
    };

    const scheduleNextSalvo = (initialDelayMs?: number) => {
      if (salvoTimer) clearTimeout(salvoTimer);
      const [minMs, maxMs] = getWaitWindowMs();
      const waitMs = initialDelayMs ?? minMs + Math.random() * Math.max(0, maxMs - minMs);

      salvoTimer = setTimeout(() => {
        if (!document.hidden && inView) {
          const canAutoFire =
            !fireworksConfig.scheduleByPhase || getNewYearPhase(getNow()).fireworksAllowed;
          const inCelebration = Date.now() < celebrationUntilMs;
          if (canAutoFire && !inCelebration) {
            if (isHanoiMode) {
              spawnBurstInZone();
            } else {
              const bursts = 2 + Math.floor(Math.random() * 2);
              for (let b = 0; b < bursts; b++) {
                const t = setTimeout(() => {
                  if (!document.hidden && inView) spawnBurstInZone();
                }, b * 340);
                celebrationTimers.push(t);
              }
            }
          }
        }
        scheduleNextSalvo();
      }, waitMs);
    };

    const onCelebrate = (e: Event) => {
      const detail = (e as CustomEvent<{ mode?: 'full' | 'short'; durationMs?: number }>).detail;
      const celMode = detail?.mode ?? 'full';
      const durationMs = detail?.durationMs ?? (celMode === 'short' ? 6000 : 25000);
      celebrationUntilMs = Date.now() + durationMs;
      clearCelebrationTimers();

      // Full 25s midnight celebration: 12–16 bursts staggered across 25s; Short 6s: 4 bursts
      const burstCount = celMode === 'short' ? (isMobile ? 2 : 4) : isMobile ? 8 : 14;
      const stepMs = Math.max(550, Math.floor((durationMs - 1800) / Math.max(1, burstCount)));

      for (let b = 0; b < burstCount; b++) {
        const delay = b * stepMs + Math.floor(Math.random() * 280);
        const t = setTimeout(() => {
          if (!document.hidden && inView) {
            spawnBurstInZone();
          }
        }, delay);
        celebrationTimers.push(t);
      }
    };

    window.addEventListener('hup-new-year-celebrate', onCelebrate);

    // Part B1: Click empty sky inside hero section to launch a firework (max 2/sec)
    const clickTimestamps: number[] = [];
    const onHeroClick = (e: MouseEvent) => {
      if (!isHanoiMode || !fireworksConfig.clickToLaunch || document.hidden) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // Ignore clicks on interactive controls, hero text block, or clock card
      if (target.closest('a, button, input, select, textarea, [role="button"]')) return;
      if (textRef.current?.contains(target) || clockRef.current?.contains(target)) return;

      const secRect = sectionEl.getBoundingClientRect();
      const clickX = e.clientX - secRect.left;
      const clickY = e.clientY - secRect.top;

      // Reject if click coordinates fall inside text or clock bounding rects (+8px padding)
      const checkOverlap = (el: HTMLElement | null) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return (
          e.clientX >= r.left - CLEARANCE &&
          e.clientX <= r.right + CLEARANCE &&
          e.clientY >= r.top - CLEARANCE &&
          e.clientY <= r.bottom + CLEARANCE
        );
      };
      if (checkOverlap(textRef.current) || checkOverlap(clockRef.current)) return;
      if (clickY < GARLAND_HEIGHT + 16 || clickY > height - (isMobile ? 70 : 105)) return;

      // Rate-limit: max 2 clicks per 1000ms
      const now = Date.now();
      while (clickTimestamps.length > 0 && now - clickTimestamps[0] > 1000) {
        clickTimestamps.shift();
      }
      if (clickTimestamps.length >= 2) return;
      clickTimestamps.push(now);

      launchRocketAt(clickX, clickY, isMobile ? 30 : 58, 1);
    };
    if (isHanoiMode && fireworksConfig.clickToLaunch) {
      sectionEl.addEventListener('click', onHeroClick);
    }

    let rafId = 0;
    let paused = document.hidden;
    let inView = true;
    let lastFrameTs = 0;
    let slowWindowStart = 0;
    let slowFrameSum = 0;
    let slowFrameCount = 0;

    const tick = (ts: number) => {
      if (paused || !inView) return;

      // A7 frame-time watchdog: if average frame > 24ms over 2 seconds, halve particle budget
      if (lastFrameTs > 0 && !degradedHalf) {
        const dt = ts - lastFrameTs;
        if (dt < 200) {
          if (slowWindowStart === 0) slowWindowStart = ts;
          slowFrameSum += dt;
          slowFrameCount += 1;
          if (ts - slowWindowStart >= 2000) {
            if (slowFrameCount > 0 && slowFrameSum / slowFrameCount > 24) {
              degradedHalf = true;
            }
            slowWindowStart = ts;
            slowFrameSum = 0;
            slowFrameCount = 0;
          }
        }
      }
      lastFrameTs = ts;

      ctx.clearRect(0, 0, width, height);

      // Update & draw pill rockets
      for (let i = 0; i < MAX_ROCKET_POOL; i++) {
        const rk = rocketPool[i];
        if (!rk.active) continue;

        rk.trail.push({ x: rk.x, y: rk.y });
        if (rk.trail.length > 5) rk.trail.shift();

        rk.x += rk.vx;
        rk.y += rk.vy;

        // Draw 3–4px pixel rocket trail
        for (let t = 0; t < rk.trail.length; t++) {
          const pt = rk.trail[t];
          ctx.globalAlpha = ((t + 1) / (rk.trail.length + 1)) * 0.7;
          ctx.fillStyle = t % 2 === 0 ? '#c77700' : rk.color;
          const sz = t >= rk.trail.length - 2 ? 4 : 3;
          ctx.fillRect(Math.round(pt.x / 3) * 3, Math.round(pt.y / 3) * 3, sz, sz);
        }

        // Draw crisp x2 pixel pill rocket
        ctx.globalAlpha = 1;
        if (rocketImg && rocketImg.complete && rocketImg.naturalWidth > 0) {
          ctx.imageSmoothingEnabled = false;
          const rw = rocketImg.naturalWidth * 2;
          const rh = rocketImg.naturalHeight * 2;
          ctx.drawImage(rocketImg, Math.round(rk.x - rw / 2), Math.round(rk.y - rh / 2), rw, rh);
        } else {
          ctx.fillStyle = rk.color;
          ctx.fillRect(Math.round(rk.x) - 2, Math.round(rk.y) - 4, 5, 10);
        }

        if (rk.y <= rk.targetY) {
          rk.active = false;
          activeRocketCount = Math.max(0, activeRocketCount - 1);
          detonateBurst(rk.targetX, rk.targetY, rk.targetRadius, rk.color, rk.maxOpacity, rk.pattern);
        }
      }

      // Update & draw pooled sparks
      for (let i = 0; i < MAX_SPARK_POOL; i++) {
        const s = sparkPool[i];
        if (!s.active) continue;

        s.life += 1;
        if (s.life >= s.maxLife) {
          s.active = false;
          activeSparkCount = Math.max(0, activeSparkCount - 1);
          continue;
        }

        s.prevX = s.x;
        s.prevY = s.y;
        s.vx *= s.drag;
        s.vy = s.vy * s.drag + s.gravity;
        s.x += s.vx;
        s.y += s.vy;

        // 100% opacity for first 60% of lifetime, then smooth fade
        const progress = s.life / s.maxLife;
        const alpha = progress <= 0.6 ? 1 : Math.max(0, 1 - (progress - 0.6) / 0.4);

        const gx = s.snapGrid > 1 ? Math.round(s.x / s.snapGrid) * s.snapGrid : Math.round(s.x);
        const gy = s.snapGrid > 1 ? Math.round(s.y / s.snapGrid) * s.snapGrid : Math.round(s.y);

        // Softer lighter tail pixel behind spark in Hanoi New Year mode
        if (isHanoiMode && s.life > 1) {
          const tx = Math.round(s.prevX / s.snapGrid) * s.snapGrid;
          const ty = Math.round(s.prevY / s.snapGrid) * s.snapGrid;
          if (tx !== gx || ty !== gy) {
            ctx.globalAlpha = alpha * s.maxOpacity * 0.48;
            ctx.fillStyle = s.tailColor;
            ctx.fillRect(tx, ty, s.size, s.size);
          }
        }

        ctx.globalAlpha = alpha * s.maxOpacity;
        ctx.fillStyle = s.color;
        ctx.fillRect(gx - Math.floor(s.size / 2), gy - Math.floor(s.size / 2), s.size, s.size);
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(tick);
    };

    const updateLoopState = () => {
      if (!paused && inView) {
        lastFrameTs = 0;
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(rafId);
      }
    };

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused) {
        // Tab returned: reset schedule cleanly with ZERO catch-up bursts (A6)
        clearCelebrationTimers();
        scheduleNextSalvo(1400);
      }
      updateLoopState();
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              inView = entries[0]?.isIntersecting ?? true;
              updateLoopState();
            },
            { threshold: 0.01 }
          )
        : null;
    io?.observe(sectionEl);

    scheduleNextSalvo(550);
    window.addEventListener('resize', computeZones, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    updateLoopState();

    return () => {
      if (salvoTimer) clearTimeout(salvoTimer);
      clearCelebrationTimers();
      ro?.disconnect();
      io?.disconnect();
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', computeZones);
      window.removeEventListener('hup-new-year-celebrate', onCelebrate);
      document.removeEventListener('visibilitychange', onVisibility);
      if (isHanoiMode && fireworksConfig.clickToLaunch) {
        sectionEl.removeEventListener('click', onHeroClick);
      }
    };
  }, [shouldRun, fireworksConfig, isHanoiMode, sectionRef, textRef, clockRef, getNow]);

  if (!shouldRun) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-[2]"
    />
  );
}
