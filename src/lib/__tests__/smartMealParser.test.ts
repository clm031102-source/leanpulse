import { describe, expect, it } from 'vitest';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import {
  buildRemainingBudgetSuggestions,
  parseNaturalMealText,
} from '@/lib/smartMealParser';

describe('smartMealParser (Chinese NLP quick-log & remaining budget recommender)', () => {
  it('parses natural Chinese meal sentences with units and grams accurately', () => {
    const parsed = parseNaturalMealText('2个水煮蛋 2片全麦吐司 1杯脱脂拿铁', BUILTIN_FOODS);
    expect(parsed).toHaveLength(3);
    expect(parsed[0].food.id).toBe('boiled-egg');
    expect(parsed[0].grams).toBe(110);
    expect(parsed[1].food.id).toBe('whole-wheat-bread');
    expect(parsed[1].grams).toBe(70);
    expect(parsed[2].food.id).toBe('skim-latte');
  });

  it('respects explicit gram overrides and fractional Chinese numbers', () => {
    const parsed = parseNaturalMealText('180g鸡胸肉 + 半碗糙米饭', BUILTIN_FOODS);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].grams).toBe(180);
    expect(parsed[1].grams).toBe(75);
  });

  it('recommends 3 sensible fat-loss meal combos matching remaining calories and protein', () => {
    const lightSugs = buildRemainingBudgetSuggestions(220, 25, BUILTIN_FOODS);
    expect(lightSugs).toHaveLength(3);
    expect(lightSugs[0].totalCalories).toBeLessThanOrEqual(280);

    const heartySugs = buildRemainingBudgetSuggestions(650, 45, BUILTIN_FOODS);
    expect(heartySugs).toHaveLength(3);
    expect(heartySugs[0].totalProtein).toBeGreaterThanOrEqual(30);
  });
});
