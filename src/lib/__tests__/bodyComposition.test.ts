import { describe, expect, it } from 'vitest';
import { analyzeBodyCompositionAndDeficit } from '@/lib/bodyComposition';
import { createDemoHealthState, createFreshHealthState } from '@/data/demoSeed';
import { addDaysIso, toLocalIsoDate } from '@/lib/date';
import type { ExerciseLogEntry } from '@/types/health';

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

describe('what it advises when lean mass seems to go down', () => {
  const today = '2026-12-24';
  const demo = createDemoHealthState(today);
  // Down 3 kg in a month with body fat unchanged, so the scale puts most of it on lean mass
  const weightLogs = Array.from({ length: 31 }, (_, i) => ({
    id: `w${i}`, date: addDaysIso(today, i - 30), weightKg: 78 - i * 0.1, bodyFatPct: 22, createdAt: i,
  }));
  const session = (daysAgo: number, kg: number): ExerciseLogEntry => ({
    id: `e${daysAgo}`, date: addDaysIso(today, -daysAgo), name: '器械抗阻 / 力量训练', category: 'strength', durationMin: 45, met: 5,
    caloriesBurned: 290, timestamp: 1, lifts: [{ id: 'bench-press', sets: [{ kg, reps: 5 }] }],
  });
  const advice = (exerciseLogs: ExerciseLogEntry[]) => {
    const r = analyzeBodyCompositionAndDeficit({ profile: demo.profile, weightLogs, foodLogs: [], exerciseLogs, referenceDateIso: today, windowDays: 30 });
    expect(r.leanDeltaKg).toBeLessThan(-0.5);
    return r.coachingInsightZh;
  };
  const every3Days = Array.from({ length: 14 }, (_, i) => i * 3 + 1);

  it('is to lift, for someone who does not', () => {
    expect(advice([])).toContain('每周加 2 到 3 次力量训练');
  });

  it('trusts the lifts over the scale when they hold', () => {
    const text = advice(every3Days.map((d) => session(d, 60)));
    expect(text).toContain('力量没掉');
    expect(text).not.toContain('每周加');
  });

  it('is food and sleep, for someone who trains enough and still gets weaker', () => {
    const text = advice(every3Days.map((d) => session(d, d > 20 ? 70 : 60)));
    expect(text).toContain('练得够多了');
    expect(text).not.toContain('每周加');
  });
});
