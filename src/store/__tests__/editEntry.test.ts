import { beforeEach, describe, expect, it } from 'vitest';
import { buildDayDial } from '@/lib/dayClock';
import { useHealthStore } from '@/store/useHealthStore';

const state = useHealthStore.getState;
const DAY = '2026-12-20';

describe('changing an entry after the fact', () => {
  beforeEach(() => {
    state().resetToFreshProfile({ name: 'Test' });
    state().commitQuickLog({
      foods: [{ date: DAY, mealType: 'lunch', foodId: 'huangmenji', name: '黄焖鸡米饭', grams: 550, servingLabel: '1份 (550g)', calories: 770, protein: 47, carbs: 82, fat: 28, fiber: 4, eatenAt: '12:30' }],
    });
  });

  it('changes anything about a food: name, numbers, meal, day and time', () => {
    const id = state().foodLogs[0].id;
    state().updateFoodLog(id, { name: '黄焖排骨饭', calories: 820, mealType: 'dinner', date: '2026-12-19', eatenAt: '18:10' });
    expect(state().foodLogs).toHaveLength(1);
    expect(state().foodLogs[0]).toMatchObject({ id, name: '黄焖排骨饭', calories: 820, protein: 47, mealType: 'dinner', date: '2026-12-19', eatenAt: '18:10' });
    // Newer than the copy on other devices, or sync would put the old one back
    expect(state().foodLogs[0].updatedAt).toBeGreaterThanOrEqual(state().foodLogs[0].timestamp);
  });

  it('can be taken back', () => {
    const id = state().foodLogs[0].id;
    state().updateFoodLog(id, { calories: 1 });
    state().toast!.undo!();
    expect(state().foodLogs[0]).toMatchObject({ id, calories: 770 });
  });

  it('does nothing for an entry that is gone', () => {
    state().updateFoodLog('nope', { calories: 1 });
    expect(state().foodLogs[0].calories).toBe(770);
  });
});

describe('exercise logged for another day', () => {
  it('still shows on the day it was for', () => {
    const at = Date.parse('2026-12-24T10:00:00+08:00');
    const dial = buildDayDial({
      date: DAY, foodLogs: [], waterLogs: [], weightLogs: [], nowMinutes: 1440,
      exerciseLogs: [{ id: 'ex1', date: DAY, name: '慢跑', category: 'cardio', durationMin: 40, met: 7, caloriesBurned: 300, timestamp: at }],
    });
    expect(dial.exercise).toMatchObject([{ id: 'ex1', durationMin: 40, estimated: true }]);
  });
});
