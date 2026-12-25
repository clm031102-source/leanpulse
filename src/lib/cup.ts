import { addDaysIso } from '@/lib/date';
import type { WaterLogEntry } from '@/types/health';

/** The glass they use most, going by the last two weeks */
export function usualCup(waterLogs: WaterLogEntry[], todayIso: string): number {
  const from = addDaysIso(todayIso, -14);
  const times = new Map<number, number>();
  for (const w of waterLogs) {
    if (w.date < from || w.date > todayIso || w.amountMl < 100 || w.amountMl > 700) continue;
    times.set(w.amountMl, (times.get(w.amountMl) ?? 0) + 1);
  }
  const [ml, n] = [...times].sort((a, b) => b[1] - a[1])[0] ?? [250, 0];
  return n >= 3 ? ml : 250;
}
