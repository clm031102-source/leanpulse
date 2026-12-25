import { useMemo } from 'react';
import type { HealthContextSnapshot } from '@/lib/aiCoachChat';
import { trainingLine } from '@/lib/lifts';
import { calculateDailyTargetPlan, computeWeightTrendSeries, recentChange, sumMacros } from '@/lib/nutrition';
import { useHealthStore } from '@/store/useHealthStore';

/** What the assistant is told about the day on show, with every message */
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
    const weeklyTrendDeltaKg = recentChange(series, selectedDate, 7)?.deltaKg ?? null;
    const dayFoods = foodLogs.filter((f) => f.date === selectedDate);
    const macros = sumMacros(dayFoods);
    const exBurn = exerciseLogs
      .filter((e) => e.date === selectedDate)
      .reduce((s, e) => s + e.caloriesBurned, 0);
    const plan = calculateDailyTargetPlan(profile, currentWeightKg, selectedDate, exBurn);
    const waterMl = waterLogs
      .filter((w) => w.date === selectedDate)
      .reduce((s, w) => s + w.amountMl, 0);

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
      waterMl,
      waterTargetMl: profile.waterTargetMl,
      steps: dailySteps[selectedDate] ?? 0,
      weeklyTrendDeltaKg,
      weeklyGoalKg: profile.weeklyRateKg,
      training: trainingLine(exerciseLogs, weightLogs, selectedDate),
    };
  }, [selectedDate, profile, foodLogs, weightLogs, waterLogs, exerciseLogs, dailySteps]);
}
