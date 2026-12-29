import type { FoodLogEntry, UserProfile, WeightLogEntry } from '@/types/health';
import { addDaysIso, diffDaysIso, toLocalIsoDate } from '@/lib/date';
import { ACTIVITY_MULTIPLIERS, calculateBmr, calculateDailyTargetPlan, calorieFloor, KCAL_PER_KG } from './energy';
import { computeWeightTrendSeries, type DailyWeightPoint } from './weight';

export interface AdaptiveTdeeReport {
  status: 'calibrating' | 'ready';
  loggedFoodDays: number;
  requiredFoodDays: number;
  weighInDays: number;
  requiredWeighInDays: number;
  spanDays: number;
  requiredSpanDays: number;
  latestScaleKg: number | null;
  latestTrendKg: number | null;
  weeklyRateKg: number | null;
  observedTdee: number | null;
  formulaTdee: number;
  avgIntake21d: number | null;
  projectedGoalDate: string | null;
  weeksToGoal: number | null;
  weightSeries: DailyWeightPoint[];
  weeklyCheckIn: {
    eligible: boolean;
    observedTdee: number;
    proposedCalibratedTdee: number;
    proposedCalories: number;
    currentCalories: number;
    deltaCalories: number;
    reasonZh: string;
  } | null;
}

/**
 * Closed-loop Adaptive TDEE Engine (21-day sliding window)
 * observedTdee = avgDailyIntake - (trendDeltaKg / spanDays) * 7700
 */
export function computeAdaptiveTdee(
  profile: UserProfile,
  foodLogs: FoodLogEntry[],
  weightLogs: WeightLogEntry[],
  referenceDateIso: string,
  todayIso: string = toLocalIsoDate(),
): AdaptiveTdeeReport {
  const REQUIRED_FOOD_DAYS = 10;
  const REQUIRED_WEIGH_INS = 4;
  const REQUIRED_SPAN_DAYS = 10;
  const WINDOW_DAYS = 21;

  const weightSeries = computeWeightTrendSeries(weightLogs);
  const latestPoint = weightSeries.length > 0 ? weightSeries[weightSeries.length - 1] : null;
  const refWeight = latestPoint?.trendKg ?? profile.startWeightKg;
  const formulaTdee = Math.round(
    calculateBmr(profile, refWeight).bmr * ACTIVITY_MULTIPLIERS[profile.activityLevel].factor,
  );

  // Aggregate daily calories
  const calByDate = new Map<string, number>();
  for (const log of foodLogs) {
    calByDate.set(log.date, (calByDate.get(log.date) ?? 0) + log.calories);
  }

  const partialFloor = Math.max(500, formulaTdee * 0.4);

  function evaluateWindow(endDate: string) {
    const startDate = addDaysIso(endDate, -(WINDOW_DAYS - 1));
    const windowWeights = weightSeries.filter((p) => p.date >= startDate && p.date <= endDate);
    let loggedFoodDays = 0;
    let totalCalories = 0;

    for (let i = 0; i < WINDOW_DAYS; i++) {
      const d = addDaysIso(startDate, i);
      // Today is still being eaten: counting it as a full day drags the average down
      if (d >= todayIso) continue;
      const kcal = calByDate.get(d) ?? 0;
      if (kcal >= partialFloor) {
        loggedFoodDays++;
        totalCalories += kcal;
      }
    }

    const spanDays =
      windowWeights.length >= 2
        ? diffDaysIso(windowWeights[0].date, windowWeights[windowWeights.length - 1].date)
        : 0;

    const ready =
      loggedFoodDays >= REQUIRED_FOOD_DAYS &&
      windowWeights.length >= REQUIRED_WEIGH_INS &&
      spanDays >= REQUIRED_SPAN_DAYS;

    if (!ready) {
      return {
        ready: false,
        loggedFoodDays,
        weighInDays: windowWeights.length,
        spanDays,
        avgIntake: loggedFoodDays > 0 ? Math.round(totalCalories / loggedFoodDays) : null,
        observedTdee: null,
        weeklyRateKg: null,
      };
    }

    const firstW = windowWeights[0].trendKg;
    const lastW = windowWeights[windowWeights.length - 1].trendKg;
    const trendDelta = lastW - firstW;
    const weeklyRateKg = Number(((trendDelta / spanDays) * 7).toFixed(2));
    const avgIntake = totalCalories / loggedFoodDays;
    const rawObserved = avgIntake - (trendDelta / spanDays) * KCAL_PER_KG;
    const observedTdee = Math.round(Math.min(5500, Math.max(1100, rawObserved)));

    return {
      ready: true,
      loggedFoodDays,
      weighInDays: windowWeights.length,
      spanDays,
      avgIntake: Math.round(avgIntake),
      observedTdee,
      weeklyRateKg,
    };
  }

  const currentWindow = evaluateWindow(referenceDateIso);

  // Goal projection based on observed weekly rate (fallback to planned rate if losing slowly/calibrating)
  let projectedGoalDate: string | null = null;
  let weeksToGoal: number | null = null;
  if (latestPoint) {
    const remainingKg = profile.targetWeightKg - latestPoint.trendKg;
    const effectiveRate =
      currentWindow.weeklyRateKg !== null &&
      ((remainingKg < 0 && currentWindow.weeklyRateKg < -0.05) ||
        (remainingKg > 0 && currentWindow.weeklyRateKg > 0.05))
        ? currentWindow.weeklyRateKg
        : profile.weeklyRateKg;

    if (Math.abs(remainingKg) <= 0.2) {
      weeksToGoal = 0;
      projectedGoalDate = referenceDateIso;
    } else if ((remainingKg < 0 && effectiveRate < 0) || (remainingKg > 0 && effectiveRate > 0)) {
      const weeks = Math.min(104, Math.abs(remainingKg / effectiveRate));
      weeksToGoal = Number(weeks.toFixed(1));
      projectedGoalDate = addDaysIso(referenceDateIso, Math.round(weeks * 7));
    }
  }

  let weeklyCheckIn: AdaptiveTdeeReport['weeklyCheckIn'] = null;
  if (currentWindow.ready && currentWindow.observedTdee !== null && currentWindow.weeklyRateKg !== null) {
    const currentPlan = calculateDailyTargetPlan(profile, refWeight, referenceDateIso, 0);
    const desiredDelta = Math.round((profile.weeklyRateKg * KCAL_PER_KG) / 7);
    const idealCalories = currentWindow.observedTdee + desiredDelta;
    const rawShift = idealCalories - currentPlan.baseCalories;
    // Cap weekly shift at +-200 kcal for sustainable adherence
    const cappedShift = Math.max(-200, Math.min(200, Math.round(rawShift / 10) * 10));
    const minFloor = calorieFloor(profile.gender);
    const proposedCalories = Math.max(minFloor, currentPlan.baseCalories + cappedShift);
    const actualDelta = proposedCalories - currentPlan.baseCalories;
    // Step calibratedTdee cleanly so applying check-in yields exact proposedCalories (no sudden >200kcal cliff)
    const proposedCalibratedTdee = Math.round(
      Math.min(5500, Math.max(1100, proposedCalories - desiredDelta)),
    );

    let reasonZh = '当前代谢与减脂速率非常匹配，建议维持现行预算。';
    if (actualDelta <= -30) {
      reasonZh = `近21天实测代谢约 ${currentWindow.observedTdee} kcal，建议本周先温和调整 ${actualDelta} kcal，循序渐进不伤代谢。`;
    } else if (actualDelta >= 30) {
      reasonZh = `好消息！你的实测消耗约 ${currentWindow.observedTdee} kcal 高于预期，可放宽 +${actualDelta} kcal 提升饱腹感。`;
    }

    weeklyCheckIn = {
      eligible: Math.abs(actualDelta) >= 20,
      observedTdee: currentWindow.observedTdee,
      proposedCalibratedTdee,
      proposedCalories,
      currentCalories: currentPlan.baseCalories,
      deltaCalories: actualDelta,
      reasonZh,
    };
  }

  return {
    status: currentWindow.ready ? 'ready' : 'calibrating',
    loggedFoodDays: currentWindow.loggedFoodDays,
    requiredFoodDays: REQUIRED_FOOD_DAYS,
    weighInDays: currentWindow.weighInDays,
    requiredWeighInDays: REQUIRED_WEIGH_INS,
    spanDays: currentWindow.spanDays,
    requiredSpanDays: REQUIRED_SPAN_DAYS,
    latestScaleKg: latestPoint?.scaleKg ?? null,
    latestTrendKg: latestPoint?.trendKg ?? null,
    weeklyRateKg: currentWindow.weeklyRateKg,
    observedTdee: currentWindow.observedTdee,
    formulaTdee,
    avgIntake21d: currentWindow.avgIntake,
    projectedGoalDate,
    weeksToGoal,
    weightSeries,
    weeklyCheckIn,
  };
}
