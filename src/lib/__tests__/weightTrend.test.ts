import { describe, expect, it } from 'vitest';
import { fitWeightTrend } from '@/lib/weightTrend';
import { computeWeightTrendSeries, trendDeltaOverDays } from '@/lib/nutrition';
import { addDaysIso } from '@/lib/date';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A journey whose true weight is known: loss rate changes, daily water noise, salty days, gaps */
function journey(seed: number) {
  const u = rng(seed * 7919 + 13);
  const gauss = () => Math.sqrt(-2 * Math.log(u() || 1e-9)) * Math.cos(2 * Math.PI * u());
  let w = 70 + u() * 30;
  let rate = -(0.2 + u() * 0.6) / 7;
  let drift = 0;
  let salt = 0;
  const truth: number[] = [];
  const readings: { day: number; kg: number }[] = [];
  for (let d = 0; d < 120; d++) {
    if (d % 35 === 34) rate = -(u() < 0.3 ? 0 : 0.1 + u() * 0.7) / 7;
    w += rate;
    drift = 0.5 * drift + gauss() * 0.28;
    salt *= 0.45;
    if (u() < 0.1) salt += 0.5 + u() * 0.7;
    truth.push(w);
    if (u() < 0.8) readings.push({ day: d, kg: Math.round((w + drift + salt - 0.05) * 10) / 10 });
  }
  return { truth, readings };
}

function ema(readings: { day: number; kg: number }[]) {
  let t = readings[0].kg;
  return readings.map((r, i) => {
    if (i > 0) t += (1 - 0.9 ** Math.max(1, r.day - readings[i - 1].day)) * (r.kg - t);
    return t;
  });
}

describe('lag-free weight trend', () => {
  it("reads today's weight without the EMA's upward bias", () => {
    let newErr = 0;
    let newBias = 0;
    let oldErr = 0;
    let oldBias = 0;
    let n = 0;
    for (let seed = 2001; seed < 2061; seed++) {
      const { truth, readings } = journey(seed);
      const old = ema(readings);
      for (let i = 12; i < readings.length; i += 6) {
        // Only what was known on that day
        const now = fitWeightTrend(readings.slice(0, i + 1))[i].trendKg;
        const real = truth[readings[i].day];
        newErr += Math.abs(now - real);
        newBias += now - real;
        oldErr += Math.abs(old[i] - real);
        oldBias += old[i] - real;
        n++;
      }
    }
    expect(oldBias / n).toBeGreaterThan(0.4);
    expect(Math.abs(newBias / n)).toBeLessThan(0.12);
    expect(newErr / n).toBeLessThan((oldErr / n) * 0.55);
  });

  it('recovers the slope of a steady loss', () => {
    const readings = Array.from({ length: 40 }, (_, d) => ({ day: d, kg: 80 - (0.5 / 7) * d }));
    const last = fitWeightTrend(readings).at(-1)!;
    expect(last.weeklyRateKg).toBeCloseTo(-0.5, 1);
    expect(last.trendKg).toBeCloseTo(80 - (0.5 / 7) * 39, 1);
  });

  it('measures change over calendar days, not over a count of readings', () => {
    const logs = [0, 7, 14, 21, 28].map((d, i) => ({
      id: String(i),
      date: addDaysIso('2026-11-01', d),
      weightKg: 80 - d * 0.1,
      createdAt: i,
    }));
    const series = computeWeightTrendSeries(logs);
    // Weekly weigh-ins: the last 7 readings span a month, the last 7 days only 0.7 kg
    expect(trendDeltaOverDays(series, '2026-11-29', 7)).toBeCloseTo(-0.7, 0);
  });
});
