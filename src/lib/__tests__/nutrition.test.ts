import { describe, expect, it } from 'vitest';
import {
  calculateBmi,
  calculateBmr,
  calculateDailyTargetPlan,
  computeAdaptiveTdee,
  computeDailyVitalityScore,
  computeHabitStreakStats,
  computeWeightTrendSeries,
  estimateExerciseBurn,
  getFastingStage,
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

  it('smooths weight spikes via time-adjusted EMA', () => {
    const series = computeWeightTrendSeries([
      { id: '1', date: '2026-11-28', weightKg: 75.0, createdAt: 1 },
      { id: '2', date: '2026-11-29', weightKg: 76.2, createdAt: 2 }, // sudden sodium spike
      { id: '3', date: '2026-11-30', weightKg: 75.1, createdAt: 3 },
    ]);
    expect(series).toHaveLength(3);
    expect(series[1].trendKg).toBeLessThan(75.3);
    expect(series[1].trendKg).toBeGreaterThan(75.0);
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

  it('computes Vitality Score, BMI, MET burn, Fasting Stage, and Habit Streaks', () => {
    const vitality = computeDailyVitalityScore({
      consumedCalories: 1950,
      targetCalories: 2000,
      consumedProtein: 135,
      targetProtein: 130,
      waterMl: 2200,
      waterTargetMl: 2200,
      steps: 9000,
      stepTarget: 8500,
      exerciseMinutes: 35,
      completedHabits: 6,
      totalActiveHabits: 6,
    });
    expect(vitality.total).toBe(100);
    expect(vitality.grade).toBe('S');

    expect(calculateBmi(70, 175)).toEqual({ bmi: 22.9, labelZh: '正常范围' });
    expect(estimateExerciseBurn(5.0, 75, 45)).toBe(295);
    expect(getFastingStage(13).labelZh).toBe('脂肪动员期');

    const demo = createDemoHealthState(today);
    const streak = computeHabitStreakStats(
      demo.habits,
      demo.habitCheckIns,
      demo.foodLogs,
      demo.waterLogs,
      demo.streakFreezeDates,
      today,
    );
    expect(streak.currentStreak).toBeGreaterThanOrEqual(14);
  });
});
