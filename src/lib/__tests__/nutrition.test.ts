import { describe, expect, it } from 'vitest';
import {
  calculateBmi,
  calculateBmr,
  calculateDailyTargetPlan,
  computeAdaptiveTdee,
  computeLogStreak,
  computeWeightTrendSeries,
  estimateExerciseBurn,
  fastingStageText,
  getProtocolHours,
  scaleFoodMacros,
} from '@/lib/nutrition';
import { createDemoHealthState, createDefaultProfile } from '@/data/demoSeed';
import { BUILTIN_FOODS } from '@/data/foodCatalog';

describe('LeanPulse scientific nutrition & adaptive TDEE engine', () => {
  const today = '2026-12-01';
  const profile = createDefaultProfile(today);

  it('computes Mifflin-St Jeor BMR accurately with transparent math text', () => {
    const res = calculateBmr({ ...profile, bmrAlgorithm: 'mifflin' }, 75);
    // 10*75 + 6.25*176 - 5*29 + 5 = 750 + 1100 - 145 + 5 = 1710
    expect(res.bmr).toBe(1710);
    expect(res.algorithmUsed).toBe('mifflin');
    expect(res.mathSteps).toContain('1710');
  });

  it('never plans a deficit for someone under 18, and says so', () => {
    const teen = { ...profile, age: 16, weeklyRateKg: -0.7 };
    const plan = calculateDailyTargetPlan(teen, 60, today, 0);
    expect(plan.growthGuard).toBe(true);
    expect(plan.dailyDeficitOrSurplus).toBe(0);
    expect(plan.targetCalories).toBeGreaterThanOrEqual(plan.activeTdee - 10);
    // An adult with the same settings does get the deficit
    const adult = calculateDailyTargetPlan({ ...teen, age: 18 }, 60, today, 0);
    expect(adult.growthGuard).toBe(false);
    expect(adult.dailyDeficitOrSurplus).toBeLessThan(-500);
  });

  it('falls back gracefully when Katch-McArdle lacks bodyFatPct', () => {
    const res = calculateBmr(
      { ...profile, bmrAlgorithm: 'katch', bodyFatPct: null },
      75,
    );
    expect(res.algorithmUsed).toBe('mifflin');
    expect(res.fallbackNotice).toBeTruthy();
  });

  it('computes Katch-McArdle BMR when bodyFatPct is provided', () => {
    const res = calculateBmr(
      { ...profile, bmrAlgorithm: 'katch', bodyFatPct: 20 },
      75,
    );
    // LBM = 60, BMR = 370 + 21.6 * 60 = 1666
    expect(res.bmr).toBe(1666);
    expect(res.algorithmUsed).toBe('katch');
  });

  it('applies calorie cycling offsets and partial exercise eat-back ratio', () => {
    const tue = '2026-12-01'; // Tuesday -> +100 cycling offset
    const planNoEx = calculateDailyTargetPlan(profile, 75, tue, 0);
    const planWithEx = calculateDailyTargetPlan(profile, 75, tue, 300);
    expect(planNoEx.cyclingOffset).toBe(100);
    expect(planWithEx.exerciseBonus).toBe(90); // 300 * 0.3
    expect(planWithEx.targetCalories - planNoEx.targetCalories).toBe(90);
  });

  it('keeps the trend calm through a one-day sodium spike', () => {
    const series = computeWeightTrendSeries([
      { id: '1', date: '2026-11-28', weightKg: 75.0, createdAt: 1 },
      { id: '2', date: '2026-11-29', weightKg: 76.2, createdAt: 2 }, // sudden sodium spike
      { id: '3', date: '2026-11-30', weightKg: 75.1, createdAt: 3 },
    ]);
    expect(series).toHaveLength(3);
    // The scale jumped 1.2 kg; the trend moves by under a third of that
    expect(series[1].trendKg).toBeLessThan(75.4);
    expect(series[1].trendKg).toBeGreaterThan(75.0);
    expect(series[2].trendKg).toBeLessThan(75.4);
  });

  it('calibrates Adaptive TDEE from realistic 84-day demo data with consistent stepped check-in', () => {
    const demo = createDemoHealthState(today);
    const report = computeAdaptiveTdee(demo.profile, demo.foodLogs, demo.weightLogs, today);
    expect(report.status).toBe('ready');
    expect(report.observedTdee).toBeGreaterThan(1500);
    expect(report.observedTdee).toBeLessThan(3500);
    expect(report.weeklyRateKg).toBeLessThan(0);
    expect(report.projectedGoalDate).toBeTruthy();

    // Regression check: applying proposedCalibratedTdee yields the exact proposedCalories
    if (report.weeklyCheckIn && report.latestTrendKg) {
      const updated = calculateDailyTargetPlan(
        { ...demo.profile, calibratedTdee: report.weeklyCheckIn.proposedCalibratedTdee },
        report.latestTrendKg,
        today,
        0,
      );
      expect(updated.baseCalories).toBe(report.weeklyCheckIn.proposedCalories);
    }
  });

  it('scales food macros linearly by gram weight', () => {
    const chicken = BUILTIN_FOODS.find((f) => f.id === 'chicken-breast-cooked')!;
    const scaled = scaleFoodMacros(chicken, 200);
    expect(scaled.calories).toBe(Math.round(chicken.caloriesPer100g * 2));
    expect(scaled.protein).toBe(Number((chicken.proteinPer100g * 2).toFixed(1)));
  });

  it('computes BMI, MET burn and the fasting stage', () => {
    expect(calculateBmi(70, 175)).toEqual({ bmi: 22.9, labelZh: '正常范围' });
    expect(estimateExerciseBurn(5.0, 75, 45)).toBe(295);
    expect(fastingStageText(2).zh).toContain('消化');
    expect(fastingStageText(13).zh).toContain('脂肪');
    expect(getProtocolHours('16:8', 0)).toBe(16);
    expect(getProtocolHours('custom', 40)).toBe(24);
  });

  it('counts a streak from days with food logged, and rest passes from 3.0 still bridge a gap', () => {
    const days = (list: string[]) => list.map((date) => ({ date }));
    expect(computeLogStreak([], [], '2026-12-10')).toEqual({ current: 0, best: 0 });
    // Today is still empty, so the streak is read up to yesterday
    expect(computeLogStreak(days(['2026-12-07', '2026-12-08', '2026-12-09']), [], '2026-12-10').current).toBe(3);
    expect(computeLogStreak(days(['2026-12-07', '2026-12-08', '2026-12-10']), [], '2026-12-10').current).toBe(1);
    expect(computeLogStreak(days(['2026-12-07', '2026-12-08', '2026-12-10']), ['2026-12-09'], '2026-12-10')).toEqual({ current: 4, best: 4 });
    // The best run can be in the past
    expect(computeLogStreak(days(['2026-11-01', '2026-11-02', '2026-11-03', '2026-12-10']), [], '2026-12-10')).toEqual({ current: 1, best: 3 });
    const demo = createDemoHealthState(today);
    expect(computeLogStreak(demo.foodLogs, demo.streakFreezeDates, today).current).toBeGreaterThanOrEqual(14);
  });

  it('enforces safe minimum calorie floors for female (1200) and male (1400) extreme cuts', () => {
    const demo = createDemoHealthState(today);
    const femaleExtreme = calculateDailyTargetPlan(
      { ...demo.profile, gender: 'female', heightCm: 155, weeklyRateKg: -1.0, calorieCyclingEnabled: false },
      48,
      today,
      0,
    );
    expect(femaleExtreme.baseCalories).toBeGreaterThanOrEqual(1200);
    expect(femaleExtreme.targetCalories).toBeGreaterThanOrEqual(1200);

    const maleExtreme = calculateDailyTargetPlan(
      { ...demo.profile, gender: 'male', heightCm: 162, weeklyRateKg: -1.0, calorieCyclingEnabled: false },
      56,
      today,
      0,
    );
    expect(maleExtreme.baseCalories).toBeGreaterThanOrEqual(1400);
  });

  it('supports maintenance (0 kg/wk) and lean bulk (+0.25 kg/wk) calorie goals cleanly', () => {
    const demo = createDemoHealthState(today);
    const maintain = calculateDailyTargetPlan(
      { ...demo.profile, weeklyRateKg: 0, calorieCyclingEnabled: false, calibratedTdee: 2200 },
      75,
      today,
      0,
    );
    expect(maintain.baseCalories).toBe(2200);

    const bulk = calculateDailyTargetPlan(
      { ...demo.profile, weeklyRateKg: 0.25, calorieCyclingEnabled: false, calibratedTdee: 2200 },
      75,
      today,
      0,
    );
    expect(bulk.baseCalories).toBeGreaterThan(2200);
  });

  it('handles empty and single-entry weight logs safely in the trend series', () => {
    expect(computeWeightTrendSeries([])).toEqual([]);
    const single = computeWeightTrendSeries([
      { id: 'w1', date: today, weightKg: 74.2, createdAt: Date.now() },
    ]);
    expect(single).toHaveLength(1);
    expect(single[0].trendKg).toBe(74.2);
  });

  it('returns zero macros safely when scaling 0 grams', () => {
    const chicken = BUILTIN_FOODS[0];
    const zero = scaleFoodMacros(chicken, 0);
    expect(zero).toEqual({ calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
  });
});
