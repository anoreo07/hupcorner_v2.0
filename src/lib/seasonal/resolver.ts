import {
  convertLunar2Solar,
  convertSolar2Lunar,
  formatSolarIso,
  getCanChiYear,
  jdFromDate,
  VIETNAM_TZ_OFFSET,
} from './lunar';
import { getVietnameseZodiacKey, getZodiacSpriteName } from './sprites';
import { getNewYearDisplayYear } from './clock';
import type {
  EventScene,
  ResolvedSeasonalEvent,
  SeasonalEventConfig,
  SeasonalEventKey,
  SeasonalEventStatus,
  SeasonalGlobalMode,
  VietnamDateParts,
} from './types';

export function getVietnamDateParts(date: Date = new Date()): VietnamDateParts {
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

  const year = pick('year');
  const month = pick('month');
  const day = pick('day');
  const rawHour = pick('hour');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = pick('minute');
  const second = pick('second');
  const isoDate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return { year, month, day, hour, minute, second, isoDate };
}

function parseIsoToJd(iso: string): number | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return jdFromDate(Number(m[3]), Number(m[2]), Number(m[1]));
}

export interface SolarWindow {
  startJd: number;
  endJd: number;
  startIso: string;
  endIso: string;
  displayYear: number; // reference year for Can Chi / New Year text
}

/**
 * Computes candidate solar windows around `vnYear` for an event (supports year-crossing solar and lunar events).
 */
export function getEventSolarWindowsForYear(
  event: SeasonalEventConfig,
  vnYear: number
): SolarWindow[] {
  // Explicit admin lunar override (exact solar YYYY-MM-DD dates)
  if (event.calendar_type === 'LUNAR' && event.lunar_override_start && event.lunar_override_end) {
    const startJd = parseIsoToJd(event.lunar_override_start);
    const endJd = parseIsoToJd(event.lunar_override_end);
    if (startJd !== null && endJd !== null && endJd >= startJd) {
      const endYear = Number(event.lunar_override_end.slice(0, 4));
      return [
        {
          startJd,
          endJd,
          startIso: event.lunar_override_start,
          endIso: event.lunar_override_end,
          displayYear: endYear,
        },
      ];
    }
  }

  if (event.calendar_type === 'LUNAR') {
    const crossesLunarYear =
      event.start_month > event.end_month ||
      (event.start_month === event.end_month && event.start_day > event.end_day);

    const candidateLunarYears = event.repeat_yearly
      ? [vnYear - 1, vnYear, vnYear + 1]
      : [event.start_year ?? vnYear];

    const windows: SolarWindow[] = [];
    for (const baseLunarYear of candidateLunarYears) {
      const startLunarYear = crossesLunarYear ? baseLunarYear - 1 : baseLunarYear;
      const endLunarYear = baseLunarYear;
      const startSolar = convertLunar2Solar(
        event.start_day,
        event.start_month,
        startLunarYear,
        0,
        VIETNAM_TZ_OFFSET
      );
      const endSolar = convertLunar2Solar(
        event.end_day,
        event.end_month,
        endLunarYear,
        0,
        VIETNAM_TZ_OFFSET
      );
      if (startSolar.year > 0 && endSolar.year > 0) {
        const startJd = jdFromDate(startSolar.day, startSolar.month, startSolar.year);
        const endJd = jdFromDate(endSolar.day, endSolar.month, endSolar.year);
        windows.push({
          startJd,
          endJd,
          startIso: formatSolarIso(startSolar),
          endIso: formatSolarIso(endSolar),
          displayYear: endLunarYear,
        });
      }
    }
    return windows;
  }

  // SOLAR event
  if (!event.repeat_yearly && event.start_year && event.end_year) {
    const startJd = jdFromDate(event.start_day, event.start_month, event.start_year);
    const endJd = jdFromDate(event.end_day, event.end_month, event.end_year);
    return [
      {
        startJd,
        endJd,
        startIso: formatSolarIso({ day: event.start_day, month: event.start_month, year: event.start_year }),
        endIso: formatSolarIso({ day: event.end_day, month: event.end_month, year: event.end_year }),
        displayYear: event.end_year,
      },
    ];
  }

  const crossesYear =
    event.start_month > event.end_month ||
    (event.start_month === event.end_month && event.start_day > event.end_day);

  const years = [vnYear - 1, vnYear, vnYear + 1];
  return years.map((startYear) => {
    const endYear = crossesYear ? startYear + 1 : startYear;
    const clampedEndDay =
      event.end_month === 2 && event.end_day === 29 && !isLeapYear(endYear)
        ? 28
        : event.end_day;
    const startJd = jdFromDate(event.start_day, event.start_month, startYear);
    const endJd = jdFromDate(clampedEndDay, event.end_month, endYear);
    return {
      startJd,
      endJd,
      startIso: formatSolarIso({ day: event.start_day, month: event.start_month, year: startYear }),
      endIso: formatSolarIso({ day: clampedEndDay, month: event.end_month, year: endYear }),
      displayYear: endYear,
    };
  });
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function findMatchingWindow(
  event: SeasonalEventConfig,
  now: Date = new Date()
): SolarWindow | null {
  const vn = getVietnamDateParts(now);
  const todayJd = jdFromDate(vn.day, vn.month, vn.year);
  const windows = getEventSolarWindowsForYear(event, vn.year);
  return windows.find((w) => todayJd >= w.startJd && todayJd <= w.endJd) ?? null;
}

export function getPrimaryDisplayWindow(
  event: SeasonalEventConfig,
  now: Date = new Date()
): SolarWindow | null {
  const vn = getVietnamDateParts(now);
  const todayJd = jdFromDate(vn.day, vn.month, vn.year);
  const windows = getEventSolarWindowsForYear(event, vn.year);
  const active = windows.find((w) => todayJd >= w.startJd && todayJd <= w.endJd);
  if (active) return active;
  const upcoming = windows
    .filter((w) => w.startJd > todayJd)
    .sort((a, b) => a.startJd - b.startJd)[0];
  if (upcoming) return upcoming;
  return windows[windows.length - 1] ?? null;
}

export function getEventStatus(
  event: SeasonalEventConfig,
  now: Date = new Date()
): { status: SeasonalEventStatus; daysUntilStart: number | null; activeWindow: SolarWindow | null } {
  if (!event.enabled) {
    return { status: 'DISABLED', daysUntilStart: null, activeWindow: getPrimaryDisplayWindow(event, now) };
  }

  const vn = getVietnamDateParts(now);
  const todayJd = jdFromDate(vn.day, vn.month, vn.year);
  const windows = getEventSolarWindowsForYear(event, vn.year);

  const active = windows.find((w) => todayJd >= w.startJd && todayJd <= w.endJd);
  if (active) {
    return { status: 'ACTIVE', daysUntilStart: 0, activeWindow: active };
  }

  const upcoming = windows
    .filter((w) => w.startJd > todayJd)
    .sort((a, b) => a.startJd - b.startJd)[0];
  if (upcoming) {
    return {
      status: 'UPCOMING',
      daysUntilStart: upcoming.startJd - todayJd,
      activeWindow: upcoming,
    };
  }

  return { status: 'ENDED', daysUntilStart: null, activeWindow: windows[windows.length - 1] ?? null };
}

export function interpolateEventText(
  text: string,
  eventKey: SeasonalEventKey,
  displayYear: number
): string {
  const canChi = getCanChiYear(displayYear);
  const namGiaiPhong = Math.max(1, displayYear - 1975);
  const namQuocKhanh = Math.max(1, displayYear - 1945);
  const effectiveNewYear = eventKey === 'new_year' ? displayYear : displayYear;

  return text
    .replace(/\{năm\}/gi, String(effectiveNewYear))
    .replace(/\{can_chi\}/gi, canChi)
    .replace(/\{nam_giai_phong\}/gi, String(namGiaiPhong))
    .replace(/\{nam_quoc_khanh\}/gi, String(namQuocKhanh));
}

export function buildResolvedPayload(
  event: SeasonalEventConfig,
  now: Date = new Date(),
  options?: { isPreview?: boolean; displayYearOverride?: number }
): ResolvedSeasonalEvent {
  const vn = getVietnamDateParts(now);
  const lunarToday = convertSolar2Lunar(vn.day, vn.month, vn.year, VIETNAM_TZ_OFFSET);
  const window = findMatchingWindow(event, now) ?? getPrimaryDisplayWindow(event, now);
  const displayYear =
    options?.displayYearOverride ??
    (event.event_key === 'new_year'
      ? getNewYearDisplayYear(vn.year, vn.month)
      : window?.displayYear ?? vn.year);

  // Determine zodiac lunar year: from 23 tháng Chạp (lunar 12/23+) onward, use the upcoming lunar year!
  const effectiveLunarYear =
    lunarToday.month === 12 && lunarToday.day >= 23
      ? lunarToday.year + 1
      : event.calendar_type === 'LUNAR' && window?.displayYear
      ? window.displayYear
      : lunarToday.year;

  const zodiacKey = event.scene?.useZodiacActor
    ? getVietnameseZodiacKey(effectiveLunarYear)
    : undefined;

  let resolvedScene: EventScene | undefined;
  let fireworksActiveToday = false;
  let showDec31Countdown = false;

  if (event.scene) {
    const isFullMoonMidAutumn = lunarToday.month === 8 && lunarToday.day === 15;
    const isKitchenGodDay = lunarToday.month === 12 && lunarToday.day === 23;

    const props = event.scene.props.map((p) => ({
      ...p,
      glow: p.glow || Boolean(p.glowOnFullMoon && isFullMoonMidAutumn),
    }));

    const actors = [...event.scene.actors];

    if (event.scene.useZodiacActor) {
      actors.unshift({
        sprite: getZodiacSpriteName(effectiveLunarYear),
        motion: 'walk',
        count: 1,
        draggable: true,
        speed: 0.52,
        avoidGroundProps: true,
      });
    }

    if (event.scene.addGoldfishOnKitchenGodDay && isKitchenGodDay) {
      actors.push({
        sprite: 'goldfish',
        motion: 'fly',
        count: 1,
        draggable: true,
        speed: 0.45,
      });
    }

    const mobileClockMascot = event.scene.mobileClockMascot
      ? {
          ...event.scene.mobileClockMascot,
          sprite: event.scene.useZodiacActor
            ? getZodiacSpriteName(effectiveLunarYear)
            : event.scene.mobileClockMascot.sprite,
        }
      : undefined;

    const resolvedWishModal = event.scene.wishModal
      ? {
          ...event.scene.wishModal,
          badgeLabel: interpolateEventText(event.scene.wishModal.badgeLabel, event.event_key, displayYear),
          title: interpolateEventText(event.scene.wishModal.title, event.event_key, displayYear),
          wishes: event.scene.wishModal.wishes.map((w) =>
            interpolateEventText(w, event.event_key, displayYear)
          ),
        }
      : undefined;

    resolvedScene = {
      ...event.scene,
      props,
      actors,
      mobileClockMascot,
      wishModal: resolvedWishModal,
      emptyMascot:
        event.scene.useZodiacActor
          ? getZodiacSpriteName(effectiveLunarYear)
          : event.scene.emptyMascot,
    };

    if (event.scene.fireworks) {
      fireworksActiveToday = event.scene.fireworks.dates.some(
        (d) => d.month === vn.month && d.day === vn.day
      );
    }

    if (event.scene.countdownMode === 'boxes') {
      showDec31Countdown = vn.month === 12 || (vn.month === 1 && vn.day === 1);
    } else if (event.scene.countdownOnDec31) {
      showDec31Countdown = vn.month === 12 && vn.day === 31;
    }
  }

  return {
    event,
    resolvedScene,
    fireworksActiveToday,
    showDec31Countdown,
    zodiacKey,
    resolvedTickerMessages: (event.ticker_messages || []).map((msg) =>
      interpolateEventText(msg, event.event_key, displayYear)
    ),
    resolvedGreeting: interpolateEventText(event.greeting || '', event.event_key, displayYear),
    vnYear: displayYear,
    vnDateIso: vn.isoDate,
    isPreview: options?.isPreview ?? false,
  };
}

export function resolveActiveEvent(
  events: SeasonalEventConfig[],
  globalMode: SeasonalGlobalMode,
  manualEventKey: SeasonalEventKey | null,
  now: Date = new Date()
): ResolvedSeasonalEvent | null {
  if (globalMode === 'OFF') return null;

  if (globalMode === 'MANUAL') {
    if (!manualEventKey) return null;
    const target = events.find((e) => e.event_key === manualEventKey);
    if (!target) return null;
    return buildResolvedPayload(target, now);
  }

  // AUTO mode: find all enabled events active on today's Vietnam date, pick highest priority
  const matched: Array<{ event: SeasonalEventConfig; window: SolarWindow }> = [];
  for (const event of events) {
    if (!event.enabled) continue;
    const window = findMatchingWindow(event, now);
    if (window) {
      matched.push({ event, window });
    }
  }

  if (matched.length === 0) return null;

  matched.sort((a, b) => {
    if (b.event.priority !== a.event.priority) {
      return b.event.priority - a.event.priority;
    }
    return a.event.event_key.localeCompare(b.event.event_key);
  });

  const winner = matched[0];
  return buildResolvedPayload(winner.event, now, {
    displayYearOverride: winner.window.displayYear,
  });
}
