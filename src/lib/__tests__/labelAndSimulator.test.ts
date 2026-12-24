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
    expect(sim.safetyNoteZh).toContain('太急了');
  });

  const run = (over: Partial<Parameters<typeof simulateWhatIfTrajectory>[0]>) =>
    simulateWhatIfTrajectory({
      currentWeightKg: 75.5, targetWeightKg: 70, baselineWeeklyRateKg: -0.45, startDateIso: '2026-12-24',
      extraDailySteps: 0, dailyCalorieShift: 0, refeedDaysPerMonth: 0, ...over,
    });

  it('arrives on the day the other pages say', () => {
    // 5.5 kg at 0.45 a week is 85.6 days
    expect(run({}).baselineEta).toBe('2027-03-20');
    expect(run({}).simulatedEta).toBe('2027-03-20');
  });

  it('does not promise a date to someone whose weight stands still', () => {
    const flat = run({ baselineWeeklyRateKg: 0, extraDailySteps: 4000, dailyCalorieShift: -200 });
    expect(flat.baselineEta).toBeNull();
    expect(flat.points.at(-1)!.baselineKg).toBe(75.5);
    expect(flat.simulatedEta).not.toBeNull();
    expect(run({ baselineWeeklyRateKg: 0 }).simulatedEta).toBeNull();
  });

  it('starts from the gain when the weight is going up', () => {
    const up = run({ baselineWeeklyRateKg: 0.3, extraDailySteps: 2000 });
    expect(up.points[4].baselineKg).toBeCloseTo(76.7, 2);
    // 86 kcal of walking does not undo a surplus of 330
    expect(up.simulatedEta).toBeNull();
    expect(up.points[4].simulatedKg).toBeLessThan(up.points[4].baselineKg);
  });

  it('gives no date more than two years away', () => {
    expect(run({ currentWeightKg: 110, baselineWeeklyRateKg: -0.2 }).baselineEta).toBeNull();
  });
});
