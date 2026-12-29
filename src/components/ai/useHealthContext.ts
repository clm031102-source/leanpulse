import { useMemo } from 'react';
import type { HealthContextSnapshot } from '@/lib/aiCoachChat';
import { calculateDailyTargetPlan, computeWeightTrendSeries, sumMacros, trendDeltaOverDays } from '@/lib/nutrition';
import { useHealthStore } from '@/store/useHealthStore';

/** The day's numbers, sent along with every question so the answer fits this person today */
export function useHealthContext(): HealthContextSnapshot {
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const dailySteps = useHealthStore((s) => s.dailySteps);

  return useMemo(() => {
    const series = computeWeightTrendSeries(weightLogs);
    const currentWeightKg = series[series.length - 1]?.trendKg ?? profile.startWeightKg;
    const macros = sumMacros(foodLogs.filter((f) => f.date === selectedDate));
    const burned = exerciseLogs.filter((e) => e.date === selectedDate).reduce((s, e) => s + e.caloriesBurned, 0);
    const plan = calculateDailyTargetPlan(profile, currentWeightKg, selectedDate, burned);
    return {
      dateIso: selectedDate,
      userName: profile.name,
      currentWeightKg,
      targetWeightKg: profile.targetWeightKg,
      targetCalories: plan.targetCalories,
      consumedCalories: macros.calories,
      remainingCalories: plan.targetCalories - macros.calories,
      targetProteinG: plan.proteinG,
      consumedProteinG: macros.protein,
      remainingProteinG: Math.max(0, Math.round(plan.proteinG - macros.protein)),
      waterMl: waterLogs.filter((w) => w.date === selectedDate).reduce((s, w) => s + w.amountMl, 0),
      waterTargetMl: profile.waterTargetMl,
      steps: dailySteps[selectedDate] ?? 0,
      weeklyTrendDeltaKg: trendDeltaOverDays(series, selectedDate, 7),
    };
  }, [selectedDate, profile, foodLogs, weightLogs, waterLogs, exerciseLogs, dailySteps]);
}
