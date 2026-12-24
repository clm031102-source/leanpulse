import { useMemo } from 'react';
import { minutesOfDay } from '@/lib/clock';
import { addDaysIso, diffDaysIso, toLocalIsoDate } from '@/lib/date';
import { buildDayDial, groupMeals } from '@/lib/dayClock';
import {
  calculateDailyTargetPlan,
  computeWeightTrendSeries,
  sumMacros,
  type DailyWeightPoint,
} from '@/lib/nutrition';
import { useNow } from '@/lib/useNow';
import { useHealthStore } from '@/store/useHealthStore';
import type { FoodLogEntry } from '@/types/health';

/** Trend weight as it stood on a date, so old targets do not shift with today's weight */
export function weightAsOf(series: DailyWeightPoint[], date: string, fallback: number): number {
  for (let i = series.length - 1; i >= 0; i--) {
    if (series[i].date <= date) return series[i].trendKg;
  }
  return series[0]?.trendKg ?? fallback;
}

export function useWeightSeries(): DailyWeightPoint[] {
  const weightLogs = useHealthStore((s) => s.weightLogs);
  return useMemo(() => computeWeightTrendSeries(weightLogs), [weightLogs]);
}

/** Everything the Today and Diary pages need about the selected day */
export function useDayData() {
  const now = useNow();
  const date = useHealthStore((s) => s.selectedDate);
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const series = useWeightSeries();

  const today = toLocalIsoDate(now);
  const isToday = date === today;
  const nowMinutes = minutesOfDay(now);
  const weightKg = weightAsOf(series, date, profile.startWeightKg);

  const foods = useMemo(() => foodLogs.filter((f) => f.date === date), [foodLogs, date]);
  const macros = useMemo(() => sumMacros(foods), [foods]);
  const exercises = useMemo(() => exerciseLogs.filter((e) => e.date === date), [exerciseLogs, date]);
  const burned = useMemo(() => exercises.reduce((s, e) => s + e.caloriesBurned, 0), [exercises]);
  const waterMl = useMemo(
    () => waterLogs.filter((w) => w.date === date).reduce((s, w) => s + w.amountMl, 0),
    [waterLogs, date],
  );
  const plan = useMemo(
    () => calculateDailyTargetPlan(profile, weightKg, date, burned),
    [profile, weightKg, date, burned],
  );
  const dial = useMemo(
    () =>
      buildDayDial({
        date,
        foodLogs: foods,
        waterLogs,
        exerciseLogs: exercises,
        weightLogs,
        nowMinutes: isToday ? nowMinutes : 1440,
      }),
    [date, foods, waterLogs, exercises, weightLogs, isToday, nowMinutes],
  );

  return {
    now, date, today, isToday, nowMinutes, profile, series, weightKg, foods, macros, exercises, burned, waterMl, plan, dial,
  };
}

export type DayData = ReturnType<typeof useDayData>;

export interface DayMark {
  date: string;
  meals: { minutes: number; calories: number }[];
  kcal: number;
  proteinG: number;
  target: number;
  proteinTarget: number;
}

/** Compact per-day summaries for the week strip and the consistency wall */
export function useDayMarks(endDate: string, days: number): DayMark[] {
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const series = useWeightSeries();
  return useMemo(() => {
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
      if (e.date >= start && e.date <= endDate) {
        burnByDate.set(e.date, (burnByDate.get(e.date) ?? 0) + e.caloriesBurned);
      }
    }
    return Array.from({ length: diffDaysIso(start, endDate) + 1 }, (_, i) => {
      const date = addDaysIso(start, i);
      const foods = byDate.get(date) ?? [];
      const plan = calculateDailyTargetPlan(
        profile,
        weightAsOf(series, date, profile.startWeightKg),
        date,
        burnByDate.get(date) ?? 0,
      );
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
  }, [profile, foodLogs, exerciseLogs, series, endDate, days]);
}
