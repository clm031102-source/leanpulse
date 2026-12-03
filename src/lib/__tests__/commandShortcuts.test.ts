import { describe, expect, it } from 'vitest';
import {
  buildAutoHintForCustomCommand,
  countModifiedBuiltins,
  normalizeCommandPaletteConfig,
  sanitizeCustomCommandDraft,
} from '@/lib/commandShortcuts';

describe('commandShortcuts engine', () => {
  it('sanitizes numeric bounds and auto-generates hints for custom food & water shortcuts', () => {
    const food = sanitizeCustomCommandDraft({
      kind: 'log-food',
      label: '  午餐 · 鸡胸肉丸  ',
      hint: '',
      tag: '鸡丸',
      mealType: 'lunch',
      foodName: '无淀粉香辣鸡胸肉丸',
      grams: 250,
      calories: 249,
      protein: 45,
      carbs: 10.3,
      fat: 2.8,
    });

    expect(food.label).toBe('午餐 · 鸡胸肉丸');
    expect(food.tag).toBe('鸡丸');
    expect(food.hint).toContain('午餐');
    expect(food.hint).toContain('249 kcal');
    expect(food.hint).toContain('45g');

    const water = sanitizeCustomCommandDraft({
      kind: 'add-water',
      label: '',
      hint: '',
      waterMl: 9999,
    });
    expect(water.waterMl).toBe(3000);
    expect(water.label).toContain('+3000 ml');
    expect(water.hint).toContain('3000 ml');
  });

  it('generates bilingual auto hints for steps, exercise, and navigate shortcuts', () => {
    const stepsEn = buildAutoHintForCustomCommand(
      { kind: 'add-steps', deltaSteps: 2500 },
      true,
    );
    expect(stepsEn).toContain('+2500 steps');

    const exZh = buildAutoHintForCustomCommand(
      { kind: 'log-exercise', durationMin: 40, caloriesBurned: 320 },
      false,
    );
    expect(exZh).toContain('40 分钟');
    expect(exZh).toContain('320 kcal');

    const navEn = buildAutoHintForCustomCommand(
      { kind: 'navigate', target: 'modal-updater' },
      true,
    );
    expect(navEn).toContain('Updater');
  });

  it('normalizes malformed configs and accurately counts hidden/customized built-ins', () => {
    const normalized = normalizeCommandPaletteConfig({
      customCommands: [
        {
          id: 'cmd-1',
          kind: 'add-steps',
          label: '散步 +2000',
          hint: '',
          deltaSteps: 2000,
          createdAt: 1000,
        },
      ],
      builtinOverrides: {
        'add-water-350': { label: '大水壶 +500ml', waterMl: 500 },
        'ai-screenshot': { hidden: true },
        'empty-entry': { label: '   ', hint: '' },
      },
    });

    expect(normalized.customCommands).toHaveLength(1);
    expect(normalized.builtinOverrides['empty-entry']).toBeUndefined();
    expect(normalized.builtinOverrides['add-water-350']?.waterMl).toBe(500);

    const stats = countModifiedBuiltins(normalized);
    expect(stats.hiddenCount).toBe(1);
    expect(stats.customizedCount).toBe(1);
    expect(stats.totalAffected).toBe(2);
  });

  it('clamps extreme exercise and food bounds and falls back cleanly on unknown categories', () => {
    const clampedExercise = sanitizeCustomCommandDraft({
      kind: 'log-exercise',
      label: '',
      hint: '',
      exerciseName: '高强度燃脂',
      durationMin: 999,
      caloriesBurned: -50,
      exerciseCategory: 'walking',
    });
    expect(clampedExercise.durationMin).toBe(360);
    expect(clampedExercise.caloriesBurned).toBe(1);
    expect(clampedExercise.exerciseCategory).toBe('walking');
    expect(clampedExercise.label).toBe('高强度燃脂');

    const emptyConfig = normalizeCommandPaletteConfig(undefined);
    expect(emptyConfig.customCommands).toEqual([]);
    expect(countModifiedBuiltins(emptyConfig).totalAffected).toBe(0);
  });
});
