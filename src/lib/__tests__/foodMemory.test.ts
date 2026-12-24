import { describe, expect, it } from 'vitest';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { isOwnEstimate, learnFoods } from '@/lib/foodMemory';
import { parseQuickLog } from '@/lib/quickLog';
import { scaleFoodMacros } from '@/lib/nutrition';
import type { FoodLogEntry } from '@/types/health';

const TODAY = '2026-12-24';
const food = (id: string) => BUILTIN_FOODS.find((f) => f.id === id)!;
let n = 0;
const entry = (over: Partial<FoodLogEntry>): FoodLogEntry => ({
  id: `f${(n += 1)}`, date: '2026-12-20', timestamp: n, mealType: 'lunch', name: '佛跳墙', grams: 100, servingLabel: '自己估的',
  calories: 450, protein: 30, carbs: 0, fat: 0, fiber: 0, ...over,
});
const logged = (id: string, name: string, grams: number, over: Partial<FoodLogEntry> = {}) =>
  entry({ foodId: id, name, grams, servingLabel: `${grams}g`, ...scaleFoodMacros(food(id), grams), ...over });

/** Log something, then type `text` and see what comes back */
const after = (logs: FoodLogEntry[], text: string) => {
  const learned = learnFoods(logs, BUILTIN_FOODS, TODAY);
  return parseQuickLog(text, { catalog: [...learned.foods, ...BUILTIN_FOODS], date: TODAY, nowMinutes: 720, words: learned.words, usual: learned.usual })
    .map((i) => (i.kind === 'food' ? { id: i.food.id, kcal: i.macros.calories, protein: i.macros.protein, grams: i.grams, portion: i.portion } : i.kind));
};

describe('learning from the log', () => {
  it('knows a dish the person estimated once', () => {
    expect(after([], '佛跳墙')).toEqual(['unknown']);
    expect(after([entry({})], '佛跳墙')).toMatchObject([{ kcal: 450, protein: 30 }]);
    expect(after([entry({})], '两份佛跳墙')).toMatchObject([{ kcal: 900 }]);
    expect(isOwnEstimate(learnFoods([entry({})], BUILTIN_FOODS, TODAY).foods[0])).toBe(true);
  });

  it('counts an estimate for two as two, so one is half of it', () => {
    const two = entry({ grams: 200, calories: 800, protein: 60 });
    expect(after([two], '佛跳墙')).toMatchObject([{ kcal: 400, protein: 30 }]);
    const bowls = entry({ name: '羊肉烩菜', grams: 700, servingLabel: '2碗 (700g)', calories: 900 });
    expect(after([bowls], '羊肉烩菜')).toMatchObject([{ kcal: 450, grams: 350 }]);
  });

  it('uses the latest estimate when there are several', () => {
    const logs = [entry({ date: '2026-12-22', calories: 600 }), entry({ date: '2026-12-10', calories: 450 })];
    expect(after(logs, '佛跳墙')).toMatchObject([{ kcal: 600 }]);
  });

  it('keeps an AI estimate with its real weight', () => {
    const ai = entry({ name: '牛肉炒刀削面', grams: 420, servingLabel: '1盘', calories: 714, protein: 34, carbs: 90, fat: 22 });
    expect(after([ai], '牛肉炒刀削面 210g')).toMatchObject([{ kcal: 357, grams: 210 }]);
  });

  it('does not let a guess replace a food in the list', () => {
    expect(after([entry({ name: '米饭', calories: 999 })], '米饭一碗')).toMatchObject([{ id: 'white-rice-cooked', kcal: 232 }]);
  });

  it('remembers which food a word stood for', () => {
    expect(after([], '拿铁')).toMatchObject([{ id: 'latte' }]);
    expect(after([logged('skim-latte', '拿铁', 380)], '拿铁')).toMatchObject([{ id: 'skim-latte' }]);
  });

  it('remembers energy the person corrected by hand', () => {
    const fixed = logged('huangmenji', '黄焖鸡米饭', 550, { calories: 620 });
    expect(after([fixed], '黄焖鸡米饭')).toMatchObject([{ id: 'huangmenji', kcal: 620 }]);
    // Rounding in a small portion is not a correction
    expect(after([logged('candy', '糖', 5)], '糖 100g')).toMatchObject([{ kcal: 385 }]);
  });

  it('offers their usual amount when none is given, after seeing it twice', () => {
    const once = [logged('chicken-breast-cooked', '鸡胸肉', 200)];
    expect(after(once, '鸡胸肉')).toMatchObject([{ grams: 150, portion: 'typical' }]);
    const thrice = [200, 200, 90].map((g) => logged('chicken-breast-cooked', '鸡胸肉', g));
    expect(after(thrice, '鸡胸肉')).toMatchObject([{ grams: 200, portion: 'usual' }]);
    expect(after(thrice, '鸡胸肉100g')).toMatchObject([{ grams: 100, portion: 'said' }]);
  });

  it('forgets amounts from long ago', () => {
    const old = [200, 200].map((g) => logged('chicken-breast-cooked', '鸡胸肉', g, { date: '2026-06-01' }));
    expect(after(old, '鸡胸肉')).toMatchObject([{ grams: 150, portion: 'typical' }]);
  });
});
