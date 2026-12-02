import { describe, expect, it } from 'vitest';
import { analyzeMealRhythm } from '@/lib/mealRhythm';
import type { FoodLogEntry } from '@/types/health';

function makeEntry(
  overrides: Partial<FoodLogEntry> & Pick<FoodLogEntry, 'date' | 'mealType' | 'calories' | 'protein'>,
): FoodLogEntry {
  return {
    id: `id-${Math.random().toString(36).slice(2, 7)}`,
    name: '测试餐食',
    grams: 200,
    servingLabel: '1份',
    carbs: 30,
    fat: 8,
    fiber: 4,
    timestamp: Date.now(),
    ...overrides,
  };
}

describe('analyzeMealRhythm', () => {
  it('returns clean empty-state analysis with zero NaN when no food logs exist', () => {
    const res = analyzeMealRhythm([], '2026-12-02', 14);
    expect(res.loggedDays).toBe(0);
    expect(res.avgDailyCalories).toBe(0);
    expect(res.avgProteinPulseMeals).toBe(0);
    expect(res.slots).toHaveLength(4);
    expect(res.slots.every((s) => s.calorieSharePct === 0)).toBe(true);
  });

  it('computes balanced calorie shares totaling 100% and MPS >=25g protein pulse meals', () => {
    const logs: FoodLogEntry[] = [
      makeEntry({ date: '2026-12-01', mealType: 'breakfast', calories: 420, protein: 28 }),
      makeEntry({ date: '2026-12-01', mealType: 'lunch', calories: 640, protein: 48 }),
      makeEntry({ date: '2026-12-01', mealType: 'dinner', calories: 520, protein: 38 }),
      makeEntry({ date: '2026-12-01', mealType: 'snack', calories: 120, protein: 12 }),
      makeEntry({ date: '2026-12-02', mealType: 'breakfast', calories: 380, protein: 26 }),
      makeEntry({ date: '2026-12-02', mealType: 'lunch', calories: 660, protein: 50 }),
      makeEntry({ date: '2026-12-02', mealType: 'dinner', calories: 500, protein: 36 }),
    ];

    const res = analyzeMealRhythm(logs, '2026-12-02', 14);
    expect(res.loggedDays).toBe(2);
    expect(res.slots.reduce((s, slot) => s + slot.calorieSharePct, 0)).toBe(100);
    expect(res.avgProteinPulseMeals).toBe(3);
    expect(res.verdictTone).toBe('emerald');
    expect(res.breakfastLoggedRatePct).toBe(100);
  });

  it('flags heavy late-night loading (>52% dinner + snack) with amber coaching advice', () => {
    const logs: FoodLogEntry[] = [
      makeEntry({ date: '2026-12-02', mealType: 'lunch', calories: 500, protein: 30 }),
      makeEntry({ date: '2026-12-02', mealType: 'dinner', calories: 750, protein: 40 }),
      makeEntry({ date: '2026-12-02', mealType: 'snack', calories: 450, protein: 10 }),
    ];

    const res = analyzeMealRhythm(logs, '2026-12-02', 14);
    expect(res.lateLoadPct).toBeGreaterThan(52);
    expect(res.verdictTone).toBe('amber');
    expect(res.verdictTitle).toContain('晚间热量偏重');
  });
});
