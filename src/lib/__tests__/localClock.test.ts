import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { dateAtMinutes, minutesOfDay } from '@/lib/clock';
import { clockName, dateTimeMs, deviceIsOnBeijingTime, formatTime, setClock, toLocalIsoDate } from '@/lib/date';

describe('which clock the app keeps', () => {
  const tz = process.env.TZ;
  beforeAll(() => { process.env.TZ = 'America/Los_Angeles'; });
  afterEach(() => setClock(undefined));
  afterAll(() => {
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  });

  const morning = new Date('2026-12-24T17:05:00Z'); // 09:05 in Los Angeles, 01:05 the next day in Beijing

  it('is Beijing time wherever the device is, until someone asks for something else', () => {
    expect(toLocalIsoDate(morning)).toBe('2026-12-25');
    expect(formatTime(morning.getTime())).toBe('01:05');
    expect(clockName('zh')).toBe('北京时间');
    expect(deviceIsOnBeijingTime(morning)).toBe(false);
  });

  it('can follow the device', () => {
    setClock('device');
    expect(toLocalIsoDate(morning)).toBe('2026-12-24');
    expect(formatTime(morning.getTime())).toBe('09:05');
    expect(minutesOfDay(morning)).toBe(9 * 60 + 5);
    expect(dateTimeMs('2026-12-24', '09:05')).toBe(morning.getTime());
    expect(clockName('zh')).toBeNull();
  });

  it('keeps every hour right on the days the clocks change', () => {
    setClock('device');
    for (const day of ['2026-03-08', '2026-07-04', '2026-11-01']) {
      for (const minutes of [0, 30, 4 * 60, 12 * 60, 23 * 60 + 59]) {
        const at = new Date(dateAtMinutes(day, minutes));
        expect([day, toLocalIsoDate(at), minutesOfDay(at)]).toEqual([day, day, minutes]);
      }
    }
    expect(dateAtMinutes('2026-03-08', 1440)).toBe(dateAtMinutes('2026-03-09', 0));
    expect(dateAtMinutes('2026-11-01', 1440)).toBe(dateAtMinutes('2026-11-02', 0));
    // These two days are 23 and 25 hours long
    expect((dateAtMinutes('2026-03-09', 0) - dateAtMinutes('2026-03-08', 0)) / 3_600_000).toBe(23);
    expect((dateAtMinutes('2026-11-02', 0) - dateAtMinutes('2026-11-01', 0)) / 3_600_000).toBe(25);
  });

  it('keeps a meal on its day even at an hour the clock skipped', () => {
    setClock('device');
    expect(toLocalIsoDate(new Date(dateTimeMs('2026-03-08', '02:30')))).toBe('2026-03-08');
    expect(dateTimeMs('2026-02-30', '02:30')).toBeNaN();
    expect(dateTimeMs('2026-03-08', '24:00')).toBeNaN();
  });

  it('works east of Beijing and at half-hour offsets too', () => {
    setClock('device');
    process.env.TZ = 'Pacific/Auckland';
    expect(toLocalIsoDate(new Date('2026-12-24T11:30:00Z'))).toBe('2026-12-25');
    process.env.TZ = 'Asia/Kolkata';
    expect(formatTime(Date.parse('2026-12-24T11:30:00Z'))).toBe('17:00');
    process.env.TZ = 'Asia/Shanghai';
    expect(deviceIsOnBeijingTime(morning)).toBe(true);
    process.env.TZ = 'America/Los_Angeles';
  });
});
