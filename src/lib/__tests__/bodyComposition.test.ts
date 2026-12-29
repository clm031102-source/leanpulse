import { describe, expect, it } from 'vitest';
import { analyzeBodyComposition } from '@/lib/bodyComposition';
import { createDemoHealthState, createFreshHealthState } from '@/data/demoSeed';
import { addDaysIso, toLocalIsoDate } from '@/lib/date';
import type { WeightLogEntry } from '@/types/health';

describe('analyzeBodyComposition', () => {
  it('splits the demo diary into fat and lean mass', () => {
    const demo = createDemoHealthState();
    const res = analyzeBodyComposition({ profile: demo.profile, weightLogs: demo.weightLogs, referenceDateIso: toLocalIsoDate() });
    expect(res.series.length).toBeGreaterThanOrEqual(10);
    expect(res.latestLeanKg).not.toBeNull();
    expect(res.latestFatKg).not.toBeNull();
    for (const p of res.series) expect(p.fatMassKg + p.leanMassKg).toBeCloseTo(p.trendKg, 1);
  });

  it('has nothing to say, and no NaN, without body-fat readings', () => {
    const fresh = createFreshHealthState({ bodyFatPct: null });
    const res = analyzeBodyComposition({ profile: fresh.profile, weightLogs: fresh.weightLogs, referenceDateIso: toLocalIsoDate() });
    expect(res.series).toHaveLength(0);
    expect(res.latestLeanKg).toBeNull();
    expect(res.fatSharePct).toBeNull();
    expect(res.verdict).toBe('none');
  });

  it('carries a reading forward and calls a fat-only loss what it is', () => {
    const today = toLocalIsoDate();
    const fresh = createFreshHealthState({ bodyFatPct: null });
    const log = (daysAgo: number, weightKg: number, bodyFatPct?: number): WeightLogEntry => ({
      id: `w${daysAgo}`, date: addDaysIso(today, -daysAgo), weightKg, bodyFatPct, createdAt: Date.now() - daysAgo * 864e5,
    });
    const weightLogs = [log(20, 80, 30), log(15, 79.4), log(10, 78.9), log(5, 78.3), log(0, 77.8, 28.4)];
    const res = analyzeBodyComposition({ profile: fresh.profile, weightLogs, referenceDateIso: today });
    expect(res.series).toHaveLength(5);
    expect(res.series[1].measured).toBe(false);
    expect(res.series[1].bodyFatPct).toBe(30);
    expect(res.fatDeltaKg).toBeLessThan(-0.3);
    expect(res.verdict).toBe('fat');
    expect(res.fatSharePct).toBeGreaterThan(60);
  });

  it('ignores readings outside the window', () => {
    const today = toLocalIsoDate();
    const fresh = createFreshHealthState({ bodyFatPct: null });
    const weightLogs: WeightLogEntry[] = [
      { id: 'old', date: addDaysIso(today, -60), weightKg: 82, bodyFatPct: 31, createdAt: 1 },
      { id: 'new', date: today, weightKg: 80, createdAt: 2 },
    ];
    const res = analyzeBodyComposition({ profile: fresh.profile, weightLogs, referenceDateIso: today });
    expect(res.series).toHaveLength(1);
    expect(res.fatDeltaKg).toBeNull();
    expect(res.verdict).toBe('none');
  });
});
