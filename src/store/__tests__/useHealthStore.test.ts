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

  it('supports adding, editing, reordering, deleting custom commands and hiding/restoring built-ins with undo', () => {
    const store = useHealthStore.getState();

    // Add 2 custom commands
    const first = store.addCustomCommand({
      kind: 'add-water',
      label: '大水壶 +500ml',
      hint: '',
      waterMl: 500,
    });
    const second = useHealthStore.getState().addCustomCommand({
      kind: 'log-food',
      label: '早餐恰巴塔',
      hint: '',
      mealType: 'breakfast',
      foodName: '全麦恰巴塔',
      grams: 100,
      calories: 265,
      protein: 12,
      carbs: 44.1,
      fat: 2.9,
    });

    expect(useHealthStore.getState().commandPaletteConfig?.customCommands.map((c) => c.id)).toEqual([
      second.id,
      first.id,
    ]);

    // Reorder down
    useHealthStore.getState().moveCustomCommand(second.id, 'down');
    expect(useHealthStore.getState().commandPaletteConfig?.customCommands.map((c) => c.id)).toEqual([
      first.id,
      second.id,
    ]);

    // Edit custom command
    useHealthStore.getState().updateCustomCommand(first.id, {
      kind: 'add-water',
      label: '超级大水壶 +750ml',
      hint: '运动后补水',
      waterMl: 750,
    });
    const edited = useHealthStore
      .getState()
      .commandPaletteConfig?.customCommands.find((c) => c.id === first.id);
    expect(edited?.label).toBe('超级大水壶 +750ml');
    expect(edited?.waterMl).toBe(750);

    // Delete custom command + undo restore
    useHealthStore.getState().deleteCustomCommand(first.id);
    expect(
      useHealthStore.getState().commandPaletteConfig?.customCommands.some((c) => c.id === first.id),
    ).toBe(false);
    useHealthStore.getState().toast?.undo?.();
    expect(
      useHealthStore.getState().commandPaletteConfig?.customCommands.some((c) => c.id === first.id),
    ).toBe(true);

    // Edit & hide built-in command + undo + resetAllBuiltinCommands
    useHealthStore.getState().updateBuiltinCommand('add-water-350', {
      label: '我的水杯 +450ml',
      waterMl: 450,
    });
    expect(
      useHealthStore.getState().commandPaletteConfig?.builtinOverrides['add-water-350']?.waterMl,
    ).toBe(450);

    useHealthStore.getState().updateBuiltinCommand('ai-screenshot', { hidden: true }, '快速单图识图');
    expect(
      useHealthStore.getState().commandPaletteConfig?.builtinOverrides['ai-screenshot']?.hidden,
    ).toBe(true);
    useHealthStore.getState().toast?.undo?.();
    expect(
      useHealthStore.getState().commandPaletteConfig?.builtinOverrides['ai-screenshot'],
    ).toBeUndefined();

    // Backup roundtrip preserves custom commands & overrides
    const backup = useHealthStore.getState().exportJsonBackup();
    useHealthStore.getState().resetAllBuiltinCommands();
    expect(
      Object.keys(useHealthStore.getState().commandPaletteConfig?.builtinOverrides ?? {}),
    ).toHaveLength(0);

    const restored = useHealthStore.getState().importJsonBackup(backup);
    expect(restored.ok).toBe(true);
    expect(
      useHealthStore.getState().commandPaletteConfig?.builtinOverrides['add-water-350']?.waterMl,
    ).toBe(450);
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

  it('persists high-sodium sleep flags and toggles streak freeze shields cleanly', () => {
    const store = useHealthStore.getState();
    store.upsertSleepLog({
      date: '2026-12-03',
      hours: 6.5,
      quality: 3,
      highSodium: true,
      note: '火锅聚餐',
    });
    const sleep = useHealthStore.getState().sleepLogs.find((s) => s.date === '2026-12-03');
    expect(sleep?.highSodium).toBe(true);
    expect(sleep?.hours).toBe(6.5);

    store.activateStreakFreeze('2026-12-02');
    expect(useHealthStore.getState().streakFreezeDates).toContain('2026-12-02');
  });
});
