import type {
  ActivityLevel,
  BmrAlgorithm,
  ExerciseLogEntry,
  FoodItem,
  FoodLogEntry,
  HabitDefinition,
  MacroValues,
  SleepLogEntry,
  UserProfile,
  WaterLogEntry,
  WeekdayKey,
  WeightLogEntry,
} from '@/types/health';
import { addDaysIso, diffDaysIso, getWeekDates, getWeekdayKey, toLocalIsoDate } from '@/lib/date';
import { fitWeightTrend } from '@/lib/weightTrend';

export const KCAL_PER_KG = 7700;

export const ACTIVITY_MULTIPLIERS: Record<
  ActivityLevel,
  { factor: number; labelZh: string; labelEn: string; descZh: string; descEn: string }
> = {
  sedentary: {
    factor: 1.2,
    labelZh: '久坐办公',
    labelEn: 'Sedentary',
    descZh: '日常步数 < 5,000，极少系统运动',
    descEn: 'Under 5,000 steps and little exercise',
  },
  light: {
    factor: 1.375,
    labelZh: '轻度活跃',
    labelEn: 'Lightly Active',
    descZh: '每周运动 1-3 次，或日均 6,000-8,000 步',
    descEn: '1 to 3 workouts a week, or 6,000 to 8,000 steps a day',
  },
  moderate: {
    factor: 1.55,
    labelZh: '中度活跃',
    labelEn: 'Moderately Active',
    descZh: '每周训练 3-5 次，或日均 8,000-10,000 步',
    descEn: '3 to 5 workouts a week, or 8,000 to 10,000 steps a day',
  },
  active: {
    factor: 1.725,
    labelZh: '高度活跃',
    labelEn: 'Very Active',
    descZh: '每周 6-7 次高强度训练或体力劳动',
    descEn: 'Hard training 6 or 7 days a week, or physical work',
  },
  athlete: {
    factor: 1.9,
    labelZh: '竞技强度',
    labelEn: 'Athlete',
    descZh: '每日双练或高消耗专项体能训练',
    descEn: 'Two sessions a day, or competitive training',
  },
};

export interface BmrCalculation {
  bmr: number;
  algorithmUsed: BmrAlgorithm;
  fallbackNotice?: string;
  fallbackNoticeEn?: string;
  formulaLabel: string;
  formulaLabelEn: string;
  mathSteps: string;
}

/**
 * Transparent BMR calculation inspired by SparkyFitness's CalorieTargetBreakdown
 */
export function calculateBmr(profile: UserProfile, weightKg: number): BmrCalculation {
  const w = Number(weightKg.toFixed(2));
  const h = Number(profile.heightCm.toFixed(1));
  const a = profile.age;

  if (profile.bmrAlgorithm === 'katch' || profile.bmrAlgorithm === 'cunningham') {
    if (profile.bodyFatPct && profile.bodyFatPct > 3 && profile.bodyFatPct < 65) {
      const bf = Number(profile.bodyFatPct.toFixed(1));
      const lbm = w * (1 - bf / 100);
      if (profile.bmrAlgorithm === 'katch') {
        const bmr = Math.round(370 + 21.6 * lbm);
        return {
          bmr,
          algorithmUsed: 'katch',
          formulaLabel: 'Katch-McArdle (瘦体重法)',
          formulaLabelEn: 'Katch-McArdle (from lean mass)',
          mathSteps: `370 + 21.6 × (${w} × (1 - ${bf}%)) = 370 + 21.6 × ${lbm.toFixed(1)} = ${bmr} kcal`,
        };
      }
      const bmr = Math.round(500 + 22 * lbm);
      return {
        bmr,
        algorithmUsed: 'cunningham',
        formulaLabel: 'Cunningham (运动人群瘦体重法)',
        formulaLabelEn: 'Cunningham (lean mass, for athletes)',
        mathSteps: `500 + 22 × (${w} × (1 - ${bf}%)) = 500 + 22 × ${lbm.toFixed(1)} = ${bmr} kcal`,
      };
    }
    const fallback = computeMifflin(w, h, a, profile.gender);
    return {
      ...fallback,
      fallbackNotice: '没填体脂率，先按 Mifflin-St Jeor 公式算。',
      fallbackNoticeEn: 'No body fat on file, so this uses the Mifflin-St Jeor formula for now.',
    };
  }

  if (profile.bmrAlgorithm === 'harris') {
    if (profile.gender === 'male') {
      const bmr = Math.round(13.397 * w + 4.799 * h - 5.677 * a + 88.362);
      return {
        bmr,
        algorithmUsed: 'harris',
        formulaLabel: 'Revised Harris-Benedict (修订哈里斯公式)',
        formulaLabelEn: 'Revised Harris-Benedict',
        mathSteps: `13.397×${w} + 4.799×${h} - 5.677×${a} + 88.362 = ${bmr} kcal`,
      };
    }
    const bmr = Math.round(9.247 * w + 3.098 * h - 4.33 * a + 447.593);
    return {
      bmr,
      algorithmUsed: 'harris',
      formulaLabel: 'Revised Harris-Benedict (修订哈里斯公式)',
      formulaLabelEn: 'Revised Harris-Benedict',
      mathSteps: `9.247×${w} + 3.098×${h} - 4.33×${a} + 447.593 = ${bmr} kcal`,
    };
  }

  return computeMifflin(w, h, a, profile.gender);
}

function computeMifflin(w: number, h: number, a: number, gender: 'male' | 'female'): BmrCalculation {
  const offset = gender === 'male' ? 5 : -161;
  const bmr = Math.round(10 * w + 6.25 * h - 5 * a + offset);
  const sign = offset >= 0 ? `+ ${offset}` : `- ${Math.abs(offset)}`;
  return {
    bmr,
    algorithmUsed: 'mifflin',
    formulaLabel: 'Mifflin-St Jeor (临床推荐标准)',
    formulaLabelEn: 'Mifflin-St Jeor (the usual clinical choice)',
    mathSteps: `10×${w} + 6.25×${h} - 5×${a} ${sign} = ${bmr} kcal`,
  };
}

export interface DailyTargetPlan {
  bmrCalc: BmrCalculation;
  formulaTdee: number;
  activeTdee: number;
  tdeeSource: 'adaptive' | 'formula';
  dailyDeficitOrSurplus: number;
  baseCalories: number;
  cyclingOffset: number;
  exerciseBonus: number;
  targetCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export function calculateDailyTargetPlan(
  profile: UserProfile,
  currentWeightKg: number,
  dateIso: string,
  exerciseBurnKcal = 0,
): DailyTargetPlan {
  const bmrCalc = calculateBmr(profile, currentWeightKg);
  const activityFactor = ACTIVITY_MULTIPLIERS[profile.activityLevel].factor;
  const formulaTdee = Math.round(bmrCalc.bmr * activityFactor);

  const hasCalibrated =
    typeof profile.calibratedTdee === 'number' &&
    Number.isFinite(profile.calibratedTdee) &&
    profile.calibratedTdee >= 1000 &&
    profile.calibratedTdee <= 6000;

  const activeTdee = hasCalibrated ? Math.round(profile.calibratedTdee!) : formulaTdee;
  const dailyDelta = Math.round((profile.weeklyRateKg * KCAL_PER_KG) / 7);
  const minFloor = profile.gender === 'male' ? 1400 : 1200;
  const baseCalories = Math.max(minFloor, Math.round((activeTdee + dailyDelta) / 10) * 10);

  const wk: WeekdayKey = getWeekdayKey(dateIso);
  const cyclingOffset = profile.calorieCyclingEnabled ? profile.calorieCyclingOffsets[wk] ?? 0 : 0;
  const exerciseBonus = Math.round(exerciseBurnKcal * profile.exerciseEatBackRatio);
  const targetCalories = Math.max(minFloor, baseCalories + cyclingOffset + exerciseBonus);

  // Protein anchored to target/current lean requirement for muscle retention during fat loss
  const referenceKg = Math.min(currentWeightKg, Math.max(profile.targetWeightKg, currentWeightKg * 0.92));
  const proteinG = Math.max(70, Math.round(referenceKg * profile.proteinPerKg));
  const proteinKcal = proteinG * 4;

  const fatKcal = Math.max(320, Math.round(targetCalories * profile.fatCalorieShare));
  const fatG = Math.round(fatKcal / 9);

  const remainingForCarbs = Math.max(200, targetCalories - proteinKcal - fatG * 9);
  const carbsG = Math.round(remainingForCarbs / 4);
  const fiberG = Math.max(22, Math.round((targetCalories / 1000) * 14));

  return {
    bmrCalc,
    formulaTdee,
    activeTdee,
    tdeeSource: hasCalibrated ? 'adaptive' : 'formula',
    dailyDeficitOrSurplus: dailyDelta,
    baseCalories,
    cyclingOffset,
    exerciseBonus,
    targetCalories,
    proteinG,
    carbsG,
    fatG,
    fiberG,
  };
}

export function scaleFoodMacros(food: FoodItem, grams: number): MacroValues {
  const ratio = Math.max(0, grams) / 100;
  return {
    calories: Math.round(food.caloriesPer100g * ratio),
    protein: Number((food.proteinPer100g * ratio).toFixed(1)),
    carbs: Number((food.carbsPer100g * ratio).toFixed(1)),
    fat: Number((food.fatPer100g * ratio).toFixed(1)),
    fiber: Number((food.fiberPer100g * ratio).toFixed(1)),
  };
}

export function sumMacros(entries: Pick<FoodLogEntry, 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber'>[]): MacroValues {
  const acc = entries.reduce(
    (sum, item) => ({
      calories: sum.calories + item.calories,
      protein: sum.protein + item.protein,
      carbs: sum.carbs + item.carbs,
      fat: sum.fat + item.fat,
      fiber: sum.fiber + item.fiber,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
  );
  return {
    calories: Math.round(acc.calories),
    protein: Number(acc.protein.toFixed(1)),
    carbs: Number(acc.carbs.toFixed(1)),
    fat: Number(acc.fat.toFixed(1)),
    fiber: Number(acc.fiber.toFixed(1)),
  };
}

export interface DailyWeightPoint {
  date: string;
  scaleKg: number;
  trendKg: number;
  /** Slope of the trend on this day, kg per week */
  weeklyRateKg: number;
  /** One standard deviation of the trend value */
  trendSdKg: number;
  bodyFatPct?: number;
  mood?: WeightLogEntry['mood'];
  entryId: string;
}

/** One reading per day (the latest wins), with the lag-free trend from weightTrend.ts */
export function computeWeightTrendSeries(entries: WeightLogEntry[]): DailyWeightPoint[] {
  const byDate = new Map<string, WeightLogEntry>();
  for (const e of entries) {
    if (!Number.isFinite(e.weightKg) || e.weightKg <= 0) continue;
    const prev = byDate.get(e.date);
    if (!prev || e.createdAt >= prev.createdAt) {
      byDate.set(e.date, e);
    }
  }

  const sorted = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (sorted.length === 0) return [];
  const trend = fitWeightTrend(
    sorted.map((e) => ({ day: diffDaysIso(sorted[0].date, e.date), kg: e.weightKg })),
  );
  return sorted.map((e, i) => ({
    date: e.date,
    scaleKg: Number(e.weightKg.toFixed(2)),
    trendKg: Number(trend[i].trendKg.toFixed(2)),
    weeklyRateKg: Number(trend[i].weeklyRateKg.toFixed(2)),
    trendSdKg: Number(trend[i].sdKg.toFixed(2)),
    bodyFatPct: e.bodyFatPct,
    mood: e.mood,
    entryId: e.id,
  }));
}

export interface RecentChange {
  deltaKg: number;
  /** Days between the two ends, fewer than asked for when the records are younger */
  span: number;
  from: string;
  to: string;
}

/**
 * How the trend moved over the last `days` days. Null when that cannot be said: a single
 * reading, a few days called a month, or a last reading from before a break.
 */
export function recentChange(series: DailyWeightPoint[], endIso: string, days: number): RecentChange | null {
  const upTo = series.filter((p) => p.date <= endIso);
  const last = upTo[upTo.length - 1];
  if (!last || upTo.length < 3 || diffDaysIso(last.date, endIso) > 7) return null;
  const from = addDaysIso(last.date, -days);
  const base = [...upTo].reverse().find((p) => p.date <= from) ?? upTo[0];
  const span = diffDaysIso(base.date, last.date);
  if (span < 5) return null;
  return { deltaKg: Number((last.trendKg - base.trendKg).toFixed(2)), span, from: base.date, to: last.date };
}

/** Trend change over the last `days` calendar days (not the last `days` readings) */
export function trendDeltaOverDays(series: DailyWeightPoint[], endIso: string, days: number): number {
  const upTo = series.filter((p) => p.date <= endIso);
  const last = upTo[upTo.length - 1];
  if (!last || upTo.length < 2) return 0;
  const from = addDaysIso(last.date, -days);
  const base = [...upTo].reverse().find((p) => p.date <= from) ?? upTo[0];
  return Number((last.trendKg - base.trendKg).toFixed(2));
}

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
  /** The date assumes the planned pace, because the present one is unknown or does not lead there */
  goalDateByPlan: boolean;
  weeksToGoal: number | null;
  weightSeries: DailyWeightPoint[];
  /** Set when the figure is no more than the body burns at rest, so it cannot be right */
  tooLow: { observed: number; resting: number } | null;
  weeklyCheckIn: {
    eligible: boolean;
    observedTdee: number;
    proposedCalibratedTdee: number;
    proposedCalories: number;
    currentCalories: number;
    deltaCalories: number;
  } | null;
}

/** Slower than this, in kg a week, cannot be told from the ups and downs of the scale */
export const LEAST_PACE_KG = 0.1;

/** Three weeks of scale and food tell the burn to within about this much. A smaller change is noise */
const WORTH_CHANGING_KCAL = 100;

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

    const weighed = windowWeights.length >= REQUIRED_WEIGH_INS && spanDays >= REQUIRED_SPAN_DAYS;
    const trendDelta = weighed ? windowWeights[windowWeights.length - 1].trendKg - windowWeights[0].trendKg : 0;
    // The pace needs only the scale; what was burned needs the food as well
    const weeklyRateKg = weighed ? Number(((trendDelta / spanDays) * 7).toFixed(2)) : null;
    const ready = weighed && loggedFoodDays >= REQUIRED_FOOD_DAYS;

    if (!ready) {
      return {
        ready: false,
        loggedFoodDays,
        weighInDays: windowWeights.length,
        spanDays,
        avgIntake: loggedFoodDays > 0 ? Math.round(totalCalories / loggedFoodDays) : null,
        observedTdee: null,
        weeklyRateKg,
      };
    }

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

  // Hardly more than lying still takes. Nobody on their feet burns that little: the rest was eaten, just not logged
  const resting = Math.round(calculateBmr(profile, refWeight).bmr);
  const tooLow = currentWindow.observedTdee !== null && currentWindow.observedTdee < resting * 1.1
    ? { observed: currentWindow.observedTdee, resting }
    : null;

  // Goal projection based on observed weekly rate (fallback to planned rate if losing slowly/calibrating)
  let projectedGoalDate: string | null = null;
  let weeksToGoal: number | null = null;
  let goalDateByPlan = true;
  if (latestPoint) {
    const remainingKg = profile.targetWeightKg - latestPoint.trendKg;
    const measured = currentWindow.weeklyRateKg;
    goalDateByPlan = measured === null || !((remainingKg < 0 && measured <= -LEAST_PACE_KG) || (remainingKg > 0 && measured >= LEAST_PACE_KG));
    const effectiveRate = goalDateByPlan ? profile.weeklyRateKg : measured!;

    if (Math.abs(remainingKg) <= 0.2) {
      weeksToGoal = 0;
      projectedGoalDate = referenceDateIso;
    } else if ((remainingKg < 0 && effectiveRate < 0) || (remainingKg > 0 && effectiveRate > 0)) {
      const weeks = Math.abs(remainingKg / effectiveRate);
      // Nobody can say what happens in more than two years
      if (weeks <= 104.3) {
        weeksToGoal = Number(weeks.toFixed(1));
        projectedGoalDate = addDaysIso(referenceDateIso, Math.round(weeks * 7));
      }
    }
  }

  let weeklyCheckIn: AdaptiveTdeeReport['weeklyCheckIn'] = null;
  if (currentWindow.ready && !tooLow && currentWindow.observedTdee !== null && currentWindow.weeklyRateKg !== null) {
    const currentPlan = calculateDailyTargetPlan(profile, refWeight, referenceDateIso, 0);
    const desiredDelta = Math.round((profile.weeklyRateKg * KCAL_PER_KG) / 7);
    const idealCalories = currentWindow.observedTdee + desiredDelta;
    const rawShift = idealCalories - currentPlan.baseCalories;
    // Cap weekly shift at +-200 kcal for sustainable adherence
    const cappedShift = Math.max(-200, Math.min(200, Math.round(rawShift / 10) * 10));
    const minFloor = profile.gender === 'male' ? 1400 : 1200;
    const proposedCalories = Math.max(minFloor, currentPlan.baseCalories + cappedShift);
    const actualDelta = proposedCalories - currentPlan.baseCalories;
    // Step calibratedTdee cleanly so applying check-in yields exact proposedCalories (no sudden >200kcal cliff)
    const proposedCalibratedTdee = Math.round(
      Math.min(5500, Math.max(1100, proposedCalories - desiredDelta)),
    );

    weeklyCheckIn = {
      eligible: Math.abs(actualDelta) >= WORTH_CHANGING_KCAL,
      observedTdee: currentWindow.observedTdee,
      proposedCalibratedTdee,
      proposedCalories,
      currentCalories: currentPlan.baseCalories,
      deltaCalories: actualDelta,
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
    observedTdee: tooLow ? null : currentWindow.observedTdee,
    formulaTdee,
    avgIntake21d: currentWindow.avgIntake,
    projectedGoalDate,
    goalDateByPlan,
    weeksToGoal,
    weightSeries,
    tooLow,
    weeklyCheckIn,
  };
}

export interface WeeklyCaloriePool {
  weekDates: string[];
  weeklyBudgetTotal: number;
  weeklyConsumedTotal: number;
  weeklyRemaining: number;
  daysElapsed: number;
  daysRemaining: number;
  suggestedDailyForRestOfWeek: number;
  /** Finished days this week with nothing logged. They count as neutral, never as savings. */
  unloggedDays: number;
  /** Finished days with no dinner and little else. Food that was not logged is not food that was saved */
  partialDays: number;
  /** Budget minus intake over finished, logged days (plus any overshoot so far today) */
  bankedKcal: number;
  status: 'on-track' | 'flex-buffer' | 'gentle-rebalance';
  messageZh: string;
  messageEn: string;
  /** Days this week with food logged, up to the selected one */
  loggedDays: number;
}

/**
 * Weekly flexible budget.
 *
 * Only finished days can put calories in the bank. Two things used to be counted as
 * "saved" that were not: the part of today not eaten yet, and days nobody logged.
 */
export function computeWeeklyCaloriePool(
  profile: UserProfile,
  currentWeightKg: number,
  foodLogs: FoodLogEntry[],
  exerciseLogs: ExerciseLogEntry[],
  selectedDateIso: string,
  todayIso: string = toLocalIsoDate(),
): WeeklyCaloriePool {
  const weekDates = getWeekDates(selectedDateIso);
  const minFloor = profile.gender === 'male' ? 1400 : 1200;
  // Days before someone started are not days they forgot
  const firstDay = foodLogs.reduce((min, f) => (f.date < min ? f.date : min), '9999');
  // Someone who never eats dinner is not forgetting it
  const monthAgo = addDaysIso(selectedDateIso, -28);
  const month = foodLogs.filter((f) => f.date > monthAgo && f.date <= selectedDateIso);
  const hasDinners = new Set(month.filter((f) => f.mealType === 'dinner').map((f) => f.date)).size >= new Set(month.map((f) => f.date)).size * 0.25;
  let loggedDays = 0;
  let weeklyBudgetTotal = 0;
  let weeklyConsumedTotal = 0;
  let daysElapsed = 0;
  let unloggedDays = 0;
  let partialDays = 0;
  let bankedKcal = 0;
  let openBudget = 0;
  let openDays = 0;

  for (const d of weekDates) {
    const exBurn = exerciseLogs
      .filter((e) => e.date === d)
      .reduce((s, e) => s + e.caloriesBurned, 0);
    const target = calculateDailyTargetPlan(profile, currentWeightKg, d, exBurn).targetCalories;
    const consumed = foodLogs.filter((f) => f.date === d).reduce((s, f) => s + f.calories, 0);
    weeklyBudgetTotal += target;
    if (d <= selectedDateIso) daysElapsed++;
    if (consumed > 0 && d <= selectedDateIso) loggedDays++;

    const finished = d <= selectedDateIso && d < todayIso;
    if (finished) {
      const partial = hasDinners && consumed > 0 && consumed < target * 0.85 && !foodLogs.some((f) => f.date === d && f.mealType === 'dinner');
      if (partial) {
        partialDays++;
        weeklyConsumedTotal += target;
      } else if (consumed > 0) {
        weeklyConsumedTotal += consumed;
        bankedKcal += target - consumed;
      } else {
        if (d > firstDay) unloggedDays++;
        weeklyConsumedTotal += target;
      }
    } else {
      weeklyConsumedTotal += consumed;
      if (d <= selectedDateIso) bankedKcal += Math.min(0, target - consumed);
      if (d > selectedDateIso) {
        openBudget += target;
        openDays++;
      }
    }
  }

  bankedKcal = Math.round(bankedKcal);
  const weeklyRemaining = Math.round(weeklyBudgetTotal - weeklyConsumedTotal);
  const suggestedDailyForRestOfWeek =
    openDays > 0
      ? Math.max(minFloor, Math.round((openBudget + bankedKcal) / openDays / 10) * 10)
      : Math.round(weeklyBudgetTotal / 7);

  let status: WeeklyCaloriePool['status'] = 'on-track';
  let messageZh = '这周吃得很稳，照常吃就行。';
  let messageEn = 'A steady week so far. Eat as planned.';

  if (loggedDays === 0) {
    messageZh = '记上一天，这里会算出这周还有多少余量。';
    messageEn = 'Log a day and this shows how much slack the week has.';
  } else if (bankedKcal > 150) {
    status = 'flex-buffer';
    messageZh = `前几天省下 ${bankedKcal.toLocaleString()} 千卡，周末聚餐可以从这里出。`;
    messageEn = `${bankedKcal.toLocaleString()} kcal saved on earlier days. Spend it on a dinner out if you like.`;
  } else if (bankedKcal < -250) {
    status = 'gentle-rebalance';
    const over = Math.abs(bankedKcal);
    if (openDays > 0) {
      messageZh = `目前多吃了 ${over.toLocaleString()} 千卡。后面 ${openDays} 天每天吃到 ${suggestedDailyForRestOfWeek.toLocaleString()} 千卡左右就能拉平，不用饿一顿来补。`;
      messageEn = `${over.toLocaleString()} kcal over so far. About ${suggestedDailyForRestOfWeek.toLocaleString()} kcal a day for the next ${openDays} days evens it out. No need to skip a meal.`;
    } else {
      messageZh = `这周多吃了 ${over.toLocaleString()} 千卡，过去就过去了，下周照常吃。`;
      messageEn = `${over.toLocaleString()} kcal over this week. Leave it there and eat normally next week.`;
    }
  }
  if (loggedDays > 0 && unloggedDays > 0) {
    messageZh += `有 ${unloggedDays} 天没记，按正常吃算。`;
    messageEn += ` ${unloggedDays} unlogged ${unloggedDays === 1 ? 'day is' : 'days are'} counted as on budget.`;
  }
  if (partialDays > 0) {
    messageZh += `有 ${partialDays} 天像是没记全，按正常吃算。`;
    messageEn += ` ${partialDays} ${partialDays === 1 ? 'day looks' : 'days look'} half logged and ${partialDays === 1 ? 'is' : 'are'} counted as on budget.`;
  }

  return {
    loggedDays,
    weekDates,
    weeklyBudgetTotal: Math.round(weeklyBudgetTotal),
    weeklyConsumedTotal: Math.round(weeklyConsumedTotal),
    weeklyRemaining,
    daysElapsed,
    daysRemaining: openDays,
    suggestedDailyForRestOfWeek,
    unloggedDays,
    partialDays,
    bankedKcal,
    status,
    messageZh,
    messageEn,
  };
}

export interface VitalityScoreBreakdown {
  total: number; // 0-100
  calorieScore: number; // 0-30
  proteinScore: number; // 0-25
  hydrationScore: number; // 0-15
  movementScore: number; // 0-15
  habitScore: number; // 0-15
  grade: 'S' | 'A' | 'B' | 'C';
  summaryZh: string;
}

/**
 * Composite Daily Fat-Loss Vitality Score (inspired by andreugordillovazquez/health-dashboard)
 */
export function computeDailyVitalityScore(params: {
  consumedCalories: number;
  targetCalories: number;
  consumedProtein: number;
  targetProtein: number;
  waterMl: number;
  waterTargetMl: number;
  steps: number;
  stepTarget: number;
  exerciseMinutes: number;
  completedHabits: number;
  totalActiveHabits: number;
}): VitalityScoreBreakdown {
  const {
    consumedCalories,
    targetCalories,
    consumedProtein,
    targetProtein,
    waterMl,
    waterTargetMl,
    steps,
    stepTarget,
    exerciseMinutes,
    completedHabits,
    totalActiveHabits,
  } = params;

  // Calorie rhythm (30 pts): full credit within +-12% of target, gentle decay outside
  let calorieScore = 0;
  if (consumedCalories > 0 && targetCalories > 0) {
    const ratio = consumedCalories / targetCalories;
    const deviation = Math.abs(1 - ratio);
    if (deviation <= 0.12) {
      calorieScore = 30;
    } else if (deviation <= 0.35) {
      calorieScore = Math.round(30 * (1 - (deviation - 0.12) / 0.35));
    } else {
      calorieScore = 8; // logging still earns base adherence credit!
    }
  }

  // Protein retention (25 pts)
  const proteinRatio = targetProtein > 0 ? Math.min(1, consumedProtein / targetProtein) : 0;
  const proteinScore = Math.round(proteinRatio * 25);

  // Hydration (15 pts)
  const waterRatio = waterTargetMl > 0 ? Math.min(1, waterMl / waterTargetMl) : 0;
  const hydrationScore = Math.round(waterRatio * 15);

  // Movement (15 pts): combination of steps and dedicated exercise
  const stepRatio = stepTarget > 0 ? Math.min(1, steps / stepTarget) : 0;
  const exerciseRatio = Math.min(1, exerciseMinutes / 30);
  const movementScore = Math.round(Math.min(1, stepRatio * 0.7 + exerciseRatio * 0.5) * 15);

  // Habits (15 pts)
  const habitRatio = totalActiveHabits > 0 ? Math.min(1, completedHabits / totalActiveHabits) : 0;
  const habitScore = Math.round(habitRatio * 15);

  const total = Math.min(100, calorieScore + proteinScore + hydrationScore + movementScore + habitScore);
  const grade: VitalityScoreBreakdown['grade'] =
    total >= 88 ? 'S' : total >= 74 ? 'A' : total >= 55 ? 'B' : 'C';

  let summaryZh = '先记录第一餐或一杯水，激活今日节奏。';
  if (total >= 88) summaryZh = '完美节律！热量、蛋白与日常习惯全部在线。';
  else if (total >= 74) summaryZh = '节奏很棒，补足剩余饮水或蛋白就能冲刺 S 级！';
  else if (total >= 55) summaryZh = '稳步推进中，重点关注优质蛋白和基础步数。';
  else if (total > 0) summaryZh = '记录本身就是坚持的一半，继续完成今日小目标。';

  return {
    total,
    calorieScore,
    proteinScore,
    hydrationScore,
    movementScore,
    habitScore,
    grade,
    summaryZh,
  };
}

export interface FastingStageInfo {
  stageIndex: number;
  labelZh: string;
  descZh: string;
  color: string;
  minHours: number;
}

export const FASTING_STAGES: FastingStageInfo[] = [
  {
    stageIndex: 0,
    minHours: 0,
    labelZh: '消化吸收期',
    descZh: '血糖温和上升，食物正在消化供能',
    color: '#38bdf8',
  },
  {
    stageIndex: 1,
    minHours: 4,
    labelZh: '血糖平稳期',
    descZh: '胰岛素逐步回落，身体转向肝糖原供能',
    color: '#34d399',
  },
  {
    stageIndex: 2,
    minHours: 12,
    labelZh: '脂肪动员期',
    descZh: '肝糖原减少，用脂肪供能的比例上升',
    color: '#f59e0b',
  },
  {
    stageIndex: 3,
    minHours: 16,
    labelZh: '脂肪供能为主',
    descZh: '酮体开始上升。减不减脂仍看全天总热量，不必硬撑',
    color: '#a78bfa',
  },
];

export function getFastingStage(elapsedHours: number): FastingStageInfo {
  let current = FASTING_STAGES[0];
  for (const s of FASTING_STAGES) {
    if (elapsedHours >= s.minHours) current = s;
  }
  return current;
}

export function getProtocolHours(protocol: UserProfile['fastingProtocol'], customHours: number): number {
  switch (protocol) {
    case '14:10':
      return 14;
    case '16:8':
      return 16;
    case '18:6':
      return 18;
    case '20:4':
      return 20;
    default:
      return Math.max(10, Math.min(24, customHours || 16));
  }
}

export function estimateExerciseBurn(met: number, weightKg: number, durationMin: number): number {
  // Standard ACSM metabolic equation: kcal = MET * 3.5 * weightKg / 200 * minutes
  return Math.max(1, Math.round(((met * 3.5 * weightKg) / 200) * durationMin));
}

export interface HabitStreakStats {
  currentStreak: number;
  bestStreak: number;
  availableShields: number;
  usedShields: number;
  completionRate30d: number;
}

/**
 * Calculates adherence streak with Streak Freeze Shield support (anti-guilt persistence)
 */
export function computeHabitStreakStats(
  habits: HabitDefinition[],
  habitCheckIns: Record<string, string[]>,
  foodLogs: FoodLogEntry[],
  waterLogs: WaterLogEntry[],
  streakFreezeDates: string[],
  todayIso: string,
): HabitStreakStats {
  const activeHabitIds = new Set(habits.filter((h) => !h.archived).map((h) => h.id));
  const freezeSet = new Set(streakFreezeDates);
  const foodDateSet = new Set(foodLogs.map((f) => f.date));
  const waterDateSet = new Set(waterLogs.map((w) => w.date));

  const isActiveDay = (dateIso: string): boolean => {
    const done = (habitCheckIns[dateIso] ?? []).filter((id) => activeHabitIds.has(id)).length;
    if (done >= Math.max(1, Math.ceil(activeHabitIds.size * 0.4))) return true;
    return foodDateSet.has(dateIso) && waterDateSet.has(dateIso);
  };

  // Current streak counting backwards from today (or yesterday if today not yet finished)
  let currentStreak = 0;
  let cursor = todayIso;
  if (!isActiveDay(cursor) && !freezeSet.has(cursor)) {
    cursor = addDaysIso(todayIso, -1);
  }
  for (let i = 0; i < 365; i++) {
    if (isActiveDay(cursor) || freezeSet.has(cursor)) {
      currentStreak++;
      cursor = addDaysIso(cursor, -1);
    } else {
      break;
    }
  }

  // Best streak over past 120 days + 30-day completion rate
  let bestStreak = 0;
  let running = 0;
  let activeDaysTotal = 0;
  let done30 = 0;
  for (let i = 119; i >= 0; i--) {
    const d = addDaysIso(todayIso, -i);
    const active = isActiveDay(d);
    if (active) activeDaysTotal++;
    if (active || freezeSet.has(d)) {
      running++;
      if (running > bestStreak) bestStreak = running;
      if (i < 30) done30++;
    } else {
      running = 0;
    }
  }

  const earnedShields = Math.floor(activeDaysTotal / 7);
  const usedShields = streakFreezeDates.length;
  const availableShields = Math.max(0, Math.min(3, earnedShields - usedShields));

  return {
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    availableShields,
    usedShields,
    completionRate30d: Math.round((done30 / 30) * 100),
  };
}

export function calculateBmi(weightKg: number, heightCm: number): { bmi: number; labelZh: string } {
  const m = heightCm / 100;
  if (m <= 0) return { bmi: 0, labelZh: '-' };
  const bmi = Number((weightKg / (m * m)).toFixed(1));
  // Chinese WS/T 428-2013 adult BMI standard
  if (bmi < 18.5) return { bmi, labelZh: '偏瘦' };
  if (bmi < 24) return { bmi, labelZh: '正常范围' };
  if (bmi < 28) return { bmi, labelZh: '超重' };
  return { bmi, labelZh: '肥胖' };
}

export interface SleepWeightCorrelationPoint {
  date: string;
  sleepHours: number;
  nextDayWeightDelta: number;
  highSodium: boolean;
}

export function computeSleepWeightCorrelation(
  sleepLogs: SleepLogEntry[],
  weightLogs: WeightLogEntry[],
): SleepWeightCorrelationPoint[] {
  const byDateWeight = new Map<string, number>();
  for (const p of computeWeightTrendSeries(weightLogs)) {
    byDateWeight.set(p.date, p.scaleKg);
  }
  const points: SleepWeightCorrelationPoint[] = [];
  for (const s of sleepLogs) {
    const w0 = byDateWeight.get(s.date);
    const w1 = byDateWeight.get(addDaysIso(s.date, 1));
    if (w0 !== undefined && w1 !== undefined) {
      points.push({
        date: s.date,
        sleepHours: s.hours,
        nextDayWeightDelta: Number((w1 - w0).toFixed(2)),
        highSodium: Boolean(s.highSodium),
      });
    }
  }
  return points;
}
