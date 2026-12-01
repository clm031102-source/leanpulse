import { describe, expect, it } from 'vitest';
import { BUILTIN_FOODS, DEFAULT_MEAL_TEMPLATES } from '@/data/foodCatalog';
import { buildWeeklyGroceryPlan, formatGroceryListText } from '@/lib/groceryPlanner';

describe('groceryPlanner (weekly meal-prep shopping list)', () => {
  it('aggregates template ingredients across prep days and groups by supermarket aisle', () => {
    const selectedIds = DEFAULT_MEAL_TEMPLATES.slice(0, 3).map((t) => t.id);
    const groups = buildWeeklyGroceryPlan(DEFAULT_MEAL_TEMPLATES, selectedIds, 5, BUILTIN_FOODS);

    expect(groups.length).toBeGreaterThanOrEqual(3);
    const allItems = groups.flatMap((g) => g.items);

    const chicken = allItems.find((i) => i.id === 'chicken-breast-cooked');
    expect(chicken?.totalGrams).toBe(160 * 5);
    expect(chicken?.displayAmount).toBe('800 g');

    const egg = allItems.find((i) => i.id === 'boiled-egg');
    expect(egg?.totalGrams).toBe(110 * 5);
    expect(egg?.displayAmount).toContain('约 10 个');
  });

  it('formats a clean checkbox shopping list string reflecting checked items', () => {
    const groups = buildWeeklyGroceryPlan(
      DEFAULT_MEAL_TEMPLATES,
      [DEFAULT_MEAL_TEMPLATES[0].id],
      3,
      BUILTIN_FOODS,
    );
    const firstId = groups[0].items[0].id;
    const text = formatGroceryListText(groups, 3, [firstId]);
    expect(text).toContain('3 天减脂备餐采买清单');
    expect(text).toContain('[x]');
    expect(text).toContain('[ ]');
  });
});
