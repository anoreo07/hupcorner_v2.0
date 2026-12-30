import test from 'node:test';
import assert from 'node:assert/strict';
import { convertLunar2Solar, convertSolar2Lunar, formatSolarIso, getCanChiYear } from '../src/lib/seasonal/lunar';
import { DEFAULT_SEASONAL_EVENTS } from '../src/lib/seasonal/presets';
import {
  getVietnamDateParts,
  resolveActiveEvent,
  getEventStatus,
  interpolateEventText,
} from '../src/lib/seasonal/resolver';
import {
  getSpriteNativeSize,
  getSpriteSrc,
  getVietnameseZodiacKey,
  pickNextLuckyWishIndex,
} from '../src/lib/seasonal/sprites';
import {
  computeClockOffsetMs,
  createClock,
  getCountdownToNewYear,
  getNewYearDisplayYear,
  getNewYearPhase,
  hasCelebratedYear,
  parsePreviewTimestamp,
  resolveCelebrationTrigger,
  type StorageLike,
} from '../src/lib/seasonal/clock';

test('Lunar calendar: Tết 2007 theo giờ Việt Nam (GMT+7) là 17/02/2007 (khác Trung Quốc 18/02/2007)', () => {
  const tet2007VN = convertLunar2Solar(1, 1, 2007, 0, 7);
  assert.equal(formatSolarIso(tet2007VN), '2007-02-17');

  const tet2007CN = convertLunar2Solar(1, 1, 2007, 0, 8);
  assert.equal(formatSolarIso(tet2007CN), '2007-02-18');

  const roundTrip = convertSolar2Lunar(17, 2, 2007, 7);
  assert.equal(roundTrip.day, 1);
  assert.equal(roundTrip.month, 1);
  assert.equal(roundTrip.year, 2007);
});

test('Lunar calendar: Tết Đinh Mùi 2027 là 06/02/2027 và Trung Thu 2027 là 15/09/2027', () => {
  const tet2027 = convertLunar2Solar(1, 1, 2027, 0, 7);
  assert.equal(formatSolarIso(tet2027), '2027-02-06');
  assert.equal(getCanChiYear(2027), 'Đinh Mùi');

  const trungThu2027 = convertLunar2Solar(15, 8, 2027, 0, 7);
  assert.equal(formatSolarIso(trungThu2027), '2027-09-15');
});

test('Vietnam timezone 00:00 boundary: chuyển từ Giáng Sinh (27/12) sang Tết Dương (28/12) đúng 00:00 GMT+7', () => {
  // 2026-12-27 23:59:59 GMT+7 == 2026-12-27T16:59:59Z
  const beforeMidnight = new Date('2026-12-27T16:59:59Z');
  assert.equal(getVietnamDateParts(beforeMidnight).isoDate, '2026-12-27');
  const resBefore = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, beforeMidnight);
  assert.equal(resBefore?.event.event_key, 'christmas');

  // 2026-12-28 00:00:00 GMT+7 == 2026-12-27T17:00:00Z
  const atMidnight = new Date('2026-12-27T17:00:00Z');
  assert.equal(getVietnamDateParts(atMidnight).isoDate, '2026-12-28');
  const resAfter = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, atMidnight);
  assert.equal(resAfter?.event.event_key, 'new_year');
  assert.equal(resAfter?.vnYear, 2027);
});

test('Year-crossing ranges: Tết Dương (28/12–03/01) và Mùa Đông (01/12–28/02)', () => {
  // 02/01/2027 12:00 GMT+7 -> Tết Dương (beats Winter)
  const jan2 = new Date('2027-01-02T05:00:00Z');
  const resJan2 = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, jan2);
  assert.equal(resJan2?.event.event_key, 'new_year');
  assert.equal(resJan2?.vnYear, 2027);

  // 15/01/2027 12:00 GMT+7 -> Mùa Đông (active across year boundary)
  const jan15 = new Date('2027-01-15T05:00:00Z');
  const resJan15 = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, jan15);
  assert.equal(resJan15?.event.event_key, 'winter');

  // 06/02/2027 12:00 GMT+7 -> Tết Nguyên Đán Đinh Mùi (beats Winter)
  const feb6 = new Date('2027-02-06T05:00:00Z');
  const resFeb6 = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, feb6);
  assert.equal(resFeb6?.event.event_key, 'lunar_new_year');
  assert.equal(resFeb6?.vnYear, 2027);
});

test('Priority tie-breaking: 2/9 cao hơn Trung Thu; ngày lễ cao hơn Mùa Hè và Mùa Đông', () => {
  // Check 2027-09-02 (02/08 âm lịch -> cả 2/9 và Trung Thu 01/08-16/08 âm lịch đều trùng nhau!)
  const sep2_2027 = new Date('2027-09-02T05:00:00Z');
  const lunarSep2 = convertSolar2Lunar(2, 9, 2027, 7);
  assert.equal(lunarSep2.month, 8);
  assert.ok(lunarSep2.day >= 1 && lunarSep2.day <= 16);

  const resOverlap = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, sep2_2027);
  assert.equal(resOverlap?.event.event_key, 'national_day');

  // 2027-09-05 (sau 2/9, vẫn trong 01/08-16/08 âm lịch) -> chuyển sang Trung Thu
  const sep5_2027 = new Date('2027-09-05T05:00:00Z');
  const resAfterNatDay = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, sep5_2027);
  assert.equal(resAfterNatDay?.event.event_key, 'mid_autumn');

  // 2026-12-24 -> Giáng Sinh (90) thắng Mùa Đông (10)
  const dec24 = new Date('2026-12-24T05:00:00Z');
  const resDec24 = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, dec24);
  assert.equal(resDec24?.event.event_key, 'christmas');

  // 2026-07-10 -> Mùa Hè
  const jul10 = new Date('2026-07-10T05:00:00Z');
  assert.equal(resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, jul10)?.event.event_key, 'summer');
});

test('Global modes (OFF / MANUAL) and text interpolation', () => {
  const dec24 = new Date('2026-12-24T05:00:00Z');
  assert.equal(resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'OFF', null, dec24), null);

  const manual = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'MANUAL', 'national_day', dec24);
  assert.equal(manual?.event.event_key, 'national_day');

  assert.equal(
    interpolateEventText('Kỷ niệm {nam_giai_phong} năm (1975–{năm})', 'reunification', 2026),
    'Kỷ niệm 51 năm (1975–2026)'
  );
  assert.equal(
    interpolateEventText('Kỷ niệm {nam_quoc_khanh} năm', 'national_day', 2026),
    'Kỷ niệm 81 năm'
  );
  assert.equal(
    interpolateEventText('Xuân {can_chi}', 'lunar_new_year', 2027),
    'Xuân Đinh Mùi'
  );

  const summerEvent = DEFAULT_SEASONAL_EVENTS.find((e) => e.event_key === 'summer')!;
  const status = getEventStatus(summerEvent, dec24);
  assert.equal(status.status, 'UPCOMING');
  assert.ok((status.daysUntilStart ?? 0) > 100);
});

test('Pixel Event Scene selection & special dates (Section 8.2)', () => {
  // 27/12 -> Giáng Sinh
  const dec27 = new Date('2026-12-27T05:00:00Z');
  assert.equal(resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, dec27)?.event.event_key, 'christmas');

  // 28/12 và 03/01 -> Tết Dương lịch; 31/12 có countdown & pháo hoa
  const dec28 = new Date('2026-12-28T05:00:00Z');
  const dec31 = new Date('2026-12-31T05:00:00Z');
  const jan03 = new Date('2027-01-03T05:00:00Z');
  assert.equal(resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, dec28)?.event.event_key, 'new_year');
  const resDec31 = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, dec31);
  assert.equal(resDec31?.event.event_key, 'new_year');
  assert.equal(resDec31?.showDec31Countdown, true);
  assert.equal(resDec31?.fireworksActiveToday, true);
  assert.equal(resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, jan03)?.event.event_key, 'new_year');

  // 04/01/2027 -> Mùa Đông Hà Nội
  const jan04 = new Date('2027-01-04T05:00:00Z');
  assert.equal(resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, jan04)?.event.event_key, 'winter');

  // 06/02/2027 (mùng 1 Tết) -> Tết Nguyên Đán, con giáp mui
  assert.equal(getVietnameseZodiacKey(2027), 'mui');
  const feb06_2027 = new Date('2027-02-06T05:00:00Z');
  const resTet2027 = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, feb06_2027);
  assert.equal(resTet2027?.event.event_key, 'lunar_new_year');
  assert.equal(resTet2027?.zodiacKey, 'mui');
  assert.ok(resTet2027?.resolvedScene?.actors.some((a) => a.sprite === 'zodiac-mui'));

  // 23 tháng Chạp (30/01/2027) -> đã dùng con giáp năm mới (mui) + có cá chép goldfish
  const kitchenGod2027 = convertLunar2Solar(23, 12, 2026, 0, 7);
  const resKitchen = resolveActiveEvent(
    DEFAULT_SEASONAL_EVENTS,
    'AUTO',
    null,
    new Date(`${formatSolarIso(kitchenGod2027)}T05:00:00Z`)
  );
  assert.equal(resKitchen?.event.event_key, 'lunar_new_year');
  assert.equal(resKitchen?.zodiacKey, 'mui');
  assert.ok(resKitchen?.resolvedScene?.actors.some((a) => a.sprite === 'goldfish'));

  // 02/09 -> Quốc khánh (pháo hoa ngày 2/9)
  const sep02 = new Date('2026-09-02T05:00:00Z');
  const resNat = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, sep02);
  assert.equal(resNat?.event.event_key, 'national_day');
  assert.equal(resNat?.fireworksActiveToday, true);

  // 30/04 -> sự kiện 30/4 (pháo hoa ngày 30/4)
  const apr30 = new Date('2026-04-30T05:00:00Z');
  const resReun = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, apr30);
  assert.equal(resReun?.event.event_key, 'reunification');
  assert.equal(resReun?.fireworksActiveToday, true);

  // 20/06 -> Mùa Hè
  const jun20 = new Date('2026-06-20T05:00:00Z');
  assert.equal(resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, jun20)?.event.event_key, 'summer');

  // Rằm tháng 8 âm lịch 2027 (15/09/2027) -> Trung Thu, full-moon có glow
  const midAutumnFullMoon = new Date('2027-09-15T05:00:00Z');
  const resMid = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, midAutumnFullMoon);
  assert.equal(resMid?.event.event_key, 'mid_autumn');
  assert.ok(resMid?.resolvedScene?.props.some((p) => p.sprite === 'full-moon' && p.glow === true));
});

test('Wave 1 Clock & Countdown: năm 2027 xuyên suốt 28/12/2026–03/01/2027, không âm, người dùng thường không đổi được giờ', () => {
  for (const iso of [
    '2026-12-28T05:00:00Z',
    '2026-12-31T05:00:00Z',
    '2027-01-01T05:00:00Z',
    '2027-01-03T05:00:00Z',
  ]) {
    const res = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, new Date(iso));
    assert.equal(res?.event.event_key, 'new_year');
    assert.equal(res?.vnYear, 2027);
    assert.ok(res?.resolvedGreeting.includes('2027'));
    assert.ok(!res?.resolvedGreeting.includes('2028'));
  }
  assert.equal(getNewYearDisplayYear(2026, 12), 2027);
  assert.equal(getNewYearDisplayYear(2027, 1), 2027);

  // Đếm ngược tại 23:59:50 ngày 31/12/2026 giờ VN -> còn đúng 10 giây
  const cdBefore = getCountdownToNewYear(new Date('2026-12-31T23:59:50+07:00'), 2027);
  assert.equal(cdBefore.expired, false);
  assert.equal(cdBefore.days, 0);
  assert.equal(cdBefore.hours, 0);
  assert.equal(cdBefore.minutes, 0);
  assert.equal(cdBefore.seconds, 10);

  // Tại và sau 00:00:00 ngày 01/01/2027 giờ VN -> expired = true, tuyệt đối không âm
  for (const iso of ['2027-01-01T00:00:00+07:00', '2027-01-01T08:15:00+07:00']) {
    const cdAfter = getCountdownToNewYear(new Date(iso), 2027);
    assert.equal(cdAfter.expired, true);
    assert.equal(cdAfter.days, 0);
    assert.equal(cdAfter.hours, 0);
    assert.equal(cdAfter.minutes, 0);
    assert.equal(cdAfter.seconds, 0);
  }

  // Người dùng thường (allowPreview = false) không thể đổi giờ qua tham số URL
  assert.equal(parsePreviewTimestamp('2026-12-31', '23:59:50', false), null);

  // Đồng hồ xem trước dev chạy tiếp tự nhiên từ mốc thời gian đã chọn
  const startMs = parsePreviewTimestamp('2026-12-31', '23:59:50', true);
  assert.equal(startMs, Date.parse('2026-12-31T23:59:50+07:00'));
  let fakeNow = 50000;
  const clk = createClock(startMs, fakeNow, () => fakeNow);
  assert.equal(clk.isSimulated, true);
  assert.equal(clk.getNow().getTime(), startMs);
  fakeNow += 11000;
  assert.equal(clk.getNow().getTime(), Date.parse('2027-01-01T00:00:01+07:00'));
});

test('Wave 2 Outlined sprites, event polish, mobile mascot & non-repeating lucky wishes', () => {
  // All 7 new outlined/custom SVGs registered with exact SVG dimensions
  for (const name of [
    'dove-outline',
    'pho-outline',
    'hot-drink-outline',
    'ice-cream-outline',
    'sparkles-outline',
    'daisy-outline',
    'phoenix-flower',
  ]) {
    assert.equal(getSpriteSrc(name), `/event-sprites/${name}.svg`);
    const dims = getSpriteNativeSize(name);
    assert.ok(dims && dims.width > 0 && dims.height > 0, `Missing SVG size for ${name}`);
  }

  // 06/02/2027 -> zodiac mui both on desktop actor and mobile clock mascot
  const resTet = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, new Date('2027-02-06T05:00:00Z'));
  assert.equal(resTet?.zodiacKey, 'mui');
  assert.equal(resTet?.resolvedScene?.mobileClockMascot?.sprite, 'zodiac-mui');
  assert.equal(resTet?.resolvedScene?.mobileClockMascot?.rightCompanion?.sprite, 'red-envelope');
  // Kumquat, banh-chung, firecracker grouped on left
  assert.ok(
    resTet?.resolvedScene?.props
      .filter((p) => ['kumquat', 'banh-chung', 'firecracker'].includes(p.sprite))
      .every((p) => p.anchor === 'left' && p.placement === 'ground')
  );

  // 30/4: no logoAccent, 45x30 flagpole (flagHeight=30), dove-outline
  const res304 = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, new Date('2026-04-30T05:00:00Z'));
  assert.equal(res304?.resolvedScene?.logoAccent, undefined);
  assert.ok(res304?.resolvedScene?.props.some((p) => p.sprite === 'flag-vn' && p.flagHeight === 30));
  assert.ok(res304?.resolvedScene?.actors.some((a) => a.sprite === 'dove-outline' && !a.draggable));

  // 2/9: keeps flag-vn logoAccent, 45x30 center flagpole, lotus x3, dove-outline
  const res29 = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, new Date('2026-09-02T05:00:00Z'));
  assert.equal(res29?.resolvedScene?.logoAccent?.sprite, 'flag-vn');
  assert.ok(res29?.resolvedScene?.props.some((p) => p.sprite === 'flag-vn' && p.anchor === 'center' && p.flagHeight === 30));
  assert.ok(res29?.resolvedScene?.props.filter((p) => p.sprite === 'lotus').every((p) => p.scale === 3));

  // Lucky wishes: never repeats consecutively across 100 picks
  let prev: number | null = null;
  for (let i = 0; i < 100; i++) {
    const next = pickNextLuckyWishIndex(12, prev);
    assert.ok(next >= 0 && next < 12);
    if (prev !== null) {
      assert.notEqual(next, prev, `Consecutive duplicate wish index at step ${i}`);
    }
    prev = next;
  }
});

test('Hanoi New Year Eve: năm trước/sau nửa đêm, các mốc giờ VN, độ lệch server, không chạy lại màn chào khi reload', () => {
  // 1. Registered 15 custom SVGs (city-tile, landmarks, digits 0-9, party-hat)
  for (const svg of [
    'city-tile',
    'thap-rua',
    'khue-van-cac',
    'cau-long-bien',
    'party-hat',
    'digit-0',
    'digit-1',
    'digit-2',
    'digit-3',
    'digit-4',
    'digit-5',
    'digit-6',
    'digit-7',
    'digit-8',
    'digit-9',
  ]) {
    assert.equal(getSpriteSrc(svg), `/event-sprites/${svg}.svg`);
    const dims = getSpriteNativeSize(svg);
    assert.ok(dims && dims.width > 0 && dims.height > 0, `Missing SVG dimensions for ${svg}`);
  }

  // 2. Year board & timeline phases strictly in Asia/Ho_Chi_Minh (independent of host TZ)
  // 2026-12-30 10:00 VN == 03:00 UTC -> pre_eve (12–15s), boardYear = 2026, celebrationYear = 2027
  const pDec30 = getNewYearPhase(new Date('2026-12-30T03:00:00Z'));
  assert.equal(pDec30.phase, 'pre_eve');
  assert.equal(pDec30.boardYear, 2026);
  assert.equal(pDec30.celebrationYear, 2027);
  assert.equal(pDec30.fireworksAllowed, true);
  assert.deepEqual(pDec30.fireworkIntervalMs, [12000, 15000]);

  // 2026-12-31 15:00 VN == 08:00 UTC -> eve_day (6–8s)
  const pDec31Day = getNewYearPhase(new Date('2026-12-31T08:00:00Z'));
  assert.equal(pDec31Day.phase, 'eve_day');
  assert.equal(pDec31Day.boardYear, 2026);
  assert.deepEqual(pDec31Day.fireworkIntervalMs, [6000, 8000]);

  // 2026-12-31 23:30 VN == 16:30 UTC -> eve_late (4–5s, windows lighting up)
  const pDec31Late = getNewYearPhase(new Date('2026-12-31T16:30:00Z'));
  assert.equal(pDec31Late.phase, 'eve_late');
  assert.equal(pDec31Late.boardYear, 2026);
  assert.deepEqual(pDec31Late.fireworkIntervalMs, [4000, 5000]);
  assert.ok(pDec31Late.extraWindowLitRatio > 0.5 && pDec31Late.extraWindowLitRatio < 0.96);

  // 2026-12-31 23:59:55 VN == 16:59:55 UTC -> final_ten (fireworks STOPPED, countdown = 5s)
  const pFinal10 = getNewYearPhase(new Date('2026-12-31T16:59:55Z'));
  assert.equal(pFinal10.phase, 'final_ten');
  assert.equal(pFinal10.boardYear, 2026);
  assert.equal(pFinal10.fireworksAllowed, false);
  assert.equal(pFinal10.isFinalTenSeconds, true);
  const cd5 = getCountdownToNewYear(new Date('2026-12-31T16:59:55Z'), 2027);
  assert.equal(cd5.expired, false);
  assert.equal(cd5.seconds, 5);

  // 2027-01-01 00:00:00 VN == 2026-12-31T17:00:00Z -> board flips to 2027!
  // Note: in UTC/US timezones this instant is still Dec 31, 2026, yet VN time MUST already be 2027!
  const pMidnight = getNewYearPhase(new Date('2026-12-31T17:00:00Z'));
  assert.equal(pMidnight.phase, 'post_midnight_30m');
  assert.equal(pMidnight.boardYear, 2027);
  assert.equal(pMidnight.celebrationYear, 2027);
  assert.equal(pMidnight.showCountdown, false);
  const cdZero = getCountdownToNewYear(new Date('2026-12-31T17:00:00Z'), 2027);
  assert.equal(cdZero.expired, true);
  assert.equal(cdZero.totalSeconds, 0);

  // 2027-01-01 09:00 VN == 02:00 UTC -> new_year_days (10–12s, countdown hidden)
  const pJan1Morning = getNewYearPhase(new Date('2027-01-01T02:00:00Z'));
  assert.equal(pJan1Morning.phase, 'new_year_days');
  assert.equal(pJan1Morning.boardYear, 2027);
  assert.equal(pJan1Morning.showCountdown, false);
  assert.deepEqual(pJan1Morning.fireworkIntervalMs, [10000, 12000]);

  // 3. Server clock offset correction (device clock drifted 45s behind server, 200ms RTT)
  const serverNow = Date.parse('2026-12-31T23:59:55+07:00');
  const clientDrifted = serverNow - 45000;
  const offset = computeClockOffsetMs(serverNow, clientDrifted, 200);
  assert.equal(offset, 45100);
  const syncedClock = createClock(null, clientDrifted, () => clientDrifted, offset);
  assert.equal(syncedClock.isSimulated, false);
  assert.equal(syncedClock.getNow().getTime(), serverNow + 100);

  // 4. Midnight & post-midnight celebration localStorage guard (no replay on page reload)
  const mem = new Map<string, string>();
  const mockStorage: StorageLike = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => {
      mem.set(k, v);
    },
  };

  // Fresh visit at 00:10 Jan 1 -> 6s short welcome ONCE
  const jan1_0010 = new Date('2027-01-01T00:10:00+07:00');
  const firstVisit = resolveCelebrationTrigger(jan1_0010, false, mockStorage);
  assert.equal(firstVisit.mode, 'short');
  assert.equal(firstVisit.durationMs, 6000);
  assert.equal(hasCelebratedYear(2027, mockStorage), true);

  // Reload at 00:11 Jan 1 -> does NOT replay
  const reloadVisit = resolveCelebrationTrigger(new Date('2027-01-01T00:11:00+07:00'), false, mockStorage);
  assert.equal(reloadVisit.mode, 'none');

  // Fresh live midnight crossing -> full 25s celebration
  mem.clear();
  const liveCross = resolveCelebrationTrigger(new Date('2027-01-01T00:00:00+07:00'), true, mockStorage);
  assert.equal(liveCross.mode, 'full');
  assert.equal(liveCross.durationMs, 25000);
  assert.equal(hasCelebratedYear(2027, mockStorage), true);

  // 5. New Year gift wishes interpolate {năm} dynamically & 03/01 -> 04/01 transitions to Winter
  const resNY = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, new Date('2026-12-31T08:00:00Z'));
  assert.equal(resNY?.event.event_key, 'new_year');
  assert.equal(resNY?.resolvedScene?.heroSkyline?.enabled, true);
  assert.ok(resNY?.resolvedScene?.wishModal?.wishes[0].includes('2027'));

  const resJan3End = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, new Date('2027-01-03T23:59:50+07:00'));
  assert.equal(resJan3End?.event.event_key, 'new_year');
  const resJan4Start = resolveActiveEvent(DEFAULT_SEASONAL_EVENTS, 'AUTO', null, new Date('2027-01-04T00:00:00+07:00'));
  assert.equal(resJan4Start?.event.event_key, 'winter');
});
