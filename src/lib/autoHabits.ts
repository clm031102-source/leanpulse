import { DEFAULT_HABITS } from '@/data/demoSeed';
import { calculateDailyTargetPlan, computeWeightTrendSeries } from '@/lib/nutrition';
import type { HealthDataState } from '@/types/health';

/**
 * Habits whose answer is already in the log. They are worked out when read and never written
 * down, so a corrected entry corrects the tick, and what was ticked by hand stays as it is.
 */
const NAMES = new Map(DEFAULT_HABITS.map((h) => [h.id, h.name]));
const SEEN = new Set(['h-protein', 'h-water', 'h-steps', 'h-sleep', 'h-log-meals']);

/** A renamed habit may mean something else now, so only the original wording counts */
export const isAutoHabit = (h: { id: string; name: string }) => SEEN.has(h.id) && NAMES.get(h.id) === h.name;

export const ENOUGH_SLEEP = 7.5;
export const ENOUGH_PROTEIN = 0.9;

type Data = Pick<HealthDataState, 'profile' | 'habits' | 'foodLogs' | 'waterLogs' | 'dailySteps' | 'sleepLogs' | 'weightLogs'>;

export function autoCheckIns(data: Data): Record<string, string[]> {
  const { profile } = data;
  const active = new Set(data.habits.filter((h) => !h.archived && isAutoHabit(h)).map((h) => h.id));
  const out: Record<string, string[]> = {};
  if (!active.size) return out;
  const tick = (date: string, id: string) => {
    if (active.has(id)) (out[date] ??= []).push(id);
  };

  const food = new Map<string, { protein: number; meals: Set<string> }>();
  for (const f of data.foodLogs) {
    let day = food.get(f.date);
    if (!day) food.set(f.date, (day = { protein: 0, meals: new Set() }));
    day.protein += f.protein;
    day.meals.add(f.mealType);
  }
  const water = new Map<string, number>();
  for (const w of data.waterLogs) water.set(w.date, (water.get(w.date) ?? 0) + w.amountMl);
  const weighed = new Set(data.weightLogs.map((w) => w.date));

  // The protein target follows the weight of the day
  const series = computeWeightTrendSeries(data.weightLogs);
  let at = -1;
  for (const date of [...food.keys()].sort()) {
    while (at + 1 < series.length && series[at + 1].date <= date) at += 1;
    const kg = series[Math.max(0, at)]?.trendKg ?? profile.startWeightKg;
    const day = food.get(date)!;
    if (day.protein >= calculateDailyTargetPlan(profile, kg, date).proteinG * ENOUGH_PROTEIN) tick(date, 'h-protein');
    if (weighed.has(date) && ['breakfast', 'lunch', 'dinner'].every((m) => day.meals.has(m))) tick(date, 'h-log-meals');
  }
  for (const [date, ml] of water) if (ml >= profile.waterTargetMl) tick(date, 'h-water');
  for (const [date, steps] of Object.entries(data.dailySteps)) if (steps >= profile.stepTarget) tick(date, 'h-steps');
  for (const s of data.sleepLogs) if (s.hours >= ENOUGH_SLEEP) tick(s.date, 'h-sleep');
  return out;
}

export function withAuto(byHand: Record<string, string[]>, auto: Record<string, string[]>): Record<string, string[]> {
  const out = { ...byHand };
  for (const [date, ids] of Object.entries(auto)) out[date] = [...new Set([...(byHand[date] ?? []), ...ids])];
  return out;
}
