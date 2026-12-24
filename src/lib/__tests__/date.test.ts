import { describe, expect, it } from 'vitest';
import { dateAtMinutes, isSameLocalDate, minutesOfDay } from '@/lib/clock';
import {
  addDaysIso,
  dateTimeMs,
  dayTicks,
  diffDaysIso,
  formatPastDay,
  formatTime,
  getWeekDates,
  getWeekdayKey,
  toLocalIsoDate,
} from '@/lib/date';

describe('Beijing date and clock', () => {
  it('changes day and year at 16:00 UTC, including on devices west of UTC', () => {
    const before = new Date('2026-12-31T15:59:59.999Z');
    const midnight = new Date(before.getTime() + 1);
    expect(toLocalIsoDate(before)).toBe('2026-12-31');
    expect(formatTime(before.getTime())).toBe('23:59');
    expect(toLocalIsoDate(midnight)).toBe('2027-01-01');
    expect(formatTime(midnight.getTime())).toBe('00:00');
    expect(dateTimeMs('2027-01-01', '00:00')).toBe(midnight.getTime());
  });

  it('round-trips a leap day without mutating the underlying timestamp', () => {
    const ms = dateTimeMs('2028-02-29', '07:09');
    expect(new Date(ms).toISOString()).toBe('2028-02-28T23:09:00.000Z');
    expect(toLocalIsoDate(new Date(ms))).toBe('2028-02-29');
    expect(formatTime(ms)).toBe('07:09');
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
      expect(dateTimeMs(day, time)).toBeNaN();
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

describe('days in the past', () => {
  it('bring their year once leaving it out could mislead', () => {
    expect(formatPastDay('2026-12-05', '2026-12-24')).toBe('12/05');
    expect(formatPastDay('2025-12-05', '2026-02-24')).toBe('12/05');
    expect(formatPastDay('2024-12-05', '2026-12-24')).toBe('2024/12/05');
    expect(formatPastDay('2025-12-20', '2026-12-24')).toBe('2025/12/20');
  });

  it('are months of a year under a chart that covers years', () => {
    expect(dayTicks(['2026-12-01', '2026-12-24'])).toEqual(['12/01', '12/24']);
    expect(dayTicks(['2024-12-05', '2025-02-02', '2026-12-24'])).toEqual(['2024/12', '2025/2', '2026/12']);
    expect(dayTicks([])).toEqual([]);
  });
});
