import { describe, expect, it } from 'vitest';
import { analyzeBodyCompositionAndDeficit } from '@/lib/bodyComposition';
import { createDemoHealthState, createFreshHealthState } from '@/data/demoSeed';
import { toLocalIsoDate } from '@/lib/date';

describe('analyzeBodyCompositionAndDeficit', () => {
  it('computes 30d cumulative calorie deficit and lean/fat composition series on demo data', () => {
    const demo = createDemoHealthState();
    const res = analyzeBodyCompositionAndDeficit({
      profile: demo.profile,
      weightLogs: demo.weightLogs,
      foodLogs: demo.foodLogs,
      exerciseLogs: demo.exerciseLogs,
      referenceDateIso: toLocalIsoDate(),
      windowDays: 30,
    });

    expect(res.loggedFoodDays).toBeGreaterThanOrEqual(20);
    expect(res.cumulativeDeficitKcal).toBeGreaterThan(3000);
    expect(res.theoreticalFatLossKg).toBeGreaterThan(0.4);
    expect(res.series.length).toBeGreaterThanOrEqual(10);
    expect(res.latestLeanKg).not.toBeNull();
    expect(res.latestFatKg).not.toBeNull();
    expect(Number.isFinite(res.theoreticalFatLossKg)).toBe(true);
  });

  it('returns safe empty-state values without NaN on a brand-new fresh profile', () => {
    const fresh = createFreshHealthState({ bodyFatPct: null });
    const res = analyzeBodyCompositionAndDeficit({
      profile: fresh.profile,
      weightLogs: fresh.weightLogs,
      foodLogs: fresh.foodLogs,
      exerciseLogs: fresh.exerciseLogs,
      referenceDateIso: toLocalIsoDate(),
      windowDays: 30,
    });

    expect(res.loggedFoodDays).toBe(0);
    expect(res.cumulativeDeficitKcal).toBe(0);
    expect(res.theoreticalFatLossKg).toBe(0);
    expect(res.series).toHaveLength(0);
    expect(res.latestLeanKg).toBeNull();
    expect(res.qualityTone).toBe('cyan');
  });
});
