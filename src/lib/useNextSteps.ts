import { useMemo } from 'react';
import { addDaysIso, diffDaysIso } from '@/lib/date';
import { mealUnderWay, timeSinceLastMeal } from '@/lib/dayClock';
import { holdingKcal, justArrived, lowestHealthyKg, roomToGoOn, tooLight } from '@/lib/goal';
import { formatWeight } from '@/lib/units';
import { getNextSteps, usualMeals } from '@/lib/nextStep';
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
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const sleepLogs = useHealthStore((s) => s.sleepLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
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
  const usual = useMemo(() => usualMeals(foodLogs, data.today), [foodLogs, data.today]);
  const tracksWater = useMemo(() => {
    const from = addDaysIso(data.today, -14);
    const days = (list: { date: string }[]) => new Set(list.filter((x) => x.date >= from && x.date < data.today).map((x) => x.date)).size;
    // The first days are for finding out that water can be logged
    return days(waterLogs) >= 3 || days(foodLogs) < 4;
  }, [waterLogs, foodLogs, data.today]);
  const weekAgo = addDaysIso(data.today, -7);
  const weighInsLastWeek = data.series.filter((p) => p.date >= weekAgo && p.date < data.today).length;
  const lastWeigh = data.series[data.series.length - 1]?.date ?? null;
  const light = profile.weeklyRateKg < 0 && tooLight(profile, data.weightKg);
  const arrived = lastWeigh !== null && (light || (diffDaysIso(lastWeigh, data.today) <= 7 && justArrived(profile, data.weightKg)));

  const list = getNextSteps({
    isToday: data.isToday,
    nowMinutes: data.nowMinutes,
    targetKcal: data.plan.targetCalories,
    eatenKcal: data.macros.calories,
    targetProtein: data.plan.proteinG,
    eatenProtein: data.macros.protein,
    loggedMeals: new Set<MealType>(data.foods.map((f) => f.mealType)),
    usualMeals: usual,
    eating: mealUnderWay(data.dial.meals, data.nowMinutes),
    waterMl: data.waterMl,
    waterTargetMl: profile.waterTargetMl,
    tracksWater: tracksWater || data.waterMl > 0,
    steps,
    stepTarget: profile.stepTarget,
    weighedToday: lastWeigh === data.date,
    daysSinceWeighIn: lastWeigh ? diffDaysIso(lastWeigh, data.today) : null,
    weighInsLastWeek,
    lastFoodDate,
    daysSinceFood: lastFoodDate ? diffDaysIso(lastFoodDate, data.today) : null,
    fast: active ? { hours: (nowMs - active.startAt) / 3_600_000, targetHours: active.targetHours } : null,
    pool,
    checkIn: hold ? null : adaptive.weeklyCheckIn,
    goalKgPerWeek: profile.weeklyRateKg,
    arrived: arrived
      ? {
          fromKcal: data.plan.baseCalories,
          holdKcal: holdingKcal(adaptive.observedTdee, data.plan.activeTdee),
          canGoOn: roomToGoOn(profile, data.weightKg),
          ...(light ? { healthyFrom: formatWeight(lowestHealthyKg(profile.heightCm), unit, 1) } : {}),
        }
      : null,
  });
  return { list, usual, pool, adaptive, gap: timeSinceLastMeal(foodLogs, data.today, nowMs), activeFast: active };
}

export type NextSteps = ReturnType<typeof useNextSteps>;
