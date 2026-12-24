'use client';

import { useEffect, useRef } from 'react';
import type { SeasonalDecorConfig, SeasonalEventKey } from '@/lib/seasonal/types';

interface SeasonalCanvasProps {
  eventKey: SeasonalEventKey;
  decor: SeasonalDecorConfig;
  vnDateIso: string;
}

interface GenericParticle {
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
  kind: 'snow' | 'snow-crystal' | 'petal' | 'leaf' | 'bubble' | 'lantern' | 'dove' | 'spark' | 'confetti';
  life?: number;
  maxLife?: number;
}

const CONFETTI_DAILY_KEY = 'hup_corner_newyear_confetti_date';

/**
 * Shared single-canvas effect engine supporting all 8 declarative seasonal presets:
 * - christmas: 3-layer swaying snow
 * - new_year: periodic firework bursts + once-daily confetti celebration
 * - lunar_new_year: pink peach & yellow apricot petals
 * - summer: sparse flamboyant red petals + gentle bubbles
 * - winter: sparse autumn/winter dry leaves (NO snow for Hanoi winter!)
 * - mid_autumn: slow rising warm paper lanterns
 * - reunification: white peace doves gliding gently
 * - national_day: gentle dignified celebratory fireworks
 */
export default function SeasonalCanvas({ eventKey, decor, vnDateIso }: SeasonalCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!decor.particles) return;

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
    const count =
      eventKey === 'christmas'
        ? Math.min(140, Math.max(20, Math.round(isMobile ? baseDensity * 0.75 : baseDensity * 1.6)))
        : Math.max(8, Math.round(isMobile ? baseDensity * 0.5 : baseDensity));
    const speedMult = decor.particleSpeed ?? 1;
    const sizeMult = decor.particleSize ?? 1;

    // Sample X coordinate denser along left/right margins, sparser over central content column
    const pickMarginWeightedX = () => {
      const marginW = width >= 1280 ? Math.max(120, (width - 1020) / 2) : width * 0.2;
      if (Math.random() < 0.72) {
        // Spawn in left or right margin
        return Math.random() < 0.5
          ? Math.random() * marginW
          : width - Math.random() * marginW;
      }
      // Gentle snow over content column
      return marginW + Math.random() * Math.max(1, width - marginW * 2);
    };

    const particles: GenericParticle[] = [];
    const burstParticles: GenericParticle[] = [];

    const spawnAmbient = (randomPos: boolean): GenericParticle => {
      const layer = Math.floor(Math.random() * 3);
      if (eventKey === 'christmas') {
        // ~1/4 are 6-arm snowflake crystals (diameter 12-18px -> radius 6-9px),
        // ~3/4 are crisp dots (diameter 2.6-4.8px -> radius 1.3-2.4px).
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
          opacity: 0.62 + Math.random() * 0.3, // 0.62–0.92
          color: '#8FA9C4',
          kind: isCrystal ? 'snow-crystal' : 'snow',
        };
      }

      if (eventKey === 'lunar_new_year') {
        const isPeach = Math.random() < 0.58;
        return {
          x: Math.random() * width,
          y: randomPos ? Math.random() * height : -16 - Math.random() * 50,
          vx: (Math.random() - 0.5) * 0.3,
          vy: (0.65 + layer * 0.35) * speedMult,
          size: (4 + layer * 1.6) * sizeMult,
          layer,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.03,
          swayPhase: Math.random() * Math.PI * 2,
          swaySpeed: 0.014 + Math.random() * 0.016,
          opacity: 0.78,
          color: isPeach ? '#F48FB1' : '#FACC15',
          kind: 'petal',
        };
      }

      if (eventKey === 'summer') {
        const isBubble = Math.random() < 0.45;
        return {
          x: Math.random() * width,
          y: randomPos ? Math.random() * height : isBubble ? height + 16 : -16,
          vx: (Math.random() - 0.5) * 0.25,
          vy: isBubble ? -(0.45 + layer * 0.22) * speedMult : (0.6 + layer * 0.3) * speedMult,
          size: isBubble ? (4 + layer * 2.5) * sizeMult : (4.5 + layer * 1.5) * sizeMult,
          layer,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.025,
          swayPhase: Math.random() * Math.PI * 2,
          swaySpeed: 0.012 + Math.random() * 0.015,
          opacity: isBubble ? 0.35 : 0.75,
          color: isBubble ? '#38BDF8' : '#E04328',
          kind: isBubble ? 'bubble' : 'petal',
        };
      }

      if (eventKey === 'winter') {
        // Hanoi winter: sparse dry autumn/winter leaves (NO snow!)
        const leafColors = ['#9A6B3E', '#B47B44', '#7C532E', '#C49A6C'];
        return {
          x: Math.random() * width,
          y: randomPos ? Math.random() * height : -18 - Math.random() * 50,
          vx: 0.2 + Math.random() * 0.3,
          vy: (0.55 + layer * 0.25) * speedMult,
          size: (5 + layer * 2) * sizeMult,
          layer,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.028,
          swayPhase: Math.random() * Math.PI * 2,
          swaySpeed: 0.012 + Math.random() * 0.014,
          opacity: 0.62,
          color: leafColors[Math.floor(Math.random() * leafColors.length)],
          kind: 'leaf',
        };
      }

      if (eventKey === 'mid_autumn') {
        // Slow floating warm paper lanterns rising up
        const lanternColors = ['#EAB308', '#EA580C', '#D43B2C'];
        return {
          x: Math.random() * width,
          y: randomPos ? Math.random() * height : height + 24 + Math.random() * 60,
          vx: (Math.random() - 0.5) * 0.15,
          vy: -(0.35 + layer * 0.18) * speedMult,
          size: (7 + layer * 3) * sizeMult,
          layer,
          angle: 0,
          spin: 0,
          swayPhase: Math.random() * Math.PI * 2,
          swaySpeed: 0.009 + Math.random() * 0.01,
          opacity: 0.55 + layer * 0.12,
          color: lanternColors[Math.floor(Math.random() * lanternColors.length)],
          kind: 'lantern',
        };
      }

      // reunification: white peace doves gliding gently left -> right
      return {
        x: randomPos ? Math.random() * width : -30 - Math.random() * 80,
        y: 60 + Math.random() * Math.max(120, height * 0.55),
        vx: (0.7 + layer * 0.35) * speedMult,
        vy: (Math.random() - 0.5) * 0.12,
        size: (8 + layer * 2.5) * sizeMult,
        layer,
        angle: 0,
        spin: 0,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 0.08 + Math.random() * 0.04,
        opacity: 0.72,
        color: '#FFFFFF',
        kind: 'dove',
      };
    };

    const isFireworkEvent = eventKey === 'new_year' || eventKey === 'national_day';
    if (!isFireworkEvent) {
      const ambientCount =
        eventKey === 'reunification' ? Math.min(12, Math.max(5, Math.round(count * 0.35))) :
        eventKey === 'mid_autumn' ? Math.min(16, Math.max(6, Math.round(count * 0.45))) :
        count;
      for (let i = 0; i < ambientCount; i++) {
        particles.push(spawnAmbient(true));
      }
    }

    // Spawn firework burst
    const spawnFireworkBurst = () => {
      const cx = width * (0.15 + Math.random() * 0.7);
      const cy = height * (0.14 + Math.random() * 0.32);
      const palette =
        eventKey === 'national_day'
          ? ['#DA251D', '#FFCD00', '#F59E0B', '#F7F5F1']
          : ['#D43B2C', '#EAB308', '#2563EB', '#16A34A', '#EC4899'];
      const color = palette[Math.floor(Math.random() * palette.length)];
      const sparkCount = isMobile ? 16 : 26;
      for (let i = 0; i < sparkCount; i++) {
        const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.15;
        const spd = (1.4 + Math.random() * 2.2) * speedMult;
        burstParticles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          size: (2 + Math.random() * 1.5) * sizeMult,
          layer: 2,
          angle: 0,
          spin: 0,
          swayPhase: 0,
          swaySpeed: 0,
          opacity: 0.95,
          color,
          kind: 'spark',
          life: 0,
          maxLife: 48 + Math.floor(Math.random() * 24),
        });
      }
    };

    // Once-daily confetti burst on New Year
    if (eventKey === 'new_year' && decor.confettiOnceDaily) {
      let alreadyPlayedToday = false;
      try {
        alreadyPlayedToday = localStorage.getItem(CONFETTI_DAILY_KEY) === vnDateIso;
        if (!alreadyPlayedToday) {
          localStorage.setItem(CONFETTI_DAILY_KEY, vnDateIso);
        }
      } catch {
        // ignore
      }
      if (!alreadyPlayedToday) {
        const confettiColors = ['#D43B2C', '#EAB308', '#2563EB', '#16A34A', '#111111'];
        const confettiCount = isMobile ? 45 : 85;
        for (let i = 0; i < confettiCount; i++) {
          burstParticles.push({
            x: Math.random() * width,
            y: -20 - Math.random() * 140,
            vx: (Math.random() - 0.5) * 2.5,
            vy: (2 + Math.random() * 2.8) * speedMult,
            size: (4 + Math.random() * 3.5) * sizeMult,
            layer: 2,
            angle: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 0.15,
            swayPhase: Math.random() * Math.PI * 2,
            swaySpeed: 0.05,
            opacity: 0.9,
            color: confettiColors[i % confettiColors.length],
            kind: 'confetti',
            life: 0,
            maxLife: 240,
          });
        }
      }
    }

    let fireworkCooldown = isFireworkEvent ? 25 : 0;
    let rafId = 0;
    let paused = document.hidden;

    const drawParticle = (p: GenericParticle) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.opacity);

      if (p.kind === 'snow') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'snow-crystal') {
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
          // Small V-barbs along each of the 6 arms
          const bx = cos * barbOffset;
          const by = sin * barbOffset;
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(rad + 0.65) * barbLen, by + Math.sin(rad + 0.65) * barbLen);
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(rad - 0.65) * barbLen, by + Math.sin(rad - 0.65) * barbLen);
          ctx.stroke();
        }
      } else if (p.kind === 'petal' || p.kind === 'leaf') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        if (p.kind === 'leaf') {
          ctx.strokeStyle = 'rgba(17,17,17,0.25)';
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(-p.size, 0);
          ctx.lineTo(p.size, 0);
          ctx.stroke();
        }
      } else if (p.kind === 'bubble') {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'lantern') {
        ctx.translate(p.x, p.y);
        // Warm glow
        ctx.fillStyle = p.color;
        ctx.strokeStyle = 'rgba(17,17,17,0.45)';
        ctx.lineWidth = 0.9;
        const w = p.size * 1.1;
        const h = p.size * 1.45;
        ctx.beginPath();
        ctx.roundRect(-w / 2, -h / 2, w, h, 3);
        ctx.fill();
        ctx.stroke();
        // Candle glow bottom
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(0, h * 0.2, p.size * 0.25, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'dove') {
        ctx.translate(p.x, p.y);
        const wingFlap = Math.sin(p.swayPhase) * (p.size * 0.45);
        ctx.strokeStyle = '#111111';
        ctx.fillStyle = '#FFFFFF';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-p.size, -wingFlap);
        ctx.quadraticCurveTo(-p.size * 0.35, -p.size * 0.5 - wingFlap * 0.4, 0, 0);
        ctx.quadraticCurveTo(p.size * 0.35, -p.size * 0.5 - wingFlap * 0.4, p.size, -wingFlap);
        ctx.quadraticCurveTo(p.size * 0.3, p.size * 0.25, 0, p.size * 0.18);
        ctx.quadraticCurveTo(-p.size * 0.3, p.size * 0.25, -p.size, -wingFlap);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'spark') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
      }

      ctx.restore();
    };

    const tick = () => {
      if (paused) return;
      ctx.clearRect(0, 0, width, height);

      // Update ambient particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.swayPhase += p.swaySpeed;
        p.angle += p.spin;

        if (p.kind === 'dove') {
          p.x += p.vx;
          p.y += p.vy + Math.sin(p.swayPhase * 0.35) * 0.25;
          if (p.x > width + 40) particles[i] = spawnAmbient(false);
        } else if (p.kind === 'lantern' || p.kind === 'bubble') {
          p.x += p.vx + Math.sin(p.swayPhase) * 0.3;
          p.y += p.vy;
          if (p.y < -30) particles[i] = spawnAmbient(false);
        } else {
          p.x += p.vx + Math.sin(p.swayPhase) * (0.35 + p.layer * 0.18);
          p.y += p.vy;
          if (p.y > height + 20) {
            particles[i] = spawnAmbient(false);
          } else if (p.x < -20) {
            p.x = width + 16;
          } else if (p.x > width + 20) {
            p.x = -16;
          }
        }

        drawParticle(p);
      }

      // Periodic fireworks for New Year / National Day
      if (isFireworkEvent) {
        fireworkCooldown -= 1;
        if (fireworkCooldown <= 0) {
          spawnFireworkBurst();
          const intervalBase = eventKey === 'national_day' ? 140 : 105;
          fireworkCooldown = Math.max(45, Math.round(intervalBase / Math.max(0.5, speedMult)));
        }
      }

      // Update transient burst particles (fireworks + once-daily confetti)
      for (let i = burstParticles.length - 1; i >= 0; i--) {
        const p = burstParticles[i];
        p.life = (p.life ?? 0) + 1;
        const maxLife = p.maxLife ?? 60;
        if (p.life >= maxLife || p.y > height + 30) {
          burstParticles.splice(i, 1);
          continue;
        }
        if (p.kind === 'spark') {
          p.vx *= 0.97;
          p.vy = p.vy * 0.97 + 0.035;
          p.x += p.vx;
          p.y += p.vy;
          p.opacity = Math.max(0, 1 - p.life / maxLife);
        } else if (p.kind === 'confetti') {
          p.swayPhase += p.swaySpeed;
          p.x += p.vx + Math.sin(p.swayPhase) * 0.9;
          p.y += p.vy;
          p.angle += p.spin;
          if (p.life > maxLife * 0.75) {
            p.opacity = Math.max(0, 1 - (p.life - maxLife * 0.75) / (maxLife * 0.25));
          }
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
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [eventKey, decor, vnDateIso]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40"
    />
  );
}
