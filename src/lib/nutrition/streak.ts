import type { FoodLogEntry } from '@/types/health';
import { addDaysIso } from '@/lib/date';

export interface LogStreak {
  /** Days in a row with food logged, ending today (or yesterday while today is still empty) */
  current: number;
  best: number;
}

/**
 * A day counts when any food was logged on it. Rest passes handed out by earlier versions
 * still bridge the days they were used on, so nobody's streak shortens with the update.
 */
export function computeLogStreak(
  foodLogs: Pick<FoodLogEntry, 'date'>[],
  restDates: string[],
  todayIso: string,
): LogStreak {
  const days = new Set(foodLogs.map((f) => f.date));
  for (const d of restDates) days.add(d);

  let current = 0;
  let cursor = days.has(todayIso) ? todayIso : addDaysIso(todayIso, -1);
  while (days.has(cursor) && current < 3660) {
    current++;
    cursor = addDaysIso(cursor, -1);
  }

  let best = current;
  let run = 0;
  let prev = '';
  for (const d of [...days].filter((x) => x <= todayIso).sort()) {
    run = prev && addDaysIso(prev, 1) === d ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }
  return { current, best };
}
