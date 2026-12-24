import { describe, expect, it } from 'vitest';
import { dateAtMinutes, isSameLocalDate, minutesOfDay } from '@/lib/clock';
import {
  addDaysIso,
  beijingDateTimeMs,
  diffDaysIso,
  formatBeijingTime,
  getWeekDates,
  getWeekdayKey,
  toLocalIsoDate,
} from '@/lib/date';

describe('Beijing date and clock', () => {
  it('changes day and year at 16:00 UTC, including on devices west of UTC', () => {
    const before = new Date('2026-12-31T15:59:59.999Z');
    const midnight = new Date(before.getTime() + 1);
    expect(toLocalIsoDate(before)).toBe('2026-12-31');
    expect(formatBeijingTime(before.getTime())).toBe('23:59');
    expect(toLocalIsoDate(midnight)).toBe('2027-01-01');
    expect(formatBeijingTime(midnight.getTime())).toBe('00:00');
    expect(beijingDateTimeMs('2027-01-01', '00:00')).toBe(midnight.getTime());
  });

  it('round-trips a leap day without mutating the underlying timestamp', () => {
    const ms = beijingDateTimeMs('2028-02-29', '07:09');
    expect(new Date(ms).toISOString()).toBe('2028-02-28T23:09:00.000Z');
    expect(toLocalIsoDate(new Date(ms))).toBe('2028-02-29');
    expect(formatBeijingTime(ms)).toBe('07:09');
  });

  it('maps dial minutes and stored times to the same Beijing day', () => {
    const midnight = Date.parse('2026-03-08T16:00:00Z');
    expect(dateAtMinutes('2026-03-09', 0)).toBe(midnight);
    expect(dateAtMinutes('2026-03-08', 1440)).toBe(midnight);
    expect(minutesOfDay(new Date(midnight - 1))).toBe(1439);
    expect(minutesOfDay(new Date(midnight))).toBe(0);
    expect(isSameLocalDate(midnight - 1, '2026-03-09')).toBe(false);
    expect(isSameLocalDate(midnight, '2026-03-09')).toBe(true);
  });

  it('rejects invalid or automatically normalized date/time inputs', () => {
    for (const [day, time] of [
      ['2026-02-29', '12:00'], ['2026-04-31', '10:00'], ['2026-12-02', '24:00'],
      ['2026-12-02', '9:00'], ['2026-12-02', '10:60'], ['2026-12-02', ''], ['', '12:00'],
    ]) {
      expect(beijingDateTimeMs(day, time)).toBeNaN();
    }
  });

  it('uses calendar dates for weekdays, month boundaries and daylight saving transitions', () => {
    expect(addDaysIso('2028-03-01', -1)).toBe('2028-02-29');
    expect(diffDaysIso('2026-03-07', '2026-03-09')).toBe(2);
    expect(getWeekdayKey('2026-11-01')).toBe('sun');
    expect(getWeekDates('2027-01-01')).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
      '2027-01-01', '2027-01-02', '2027-01-03',
    ]);
  });
});
