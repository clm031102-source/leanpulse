import { diffDaysIso } from '@/lib/date';
import { foodMinutes } from '@/lib/dayClock';
import type { FoodLogEntry } from '@/types/health';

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
