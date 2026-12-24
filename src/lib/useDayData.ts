import { useMemo } from 'react';
import { minutesOfDay } from '@/lib/clock';
import { toLocalIsoDate } from '@/lib/date';
import { buildDayDial } from '@/lib/dayClock';
import { computeDayMarks, weightAsOf, type DayMark } from '@/lib/dayMarks';
import {
  calculateDailyTargetPlan,
  computeWeightTrendSeries,
  sumMacros,
  type DailyWeightPoint,
} from '@/lib/nutrition';
import { useNow } from '@/lib/useNow';
import { useHealthStore } from '@/store/useHealthStore';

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
  const when: 'past' | 'today' | 'ahead' = isToday ? 'today' : date > today ? 'ahead' : 'past';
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
        nowMinutes: when === 'today' ? nowMinutes : when === 'past' ? 1440 : 0,
      }),
    [date, foods, waterLogs, exercises, weightLogs, when, nowMinutes],
  );

  return {
    now, date, today, isToday, when, nowMinutes, profile, series, weightKg, foods, macros, exercises, burned, waterMl, plan, dial,
  };
}

export type DayData = ReturnType<typeof useDayData>;

/** Compact per-day summaries for the week strip and the consistency wall */
export function useDayMarks(endDate: string, days: number): DayMark[] {
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const series = useWeightSeries();
  return useMemo(
    () => computeDayMarks({ profile, foodLogs, exerciseLogs, series, endDate, days }),
    [profile, foodLogs, exerciseLogs, series, endDate, days],
  );
}
