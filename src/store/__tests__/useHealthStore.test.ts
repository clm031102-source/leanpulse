import { beforeEach, describe, expect, it } from 'vitest';
import { useHealthStore } from '@/store/useHealthStore';

describe('useHealthStore core workflows', () => {
  beforeEach(() => {
    useHealthStore.getState().loadDemoData();
  });

  it('logs food and supports undo via toast action', () => {
    const store = useHealthStore.getState();
    const initialCount = store.foodLogs.length;

    store.addFoodLog({
      date: '2026-12-01',
      mealType: 'dinner',
      name: '清蒸巴沙鱼',
      grams: 150,
      servingLabel: '1片 (150g)',
      calories: 138,
      protein: 26.3,
      carbs: 0,
      fat: 3.2,
      fiber: 0,
    });

    expect(useHealthStore.getState().foodLogs.length).toBe(initialCount + 1);
    const toast = useHealthStore.getState().toast;
    expect(toast?.undo).toBeTypeOf('function');

    toast!.undo!();
    expect(useHealthStore.getState().foodLogs.length).toBe(initialCount);
  });

  it('copies meal from yesterday and applies templates', () => {
    const store = useHealthStore.getState();
    const date = store.selectedDate;
    const before = store.foodLogs.filter((f) => f.date === date && f.mealType === 'dinner').length;
    const copied = store.copyMealFromYesterday(date, 'dinner');
    expect(copied).toBeGreaterThan(0);
    const after = useHealthStore
      .getState()
      .foodLogs.filter((f) => f.date === date && f.mealType === 'dinner').length;
    expect(after).toBe(before + copied);
  });

  it('exports and re-imports JSON backup cleanly', () => {
    const backup = useHealthStore.getState().exportJsonBackup();
    useHealthStore.getState().resetToFreshProfile({ name: '测试用户', startWeightKg: 68 });
    expect(useHealthStore.getState().profile.name).toBe('测试用户');

    const res = useHealthStore.getState().importJsonBackup(backup);
    expect(res.ok).toBe(true);
    expect(useHealthStore.getState().profile.name).toBe('林晨');
  });
});
