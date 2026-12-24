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
 * Analyzes 14-day trend velocity, calorie adherence, and sleep recovery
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
      badgeLabel: '还在积累',
      headline: '再称几次就能判断了',
      explanation: '最近 14 天称重不到 4 次，还分不清是水分波动还是真的瘦了。',
      rate14dKgPerWeek: null,
      adherencePct14d,
      poorSleepNights14d,
      actionSteps: [
        '每周称 3 到 4 次，早上空腹称',
        '一天差半公斤多半是水分，看趋势线就好',
        '先把蛋白质吃够，不急着少吃',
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
      badgeLabel: '有点快',
      headline: `每周掉 ${Math.abs(rate14dKgPerWeek)} kg，比建议的快`,
      explanation:
        '一周掉超过体重的 1%，容易连肌肉一起掉，也更容易饿。可以多吃一点。',
      rate14dKgPerWeek,
      adherencePct14d,
      poorSleepNights14d,
      actionSteps: [
        '蛋白质吃到每公斤体重 1.8 到 2 克，每周练 3 次力量',
        '每天多吃 120 千卡左右，会没那么饿、没那么累',
        '周末可以有一天吃到不增不减的量，主食多一点',
      ],
    };
  }

  // Case 2: Golden fat-loss window (-0.20 to -0.85 kg/wk)
  if (profile.weeklyRateKg < 0 && rate14dKgPerWeek <= -0.2) {
    return {
      status: 'optimal',
      badgeLabel: '速度正好',
      headline: `每周掉 ${Math.abs(rate14dKgPerWeek)} kg，速度正好`,
      explanation: `近 14 天里，有记录的日子 ${adherencePct14d}% 吃在目标以内。照现在这样就好。`,
      rate14dKgPerWeek,
      adherencePct14d,
      poorSleepNights14d,
      actionSteps: [
        '吃的量不用动，别因为着急再砍 300 千卡',
        '两周量一次腰围，有时候腰先瘦，体重后掉',
        '尽量睡够 7 个半小时，睡不够第二天体重会虚高',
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
      badgeLabel: '可能是水分',
      headline: '吃得没问题，体重不动多半是水分',
      explanation: `近 14 天有记录的日子 ${adherencePct14d}% 吃在目标以内，但有 ${poorSleepNights14d} 晚没睡够，也可能吃咸了。脂肪可能在减，只是被多存的水盖住了。`,
      rate14dKgPerWeek,
      adherencePct14d,
      poorSleepNights14d,
      actionSteps: [
        '先别少吃。连着三天睡够、吃淡一点、正常喝水',
        '量一下腰围，腰小了就说明在瘦',
        '过四五天再看趋势线',
      ],
    };
  }

  // Case 4: True plateau or adherence drift
  return {
    status: 'plateau',
    badgeLabel: '停住了',
    headline: `近 14 天基本没动（每周 ${rate14dKgPerWeek > 0 ? '+' : ''}${rate14dKgPerWeek} kg）`,
    explanation:
      adherencePct14d < 70
        ? `近 14 天有记录的日子只有 ${adherencePct14d}% 吃在目标以内。最容易漏记的是外卖酱汁、咖啡里的奶和周末聚餐。`
        : '人瘦了，消耗也会跟着降，平时动得也可能变少。多走几步比再少吃更好坚持。',
    rate14dKgPerWeek,
    adherencePct14d,
    poorSleepNights14d,
    actionSteps: [
      '每天多走 1,500 步，约多消耗 60 到 70 千卡，不会更饿',
      '查一查沙拉酱、坚果、炒菜油和带奶的饮料',
      '已经连着减了 8 周以上的话，可以先按不增不减的量吃一两周再继续',
    ],
  };
}
