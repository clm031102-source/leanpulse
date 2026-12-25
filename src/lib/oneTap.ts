import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { addDaysIso } from '@/lib/date';
import { guessMealType } from '@/lib/dayClock';
import { usualFoodsAt } from '@/lib/foodMemory';
import { scaleFoodMacros } from '@/lib/nutrition';
import type { FoodLogEntry, MealType } from '@/types/health';

export interface OneTap {
  key: string;
  /** The whole of yesterday's meal, or one food */
  kind: 'same' | 'food';
  items: FoodLogEntry[];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

const sum = (key: string, kind: OneTap['kind'], items: FoodLogEntry[]): OneTap => ({
  key,
  kind,
  items,
  calories: items.reduce((s, i) => s + i.calories, 0),
  protein: items.reduce((s, i) => s + i.protein, 0),
  carbs: items.reduce((s, i) => s + i.carbs, 0),
  fat: items.reduce((s, i) => s + i.fat, 0),
});

/** The meal something eaten now most likely belongs to */
export function mealToLog(minutes: number, logged: Set<MealType>): MealType {
  const guess = guessMealType(minutes);
  return guess === 'snack' && minutes >= 16 * 60 && minutes < 21 * 60 && !logged.has('dinner') ? 'dinner' : guess;
}

/** What many people have at each meal, for as long as nobody knows what this one has */
const STARTERS: Record<'zh' | 'en', Record<MealType, string[]>> = {
  zh: {
    breakfast: ['boiled-egg', 'unsweetened-soy-milk', 'baozi-meat', 'latte'],
    lunch: ['white-rice-cooked', 'tomato-egg-stirfry', 'chicken-breast-cooked', 'lanzhou-beef-noodle'],
    dinner: ['white-rice-cooked', 'leafy-greens-stirfry', 'chicken-breast-cooked', 'steamed-sea-bass'],
    snack: ['apple-fresh', 'banana', 'greek-yogurt-unsweetened', 'latte'],
  },
  en: {
    breakfast: ['boiled-egg', 'latte', 'white-toast', 'greek-yogurt-unsweetened'],
    lunch: ['sandwich', 'caesar-salad', 'chicken-breast-cooked', 'white-rice-cooked'],
    dinner: ['chicken-breast-cooked', 'white-rice-cooked', 'broccoli-steamed', 'spaghetti'],
    snack: ['apple-fresh', 'banana', 'greek-yogurt-unsweetened', 'latte'],
  },
};
const KNOWN_AFTER_DAYS = 4;
const AT_LEAST = 4;

function starters(meal: MealType, date: string, locale: 'zh' | 'en', without: Set<string | undefined>): OneTap[] {
  return STARTERS[locale][meal].filter((id) => !without.has(id)).map((id) => {
    const food = BUILTIN_FOODS.find((f) => f.id === id)!;
    const grams = food.defaultServingGrams;
    return sum(`start-${id}`, 'food', [{
      id: `start-${id}`, date, mealType: meal, foodId: id, name: food.name, grams, servingLabel: food.defaultServingName, ...scaleFoodMacros(food, grams), timestamp: 0,
    }]);
  });
}

/** What can be put on record with a single tap: yesterday's meal as a whole, then the usual foods of this hour */
export function oneTapFoods({ foodLogs, date, meal, minutes, left = Infinity, limit = 6, locale = 'zh' }: {
  foodLogs: FoodLogEntry[];
  date: string;
  meal: MealType;
  minutes: number;
  /** Energy left for today: what does not fit comes last, it is not left out */
  left?: number;
  limit?: number;
  locale?: 'zh' | 'en';
}): OneTap[] {
  const yesterday = addDaysIso(date, -1);
  const before = foodLogs.filter((f) => f.date === yesterday && f.mealType === meal);
  const started = foodLogs.some((f) => f.date === date && f.mealType === meal);
  const usual = usualFoodsAt(foodLogs, date, minutes, limit).map((u) => sum(`food-${u.key}`, 'food', [u.entry]));
  const days = new Set(foodLogs.map((f) => f.date)).size;
  const known = new Set([...usual.flatMap((t) => t.items), ...foodLogs.filter((f) => f.date === date)].map((f) => f.foodId));
  const common = days < KNOWN_AFTER_DAYS ? starters(meal, date, locale, known).slice(0, Math.max(0, AT_LEAST - usual.length)) : [];
  const all = [...(before.length > 1 && !started ? [sum(`same-${meal}`, 'same', before)] : []), ...usual, ...common];
  const fits = (t: OneTap) => t.calories <= Math.max(0, left) + 60;
  return [...all.filter(fits), ...all.filter((t) => !fits(t))];
}
