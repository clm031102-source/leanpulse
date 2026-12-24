import { useMemo } from 'react';
import { diffDaysIso } from '@/lib/date';
import { timeSinceLastMeal } from '@/lib/dayClock';
import { getNextSteps } from '@/lib/nextStep';
import { computeAdaptiveTdee, computeWeeklyCaloriePool } from '@/lib/nutrition';
import { computeDayMarks, withinTarget } from '@/lib/dayMarks';
import type { DayData } from '@/lib/useDayData';
import { likelyWater, readTwoWeeks } from '@/lib/waterWeight';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';

export function useNextSteps(data: DayData) {
  const profile = data.profile;
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const steps = useHealthStore((s) => s.dailySteps[data.date] ?? 0);
  const sleepLogs = useHealthStore((s) => s.sleepLogs);
  const sessions = useHealthStore((s) => s.fastingSessions);

  const pool = useMemo(
    () => computeWeeklyCaloriePool(profile, data.weightKg, foodLogs, exerciseLogs, data.date, data.today),
    [profile, data.weightKg, foodLogs, exerciseLogs, data.date, data.today],
  );
  const adaptive = useMemo(
    () => computeAdaptiveTdee(profile, foodLogs, weightLogs, data.date, data.today),
    [profile, foodLogs, weightLogs, data.date, data.today],
  );
  // While water hides the loss, a target worked out from the scale would be too low
  const hold = useMemo(() => {
    if (!adaptive.weeklyCheckIn?.eligible) return false;
    const days = computeDayMarks({ profile, foodLogs, exerciseLogs, series: adaptive.weightSeries, endDate: data.date, days: 14 })
      .filter((m) => m.kcal > 0 && m.date < data.today);
    const share = days.length ? days.filter(withinTarget).length / days.length : null;
    return likelyWater(readTwoWeeks(adaptive.weightSeries, sleepLogs, data.date), profile.weeklyRateKg, share);
  }, [adaptive, profile, foodLogs, exerciseLogs, sleepLogs, data.date, data.today]);
  const active = sessions.find((s) => s.endAt === null) ?? null;
  const nowMs = data.now.getTime();
  const lastFoodDate = useMemo(
    () => foodLogs.reduce<string | null>((max, f) => (f.date < data.today && (max === null || f.date > max) ? f.date : max), null),
    [foodLogs, data.today],
  );
  const lastWeigh = data.series[data.series.length - 1]?.date ?? null;

  const list = getNextSteps({
    isToday: data.isToday,
    nowMinutes: data.nowMinutes,
    targetKcal: data.plan.targetCalories,
    eatenKcal: data.macros.calories,
    targetProtein: data.plan.proteinG,
    eatenProtein: data.macros.protein,
    loggedMeals: new Set<MealType>(data.foods.map((f) => f.mealType)),
    waterMl: data.waterMl,
    waterTargetMl: profile.waterTargetMl,
    steps,
    stepTarget: profile.stepTarget,
    weighedToday: lastWeigh === data.date,
    daysSinceWeighIn: lastWeigh ? diffDaysIso(lastWeigh, data.today) : null,
    lastFoodDate,
    daysSinceFood: lastFoodDate ? diffDaysIso(lastFoodDate, data.today) : null,
    fast: active ? { hours: (nowMs - active.startAt) / 3_600_000, targetHours: active.targetHours } : null,
    pool,
    checkIn: hold ? null : adaptive.weeklyCheckIn,
  });
  return { list, pool, adaptive, gap: timeSinceLastMeal(foodLogs, data.today, nowMs), activeFast: active };
}

export type NextSteps = ReturnType<typeof useNextSteps>;
