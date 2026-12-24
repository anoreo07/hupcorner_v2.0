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
