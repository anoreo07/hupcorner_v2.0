/**
 * Unified time source (`getNow`) for seasonal events, Vietnam clock, countdown, zodiac, and fireworks.
 * All date/time calculations use Asia/Ho_Chi_Minh (GMT+7).
 * Preview query parameters (?date=YYYY-MM-DD&time=HH:MM:SS) are strictly ignored when `allowPreview` is false.
 */

export interface CountdownState {
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
}

export interface ClockSource {
  getNow: () => Date;
  isSimulated: boolean;
  serverOffsetMs: number;
}

export type NewYearTimelinePhase =
  | 'pre_eve'            // Dec 28–30: fireworks 12–15s
  | 'eve_day'            // Dec 31 00:00–22:59:59: fireworks 6–8s
  | 'eve_late'           // Dec 31 23:00:00–23:59:49: windows brighten, fireworks 4–5s
  | 'final_ten'          // Dec 31 23:59:50–23:59:59: stop fireworks, big countdown digit
  | 'post_midnight_30m'  // Jan 1 00:00:00–00:30:00: eligible for 25s live or 6s first-visit welcome
  | 'new_year_days';     // Jan 1 00:30:01–Jan 3 23:59:59: fireworks 10–12s, countdown hidden

export interface NewYearPhaseInfo {
  phase: NewYearTimelinePhase;
  /** Year displayed on the physical pixel year board: old year before 00:00 Jan 1, new year from 00:00 Jan 1 */
  boardYear: number;
  /** Target celebration year (e.g. 2027 across Dec 28, 2026 – Jan 3, 2027) */
  celebrationYear: number;
  fireworksAllowed: boolean;
  fireworkIntervalMs: [number, number];
  /** Fraction [0..1] of extra city windows illuminated during 23:00–23:59:59 buildup */
  extraWindowLitRatio: number;
  showCountdown: boolean;
  isFinalTenSeconds: boolean;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function getVnCalendarParts(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const pick = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  const rawHour = pick('hour');
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: pick('minute'),
    second: pick('second'),
  };
}

/**
 * Computes client-to-server clock offset once on page load (adjusted for half round-trip latency).
 * Adding this offset to `Date.now()` aligns a drifted device clock with server time.
 */
export function computeClockOffsetMs(
  serverTimeMs: number,
  clientReceiveMs: number,
  roundTripMs: number = 0
): number {
  if (!Number.isFinite(serverTimeMs) || !Number.isFinite(clientReceiveMs)) return 0;
  const halfRtt = Number.isFinite(roundTripMs) && roundTripMs > 0 ? Math.min(roundTripMs / 2, 10000) : 0;
  return Math.round(serverTimeMs + halfRtt - clientReceiveMs);
}

/**
 * Parses dev preview date/time strictly in Asia/Ho_Chi_Minh (+07:00).
 * Returns null if `allowPreview` is false (normal users can never override time) or format is invalid.
 */
export function parsePreviewTimestamp(
  dateStr: string | null,
  timeStr: string | null,
  allowPreview: boolean
): number | null {
  if (!allowPreview || !dateStr) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;

  let hh = '12';
  let mm = '00';
  let ss = '00';

  if (timeStr) {
    const match = timeStr.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (match) {
      const h = Number(match[1]);
      const m = Number(match[2]);
      const s = Number(match[3] ?? '0');
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59 && s >= 0 && s <= 59) {
        hh = match[1];
        mm = match[2];
        ss = match[3] ?? '00';
      }
    }
  }

  const parsed = Date.parse(`${dateStr}T${hh}:${mm}:${ss}+07:00`);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Creates a ticking clock source.
 * - When `previewStartMs` is provided, time starts at `previewStartMs` and advances naturally in real time.
 * - Otherwise returns real wall-clock time adjusted by `serverOffsetMs` (0 if server sync unavailable).
 */
export function createClock(
  previewStartMs: number | null,
  realStartMs: number = Date.now(),
  nowProvider: () => number = () => Date.now(),
  serverOffsetMs: number = 0
): ClockSource {
  if (previewStartMs === null) {
    const safeOffset = Number.isFinite(serverOffsetMs) ? serverOffsetMs : 0;
    return {
      getNow: () => new Date(nowProvider() + safeOffset),
      isSimulated: false,
      serverOffsetMs: safeOffset,
    };
  }
  return {
    getNow: () => new Date(previewStartMs + Math.max(0, nowProvider() - realStartMs)),
    isSimulated: true,
    serverOffsetMs: 0,
  };
}

/**
 * Computes the celebratory New Year number for Vietnam dates:
 * - Dec 28–31 of year Y -> Y + 1 (e.g. 28–31/12/2026 -> 2027)
 * - Jan 1–3 of year Y -> Y (e.g. 01–03/01/2027 -> 2027, NEVER 2028)
 */
export function getNewYearDisplayYear(vnYear: number, vnMonth: number): number {
  return vnMonth === 12 ? vnYear + 1 : vnYear;
}

/**
 * Computes non-negative countdown to 00:00:00 Jan 1 of `targetYear` in Asia/Ho_Chi_Minh (GMT+7).
 * Never returns negative values.
 */
export function getCountdownToNewYear(now: Date, targetYear: number): CountdownState {
  // 00:00:00 Jan 1 GMT+7 == Dec 31 (targetYear-1) 17:00:00 UTC
  const targetMs = Date.UTC(targetYear, 0, 1, -7, 0, 0);
  const diff = targetMs - now.getTime();
  if (diff <= 0) {
    return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0, totalSeconds: 0 };
  }
  // Use ceil when < 1s? Floor matches digital clock ticks cleanly; ensure 23:59:59.000 -> 1s left.
  const totalSeconds = Math.max(1, Math.ceil(diff / 1000));
  return {
    expired: false,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    totalSeconds,
  };
}

/**
 * Classifies the exact New Year timeline phase in Vietnam timezone (Asia/Ho_Chi_Minh)
 * per Section A6:
 * - Dec 28–30: fireworks 12–15s
 * - Dec 31 00:00–22:59:59: fireworks 6–8s
 * - Dec 31 23:00:00–23:59:49: skyline windows brighten toward full, fireworks 4–5s
 * - Dec 31 23:59:50–23:59:59: stop fireworks, single large countdown digit
 * - Jan 1 00:00:00–00:30:00: post-midnight welcome window
 * - Jan 1 00:30:01–Jan 3: fireworks 10–12s, countdown hidden
 */
export function getNewYearPhase(now: Date): NewYearPhaseInfo {
  const vn = getVnCalendarParts(now);
  const boardYear = vn.year;
  const celebrationYear = getNewYearDisplayYear(vn.year, vn.month);

  if (vn.month === 12) {
    if (vn.day < 31) {
      return {
        phase: 'pre_eve',
        boardYear,
        celebrationYear,
        fireworksAllowed: true,
        fireworkIntervalMs: [12000, 15000],
        extraWindowLitRatio: 0,
        showCountdown: true,
        isFinalTenSeconds: false,
      };
    }

    // Dec 31
    if (vn.hour < 23) {
      return {
        phase: 'eve_day',
        boardYear,
        celebrationYear,
        fireworksAllowed: true,
        fireworkIntervalMs: [6000, 8000],
        extraWindowLitRatio: 0,
        showCountdown: true,
        isFinalTenSeconds: false,
      };
    }

    const secPast23 = vn.minute * 60 + vn.second; // 0..3599
    if (secPast23 >= 3590) {
      // 23:59:50 .. 23:59:59 (final 10 seconds)
      return {
        phase: 'final_ten',
        boardYear,
        celebrationYear,
        fireworksAllowed: false,
        fireworkIntervalMs: [4000, 5000],
        extraWindowLitRatio: 0.96,
        showCountdown: true,
        isFinalTenSeconds: true,
      };
    }

    // 23:00:00 .. 23:59:49 — ramp lit windows smoothly from 0.20 -> 0.95
    const progress = Math.min(1, Math.max(0, secPast23 / 3590));
    return {
      phase: 'eve_late',
      boardYear,
      celebrationYear,
      fireworksAllowed: true,
      fireworkIntervalMs: [4000, 5000],
      extraWindowLitRatio: 0.2 + progress * 0.75,
      showCountdown: true,
      isFinalTenSeconds: false,
    };
  }

  // Jan 1..3 (or other non-Dec months when previewed manually)
  const isPostMidnight30m =
    vn.month === 1 && vn.day === 1 && vn.hour === 0 && (vn.minute < 30 || (vn.minute === 30 && vn.second === 0));

  return {
    phase: isPostMidnight30m ? 'post_midnight_30m' : 'new_year_days',
    boardYear,
    celebrationYear,
    fireworksAllowed: true,
    fireworkIntervalMs: [10000, 12000],
    extraWindowLitRatio: isPostMidnight30m ? 0.65 : 0,
    showCountdown: false,
    isFinalTenSeconds: false,
  };
}

export function getCelebrationStorageKey(year: number): string {
  return `hup_corner_ny_celebrated_${year}`;
}

export function hasCelebratedYear(year: number, storage?: StorageLike | null): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    return store.getItem(getCelebrationStorageKey(year)) === '1';
  } catch {
    return false;
  }
}

export function markCelebratedYear(year: number, storage?: StorageLike | null): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    store.setItem(getCelebrationStorageKey(year), '1');
  } catch {
    // ignore private browsing / quota errors
  }
}

export type CelebrationMode = 'none' | 'full' | 'short';

/**
 * Decides whether to run the full 25s midnight celebration, the one-time 6s post-midnight welcome
 * (00:00–00:30), or nothing (already celebrated on reload).
 */
export function resolveCelebrationTrigger(
  now: Date,
  crossedMidnightLive: boolean,
  storage?: StorageLike | null
): { mode: CelebrationMode; durationMs: number; year: number } {
  const info = getNewYearPhase(now);
  if (crossedMidnightLive) {
    markCelebratedYear(info.celebrationYear, storage);
    return { mode: 'full', durationMs: 25000, year: info.celebrationYear };
  }
  if (info.phase === 'post_midnight_30m' && !hasCelebratedYear(info.celebrationYear, storage)) {
    markCelebratedYear(info.celebrationYear, storage);
    return { mode: 'short', durationMs: 6000, year: info.celebrationYear };
  }
  return { mode: 'none', durationMs: 0, year: info.celebrationYear };
}
