'use client';

import { useEffect, useRef } from 'react';
import type { SceneFallingConfig, SeasonalDecorConfig } from '@/lib/seasonal/types';
import { getSpriteSrc } from '@/lib/seasonal/sprites';

interface SeasonalCanvasProps {
  falling: SceneFallingConfig;
  decor: SeasonalDecorConfig;
}

interface FallingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  layer: number;
  angle: number;
  spin: number;
  swayPhase: number;
  swaySpeed: number;
  opacity: number;
  color: string;
  spriteIdx: number;
  isCrystal?: boolean;
}

const PIXEL_CONFETTI_COLORS = ['#D43B2C', '#C9A227', '#2563EB', '#2F6B4F', '#EC4899'];

/**
 * Shared single-canvas falling particle engine.
 * 100% data-driven from `falling: SceneFallingConfig` (zero event-name conditionals).
 * Only loads images for the active event's `falling.sprites`.
 * Halves particle count automatically on screens < 768px.
 */
export default function SeasonalCanvas({ falling, decor }: SeasonalCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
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
      ctx.imageSmoothingEnabled = false;
    };
    resize();

    const isMobile = width < 768;
    const speedMult = decor.particleSpeed ?? 1;
    const sizeMult = decor.particleSize ?? 1;
    const baseDensity = falling.density;
    const isLargeSprite = falling.kind === 'blossoms' || falling.kind === 'sprite-sparse';
    const count = isLargeSprite
      ? Math.min(isMobile ? 5 : 10, Math.max(2, Math.round(isMobile ? baseDensity * 0.5 : baseDensity)))
      : falling.kind === 'snow'
      ? Math.min(120, Math.max(20, Math.round(isMobile ? baseDensity * 0.5 : baseDensity * 1.35)))
      : Math.max(5, Math.round(isMobile ? baseDensity * 0.5 : baseDensity));

    // Preload ONLY the sprite images needed by this active event
    const spriteNames = falling.sprites ?? [];
    const loadedImages: HTMLImageElement[] = [];
    let cancelled = false;

    for (const name of spriteNames) {
      const img = new Image();
      img.src = getSpriteSrc(name);
      loadedImages.push(img);
    }

    // Margin-weighted X distribution (denser along page margins, sparser over central content)
    const pickMarginWeightedX = () => {
      const marginW = width >= 1280 ? Math.max(120, (width - 1020) / 2) : width * 0.2;
      if (Math.random() < 0.72) {
        return Math.random() < 0.5
          ? Math.random() * marginW
          : width - Math.random() * marginW;
      }
      return marginW + Math.random() * Math.max(1, width - marginW * 2);
    };

    const spawnParticle = (randomPos: boolean): FallingParticle => {
      const layer = Math.floor(Math.random() * 3);

      if (falling.kind === 'snow') {
        const isCrystal = Math.random() < 0.25;
        const radius = isCrystal
          ? (6 + Math.random() * 3) * sizeMult
          : (1.3 + Math.random() * 1.1) * sizeMult;
        const speeds = [0.45, 0.78, 1.12];
        return {
          x: pickMarginWeightedX(),
          y: randomPos ? Math.random() * height : -18 - Math.random() * 45,
          vx: (Math.random() - 0.5) * 0.22,
          vy: (isCrystal ? speeds[layer] * 0.85 : speeds[layer]) * (0.85 + Math.random() * 0.3) * speedMult,
          size: radius,
          layer,
          angle: Math.random() * Math.PI * 2,
          spin: isCrystal ? (Math.random() - 0.5) * 0.015 : 0,
          swayPhase: Math.random() * Math.PI * 2,
          swaySpeed: 0.009 + Math.random() * 0.013,
          opacity: 0.62 + Math.random() * 0.3,
          color: '#8FA9C4',
          spriteIdx: 0,
          isCrystal,
        };
      }

      if (falling.kind === 'confetti-pixel') {
        return {
          x: Math.random() * width,
          y: randomPos ? Math.random() * height : -12 - Math.random() * 60,
          vx: (Math.random() - 0.5) * 0.35,
          vy: (0.7 + layer * 0.35) * speedMult,
          size: 3, // Strict 3px × 3px pixel square confetti
          layer,
          angle: 0,
          spin: 0,
          swayPhase: Math.random() * Math.PI * 2,
          swaySpeed: 0.018 + Math.random() * 0.018,
          opacity: 0.82,
          color: PIXEL_CONFETTI_COLORS[Math.floor(Math.random() * PIXEL_CONFETTI_COLORS.length)],
          spriteIdx: 0,
        };
      }

      // 'blossoms' or 'sprite-sparse' (integer x2 sprite scale, no smooth rotation)
      const baseOpacity = falling.opacity ?? (falling.kind === 'blossoms' ? 0.85 : 0.6);
      return {
        x: pickMarginWeightedX(),
        y: randomPos ? Math.random() * height : -24 - Math.random() * 60,
        vx: (Math.random() - 0.5) * 0.2,
        vy: (0.48 + layer * 0.22) * speedMult,
        size: 2, // Integer x2 multiplier (10px -> 20px)
        layer,
        angle: 0,
        spin: 0,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 0.012 + Math.random() * 0.014,
        opacity: baseOpacity,
        color: '#8FA9C4',
        spriteIdx: spriteNames.length > 0 ? Math.floor(Math.random() * spriteNames.length) : 0,
      };
    };

    const particles: FallingParticle[] = [];
    for (let i = 0; i < count; i++) {
      particles.push(spawnParticle(true));
    }

    // Celebrate boost for confetti-pixel during New Year midnight / welcome celebration
    const onCelebrate = (e: Event) => {
      if (falling.kind !== 'confetti-pixel') return;
      const detail = (e as CustomEvent<{ mode?: 'full' | 'short' }>).detail;
      const extra = detail?.mode === 'short' ? (isMobile ? 16 : 36) : isMobile ? 30 : 75;
      const cap = isMobile ? 75 : 160;
      for (let i = 0; i < extra && particles.length < cap; i++) {
        const p = spawnParticle(false);
        p.y = -Math.random() * 160;
        p.vy *= 1.25;
        particles.push(p);
      }
    };
    window.addEventListener('hup-new-year-celebrate', onCelebrate);

    const drawParticle = (p: FallingParticle) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.opacity);

      if (falling.kind === 'snow') {
        if (p.isCrystal) {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.25;
          ctx.lineCap = 'round';
          const r = p.size;
          const barbOffset = r * 0.62;
          const barbLen = r * 0.28;
          for (let arm = 0; arm < 6; arm++) {
            const rad = (arm * Math.PI) / 3;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(cos * r, sin * r);
            const bx = cos * barbOffset;
            const by = sin * barbOffset;
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(rad + 0.65) * barbLen, by + Math.sin(rad + 0.65) * barbLen);
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(rad - 0.65) * barbLen, by + Math.sin(rad - 0.65) * barbLen);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (falling.kind === 'confetti-pixel') {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
      } else {
        // Pixel sprite rendering at exact integer scale (x2) with crisp pixelated sampling
        const img = loadedImages[p.spriteIdx];
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.imageSmoothingEnabled = false;
          const drawW = img.naturalWidth * p.size;
          const drawH = img.naturalHeight * p.size;
          ctx.drawImage(img, Math.round(p.x), Math.round(p.y), drawW, drawH);
        }
      }

      ctx.restore();
    };

    let rafId = 0;
    let paused = document.hidden;

    const tick = () => {
      if (paused || cancelled) return;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.swayPhase += p.swaySpeed;
        p.angle += p.spin;
        p.x += p.vx + Math.sin(p.swayPhase) * (0.3 + p.layer * 0.16);
        p.y += p.vy;

        if (p.y > height + 24) {
          particles[i] = spawnParticle(false);
        } else if (p.x < -24) {
          p.x = width + 18;
        } else if (p.x > width + 24) {
          p.x = -18;
        }

        drawParticle(p);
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
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('hup-new-year-celebrate', onCelebrate);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [falling, decor]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}
