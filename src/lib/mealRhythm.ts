import { addDaysIso } from '@/lib/date';
import type { FoodLogEntry, MealType } from '@/types/health';

export interface MealSlotRhythm {
  mealType: MealType;
  labelZh: string;
  color: string;
  avgCalories: number;
  calorieSharePct: number;
  avgProteinG: number;
  avgCarbsG: number;
  avgFatG: number;
  proteinPulseDays: number;
  proteinPulseRatePct: number;
}

export interface MealRhythmAnalysis {
  windowDays: number;
  loggedDays: number;
  slots: MealSlotRhythm[];
  avgDailyCalories: number;
  avgDailyProteinG: number;
  avgProteinPulseMeals: number;
  lateLoadPct: number;
  breakfastLoggedRatePct: number;
  verdictTone: 'emerald' | 'cyan' | 'amber';
  verdictTitle: string;
  verdictAdvice: string;
}

const MEAL_ORDER: { id: MealType; labelZh: string; color: string }[] = [
  { id: 'breakfast', labelZh: '早餐', color: '#f59e0b' },
  { id: 'lunch', labelZh: '午餐', color: '#10b981' },
  { id: 'dinner', labelZh: '晚餐', color: '#06b6d4' },
  { id: 'snack', labelZh: '加餐', color: '#a855f7' },
];

const PROTEIN_PULSE_THRESHOLD_G = 25;

/**
 * Analyze meal-by-meal energy & protein spacing over the trailing window (default 14 days).
 * Based on sports-nutrition MPS (muscle protein synthesis) spacing principles:
 * hitting >= 25g protein across 2-3 meals while avoiding excessive late-night calorie loading.
 */
export function analyzeMealRhythm(
  foodLogs: FoodLogEntry[],
  referenceDateIso: string,
  windowDays = 14,
): MealRhythmAnalysis {
  const cutoffIso = addDaysIso(referenceDateIso, -(windowDays - 1));
  const inWindow = foodLogs.filter(
    (f) => f.date >= cutoffIso && f.date <= referenceDateIso,
  );

  // Group entries by date -> mealType
  const byDate = new Map<
    string,
    Record<MealType, { calories: number; protein: number; carbs: number; fat: number }>
  >();

  for (const entry of inWindow) {
    let day = byDate.get(entry.date);
    if (!day) {
      day = {
        breakfast: { calories: 0, protein: 0, carbs: 0, fat: 0 },
        lunch: { calories: 0, protein: 0, carbs: 0, fat: 0 },
        dinner: { calories: 0, protein: 0, carbs: 0, fat: 0 },
        snack: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      };
      byDate.set(entry.date, day);
    }
    const slot = day[entry.mealType];
    slot.calories += entry.calories;
    slot.protein += entry.protein;
    slot.carbs += entry.carbs;
    slot.fat += entry.fat;
  }

  const loggedDays = byDate.size;

  if (loggedDays === 0) {
    return {
      windowDays,
      loggedDays: 0,
      slots: MEAL_ORDER.map((m) => ({
        mealType: m.id,
        labelZh: m.labelZh,
        color: m.color,
        avgCalories: 0,
        calorieSharePct: 0,
        avgProteinG: 0,
        avgCarbsG: 0,
        avgFatG: 0,
        proteinPulseDays: 0,
        proteinPulseRatePct: 0,
      })),
      avgDailyCalories: 0,
      avgDailyProteinG: 0,
      avgProteinPulseMeals: 0,
      lateLoadPct: 0,
      breakfastLoggedRatePct: 0,
      verdictTone: 'cyan',
      verdictTitle: '等待首日饮食数据',
      verdictAdvice: '记下今天任意一餐后，系统将自动解析你的三餐热量分配与优质蛋白脉冲节奏。',
    };
  }

  let totalKcal = 0;
  let totalProtein = 0;
  let totalPulseMeals = 0;
  let breakfastLoggedDays = 0;

  const totals: Record<
    MealType,
    { calories: number; protein: number; carbs: number; fat: number; pulseDays: number }
  > = {
    breakfast: { calories: 0, protein: 0, carbs: 0, fat: 0, pulseDays: 0 },
    lunch: { calories: 0, protein: 0, carbs: 0, fat: 0, pulseDays: 0 },
    dinner: { calories: 0, protein: 0, carbs: 0, fat: 0, pulseDays: 0 },
    snack: { calories: 0, protein: 0, carbs: 0, fat: 0, pulseDays: 0 },
  };

  for (const day of byDate.values()) {
    if (day.breakfast.calories > 0) breakfastLoggedDays += 1;
    for (const m of MEAL_ORDER) {
      const s = day[m.id];
      totals[m.id].calories += s.calories;
      totals[m.id].protein += s.protein;
      totals[m.id].carbs += s.carbs;
      totals[m.id].fat += s.fat;
      totalKcal += s.calories;
      totalProtein += s.protein;
      if (s.protein >= PROTEIN_PULSE_THRESHOLD_G) {
        totals[m.id].pulseDays += 1;
        totalPulseMeals += 1;
      }
    }
  }

  const denomKcal = Math.max(1, totalKcal);
  const rawShares = MEAL_ORDER.map((m) =>
    Math.round((totals[m.id].calories / denomKcal) * 100),
  );
  // Adjust largest slot by residual rounding error so displayed shares total 100%
  const shareSum = rawShares.reduce((a, b) => a + b, 0);
  if (totalKcal > 0 && shareSum !== 100) {
    let maxIdx = 0;
    for (let i = 1; i < rawShares.length; i++) {
      if (rawShares[i] > rawShares[maxIdx]) maxIdx = i;
    }
    rawShares[maxIdx] = Math.max(0, rawShares[maxIdx] + (100 - shareSum));
  }

  const slots: MealSlotRhythm[] = MEAL_ORDER.map((m, idx) => ({
    mealType: m.id,
    labelZh: m.labelZh,
    color: m.color,
    avgCalories: Math.round(totals[m.id].calories / loggedDays),
    calorieSharePct: rawShares[idx],
    avgProteinG: Number((totals[m.id].protein / loggedDays).toFixed(1)),
    avgCarbsG: Number((totals[m.id].carbs / loggedDays).toFixed(1)),
    avgFatG: Number((totals[m.id].fat / loggedDays).toFixed(1)),
    proteinPulseDays: totals[m.id].pulseDays,
    proteinPulseRatePct: Math.round((totals[m.id].pulseDays / loggedDays) * 100),
  }));

  const avgDailyCalories = Math.round(totalKcal / loggedDays);
  const avgDailyProteinG = Number((totalProtein / loggedDays).toFixed(1));
  const avgProteinPulseMeals = Number((totalPulseMeals / loggedDays).toFixed(1));
  const lateLoadPct =
    (slots.find((s) => s.mealType === 'dinner')?.calorieSharePct ?? 0) +
    (slots.find((s) => s.mealType === 'snack')?.calorieSharePct ?? 0);
  const breakfastLoggedRatePct = Math.round((breakfastLoggedDays / loggedDays) * 100);

  let verdictTone: 'emerald' | 'cyan' | 'amber' = 'emerald';
  let verdictTitle = '三餐节奏均衡 · 保肌蛋白分布优秀';
  let verdictAdvice = `近 ${loggedDays} 个记录日平均每天有 ${avgProteinPulseMeals} 餐蛋白质 ≥25g，晚间热量占比 ${lateLoadPct}% 处于舒适区间，非常利于减脂期稳血糖与留住肌肉。`;

  if (lateLoadPct > 52) {
    verdictTone = 'amber';
    verdictTitle = '晚间热量偏重 · 建议前移至早午餐';
    verdictAdvice = `晚餐+加餐合计占全天 ${lateLoadPct}% 热量，容易诱发夜间波动与次日轻度储水；试着把 150~200 kcal 优质蛋白与碳水挪到早餐或午餐，下午会明显更抗饿。`;
  } else if (avgProteinPulseMeals < 1.8) {
    verdictTone = 'cyan';
    verdictTitle = '蛋白脉冲偏分散 · 可集中补足单餐蛋白';
    verdictAdvice = `目前日均仅 ${avgProteinPulseMeals} 餐达到 25g 肌肉合成阈值，建议早/午/晚至少两餐配齐一份高蛋白主菜（如鸡胸肉丸、鱼虾、鸡蛋+无糖豆浆），饱腹感翻倍。`;
  }

  return {
    windowDays,
    loggedDays,
    slots,
    avgDailyCalories,
    avgDailyProteinG,
    avgProteinPulseMeals,
    lateLoadPct,
    breakfastLoggedRatePct,
    verdictTone,
    verdictTitle,
    verdictAdvice,
  };
}
