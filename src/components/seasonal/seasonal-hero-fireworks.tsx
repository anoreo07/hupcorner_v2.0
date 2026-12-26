'use client';

import { useEffect, useRef } from 'react';
import { useSeasonal } from './seasonal-context';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
}

/**
 * Pixel fireworks canvas mounted ONLY in the upper half of the Hero section, behind hero text.
 * Draws crisp 3px × 3px square particles on a transparent background, 2–3 bursts every 6–8 seconds.
 * 100% data-driven from active.resolvedScene.fireworks & active.fireworksActiveToday.
 */
export function SeasonalHeroFireworks() {
  const { active, shouldAnimate } = useSeasonal();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const fireworksConfig = active?.resolvedScene?.fireworks;
  const shouldRun = Boolean(shouldAnimate && active?.fireworksActiveToday && fireworksConfig);

  useEffect(() => {
    if (!shouldRun || !fireworksConfig) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = canvas.parentElement?.clientWidth || window.innerWidth;
    let height = canvas.parentElement?.clientHeight || 220;

    const resize = () => {
      width = canvas.parentElement?.clientWidth || window.innerWidth;
      height = canvas.parentElement?.clientHeight || 220;
      canvas.width = width;
      canvas.height = height;
    };
    resize();

    const sparks: Spark[] = [];
    const palette = fireworksConfig.colors.length > 0 ? fireworksConfig.colors : ['#D43B2C', '#C9A227'];

    const spawnBurst = (cx: number, cy: number) => {
      const color = palette[Math.floor(Math.random() * palette.length)];
      const count = width < 768 ? 14 : 22;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = 1.1 + Math.random() * 1.9;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color,
          life: 0,
          maxLife: 46 + Math.floor(Math.random() * 20),
        });
      }
    };

    const launchSalvo = () => {
      const bursts = 2 + Math.floor(Math.random() * 2); // 2–3 bursts per salvo
      for (let b = 0; b < bursts; b++) {
        const delay = b * 360;
        setTimeout(() => {
          if (document.hidden) return;
          const cx = width * (0.14 + Math.random() * 0.72);
          const cy = height * (0.18 + Math.random() * 0.55);
          spawnBurst(cx, cy);
        }, delay);
      }
    };

    // Initial subtle salvo shortly after mount, then every 6–8s
    let salvoTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleNextSalvo = (initialDelayMs?: number) => {
      const waitMs = initialDelayMs ?? 6000 + Math.random() * 2000;
      salvoTimer = setTimeout(() => {
        if (!document.hidden) launchSalvo();
        scheduleNextSalvo();
      }, waitMs);
    };
    scheduleNextSalvo(700);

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
        s.vx *= 0.965;
        s.vy = s.vy * 0.965 + 0.03;
        s.x += s.vx;
        s.y += s.vy;

        const alpha = Math.max(0, 1 - s.life / s.maxLife);
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = s.color;
        // Crisp 3px × 3px pixel square particle
        ctx.fillRect(Math.round(s.x), Math.round(s.y), 3, 3);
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

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    if (!paused) rafId = requestAnimationFrame(tick);

    return () => {
      if (salvoTimer) clearTimeout(salvoTimer);
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [shouldRun, fireworksConfig]);

  if (!shouldRun) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-x-0 top-0 h-1/2 z-0"
    />
  );
}
