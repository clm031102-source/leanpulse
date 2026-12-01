import { describe, expect, it } from 'vitest';
import {
  analyzeChineseNutritionLabel,
  simulateWhatIfTrajectory,
} from '@/lib/labelAndSimulator';

describe('analyzeChineseNutritionLabel (kJ -> kcal converter & traffic light)', () => {
  it('converts kJ per 100g to kcal accurately and rates high-protein chicken snack green', () => {
    const res = analyzeChineseNutritionLabel({
      energyValue: 540, // ~129 kcal
      energyUnit: 'kj',
      basisGrams: 100,
      proteinPerBasis: 23,
      carbsPerBasis: 2,
      fatPerBasis: 3,
      sodiumMgPerBasis: 420,
      eatenGrams: 100,
    });
    expect(res.kcalPer100g).toBe(129);
    expect(res.eatenCalories).toBe(129);
    expect(res.grade).toBe('green');
    expect(res.proteinCaloriePct).toBeGreaterThanOrEqual(65);
  });

  it('flags calorie-dense low-protein snack coral and alerts high sodium', () => {
    const res = analyzeChineseNutritionLabel({
      energyValue: 2180, // ~521 kcal
      energyUnit: 'kj',
      basisGrams: 100,
      proteinPerBasis: 6,
      carbsPerBasis: 55,
      fatPerBasis: 30,
      sodiumMgPerBasis: 780,
      eatenGrams: 100,
    });
    expect(res.kcalPer100g).toBe(521);
    expect(res.grade).toBe('coral');
    expect(res.insights.some((i) => i.includes('含钠'))).toBe(true);
  });
});

describe('simulateWhatIfTrajectory', () => {
  it('shows earlier arrival date when adding extra steps and cutting 100 kcal/day', () => {
    const sim = simulateWhatIfTrajectory({
      currentWeightKg: 76,
      targetWeightKg: 70,
      baselineWeeklyRateKg: -0.45,
      startDateIso: '2026-12-01',
      extraDailySteps: 3000,
      dailyCalorieShift: -100,
      refeedDaysPerMonth: 0,
    });
    expect(sim.extraDailyBurnKcal).toBeGreaterThan(100);
    expect(sim.daysSaved).toBeGreaterThan(15);
    expect(sim.simulatedWeeklyRateKg).toBeLessThan(sim.baselineWeeklyRateKg);
    expect(sim.points.length).toBeGreaterThanOrEqual(9);
  });

  it('warns gently when simulated daily deficit exceeds 850 kcal', () => {
    const sim = simulateWhatIfTrajectory({
      currentWeightKg: 80,
      targetWeightKg: 70,
      baselineWeeklyRateKg: -0.65,
      startDateIso: '2026-12-01',
      extraDailySteps: 5000,
      dailyCalorieShift: -250,
      refeedDaysPerMonth: 0,
    });
    expect(sim.safetyNoteZh).toContain('偏激进');
  });
});
