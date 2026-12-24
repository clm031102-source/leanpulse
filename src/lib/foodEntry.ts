import type { FoodLogEntry } from '@/types/health';

const r1 = (n: number) => Number(n.toFixed(1));

/** Change how much of a logged food was eaten; calories and macros follow */
export function scaleEntryToGrams(entry: FoodLogEntry, grams: number): FoodLogEntry {
  const next = Math.max(1, Math.min(5000, Math.round(grams)));
  if (!Number.isFinite(next) || entry.grams <= 0 || next === entry.grams) return entry;
  const k = next / entry.grams;
  return {
    ...entry,
    grams: next,
    servingLabel: `${next}g`,
    calories: Math.round(entry.calories * k),
    protein: r1(entry.protein * k),
    carbs: r1(entry.carbs * k),
    fat: r1(entry.fat * k),
    fiber: r1(entry.fiber * k),
  };
}
