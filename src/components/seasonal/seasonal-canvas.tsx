'use client';

import { useEffect, useRef } from 'react';
import type { SeasonalDecorConfig, SeasonalEventKey } from '@/lib/seasonal/types';

interface SeasonalCanvasProps {
  eventKey: SeasonalEventKey;
  decor: SeasonalDecorConfig;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  layer: number; // 0 = far, 1 = mid, 2 = near
  angle: number;
  spin: number;
  swayPhase: number;
  swaySpeed: number;
  opacity: number;
}

export default function SeasonalCanvas({ eventKey, decor }: SeasonalCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!decor.particles) return;
    if (eventKey !== 'christmas') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const isMobile = width < 768;
    const baseDensity = decor.particleDensity ?? 50;
    const count = Math.max(10, Math.round(isMobile ? baseDensity * 0.5 : baseDensity));
    const speedMult = decor.particleSpeed ?? 1;
    const sizeMult = decor.particleSize ?? 1;

    const createFlake = (randomY: boolean): Particle => {
      const layer = Math.floor(Math.random() * 3); // 0, 1, 2
      const layerSizes = [1.8, 3.1, 4.6];
      const layerSpeeds = [0.45, 0.85, 1.35];
      const layerOpacity = [0.45, 0.72, 0.92];
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -12 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 0.25,
        vy: layerSpeeds[layer] * (0.8 + Math.random() * 0.4) * speedMult,
        size: layerSizes[layer] * (0.85 + Math.random() * 0.3) * sizeMult,
        layer,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.015,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 0.01 + Math.random() * 0.015,
        opacity: layerOpacity[layer],
      };
    };

    const particles: Particle[] = Array.from({ length: count }, () => createFlake(true));

    let rafId = 0;
    let paused = document.hidden;

    const drawSnowflake = (p: Particle) => {
      ctx.save();
      ctx.globalAlpha = p.opacity;
      // Subtle crisp rim so snow stays visible on #F7F5F1 ivory paper
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = 'rgba(130, 155, 185, 0.45)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    const tick = () => {
      if (paused) return;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.swayPhase += p.swaySpeed;
        p.x += p.vx + Math.sin(p.swayPhase) * (0.35 + p.layer * 0.18);
        p.y += p.vy;
        p.angle += p.spin;

        if (p.y > height + 16) {
          particles[i] = createFlake(false);
        } else if (p.x < -16) {
          p.x = width + 12;
        } else if (p.x > width + 16) {
          p.x = -12;
        }

        drawSnowflake(p);
      }

      rafId = requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      paused = document.hidden;
      if (!paused) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(rafId);
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!paused) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [eventKey, decor]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40"
    />
  );
}
