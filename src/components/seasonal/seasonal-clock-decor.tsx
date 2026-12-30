'use client';

import { useEffect, useRef, useState } from 'react';
import { useSeasonal } from './seasonal-context';
import { PixelSprite } from './pixel-sprite';
import {
  getCountdownToNewYear,
  getNewYearPhase,
  resolveCelebrationTrigger,
  type CountdownState,
} from '@/lib/seasonal/clock';

// Survives React StrictMode double-mount in dev, resets automatically on every real page reload
let activePageLoadWelcomeYear: number | null = null;

function CountdownDigitBox({
  value,
  label,
  animate,
}: {
  value: string;
  label: string;
  animate: boolean;
}) {
  return (
    <div className="flex-1 min-w-[60px] border-2 border-ink bg-paper-light px-2 py-2 text-center">
      <div className="overflow-hidden h-[34px] flex items-center justify-center">
        <span
          key={animate ? value : 'static'}
          className={`block font-serif font-bold text-[30px] leading-none text-ink tabular-nums tracking-tight ${
            animate ? 'seasonal-digit-slide' : ''
          }`}
        >
          {value}
        </span>
      </div>
      <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter mt-1">
        {label}
      </span>
    </div>
  );
}

function NewYearCountdown({
  targetYear,
  mode,
  getNow,
  shouldAnimate,
}: {
  targetYear: number;
  mode: 'compact' | 'boxes';
  getNow: () => Date;
  shouldAnimate: boolean;
}) {
  const [state, setState] = useState<CountdownState | null>(null);
  const [isFinalTen, setIsFinalTen] = useState(false);
  const [celebrationActive, setCelebrationActive] = useState(false);
  const [celebrationYear, setCelebrationYear] = useState(targetYear);
  const wasCountingRef = useRef(false);
  const checkedWelcomeRef = useRef(false);
  const celebTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    wasCountingRef.current = false;
    checkedWelcomeRef.current = false;
    setCelebrationActive(false);

    const triggerCelebration = (
      celMode: 'full' | 'short',
      durationMs: number,
      year: number
    ) => {
      setCelebrationYear(year);
      setCelebrationActive(true);
      if (celebTimeoutRef.current) clearTimeout(celebTimeoutRef.current);
      celebTimeoutRef.current = setTimeout(() => {
        if (celMode === 'short') {
          setCelebrationActive(false);
        }
      }, durationMs);

      window.dispatchEvent(
        new CustomEvent('hup-new-year-celebrate', {
          detail: { mode: celMode, durationMs, year },
        })
      );
      window.dispatchEvent(
        new CustomEvent('hup-new-year-midnight', {
          detail: { year, mode: celMode, durationMs },
        })
      );
    };

    const update = () => {
      const now = getNow();
      const phaseInfo = getNewYearPhase(now);
      const next = getCountdownToNewYear(now, phaseInfo.celebrationYear);

      if (!next.expired) {
        wasCountingRef.current = true;
        checkedWelcomeRef.current = false;
        setIsFinalTen(phaseInfo.isFinalTenSeconds || next.totalSeconds <= 10);
        setState(next);
      } else {
        setState(next);
        setIsFinalTen(false);

        if (wasCountingRef.current) {
          wasCountingRef.current = false;
          // Only trigger full 25s celebration if we crossed midnight live (not hours later after sleeping tab)
          const crossedLive = phaseInfo.phase === 'post_midnight_30m';
          if (crossedLive) {
            const trigger = resolveCelebrationTrigger(now, true);
            if (trigger.mode !== 'none') {
              triggerCelebration(trigger.mode, trigger.durationMs, trigger.year);
            }
          }
        } else if (!checkedWelcomeRef.current) {
          checkedWelcomeRef.current = true;
          const trigger = resolveCelebrationTrigger(now, false);
          if (trigger.mode === 'short') {
            activePageLoadWelcomeYear = trigger.year;
            triggerCelebration('short', trigger.durationMs, trigger.year);
          } else if (
            phaseInfo.phase === 'post_midnight_30m' &&
            activePageLoadWelcomeYear === phaseInfo.celebrationYear
          ) {
            // StrictMode remount within the same fresh page load: restore short welcome UI cleanly
            setCelebrationYear(phaseInfo.celebrationYear);
            setCelebrationActive(true);
            if (celebTimeoutRef.current) clearTimeout(celebTimeoutRef.current);
            celebTimeoutRef.current = setTimeout(() => setCelebrationActive(false), 6000);
          }
        }
      }
    };

    update();
    const id = setInterval(update, 250);
    return () => {
      clearInterval(id);
      if (celebTimeoutRef.current) clearTimeout(celebTimeoutRef.current);
    };
  }, [targetYear, getNow]);

  if (!state) return null;

  if (state.expired) {
    if (!celebrationActive) return null;
    return (
      <div
        role="status"
        aria-live="polite"
        className="mt-4 px-4 py-3 border-2 border-red bg-red/5 text-center"
      >
        <p className="font-serif font-bold text-lg text-red">
          Chúc mừng năm mới {celebrationYear}
        </p>
      </div>
    );
  }

  // Boxes mode (A6: Giờ / Phút / Giây + Ngày when > 24h; final 10s = single large digit)
  if (mode === 'boxes') {
    if (isFinalTen) {
      return (
        <div className="mt-4">
          <span className="sr-only">Đếm ngược giao thừa năm {targetYear}</span>
          <div
            aria-hidden="true"
            className="border-2 border-red bg-red/5 px-4 py-3 text-center"
          >
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-red">
              Sắp bước sang năm {targetYear}
            </p>
            <p
              key={shouldAnimate ? state.seconds : 'static'}
              className={`font-serif font-bold text-5xl leading-none text-red mt-1.5 tabular-nums ${
                shouldAnimate ? 'seasonal-digit-slide' : ''
              }`}
            >
              {state.seconds}
            </p>
          </div>
        </div>
      );
    }

    const showDays = state.days > 0;
    const dd = String(state.days).padStart(2, '0');
    const hh = String(state.hours).padStart(2, '0');
    const mm = String(state.minutes).padStart(2, '0');
    const ss = String(state.seconds).padStart(2, '0');

    return (
      <div className="mt-4">
        <span className="sr-only">Đếm ngược tới năm mới {targetYear}</span>
        <p
          aria-hidden="true"
          className="font-mono text-[10px] uppercase tracking-[0.14em] text-red mb-2"
        >
          Đếm ngược 00:00 ngày 1/1/{targetYear}
        </p>
        <div aria-hidden="true" className="flex items-stretch justify-center gap-2">
          {showDays && <CountdownDigitBox value={dd} label="Ngày" animate={shouldAnimate} />}
          <CountdownDigitBox value={hh} label="Giờ" animate={shouldAnimate} />
          <CountdownDigitBox value={mm} label="Phút" animate={shouldAnimate} />
          <CountdownDigitBox value={ss} label="Giây" animate={shouldAnimate} />
        </div>
      </div>
    );
  }

  // Legacy compact mode
  const hh = String(state.hours).padStart(2, '0');
  const mm = String(state.minutes).padStart(2, '0');
  const ss = String(state.seconds).padStart(2, '0');

  return (
    <div className="mt-3 px-3 py-2 border border-ink/25 bg-paper-light text-center">
      <span className="sr-only">Đếm ngược tới năm mới {targetYear}</span>
      <p aria-hidden="true" className="font-mono text-[10px] uppercase tracking-[0.14em] text-red">
        Đếm ngược 00:00 ngày 1/1/{targetYear}
      </p>
      <p aria-hidden="true" className="font-serif font-bold text-lg text-ink tracking-tight mt-0.5 tabular-nums">
        {state.days > 0 ? `${state.days} ngày ` : ''}
        {hh}:{mm}:{ss}
      </p>
    </div>
  );
}

/**
 * Top border snow drift perched strictly along the top outer edge of the "Giờ Hà Nội" card.
 * Shown ONLY when `resolvedScene.clockSnow === true` (Christmas & Hanoi Winter).
 * Also renders desktop `clockTopDecor` (e.g. mantel-clock left + cat-orange with party-hat right for New Year).
 * Zero layout shift, never covers clock or text.
 */
export function SeasonalClockTopBorder() {
  const { active, shouldAnimate } = useSeasonal();
  const [jumping, setJumping] = useState(false);
  const jumpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const topDecor = active?.resolvedScene?.clockTopDecor;
  const skylineDisabled = active?.resolvedScene?.heroSkyline && !active.resolvedScene.heroSkyline.enabled;

  useEffect(() => {
    if (!topDecor?.jumpOnMidnight) return;
    const onCelebrate = (e: Event) => {
      const detail = (e as CustomEvent<{ durationMs?: number }>).detail;
      setJumping(true);
      if (jumpTimerRef.current) clearTimeout(jumpTimerRef.current);
      jumpTimerRef.current = setTimeout(() => setJumping(false), detail?.durationMs ?? 25000);
    };
    window.addEventListener('hup-new-year-celebrate', onCelebrate);
    return () => {
      window.removeEventListener('hup-new-year-celebrate', onCelebrate);
      if (jumpTimerRef.current) clearTimeout(jumpTimerRef.current);
    };
  }, [topDecor?.jumpOnMidnight]);

  if (!active || !active.event.decor_config.clockDecor) return null;

  return (
    <>
      {active.resolvedScene?.clockSnow && (
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -top-[10px] -left-[2px] -right-[2px] h-[18px] overflow-visible z-10"
        >
          <svg viewBox="0 0 420 22" preserveAspectRatio="none" className="w-full h-full overflow-visible">
            <path
              d="M4,11 C12,3 32,2 48,7 C62,11 76,3 98,5 C120,7 132,1 158,4 C182,7 196,2 222,5 C248,8 264,2 290,5 C312,8 326,2 350,6 C370,9 388,2 406,6 C414,8 417,11 416,13 C408,16 394,14 382,16 C366,18 352,13 332,16 C310,19 294,13 272,16 C250,18 234,13 212,16 C188,19 170,13 148,16 C126,18 110,13 88,16 C64,19 46,13 26,16 C14,17 4,15 4,11 Z"
              fill="#FFFFFF"
              stroke="#8FA9C4"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      {/* Desktop clock card top perch (A3: mantel-clock left, cat-orange with party-hat right) */}
      {topDecor && !skylineDisabled && (
        <div
          aria-hidden="true"
          className="hidden md:flex pointer-events-none select-none absolute left-0 right-0 bottom-full items-end justify-between px-4 z-20"
        >
          <div className="leading-none">
            <PixelSprite name={topDecor.leftSprite} scale={3} />
          </div>
          <div
            className={`relative leading-none ${
              shouldAnimate
                ? jumping
                  ? 'seasonal-midnight-jump'
                  : 'seasonal-pixel-bounce'
                : ''
            }`}
          >
            {topDecor.rightHat && (
              <div className="absolute -top-[15px] left-[2px]">
                <PixelSprite name={topDecor.rightHat} scale={2} />
              </div>
            )}
            <PixelSprite name={topDecor.rightSprite} scale={3} />
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Single crisp pixel sprite tucked into the top-right corner of the "Giờ Hà Nội" card.
 * Never overlaps the analog clock, digital time, or labels.
 */
export function SeasonalClockCornerSprite() {
  const { active } = useSeasonal();
  if (!active || !active.event.decor_config.clockDecor) return null;
  const sprite = active.resolvedScene?.cardCorner;
  if (!sprite) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute top-5 right-5 z-10"
    >
      <PixelSprite name={sprite} scale={2} />
    </div>
  );
}

export function SeasonalClockGreeting() {
  const { active, getNow, shouldAnimate } = useSeasonal();
  if (!active || !active.event.decor_config.clockDecor) return null;

  const countdownMode = active.resolvedScene?.countdownMode ?? 'compact';
  const showCountdown = Boolean(
    active.showDec31Countdown ||
      (countdownMode === 'boxes' && active.resolvedScene?.heroSkyline?.enabled)
  );

  return (
    <div
      className="mt-5 pt-4 border-t border-ink/15 text-center"
      style={{ borderTopColor: `${active.event.accent_color}45` }}
    >
      <p
        className="font-mono text-[10px] uppercase tracking-[0.14em] mb-1"
        style={{ color: active.event.accent_color }}
      >
        {active.event.name}
      </p>
      {active.resolvedGreeting && (
        <p className="font-sans text-body-sm text-ink leading-relaxed">
          {active.resolvedGreeting}
        </p>
      )}
      {showCountdown && (
        <NewYearCountdown
          targetYear={active.vnYear}
          mode={countdownMode}
          getNow={getNow}
          shouldAnimate={shouldAnimate}
        />
      )}
    </div>
  );
}
