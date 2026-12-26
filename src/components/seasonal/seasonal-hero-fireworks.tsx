'use client';

import React, { useEffect, useRef } from 'react';
import { useSeasonal } from './seasonal-context';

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

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  maxOpacity: number;
}

const CLEARANCE = 8;
const GARLAND_HEIGHT = 24;

/**
 * Pixel fireworks canvas inside the Hero section, positioned behind hero text (`z-0`).
 * - 28–40 square 4px sparks per burst, burst radius 45–75px on desktop.
 * - Full 100% opacity for first 60% of lifetime, then smooth fade.
 * - Burst centers computed strictly from real DOM empty spaces (left margin, right margin,
 *   or gap between hero text and clock card) with >= 8px clearance from text & clock card.
 * - Fallback on tight screens (mobile): 25–35px radius in the strip between garland and hero text;
 *   if still insufficient space, draws behind text at max 35% opacity.
 * - Also fires a celebratory salvo when receiving `hup-new-year-midnight`.
 */
export function SeasonalHeroFireworks({
  sectionRef,
  textRef,
  clockRef,
}: SeasonalHeroFireworksProps) {
  const { active, shouldAnimate } = useSeasonal();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const fireworksConfig = active?.resolvedScene?.fireworks;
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
    let zones: SafeZone[] = [];

    const computeZones = () => {
      const secRect = sectionEl.getBoundingClientRect();
      width = Math.max(1, Math.round(secRect.width));
      height = Math.max(1, Math.round(secRect.height));
      canvas.width = width;
      canvas.height = height;

      const textRect = textRef.current?.getBoundingClientRect();
      const clockRect = clockRef.current?.getBoundingClientRect();

      const upperH = Math.max(120, Math.round(height * 0.65));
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
        const cLeft = clockRect.left - secRect.left;
        const cRight = clockRect.right - secRect.left;
        const isTwoCol = cLeft > tRight + 16;

        if (isTwoCol) {
          // 1. Left margin outside hero text
          addBox(CLEARANCE, tLeft - CLEARANCE, GARLAND_HEIGHT + CLEARANCE, upperH, 45, 75, 1);
          // 2. Right margin outside clock card
          addBox(cRight + CLEARANCE, width - CLEARANCE, GARLAND_HEIGHT + CLEARANCE, upperH, 45, 75, 1);
          // 3. Center gap between hero text and clock card
          addBox(tRight + CLEARANCE, cLeft - CLEARANCE, GARLAND_HEIGHT + CLEARANCE, upperH, 45, 75, 1);
        }

        // Fallback 1: Smaller radius (25–35px) in top empty strip between garland and hero text
        if (found.length === 0) {
          addBox(CLEARANCE, width - CLEARANCE, GARLAND_HEIGHT + 4, tTop - CLEARANCE, 25, 35, 1);
        }

        // Also check left/right margins with smaller 25–35px radius if top strip didn't fit
        if (found.length === 0 && isTwoCol) {
          addBox(CLEARANCE, tLeft - CLEARANCE, GARLAND_HEIGHT + CLEARANCE, upperH, 25, 35, 1);
          addBox(cRight + CLEARANCE, width - CLEARANCE, GARLAND_HEIGHT + CLEARANCE, upperH, 25, 35, 1);
          addBox(tRight + CLEARANCE, cLeft - CLEARANCE, GARLAND_HEIGHT + CLEARANCE, upperH, 25, 35, 1);
        }
      }

      // Fallback 2: Still no safe open space (narrow mobile) -> draw behind text at max 35% opacity
      if (found.length === 0) {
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

    const sparks: Spark[] = [];
    const palette =
      fireworksConfig.colors.length > 0 ? fireworksConfig.colors : ['#d7261e', '#d99a00'];

    const spawnBurst = () => {
      if (zones.length === 0) return;
      const zone = zones[Math.floor(Math.random() * zones.length)];
      const cx = zone.xMin + Math.random() * Math.max(0, zone.xMax - zone.xMin);
      const cy = zone.yMin + Math.random() * Math.max(0, zone.yMax - zone.yMin);
      const targetRadius = zone.minRadius + Math.random() * Math.max(0, zone.maxRadius - zone.minRadius);
      const color = palette[Math.floor(Math.random() * palette.length)];
      const count = 28 + Math.floor(Math.random() * 13); // 28–40 sparks per burst
      const maxLife = 54 + Math.floor(Math.random() * 14);
      // Geometric sum of drag 0.945^t for ~54 frames ≈ 17.4 -> initial speed scales cleanly to targetRadius
      const baseSpeed = targetRadius / 17.5;

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.12;
        const radialScale = i % 3 === 0 ? 0.65 + Math.random() * 0.25 : 0.88 + Math.random() * 0.14;
        const speed = baseSpeed * radialScale;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color,
          life: 0,
          maxLife,
          maxOpacity: zone.maxOpacity,
        });
      }
    };

    const launchSalvo = (burstCount?: number) => {
      const bursts = burstCount ?? 2 + Math.floor(Math.random() * 2); // 2–3 bursts
      for (let b = 0; b < bursts; b++) {
        const delay = b * 340;
        setTimeout(() => {
          if (document.hidden) return;
          spawnBurst();
        }, delay);
      }
    };

    let salvoTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleNextSalvo = (initialDelayMs?: number) => {
      const waitMs = initialDelayMs ?? 6000 + Math.random() * 2000;
      salvoTimer = setTimeout(() => {
        if (!document.hidden) launchSalvo();
        scheduleNextSalvo();
      }, waitMs);
    };
    scheduleNextSalvo(450);

    const onMidnightCelebrate = () => {
      if (!document.hidden) launchSalvo(3);
    };
    window.addEventListener('hup-new-year-midnight', onMidnightCelebrate);

    let rafId = 0;
    let paused = document.hidden;

    const tick = () => {
      if (paused) return;
      ctx.clearRect(0, 0, width, height);

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += 1;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        s.vx *= 0.945;
        s.vy = s.vy * 0.945 + 0.025;
        s.x += s.vx;
        s.y += s.vy;

        // 100% opacity for first 60% of lifetime, then fade smoothly to 0
        const progress = s.life / s.maxLife;
        const alpha = progress <= 0.6 ? 1 : Math.max(0, 1 - (progress - 0.6) / 0.4);
        ctx.globalAlpha = alpha * s.maxOpacity;
        ctx.fillStyle = s.color;
        // Crisp 4px × 4px pixel square spark
        ctx.fillRect(Math.round(s.x) - 2, Math.round(s.y) - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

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

    window.addEventListener('resize', computeZones, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    if (!paused) rafId = requestAnimationFrame(tick);

    return () => {
      if (salvoTimer) clearTimeout(salvoTimer);
      ro?.disconnect();
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', computeZones);
      window.removeEventListener('hup-new-year-midnight', onMidnightCelebrate);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [shouldRun, fireworksConfig, sectionRef, textRef, clockRef]);

  if (!shouldRun) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-0"
    />
  );
}
