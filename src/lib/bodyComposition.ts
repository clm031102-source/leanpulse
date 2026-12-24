import { addDaysIso, diffDaysIso, formatMonthDay, toLocalIsoDate } from '@/lib/date';
import { strengthReport } from '@/lib/lifts';
import {
  calculateDailyTargetPlan,
  computeWeightTrendSeries,
  recentChange,
} from '@/lib/nutrition';
import { formatWeight, formatWeightDelta } from '@/lib/units';
import type {
  AppPreferences,
  ExerciseLogEntry,
  FoodLogEntry,
  UserProfile,
  WeightLogEntry,
} from '@/types/health';

export interface BodyCompositionPoint {
  date: string;
  label: string;
  trendKg: number;
  bodyFatPct: number;
  fatMassKg: number;
  leanMassKg: number;
  measuredBodyFat: boolean;
}

export interface BodyCompositionSummary {
  windowDays: number;
  /** Days between the first and the last reading used */
  days: number;
  /** Calorie deficit (TDEE + exercise - intake) added up over the logged days */
  cumulativeDeficitKcal: number;
  loggedFoodDays: number;
  /** Enough food and weigh-ins over the same days to set one against the other */
  comparable: boolean;
  /** Theoretical pure fat equivalent at 7700 kcal / kg */
  theoreticalFatLossKg: number;
  /** Actual EMA trend change across the same period (positive = weight dropped) */
  actualTrendLossKg: number;
  /** Difference between actual loss and theoretical fat burn */
  alignmentNoteZh: string;
  alignmentNoteEn: string;
  /** Body composition split series (Lean Mass vs Fat Mass) */
  series: BodyCompositionPoint[];
  latestLeanKg: number | null;
  latestFatKg: number | null;
  latestBodyFatPct: number | null;
  leanDeltaKg: number | null;
  fatDeltaKg: number | null;
  /** Share of weight loss coming from pure fat (0..100%) when losing weight */
  fatLossPurityPct: number | null;
  qualityTone: 'emerald' | 'cyan' | 'amber';
  qualityBadgeZh: string;
  coachingInsightZh: string;
  coachingInsightEn: string;
}

const KCAL_PER_KG_FAT = 7700;

/**
 * Compute 30-day cumulative calorie deficit (vs 7700 kcal/kg fat science)
 * and Lean Mass vs Fat Mass dual-area trajectory from EMA weight + bodyFatPct.
 */
export function analyzeBodyCompositionAndDeficit(params: {
  profile: UserProfile;
  weightLogs: WeightLogEntry[];
  foodLogs: FoodLogEntry[];
  exerciseLogs: ExerciseLogEntry[];
  referenceDateIso: string;
  windowDays?: number;
  weightUnit?: AppPreferences['weightUnit'];
  todayIso?: string;
}): BodyCompositionSummary {
  const {
    profile,
    weightLogs,
    foodLogs,
    exerciseLogs,
    referenceDateIso,
    windowDays = 30,
    weightUnit = 'kg',
    todayIso = toLocalIsoDate(),
  } = params;

  const weightSeries = computeWeightTrendSeries(weightLogs);
  // Food eaten from this morning's date a month ago up to last night is what moved the scale since
  const cutoffIso = addDaysIso(referenceDateIso, -windowDays);
  const latestWeightKg =
    weightSeries[weightSeries.length - 1]?.trendKg ?? profile.startWeightKg;

  // 1. Cumulative 30d energy deficit across logged food days
  const foodByDate = new Map<string, number>();
  for (const f of foodLogs) {
    if (f.date >= cutoffIso && f.date < referenceDateIso) {
      foodByDate.set(f.date, (foodByDate.get(f.date) ?? 0) + f.calories);
    }
  }
  const exByDate = new Map<string, number>();
  for (const e of exerciseLogs) {
    if (e.date >= cutoffIso && e.date <= referenceDateIso) {
      exByDate.set(e.date, (exByDate.get(e.date) ?? 0) + e.caloriesBurned);
    }
  }

  // The same change, over the same days, as the weight page shows
  const change = recentChange(weightSeries, referenceDateIso, windowDays);

  let cumulativeDeficitKcal = 0;
  let loggedFoodDays = 0;
  for (const [date, intakeKcal] of foodByDate.entries()) {
    // Skip the day still in progress: its uneaten meals are not a deficit
    if (intakeKcal <= 0 || date >= todayIso) continue;
    if (change && (date < change.from || date >= change.to)) continue;
    loggedFoodDays += 1;
    const exBurn = exByDate.get(date) ?? 0;
    const dayPlan = calculateDailyTargetPlan(profile, latestWeightKg, date, exBurn);
    // Daily expenditure = active TDEE + net exercise allowance aligned with budget engine
    const dailyExpenditure = dayPlan.activeTdee + dayPlan.exerciseBonus;
    cumulativeDeficitKcal += dailyExpenditure - intakeKcal;
  }
  cumulativeDeficitKcal = Math.round(cumulativeDeficitKcal);

  // Days without food logged were eaten on too, most likely much like the others
  const span = change?.span ?? 0;
  const theoreticalFatLossKg =
    loggedFoodDays > 0 ? Number((((cumulativeDeficitKcal / loggedFoodDays) * Math.max(span, loggedFoodDays)) / KCAL_PER_KG_FAT).toFixed(2)) : 0;
  const actualTrendLossKg = change ? 0 - change.deltaKg : 0;
  const comparable = change !== null && span >= 7 && loggedFoodDays >= 5 && loggedFoodDays >= span * 0.6;

  let alignmentNoteZh = '饮食和体重都记满一周，这里会对比“算出来该瘦多少”和“实际瘦了多少”。';
  let alignmentNoteEn = 'Log food and weight for a week to compare the loss your food predicts with the loss on the scale.';
  if (change && span >= 7 && loggedFoodDays > 0 && !comparable) {
    alignmentNoteZh = `这 ${span} 天里只记了 ${loggedFoodDays} 天饮食，还比不出来。多记几天再看。`;
    alignmentNoteEn = `Only ${loggedFoodDays} of these ${span} days have food logged, too few to compare. Log a few more.`;
  } else if (comparable) {
    const gap = Number((actualTrendLossKg - theoreticalFatLossKg).toFixed(2));
    const kg = (v: number) => formatWeight(Math.abs(v), weightUnit, 2);
    const still = (v: number) => Math.abs(v) < 0.05;
    const should = (v: number) => (still(v) ? '体重不变' : `该${v > 0 ? '瘦' : '重'} ${kg(v)}`);
    const shouldEn = (v: number) => (still(v) ? 'no change' : `a ${v > 0 ? 'loss' : 'gain'} of ${kg(v)}`);
    const did = (v: number) => (still(v) ? '几乎没变' : `${v > 0 ? '瘦了' : '重了'} ${kg(v)}`);
    const didEn = (v: number) => (still(v) ? 'hardly any change' : `a ${v > 0 ? 'loss' : 'gain'} of ${kg(v)}`);
    if (Math.abs(gap) <= 0.45) {
      alignmentNoteZh = `按饮食算${should(theoreticalFatLossKg)}，体重趋势显示${did(actualTrendLossKg)}，两边对得上，说明你记得很准。`;
      alignmentNoteEn = `Your food predicts ${shouldEn(theoreticalFatLossKg)} and the trend shows ${didEn(actualTrendLossKg)}. They agree, so your logging is accurate.`;
    } else if (gap > 0.45) {
      alignmentNoteZh = `按饮食算${should(theoreticalFatLossKg)}，实际${did(actualTrendLossKg)}。你平时的消耗可能比估算高，也可能有一部分是水分。`;
      alignmentNoteEn = `Your food predicts ${shouldEn(theoreticalFatLossKg)}, but the trend shows ${didEn(actualTrendLossKg)}. You may burn more than estimated, or part of it is water.`;
    } else {
      alignmentNoteZh = `按饮食算${should(theoreticalFatLossKg)}，实际${did(actualTrendLossKg)}。常见原因是有几餐没记、酱料和饮料漏了，或者每天的消耗估高了。`;
      alignmentNoteEn = `Your food predicts ${shouldEn(theoreticalFatLossKg)}, but the trend shows ${didEn(actualTrendLossKg)}. Usually a few meals, sauces or drinks went unlogged, or daily burn is set too high.`;
    }
  }

  // 2. Body composition split series (carry forward last measured bodyFatPct, or fallback to profile)
  const sortedLogsWithBf = weightSeries.filter(
    (w) => typeof w.bodyFatPct === 'number' && w.bodyFatPct > 3 && w.bodyFatPct < 60,
  );
  const hasAnyBodyFat =
    sortedLogsWithBf.length > 0 ||
    (profile.bodyFatPct !== null && profile.bodyFatPct > 3 && profile.bodyFatPct < 60);

  const series: BodyCompositionPoint[] = [];
  if (hasAnyBodyFat && weightSeries.length > 0) {
    let lastKnownBf =
      sortedLogsWithBf[0]?.bodyFatPct ??
      (profile.bodyFatPct && profile.bodyFatPct > 3 ? profile.bodyFatPct : 22);

    for (const p of weightSeries) {
      const measured =
        typeof p.bodyFatPct === 'number' && p.bodyFatPct > 3 && p.bodyFatPct < 60;
      if (measured && p.bodyFatPct !== undefined) {
        lastKnownBf = p.bodyFatPct;
      }
      if (p.date >= cutoffIso && p.date <= referenceDateIso) {
        const fatMassKg = Number(((p.trendKg * lastKnownBf) / 100).toFixed(2));
        const leanMassKg = Number((p.trendKg - fatMassKg).toFixed(2));
        series.push({
          date: p.date,
          label: formatMonthDay(p.date),
          trendKg: p.trendKg,
          bodyFatPct: Number(lastKnownBf.toFixed(1)),
          fatMassKg,
          leanMassKg,
          measuredBodyFat: measured,
        });
      }
    }
  }

  const firstComp = series[0] ?? null;
  const lastComp = series[series.length - 1] ?? null;
  // Two readings a day apart say nothing about fat or muscle
  const longEnough = firstComp !== null && lastComp !== null && diffDaysIso(firstComp.date, lastComp.date) >= 7;
  const days = longEnough ? diffDaysIso(firstComp.date, lastComp.date) : 0;

  const latestLeanKg = lastComp ? lastComp.leanMassKg : null;
  const latestFatKg = lastComp ? lastComp.fatMassKg : null;
  const latestBodyFatPct = lastComp ? lastComp.bodyFatPct : null;
  const leanDeltaKg =
    longEnough
      ? Number((lastComp.leanMassKg - firstComp.leanMassKg).toFixed(2))
      : null;
  const fatDeltaKg =
    longEnough
      ? Number((lastComp.fatMassKg - firstComp.fatMassKg).toFixed(2))
      : null;

  let fatLossPurityPct: number | null = null;
  if (
    longEnough &&
    firstComp.trendKg - lastComp.trendKg >= 0.2
  ) {
    const totalDrop = firstComp.trendKg - lastComp.trendKg;
    const fatDrop = Math.max(0, firstComp.fatMassKg - lastComp.fatMassKg);
    fatLossPurityPct = Math.min(100, Math.round((fatDrop / totalDrop) * 100));
  }

  let qualityTone: 'emerald' | 'cyan' | 'amber' = 'cyan';
  let qualityBadgeZh = '还没有体脂数据';
  let coachingInsightZh =
    '称重时顺手填体脂率，就能看出掉的是脂肪还是肌肉。';
  let coachingInsightEn = 'Add body fat when you weigh in to see whether you are losing fat or muscle.';

  if (firstComp && !longEnough) {
    coachingInsightZh = '体脂隔一周以上再比才看得出变化，先接着记。';
    coachingInsightEn = 'Body fat needs at least a week between readings to show a change. Keep logging.';
  }
  if (leanDeltaKg !== null && fatDeltaKg !== null) {
    const fatDeltaTxt = formatWeightDelta(fatDeltaKg, weightUnit, 2);
    const leanDeltaTxt = formatWeightDelta(leanDeltaKg, weightUnit, 2);
    if (fatDeltaKg <= -0.3 && leanDeltaKg >= -0.35) {
      qualityTone = 'emerald';
      qualityBadgeZh =
        fatLossPurityPct !== null
          ? `掉的 ${fatLossPurityPct}% 是脂肪`
          : '掉的主要是脂肪';
      coachingInsightZh = `近 ${days} 天脂肪 ${fatDeltaTxt}，瘦体重 ${leanDeltaTxt}。蛋白质和力量训练保持住就行。`;
      coachingInsightEn = `Fat ${fatDeltaTxt} and lean mass ${leanDeltaTxt} over ${days} days. Keep up the protein and the lifting.`;
    } else if (leanDeltaKg < -0.5) {
      const lost = formatWeight(Math.abs(leanDeltaKg), weightUnit, 2);
      const strength = strengthReport(exerciseLogs, weightLogs, referenceDateIso).verdict;
      const liftedOn = new Set(
        exerciseLogs
          .filter((e) => (e.category === 'strength' || e.lifts?.length) && e.date >= cutoffIso && e.date <= referenceDateIso)
          .map((e) => e.date),
      );
      qualityTone = 'amber';
      qualityBadgeZh = '瘦体重也掉了一些';
      if (strength === 'held' || strength === 'up') {
        // Muscle cannot leave without the lifts noticing; a home scale reads water as lean mass
        coachingInsightZh = `近 ${days} 天瘦体重估计少了 ${lost}，不过你的力量没掉，多半是水分，或者体脂秤的误差。照现在这样练，蛋白质吃够就行。`;
        coachingInsightEn = `Lean mass reads about ${lost} lower over ${days} days, but your lifts held, so most of it is likely water or the scale itself. Keep training as you do and get enough protein.`;
      } else if (liftedOn.size >= (windowDays / 7) * 2) {
        coachingInsightZh = `近 ${days} 天瘦体重估计少了 ${lost}。你练得够多了，先把蛋白质吃够、觉睡够，还掉就少减一点热量。家用体脂秤误差不小，看一个月以上的变化更可靠。`;
        coachingInsightEn = `Lean mass is down about ${lost} over ${days} days. You train enough already, so look at protein and sleep first, then ease the deficit if it goes on. Home body-fat scales are rough, so trust changes over a month or more.`;
      } else {
        coachingInsightZh = `近 ${days} 天瘦体重估计少了 ${lost}。蛋白质先吃够，每周加 2 到 3 次力量训练。家用体脂秤误差不小，看一个月以上的变化更可靠。`;
        coachingInsightEn = `Lean mass is down about ${lost} over ${days} days. Get enough protein first and lift 2 to 3 times a week. Home body-fat scales are rough, so trust changes over a month or more.`;
      }
    } else {
      qualityTone = 'cyan';
      qualityBadgeZh = '变化不大';
      coachingInsightZh = `近 ${days} 天脂肪 ${fatDeltaTxt}，瘦体重 ${leanDeltaTxt}。可以和腰围一起看。`;
      coachingInsightEn = `Fat ${fatDeltaTxt} and lean mass ${leanDeltaTxt} over ${days} days. Read it together with your waist.`;
    }
  }

  return {
    windowDays,
    days,
    cumulativeDeficitKcal,
    loggedFoodDays,
    comparable,
    theoreticalFatLossKg,
    actualTrendLossKg,
    alignmentNoteZh,
    alignmentNoteEn,
    series,
    latestLeanKg,
    latestFatKg,
    latestBodyFatPct,
    leanDeltaKg,
    fatDeltaKg,
    fatLossPurityPct,
    qualityTone,
    qualityBadgeZh,
    coachingInsightZh,
    coachingInsightEn,
  };
}
