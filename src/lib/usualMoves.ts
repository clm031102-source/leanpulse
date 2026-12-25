import { EXERCISE_PRESETS } from '@/data/exercisePresets';
import { addDaysIso } from '@/lib/date';
import type { ExerciseLogEntry } from '@/types/health';

export type Move = Pick<ExerciseLogEntry, 'name' | 'category' | 'met'> & { minutes: number };

/** What can be put on record with one tap: their own habits of the last two months, then the common ones */
export function usualMoves(logs: ExerciseLogEntry[], todayIso: string, limit = 4): Move[] {
  const from = addDaysIso(todayIso, -60);
  const done = new Set(logs.filter((e) => e.date === todayIso).map((e) => e.name));
  const seen = new Map<string, { times: number; last: ExerciseLogEntry }>();
  for (const e of logs) {
    if (e.date < from || e.date >= todayIso || done.has(e.name)) continue;
    const s = seen.get(e.name);
    if (!s) seen.set(e.name, { times: 1, last: e });
    else {
      s.times += 1;
      if (e.date > s.last.date) s.last = e;
    }
  }
  const own = [...seen.values()]
    .sort((a, b) => b.times - a.times)
    .map(({ last }) => ({ name: last.name, category: last.category, met: last.met, minutes: last.durationMin }));
  const common = EXERCISE_PRESETS.filter((p) => !seen.has(p.name) && !done.has(p.name)).map((p) => ({ name: p.name, category: p.category, met: p.met, minutes: p.defaultMinutes }));
  return [...own, ...common].slice(0, limit);
}
