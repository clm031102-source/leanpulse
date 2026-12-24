import { addDaysIso, diffDaysIso } from '@/lib/date';
import { groupMeals } from '@/lib/dayClock';
import { calculateDailyTargetPlan, sumMacros, type DailyWeightPoint } from '@/lib/nutrition';
import type { ExerciseLogEntry, FoodLogEntry, UserProfile } from '@/types/health';

export interface DayMark {
  date: string;
  meals: { minutes: number; calories: number }[];
  kcal: number;
  proteinG: number;
  target: number;
  proteinTarget: number;
}

/** A day counts as within its target with this much room, the same in every chart, count and poster */
export const TARGET_ROOM = 1.08;
export const withinTarget = (day: Pick<DayMark, 'kcal' | 'target'>) => day.kcal <= day.target * TARGET_ROOM;

/** Trend weight as it stood on a date, so old targets do not shift with today's weight */
export function weightAsOf(series: DailyWeightPoint[], date: string, fallback: number): number {
  for (let i = series.length - 1; i >= 0; i--) {
    if (series[i].date <= date) return series[i].trendKg;
  }
  return series[0]?.trendKg ?? fallback;
}

/** What was eaten on each day against the target of that day */
export function computeDayMarks({ profile, foodLogs, exerciseLogs, series, endDate, days }: {
  profile: UserProfile;
  foodLogs: FoodLogEntry[];
  exerciseLogs: ExerciseLogEntry[];
  series: DailyWeightPoint[];
  endDate: string;
  days: number;
}): DayMark[] {
  const start = addDaysIso(endDate, -(days - 1));
  const byDate = new Map<string, FoodLogEntry[]>();
  for (const f of foodLogs) {
    if (f.date < start || f.date > endDate) continue;
    const list = byDate.get(f.date);
    if (list) list.push(f);
    else byDate.set(f.date, [f]);
  }
  const burnByDate = new Map<string, number>();
  for (const e of exerciseLogs) {
    if (e.date >= start && e.date <= endDate) burnByDate.set(e.date, (burnByDate.get(e.date) ?? 0) + e.caloriesBurned);
  }
  return Array.from({ length: diffDaysIso(start, endDate) + 1 }, (_, i) => {
    const date = addDaysIso(start, i);
    const foods = byDate.get(date) ?? [];
    const plan = calculateDailyTargetPlan(profile, weightAsOf(series, date, profile.startWeightKg), date, burnByDate.get(date) ?? 0);
    const m = sumMacros(foods);
    return {
      date,
      meals: groupMeals(foods).map((g) => ({ minutes: g.minutes, calories: g.calories })),
      kcal: m.calories,
      proteinG: m.protein,
      target: plan.targetCalories,
      proteinTarget: plan.proteinG,
    };
  });
}
