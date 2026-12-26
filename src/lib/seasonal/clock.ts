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
}

export interface ClockSource {
  getNow: () => Date;
  isSimulated: boolean;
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
 * When `previewStartMs` is provided, time starts at `previewStartMs` and advances naturally in real time.
 * Otherwise returns real wall-clock time.
 */
export function createClock(
  previewStartMs: number | null,
  realStartMs: number = Date.now(),
  nowProvider: () => number = () => Date.now()
): ClockSource {
  if (previewStartMs === null) {
    return {
      getNow: () => new Date(nowProvider()),
      isSimulated: false,
    };
  }
  return {
    getNow: () => new Date(previewStartMs + Math.max(0, nowProvider() - realStartMs)),
    isSimulated: true,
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
    return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor(diff / 1000);
  return {
    expired: false,
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
  };
}
