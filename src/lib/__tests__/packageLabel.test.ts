import { describe, expect, it } from 'vitest';
import { readPackageLabel } from '@/lib/packageLabel';

describe('reading a packet label', () => {
  it('converts kilojoules and rates a high-protein snack as filling', () => {
    const r = readPackageLabel({
      energyValue: 540, energyUnit: 'kj', basisGrams: 100, proteinPerBasis: 23, carbsPerBasis: 2, fatPerBasis: 3,
      sodiumMgPerBasis: 420, eatenGrams: 100,
    });
    expect(r.kcalPer100g).toBe(129);
    expect(r.eatenCalories).toBe(129);
    expect(r.grade).toBe('filling');
    expect(r.proteinCaloriePct).toBeGreaterThanOrEqual(65);
  });

  it('marks a calorie-dense, low-protein snack and its salt', () => {
    const r = readPackageLabel({
      energyValue: 2180, energyUnit: 'kj', basisGrams: 100, proteinPerBasis: 6, carbsPerBasis: 55, fatPerBasis: 30,
      sodiumMgPerBasis: 780, eatenGrams: 100,
    });
    expect(r.kcalPer100g).toBe(521);
    expect(r.grade).toBe('dense');
    expect(r.highSodium).toBe(true);
  });

  it('scales a per-serving table to what was eaten', () => {
    const r = readPackageLabel({
      energyValue: 150, energyUnit: 'kcal', basisGrams: 30, proteinPerBasis: 3, carbsPerBasis: 20, fatPerBasis: 6, eatenGrams: 45,
    });
    expect(r.kcalPer100g).toBe(500);
    expect(r.eatenCalories).toBe(225);
    expect(r.eatenProtein).toBe(4.5);
  });

  it('survives empty and nonsense input', () => {
    const r = readPackageLabel({
      energyValue: NaN, energyUnit: 'kj', basisGrams: 0, proteinPerBasis: -4, carbsPerBasis: 0, fatPerBasis: 0, eatenGrams: 0,
    });
    expect(r.eatenCalories).toBe(0);
    expect(r.eatenProtein).toBe(0);
    expect(r.grade).toBe('filling');
  });
});
