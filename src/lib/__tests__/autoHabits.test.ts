import { describe, expect, it } from 'vitest';
import { DEFAULT_HABITS, createDefaultProfile } from '@/data/demoSeed';
import { autoCheckIns, withAuto } from '@/lib/autoHabits';
import { calculateDailyTargetPlan } from '@/lib/nutrition';
import type { FoodLogEntry, HealthDataState } from '@/types/health';

const DAY = '2026-12-20';
const profile = { ...createDefaultProfile(DAY), waterTargetMl: 2200, stepTarget: 8500 };
const target = calculateDailyTargetPlan(profile, 76, DAY).proteinG;
const meal = (mealType: FoodLogEntry['mealType'], protein: number): FoodLogEntry => ({
  id: mealType, date: DAY, timestamp: 1, mealType, name: 'x', grams: 100, servingLabel: '', calories: 400, protein, carbs: 0, fat: 0, fiber: 0,
});
type Data = Parameters<typeof autoCheckIns>[0];
const data = (over: Partial<Data> = {}): Data => ({
  profile, habits: DEFAULT_HABITS, foodLogs: [], waterLogs: [], dailySteps: {}, sleepLogs: [],
  weightLogs: [{ id: 'w', date: '2026-12-01', weightKg: 76, createdAt: 1 }] as HealthDataState['weightLogs'], ...over,
});
const done = (over: Partial<Data>) => autoCheckIns(data(over))[DAY] ?? [];

describe('habits that tick themselves', () => {
  it('counts protein from nine tenths of the target', () => {
    expect(done({ foodLogs: [meal('lunch', target * 0.8)] })).toEqual([]);
    expect(done({ foodLogs: [meal('lunch', target * 0.5), meal('dinner', target * 0.42)] })).toContain('h-protein');
  });

  it('goes by the water and step targets in the profile, not the numbers in the default names', () => {
    const water = (ml: number) => [{ id: 'a', date: DAY, amountMl: ml, timestamp: 1 }];
    expect(done({ waterLogs: water(2100) })).toEqual([]);
    expect(done({ waterLogs: water(2200) })).toEqual(['h-water']);
    expect(done({ dailySteps: { [DAY]: 8400 } })).toEqual([]);
    expect(done({ dailySteps: { [DAY]: 8500 } })).toEqual(['h-steps']);
  });

  it('knows a full night, and a day with three meals and a weigh-in', () => {
    const night = (hours: number) => [{ id: 's', date: DAY, hours, quality: 4 }] as HealthDataState['sleepLogs'];
    expect(done({ sleepLogs: night(7.4) })).toEqual([]);
    expect(done({ sleepLogs: night(7.5) })).toEqual(['h-sleep']);
    const three = [meal('breakfast', 0), meal('lunch', 0), meal('dinner', 0)];
    expect(done({ foodLogs: three })).toEqual([]);
    const weighed = [{ id: 'w', date: DAY, weightKg: 76, createdAt: 1 }] as HealthDataState['weightLogs'];
    expect(done({ foodLogs: three, weightLogs: weighed })).toEqual(['h-log-meals']);
  });

  it('leaves habits the log cannot see, and ones that were removed or renamed, to the person', () => {
    const sleep = { sleepLogs: [{ id: 's', date: DAY, hours: 8, quality: 5 }] as HealthDataState['sleepLogs'] };
    expect(done({ ...sleep, habits: DEFAULT_HABITS.filter((h) => h.id !== 'h-sleep') })).toEqual([]);
    expect(done({ ...sleep, habits: DEFAULT_HABITS.map((h) => (h.id === 'h-sleep' ? { ...h, name: '十一点前睡' } : h)) })).toEqual([]);
    expect(done({ foodLogs: [meal('lunch', 500)] })).not.toContain('h-no-sugar-drink');
  });

  it('adds to what was ticked by hand without touching it', () => {
    const byHand = { [DAY]: ['h-no-sugar-drink', 'h-water'], '2026-12-01': ['mine'] };
    const merged = withAuto(byHand, { [DAY]: ['h-water', 'h-steps'], '2026-12-02': ['h-sleep'] });
    expect(merged[DAY]).toEqual(['h-no-sugar-drink', 'h-water', 'h-steps']);
    expect(merged['2026-12-01']).toEqual(['mine']);
    expect(merged['2026-12-02']).toEqual(['h-sleep']);
    expect(byHand[DAY]).toHaveLength(2);
  });
});
