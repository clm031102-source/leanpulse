import type { FoodLogEntry, SleepLogEntry, UserProfile, WeightLogEntry } from '@/types/health';
import { addDaysIso } from '@/lib/date';
import { calculateDailyTargetPlan, computeWeightTrendSeries } from '@/lib/nutrition';

export type PlateauStatus = 'calibrating' | 'optimal' | 'water-mask' | 'plateau' | 'too-fast';

export interface PlateauDiagnosis {
  status: PlateauStatus;
  badgeLabel: string;
  headline: string;
  explanation: string;
  rate14dKgPerWeek: number | null;
  adherencePct14d: number;
  poorSleepNights14d: number;
  actionSteps: string[];
}

/**
 * Analyzes 14-day EMA trend velocity, calorie adherence, and sleep recovery
 * to diagnose true metabolic plateaus vs temporary water-retention masks.
 */
export function diagnoseFatLossPlateau(params: {
  profile: UserProfile;
  weightLogs: WeightLogEntry[];
  foodLogs: FoodLogEntry[];
  sleepLogs: SleepLogEntry[];
  referenceDateIso: string;
}): PlateauDiagnosis {
  const { profile, weightLogs, foodLogs, sleepLogs, referenceDateIso } = params;
  const series = computeWeightTrendSeries(weightLogs);
  const start14 = addDaysIso(referenceDateIso, -13);
  const recentWeights = series.filter((p) => p.date >= start14 && p.date <= referenceDateIso);

  const recentSleeps = sleepLogs.filter((s) => s.date >= start14 && s.date <= referenceDateIso);
  const poorSleepNights14d = recentSleeps.filter((s) => s.hours < 6.5).length;

  const latestWeight = series[series.length - 1]?.trendKg ?? profile.startWeightKg;

  // Compute 14-day calorie adherence (days logged within +12% of budget)
  const calByDate = new Map<string, number>();
  for (const f of foodLogs) {
    if (f.date >= start14 && f.date <= referenceDateIso) {
      calByDate.set(f.date, (calByDate.get(f.date) ?? 0) + f.calories);
    }
  }

  let loggedDays = 0;
  let onBudgetDays = 0;
  for (let i = 0; i < 14; i++) {
    const d = addDaysIso(start14, i);
    const kcal = calByDate.get(d) ?? 0;
    if (kcal >= 500) {
      loggedDays++;
      const target = calculateDailyTargetPlan(profile, latestWeight, d, 0).targetCalories;
      if (kcal <= target * 1.12) {
        onBudgetDays++;
      }
    }
  }
  const adherencePct14d = loggedDays > 0 ? Math.round((onBudgetDays / loggedDays) * 100) : 0;

  if (recentWeights.length < 4) {
    return {
      status: 'calibrating',
      badgeLabel: '观察积累中',
      headline: '继续规律称重，建立 14 天趋势基线',
      explanation: '最近 14 天称重次数少于 4 次，暂时无法区分短期水分波动与真实脂肪变化。',
      rate14dKgPerWeek: null,
      adherencePct14d,
      poorSleepNights14d,
      actionSteps: [
        '建议每周至少晨起空腹称重 3–4 次',
        '单日波动 ±0.5kg 属于正常水分变化，重点盯青色 EMA 曲线',
        '先守住每日蛋白质目标，不必急于削减热量',
      ],
    };
  }

  const first = recentWeights[0];
  const last = recentWeights[recentWeights.length - 1];
  const spanDays = Math.max(
    1,
    Math.round(
      (new Date(last.date).getTime() - new Date(first.date).getTime()) / 86_400_000,
    ),
  );
  const rate14dKgPerWeek = Number((((last.trendKg - first.trendKg) / spanDays) * 7).toFixed(2));
  const maxSafeLossPerWeek = Number((latestWeight * 0.01).toFixed(2)); // ~1% body weight/week

  // Case 1: Losing faster than 1% body weight / week -> warn about muscle retention
  if (profile.weeklyRateKg < 0 && rate14dKgPerWeek < -Math.max(0.85, maxSafeLossPerWeek)) {
    return {
      status: 'too-fast',
      badgeLabel: '偏快 · 注意保肌',
      headline: `近 14 天周均下降 ${Math.abs(rate14dKgPerWeek)} kg，速率略高于舒适上限`,
      explanation:
        '短期快速掉秤虽然爽，但长期超过体重 1%/周容易伴随肌肉流失与反弹食欲，建议适度回补优质碳水与蛋白。',
      rate14dKgPerWeek,
      adherencePct14d,
      poorSleepNights14d,
      actionSteps: [
        '每日蛋白质确保达到 1.8–2.0 g/kg，优先配合每周 3 次抗阻训练',
        '可将每日热量预算上调 +120 kcal，减缓饥饿与疲劳感',
        '周末可安排 1 天维持热量高碳日（Refeed）恢复训练表现',
      ],
    };
  }

  // Case 2: Golden fat-loss window (-0.20 to -0.85 kg/wk)
  if (profile.weeklyRateKg < 0 && rate14dKgPerWeek <= -0.2) {
    return {
      status: 'optimal',
      badgeLabel: '黄金燃脂区间',
      headline: `近 14 天稳健下降 ${Math.abs(rate14dKgPerWeek)} kg/周，无需任何激进调整`,
      explanation: `当前节奏完美匹配可持续减脂速率（14日控卡达成率 ${adherencePct14d}%），脂肪正在稳定燃烧且不易引发代谢补偿。`,
      rate14dKgPerWeek,
      adherencePct14d,
      poorSleepNights14d,
      actionSteps: [
        '维持现行每日热量与碳循环节奏，千万不要因为心急再砍 300 kcal',
        '持续记录腰围变化，体态紧致度往往比体重数字更惊艳',
        '保证每晚 7.5 小时睡眠，让减脂成果在晨重上顺滑兑现',
      ],
    };
  }

  // Case 3: Slow/flat scale BUT high adherence + poor sleep/water retention -> Water Mask!
  const recentBloatedCount = recentWeights.filter(
    (w) => w.mood === 'bloated' || w.mood === 'tired',
  ).length;
  if (adherencePct14d >= 75 && (poorSleepNights14d >= 3 || recentBloatedCount >= 3)) {
    return {
      status: 'water-mask',
      badgeLabel: '疑似水肿遮蔽 (假性平台)',
      headline: '热量执行到位，近期持平大概率是皮质醇/钠水肿暂时掩盖了掉脂',
      explanation: `你近 14 天控卡达成率高达 ${adherencePct14d}%，但出现 ${poorSleepNights14d} 次睡眠不足或高盐水肿。脂肪可能已在减少，只是水分尚未排出（Whoosh 效应前夜）。`,
      rate14dKgPerWeek,
      adherencePct14d,
      poorSleepNights14d,
      actionSteps: [
        '先不要砍热量！连续 3 天睡满 7.5h + 清淡控钠 + 喝够 2.5L 水',
        '检查近期腰围是否已经缩小，围度比单周体重更诚实',
        '4–5 天后再观察 EMA 趋势线，经常会迎来突然掉秤 0.8kg 的惊喜',
      ],
    };
  }

  // Case 4: True plateau or adherence drift
  return {
    status: 'plateau',
    badgeLabel: '平台微调窗口',
    headline: `近 14 天趋势变化 ${rate14dKgPerWeek > 0 ? '+' : ''}${rate14dKgPerWeek} kg/周，建议温和破局`,
    explanation:
      adherencePct14d < 70
        ? `近 14 天控卡达成率约 ${adherencePct14d}%，常见隐形热量来自外卖酱汁、咖啡奶泡或周末聚餐。`
        : '身体可能出现了轻度 NEAT 活动量下降或代谢适应，温和提高步数或安排 2 天维持热量重设（Diet Break）比硬饿更有效。',
    rate14dKgPerWeek,
    adherencePct14d,
    poorSleepNights14d,
    actionSteps: [
      '优先将日均步数提高 +1,500 步（约多消耗 70–90 kcal 且不增饥饿）',
      '排查隐形热量：沙拉酱、坚果抓把、烹饪油与含奶饮品',
      '若已连续严格控卡超 8 周，可安排 2 天维持热量高碳日（Refeed）重启瘦素水平',
    ],
  };
}
