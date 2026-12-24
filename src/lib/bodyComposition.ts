import { addDaysIso, formatMonthDay, toLocalIsoDate } from '@/lib/date';
import {
  calculateDailyTargetPlan,
  computeWeightTrendSeries,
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
  /** Trailing 30d cumulative calorie deficit (TDEE + exercise - intake) */
  cumulativeDeficitKcal: number;
  loggedFoodDays: number;
  /** Theoretical pure fat equivalent at 7700 kcal / kg */
  theoreticalFatLossKg: number;
  /** Actual EMA trend change across the same period (positive = weight dropped) */
  actualTrendLossKg: number;
  /** Difference between actual loss and theoretical fat burn */
  alignmentNoteZh: string;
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
  const cutoffIso = addDaysIso(referenceDateIso, -(windowDays - 1));
  const recentWeights = weightSeries.filter(
    (p) => p.date >= cutoffIso && p.date <= referenceDateIso,
  );
  const latestWeightKg =
    weightSeries[weightSeries.length - 1]?.trendKg ?? profile.startWeightKg;

  // 1. Cumulative 30d energy deficit across logged food days
  const foodByDate = new Map<string, number>();
  for (const f of foodLogs) {
    if (f.date >= cutoffIso && f.date <= referenceDateIso) {
      foodByDate.set(f.date, (foodByDate.get(f.date) ?? 0) + f.calories);
    }
  }
  const exByDate = new Map<string, number>();
  for (const e of exerciseLogs) {
    if (e.date >= cutoffIso && e.date <= referenceDateIso) {
      exByDate.set(e.date, (exByDate.get(e.date) ?? 0) + e.caloriesBurned);
    }
  }

  let cumulativeDeficitKcal = 0;
  let loggedFoodDays = 0;
  for (const [date, intakeKcal] of foodByDate.entries()) {
    // Skip the day still in progress: its uneaten meals are not a deficit
    if (intakeKcal <= 0 || date >= todayIso) continue;
    loggedFoodDays += 1;
    const exBurn = exByDate.get(date) ?? 0;
    const dayPlan = calculateDailyTargetPlan(profile, latestWeightKg, date, exBurn);
    // Daily expenditure = active TDEE + net exercise allowance aligned with budget engine
    const dailyExpenditure = dayPlan.activeTdee + dayPlan.exerciseBonus;
    cumulativeDeficitKcal += dailyExpenditure - intakeKcal;
  }

  cumulativeDeficitKcal = Math.round(cumulativeDeficitKcal);
  const theoreticalFatLossKg = Number(
    (cumulativeDeficitKcal / KCAL_PER_KG_FAT).toFixed(2),
  );

  const actualTrendLossKg =
    recentWeights.length >= 2
      ? Number(
          (
            recentWeights[0].trendKg -
            recentWeights[recentWeights.length - 1].trendKg
          ).toFixed(2),
        )
      : 0;

  let alignmentNoteZh = '记录 3 天以上饮食与体重后，即可比对理论热缺口燃脂与实际体重趋势。';
  if (loggedFoodDays >= 3 && recentWeights.length >= 2) {
    const gap = Number((actualTrendLossKg - theoreticalFatLossKg).toFixed(2));
    const theoTxt = formatWeight(theoreticalFatLossKg, weightUnit, 2);
    const actualTxt = formatWeight(actualTrendLossKg, weightUnit, 2);
    if (Math.abs(gap) <= 0.45) {
      alignmentNoteZh = `理论热缺口燃脂 ${theoTxt} 与实测趋势减重 ${actualTxt} 高度吻合，热量记录非常精准！`;
    } else if (gap > 0.45) {
      alignmentNoteZh = `实测减重（${actualTxt}）快于理论缺口（${theoTxt}），说明你的日常 NEAT 活动消耗高于公式估算或伴随消水肿。`;
    } else {
      alignmentNoteZh = `理论缺口已累积 ${theoTxt} 燃脂能量，但秤面仅降 ${actualTxt}，常因隐性酱料/饮品漏记或肌肉充水掩盖，建议核对自适应 TDEE。`;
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

  const latestLeanKg = lastComp ? lastComp.leanMassKg : null;
  const latestFatKg = lastComp ? lastComp.fatMassKg : null;
  const latestBodyFatPct = lastComp ? lastComp.bodyFatPct : null;
  const leanDeltaKg =
    firstComp && lastComp && series.length >= 2
      ? Number((lastComp.leanMassKg - firstComp.leanMassKg).toFixed(2))
      : null;
  const fatDeltaKg =
    firstComp && lastComp && series.length >= 2
      ? Number((lastComp.fatMassKg - firstComp.fatMassKg).toFixed(2))
      : null;

  let fatLossPurityPct: number | null = null;
  if (
    firstComp &&
    lastComp &&
    series.length >= 2 &&
    firstComp.trendKg - lastComp.trendKg >= 0.2
  ) {
    const totalDrop = firstComp.trendKg - lastComp.trendKg;
    const fatDrop = Math.max(0, firstComp.fatMassKg - lastComp.fatMassKg);
    fatLossPurityPct = Math.min(100, Math.round((fatDrop / totalDrop) * 100));
  }

  let qualityTone: 'emerald' | 'cyan' | 'amber' = 'cyan';
  let qualityBadgeZh = '体成分数据积累中';
  let coachingInsightZh =
    '称重时顺手填入体脂率（或上传体脂秤截图给 AI 助手），即可追踪减脂期「纯脂减少」与「瘦体重保肌」曲线。';

  if (leanDeltaKg !== null && fatDeltaKg !== null) {
    const fatDeltaTxt = formatWeightDelta(fatDeltaKg, weightUnit, 2);
    const leanDeltaTxt = formatWeightDelta(leanDeltaKg, weightUnit, 2);
    if (fatDeltaKg <= -0.3 && leanDeltaKg >= -0.35) {
      qualityTone = 'emerald';
      qualityBadgeZh =
        fatLossPurityPct !== null
          ? `高质量保肌减脂 · 纯脂占比 ${fatLossPurityPct}%`
          : '高质量保肌减脂';
      coachingInsightZh = `近 ${windowDays} 天脂肪净变 ${fatDeltaTxt}，而瘦体重变化仅 ${leanDeltaTxt}，几乎全部减在纯脂肪上！继续保持每公斤体重 ${profile.proteinPerKg.toFixed(1)}g 蛋白与规律抗阻。`;
    } else if (leanDeltaKg < -0.5) {
      qualityTone = 'amber';
      qualityBadgeZh = '瘦体重微降 · 建议拉高蛋白';
      coachingInsightZh = `近 ${windowDays} 天瘦体重估算下降 ${formatWeight(Math.abs(leanDeltaKg), weightUnit, 2)}，建议确保每日蛋白质达标并加入每周 2~3 次力量训练，防止基础代谢下滑。`;
    } else {
      qualityTone = 'cyan';
      qualityBadgeZh = '体成分平稳塑形中';
      coachingInsightZh = `近 ${windowDays} 天脂肪变化 ${fatDeltaTxt}、瘦体重变化 ${leanDeltaTxt}，可结合腰围与蛋白脉冲持续跟踪。`;
    }
  }

  return {
    windowDays,
    cumulativeDeficitKcal,
    loggedFoodDays,
    theoreticalFatLossKg,
    actualTrendLossKg,
    alignmentNoteZh,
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
  };
}
