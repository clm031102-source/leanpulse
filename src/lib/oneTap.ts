import { addDaysIso } from '@/lib/date';
import { guessMealType } from '@/lib/dayClock';
import { usualFoodsAt } from '@/lib/foodMemory';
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

/** What can be put on record with a single tap: yesterday's meal as a whole, then the usual foods of this hour */
export function oneTapFoods({ foodLogs, date, meal, minutes, left = Infinity, limit = 6 }: {
  foodLogs: FoodLogEntry[];
  date: string;
  meal: MealType;
  minutes: number;
  /** Energy left for today: what does not fit comes last, it is not left out */
  left?: number;
  limit?: number;
}): OneTap[] {
  const yesterday = addDaysIso(date, -1);
  const before = foodLogs.filter((f) => f.date === yesterday && f.mealType === meal);
  const started = foodLogs.some((f) => f.date === date && f.mealType === meal);
  const usual = usualFoodsAt(foodLogs, date, minutes, limit).map((u) => sum(`food-${u.key}`, 'food', [u.entry]));
  const all = [...(before.length > 1 && !started ? [sum(`same-${meal}`, 'same', before)] : []), ...usual];
  const fits = (t: OneTap) => t.calories <= Math.max(0, left) + 60;
  return [...all.filter(fits), ...all.filter((t) => !fits(t))];
}
