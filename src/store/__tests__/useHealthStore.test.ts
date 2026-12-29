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

  it('shifts dates cleanly and toggles weight unit, theme, and locale consistently', () => {
    const store = useHealthStore.getState();
    store.setSelectedDate('2026-12-03');
    store.shiftSelectedDate(-2);
    expect(useHealthStore.getState().selectedDate).toBe('2026-12-01');
    store.shiftSelectedDate(1);
    expect(useHealthStore.getState().selectedDate).toBe('2026-12-02');

    store.setWeightUnit('jin');
    expect(useHealthStore.getState().preferences.weightUnit).toBe('jin');

    const prevTheme = useHealthStore.getState().preferences.theme;
    store.toggleTheme();
    expect(useHealthStore.getState().preferences.theme).not.toBe(prevTheme);

    store.setLocale('en');
    expect(useHealthStore.getState().preferences.locale).toBe('en');
  });

  it('keeps the salty-dinner flag on a sleep record and replaces the night with one undo', () => {
    const store = useHealthStore.getState();
    store.upsertSleepLog({ date: '2026-12-03', hours: 6.5, quality: 3, highSodium: true, note: '火锅聚餐' });
    const first = useHealthStore.getState().sleepLogs.find((s) => s.date === '2026-12-03');
    expect(first?.highSodium).toBe(true);
    expect(first?.hours).toBe(6.5);

    store.upsertSleepLog({ date: '2026-12-03', hours: 8, quality: 5 });
    const nights = useHealthStore.getState().sleepLogs.filter((s) => s.date === '2026-12-03');
    expect(nights).toHaveLength(1);
    expect(nights[0].hours).toBe(8);
    // The replaced record must not come back from another device
    expect(useHealthStore.getState().deletedIds?.[first!.id]).toBeGreaterThan(0);

    useHealthStore.getState().toast?.undo?.();
    const back = useHealthStore.getState().sleepLogs.filter((s) => s.date === '2026-12-03');
    expect(back).toHaveLength(1);
    expect(back[0].hours).toBe(6.5);
    expect(back[0].highSodium).toBe(true);
  });

  it('does not step into tomorrow', () => {
    const store = useHealthStore.getState();
    const today = useHealthStore.getState().selectedDate;
    store.shiftSelectedDate(1);
    expect(useHealthStore.getState().selectedDate).toBe(today);
  });

  it('carries the 3.0 command settings along untouched so older devices keep them', () => {
    const legacy = { customCommands: [{ id: 'cmd-1', label: '早餐' }], builtinOverrides: {} };
    useHealthStore.setState({ commandPaletteConfig: legacy });
    const exported = JSON.parse(useHealthStore.getState().exportJsonBackup());
    expect(exported.commandPaletteConfig).toEqual(legacy);
    useHealthStore.getState().applyCloudSyncedState(
      { ...useHealthStore.getState().getHealthDataSnapshot(), commandPaletteConfig: undefined },
      { rev: 3, updatedAt: null, updatedBy: null, silent: true },
    );
    expect(useHealthStore.getState().commandPaletteConfig).toEqual(legacy);
  });
});
