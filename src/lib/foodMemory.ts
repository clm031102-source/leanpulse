import { diffDaysIso } from '@/lib/date';
import { foodMinutes } from '@/lib/dayClock';
import { parseChineseNumber } from '@/lib/amounts';
import { isKnownName, wordKey } from '@/lib/foodMatch';
import type { FoodItem, FoodLogEntry } from '@/types/health';

export interface UsualFood {
  key: string;
  entry: FoodLogEntry;
  times: number;
}

/**
 * What this person tends to eat around this time of day, learned from their own log.
 * Recent and frequent entries at a similar hour score highest; the amount offered is the
 * one they last used.
 */
export function usualFoodsAt(
  foodLogs: FoodLogEntry[],
  todayIso: string,
  minutes: number,
  limit = 6,
): UsualFood[] {
  const eatenToday = new Set(foodLogs.filter((f) => f.date === todayIso).map((f) => f.foodId ?? f.name));
  const byKey = new Map<string, { score: number; times: number; entry: FoodLogEntry }>();
  for (const f of foodLogs) {
    const age = diffDaysIso(f.date, todayIso);
    if (age <= 0 || age > 60) continue;
    const key = f.foodId ?? f.name;
    if (eatenToday.has(key)) continue;
    const gap = Math.abs(foodMinutes(f).minutes - minutes);
    const near = Math.exp(-((Math.min(gap, 1440 - gap) / 90) ** 2));
    if (near < 0.05) continue;
    const weight = near * Math.exp(-age / 21);
    const cur = byKey.get(key);
    if (!cur) byKey.set(key, { score: weight, times: 1, entry: f });
    else {
      cur.score += weight;
      cur.times += 1;
      if (f.date > cur.entry.date) cur.entry = f;
    }
  }
  return [...byKey.entries()]
    .filter(([, v]) => v.times >= 2)
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, limit)
    .map(([key, v]) => ({ key, entry: v.entry, times: v.times }));
}

// ---------------------------------------------------------------- learning

export interface LearnedFoods {
  /** Things they estimated themselves that the food list does not have */
  foods: FoodItem[];
  /** What each name stood for when they last logged it */
  words: Map<string, FoodItem>;
  /** Grams they usually have, by food id */
  usual: Map<string, number>;
}

const OWN = 'own:';
/** Made from a past entry, so it has no id worth storing */
export const isOwnEstimate = (food: { id: string }) => food.id.startsWith(OWN);

/** An estimate made without a weight is stored as 100 g a serving */
const GUESSED = /自己估的|own estimate/;
export const ownServing = 100;

/** The food behind an entry, at the numbers it was logged with */
function fromEntry(e: FoodLogEntry, base?: FoodItem): FoodItem {
  const per100 = (n: number | undefined) => ((n ?? 0) / e.grams) * 100;
  const count = parseChineseNumber(/^(\d+(?:\.\d+)?|半)(?=[^\dg克m.])/.exec(e.servingLabel ?? '')?.[1] ?? '') ?? 1;
  const serving = GUESSED.test(e.servingLabel ?? '') ? ownServing : Math.round(e.grams / count);
  return {
    ...(base ?? {
      id: OWN + wordKey(e.name), name: e.name, category: 'custom' as const, tags: [], defaultServingGrams: serving,
      defaultServingName: GUESSED.test(e.servingLabel ?? '') ? '1份' : `1份 (${serving}g)`,
    }),
    caloriesPer100g: per100(e.calories),
    proteinPer100g: per100(e.protein),
    carbsPer100g: per100(e.carbs),
    fatPer100g: per100(e.fat),
    fiberPer100g: per100(e.fiber),
  } as FoodItem;
}

/**
 * Everything the log says about how this person eats. Worked out from the entries each time
 * rather than stored, so it follows them to every device and disappears with what they delete.
 */
export function learnFoods(foodLogs: FoodLogEntry[], catalog: FoodItem[], todayIso: string): LearnedFoods {
  const byId = new Map(catalog.map((f) => [f.id, f]));
  const own = new Map<string, FoodItem>();
  const words = new Map<string, FoodItem>();
  const recent = new Map<string, number[]>();
  const newestFirst = [...foodLogs].sort((a, b) => (a.date === b.date ? b.timestamp - a.timestamp : a.date < b.date ? 1 : -1));

  for (const e of newestFirst) {
    if (!(e.grams > 0) || !(e.calories >= 0)) continue;
    const key = wordKey(e.name);
    if (!key) continue;
    const food = e.foodId ? byId.get(e.foodId) : undefined;
    if (!food) {
      if (!own.has(key) && !isKnownName(e.name, catalog)) own.set(key, fromEntry(e));
      continue;
    }
    if (!words.has(key)) {
      // Different by more than rounding: they put in their own number, so use it from now on
      const listed = (food.caloriesPer100g * e.grams) / 100;
      const corrected = Math.abs(e.calories - listed) > Math.max(6, listed * 0.05);
      words.set(key, corrected ? fromEntry(e, food) : food);
    }
    if (diffDaysIso(e.date, todayIso) <= 60) {
      const grams = recent.get(food.id) ?? [];
      if (grams.length < 5) recent.set(food.id, [...grams, e.grams]);
    }
  }

  const usual = new Map<string, number>();
  for (const [id, grams] of recent) {
    if (grams.length >= 2) usual.set(id, [...grams].sort((a, b) => a - b)[Math.floor(grams.length / 2)]);
  }
  return { foods: [...own.values()], words, usual };
}
