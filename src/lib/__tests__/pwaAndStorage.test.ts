import { describe, expect, it } from 'vitest';
import { createDemoHealthState } from '@/data/demoSeed';
import { computeWeightTrendSeries } from '@/lib/nutrition';
import { buildFoodCsv, buildWeightCsv, inspectStorageHealth } from '@/lib/pwaAndStorage';

describe('pwaAndStorage helpers', () => {
  it('builds valid UTF-8 BOM food & weight CSV exports with proper escaping', () => {
    const demo = createDemoHealthState('2026-12-01');
    const foodCsv = buildFoodCsv([
      {
        id: 'f1',
        date: '2026-12-01',
        mealType: 'lunch',
        name: '鸡胸肉, "少油版"',
        grams: 150,
        servingLabel: '150g',
        calories: 200,
        protein: 41.4,
        carbs: 0.8,
        fat: 3.2,
        fiber: 0,
        timestamp: 1,
        eatenAt: '13:25',
      },
    ]);
    expect(foodCsv.startsWith('\uFEFF日期,餐次')).toBe(true);
    expect(foodCsv).toContain('进食时间（北京时间）');
    expect(foodCsv.endsWith(',13:25')).toBe(true);
    expect(foodCsv).toContain('"鸡胸肉, ""少油版"""');

    const series = computeWeightTrendSeries(demo.weightLogs.slice(0, 5));
    const weightCsv = buildWeightCsv(series);
    expect(weightCsv.startsWith('\uFEFF日期,称重kg')).toBe(true);
    expect(weightCsv.split('\n').length).toBe(series.length + 1);
  });

  it('computes storage record breakdown cleanly', () => {
    const demo = createDemoHealthState('2026-12-01');
    const report = inspectStorageHealth(demo, 'non-existent-key');
    expect(report.totalRecords).toBeGreaterThan(200);
    expect(report.breakdown.foods).toBe(demo.foodLogs.length);
    expect(report.breakdown.weights).toBe(demo.weightLogs.length);
  });
});
