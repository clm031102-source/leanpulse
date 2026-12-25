import type { DayDialModel, DialMeal } from '@/lib/dayClock';

export interface Moment {
  kcal: number;
  protein: number;
  /** The meal most recently eaten by then */
  last: DialMeal | null;
}

/** The day as it stood at one minute of it. From `end` on, everything on record counts */
export function dayAt(model: DayDialModel, minute: number, end: number): Moment {
  let kcal = 0;
  let protein = 0;
  let last: DialMeal | null = null;
  for (const m of model.meals) {
    if (minute < end && m.minutes > minute) continue;
    kcal += m.calories;
    protein += m.protein;
    last = m;
  }
  return { kcal, protein, last };
}

export interface DayEvent {
  kind: 'meal' | 'water' | 'exercise';
  key: string;
  at: number;
  /** Energy of a meal */
  kcal: number;
}

/** What happens after `from`, up to and including `to` */
export function crossed(model: DayDialModel, from: number, to: number, end: number): DayEvent[] {
  const on = (at: number) => Math.min(at, end) > from && Math.min(at, end) <= to;
  return [
    ...model.meals.filter((m) => on(m.minutes)).map((m) => ({ kind: 'meal' as const, key: m.key, at: m.minutes, kcal: m.calories })),
    ...model.water.filter((w) => on(w.minutes)).map((w) => ({ kind: 'water' as const, key: w.id, at: w.minutes, kcal: 0 })),
    ...model.exercise.filter((e) => on(e.startMinutes)).map((e) => ({ kind: 'exercise' as const, key: e.id, at: e.startMinutes, kcal: 0 })),
  ].sort((a, b) => a.at - b.at);
}
