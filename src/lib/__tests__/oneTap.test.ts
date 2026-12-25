import { describe, expect, it } from 'vitest';
import type { FoodLogEntry, MealType } from '@/types/health';
import { mealToLog, oneTapFoods } from '../oneTap';

const TODAY = '2026-12-24';
let n = 0;
const ate = (date: string, mealType: MealType, name: string, calories: number, eatenAt: string): FoodLogEntry => ({
  id: `f${n++}`, date, mealType, name, calories, protein: 10, carbs: 20, fat: 5, fiber: 1, grams: 100, servingLabel: '1份', timestamp: 0, eatenAt,
});
const week = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'].flatMap((d) => [
  ate(d, 'breakfast', '鸡蛋', 140, '08:00'),
  ate(d, 'dinner', '鸡胸肉', 220, '18:30'),
  ate(d, 'dinner', '米饭', 230, '18:30'),
]);

describe('foods that take one tap', () => {
  it('offers the whole of yesterday\'s meal first, then what they usually have at this hour', () => {
    const list = oneTapFoods({ foodLogs: week, date: TODAY, meal: 'dinner', minutes: 18 * 60 });
    expect(list[0]).toMatchObject({ kind: 'same', calories: 450, protein: 20 });
    expect(list[0].items.map((i) => i.name)).toEqual(['鸡胸肉', '米饭']);
    expect(list.slice(1).map((t) => t.items[0].name).sort()).toEqual(['米饭', '鸡胸肉']);
    expect(new Set(list.map((t) => t.key)).size).toBe(list.length);
  });

  it('does not offer yesterday again once this meal has something in it', () => {
    const list = oneTapFoods({ foodLogs: [...week, ate(TODAY, 'dinner', '米饭', 230, '18:00')], date: TODAY, meal: 'dinner', minutes: 18 * 60 });
    expect(list.some((t) => t.kind === 'same')).toBe(false);
    expect(list.map((t) => t.items[0].name)).toEqual(['鸡胸肉']);
  });

  it('does not repeat a meal of one thing as that one thing', () => {
    const list = oneTapFoods({ foodLogs: week, date: TODAY, meal: 'breakfast', minutes: 8 * 60 });
    expect(list).toHaveLength(1);
    expect(list[0].kind).toBe('food');
  });

  it('puts what no longer fits in the day last', () => {
    const list = oneTapFoods({ foodLogs: week, date: TODAY, meal: 'dinner', minutes: 18 * 60, left: 250 });
    expect(list.at(-1)!.kind).toBe('same');
    expect(list).toHaveLength(3);
  });
});

describe('the meal a tap goes to', () => {
  const none = new Set<MealType>();
  it('is the one for this hour', () => {
    expect(mealToLog(8 * 60, none)).toBe('breakfast');
    expect(mealToLog(12 * 60, none)).toBe('lunch');
    expect(mealToLog(18 * 60 + 30, none)).toBe('dinner');
  });
  it('is dinner in the late afternoon when it has not been logged', () => {
    expect(mealToLog(16 * 60 + 20, none)).toBe('dinner');
  });
  it('stays with a meal that is under way, and is a snack in between', () => {
    expect(mealToLog(12 * 60 + 40, new Set<MealType>(['lunch']))).toBe('lunch');
    expect(mealToLog(15 * 60, new Set<MealType>(['lunch']))).toBe('snack');
    expect(mealToLog(22 * 60, new Set<MealType>(['dinner']))).toBe('snack');
  });
});

describe('for someone who has not logged anything yet', () => {
  const at = (meal: 'breakfast' | 'lunch' | 'dinner' | 'snack', foodLogs: FoodLogEntry[] = []) =>
    oneTapFoods({ foodLogs, date: '2026-12-24', meal, minutes: 720 });
  it('offers what most people have at this hour', () => {
    expect(at('breakfast').map((t) => t.items[0].foodId)).toEqual(['boiled-egg', 'unsweetened-soy-milk', 'baozi-meat', 'latte']);
    expect(at('lunch').map((t) => t.items[0].foodId)).toEqual(['white-rice-cooked', 'tomato-egg-stirfry', 'chicken-breast-cooked', 'lanzhou-beef-noodle']);
    for (const meal of ['breakfast', 'lunch', 'dinner', 'snack'] as const) {
      expect(at(meal)).toHaveLength(4);
      for (const t of at(meal)) expect(t.calories).toBeGreaterThan(20);
    }
  });
  it('offers other things to someone who reads English', () => {
    const list = oneTapFoods({ foodLogs: [], date: '2026-12-24', meal: 'lunch', minutes: 720, locale: 'en' });
    expect(list.map((t) => t.items[0].foodId)).toEqual(['sandwich', 'caesar-salad', 'chicken-breast-cooked', 'white-rice-cooked']);
  });
  it('leaves out what was just logged, and makes room for their own habits', () => {
    const egg = at('breakfast')[0].items[0];
    expect(at('breakfast', [{ ...egg, id: '1', date: '2026-12-24', mealType: 'breakfast' }]).map((t) => t.items[0].foodId)).not.toContain('boiled-egg');
    const usual = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'].flatMap((date) =>
      ['a', 'b', 'c', 'd'].map((n) => ({ ...egg, id: date + n, foodId: undefined, name: n, date, mealType: 'lunch' as const, time: '12:00' })));
    expect(at('lunch', usual).some((t) => t.key.startsWith('start-'))).toBe(false);
  });
});
