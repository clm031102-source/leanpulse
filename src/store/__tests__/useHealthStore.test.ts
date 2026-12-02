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

  it('adds, updates, and deletes custom foods with undo restoration', () => {
    const store = useHealthStore.getState();
    const created = store.addCustomFood({
      name: '全麦恰巴塔测试',
      category: 'custom',
      caloriesPer100g: 265,
      proteinPer100g: 12,
      carbsPer100g: 44.1,
      fatPer100g: 2.9,
      fiberPer100g: 6.1,
      defaultServingName: '1个 (50g)',
      defaultServingGrams: 50,
      tags: ['测试'],
    });

    store.updateCustomFood(created.id, { caloriesPer100g: 270, name: '全麦恰巴塔升级版' });
    const updated = useHealthStore.getState().customFoods.find((f) => f.id === created.id);
    expect(updated?.caloriesPer100g).toBe(270);
    expect(updated?.name).toBe('全麦恰巴塔升级版');

    store.deleteCustomFood(created.id);
    expect(useHealthStore.getState().customFoods.some((f) => f.id === created.id)).toBe(false);
    useHealthStore.getState().toast?.undo?.();
    expect(useHealthStore.getState().customFoods.some((f) => f.id === created.id)).toBe(true);
  });

  it('logs completed retroactive overnight fasts and supports undo', () => {
    const before = useHealthStore.getState().fastingSessions.length;
    useHealthStore.getState().logCompletedFast(16, 16);
    expect(useHealthStore.getState().fastingSessions.length).toBe(before + 1);
    const added = useHealthStore.getState().fastingSessions[before];
    expect(added.endAt).not.toBeNull();
    expect(Math.round(((added.endAt! - added.startAt) / 3_600_000) * 10) / 10).toBe(16);

    useHealthStore.getState().toast?.undo?.();
    expect(useHealthStore.getState().fastingSessions.length).toBe(before);
  });
});
