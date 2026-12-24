import { formatMonthDay } from '@/lib/date';
import type { MealType } from '@/types/health';
import type { AdaptiveTdeeReport, WeeklyCaloriePool } from '@/lib/nutrition';

/**
 * Picks the one thing worth doing now. The dashboard used to show a dozen cards of equal
 * weight and leave the user to work out what mattered.
 */
export type NextStepAction =
  | { type: 'weigh' }
  | { type: 'log-meal'; mealType: MealType }
  | { type: 'meal-ideas'; mealType: MealType }
  | { type: 'water'; ml: number }
  | { type: 'calibrate' }
  | { type: 'walk' }
  | { type: 'none' };

export interface NextStep {
  id: string;
  titleZh: string;
  titleEn: string;
  whyZh: string;
  whyEn: string;
  action: NextStepAction;
  priority: number;
}

export interface NextStepInput {
  isToday: boolean;
  nowMinutes: number;
  targetKcal: number;
  eatenKcal: number;
  targetProtein: number;
  eatenProtein: number;
  loggedMeals: Set<MealType>;
  waterMl: number;
  waterTargetMl: number;
  steps: number;
  stepTarget: number;
  weighedToday: boolean;
  daysSinceWeighIn: number | null;
  /** The last day before today with food in it */
  lastFoodDate?: string | null;
  daysSinceFood?: number | null;
  /** Hours into a hand-started fast, with its target */
  fast: { hours: number; targetHours: number } | null;
  pool: WeeklyCaloriePool;
  checkIn: AdaptiveTdeeReport['weeklyCheckIn'];
}

const MEAL_SHARE: Record<'breakfast' | 'lunch' | 'dinner', number> = {
  breakfast: 0.27,
  lunch: 0.38,
  dinner: 0.35,
};
const MEAL_ZH: Record<MealType, string> = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' };
const MEAL_EN: Record<MealType, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

/** A protein amount as food you can picture */
export function proteinAsFood(g: number): { zh: string; en: string } {
  if (g <= 9) return { zh: '一个鸡蛋', en: 'one egg' };
  if (g <= 17) return { zh: '一杯希腊酸奶', en: 'a cup of Greek yogurt' };
  if (g <= 28) return { zh: '一勺蛋白粉，或 10 只虾', en: 'a scoop of whey, or 10 shrimp' };
  if (g <= 45) return { zh: '一块 150 克的鸡胸肉', en: 'a 150 g chicken breast' };
  return { zh: '一块鸡胸肉，再加一杯酸奶', en: 'a chicken breast plus a cup of yogurt' };
}

function fmtHours(h: number): { zh: string; en: string } {
  const total = Math.max(1, Math.round(h * 60));
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return {
    zh: `${hh ? `${hh} 小时` : ''}${mm ? `${hh ? ' ' : ''}${mm} 分钟` : ''}`,
    en: `${hh ? `${hh} h` : ''}${mm ? `${hh ? ' ' : ''}${mm} min` : ''}`,
  };
}

/** How much of what is left belongs to this meal, given the meals still to come */
export function kcalForMeal(remaining: number, meal: 'breakfast' | 'lunch' | 'dinner', logged: Set<MealType>): number {
  const order = ['breakfast', 'lunch', 'dinner'] as const;
  const open = order.slice(order.indexOf(meal)).filter((m) => m === meal || !logged.has(m));
  const total = open.reduce((s, m) => s + MEAL_SHARE[m], 0);
  return Math.max(0, Math.round((remaining * MEAL_SHARE[meal]) / total / 10) * 10);
}

export function getNextSteps(input: NextStepInput): NextStep[] {
  if (!input.isToday) return [];
  const { nowMinutes: now, loggedMeals } = input;
  const out: NextStep[] = [];
  const remaining = Math.round(input.targetKcal - input.eatenKcal);
  const proteinLeft = Math.max(0, Math.round(input.targetProtein - input.eatenProtein));
  const h = now / 60;

  const away = loggedMeals.size === 0 && input.lastFoodDate && (input.daysSinceFood ?? 0) >= 7;
  if (away) {
    const day = formatMonthDay(input.lastFoodDate!);
    out.push({
      id: 'back',
      titleZh: '回来就好，从今天接着记',
      titleEn: 'Good to have you back',
      whyZh: `上次记到 ${day}。中间的不用补，${input.weighedToday ? '吃的时候说一句就行。' : '称一下体重，趋势会自己接上。'}`,
      whyEn: `You last logged on ${day}. No need to fill the gap; ${input.weighedToday ? 'just say what you eat next.' : 'step on the scale and the trend picks up from there.'}`,
      action: input.weighedToday ? { type: 'log-meal', mealType: h < 10.5 ? 'breakfast' : h < 14.5 ? 'lunch' : h < 17 ? 'snack' : 'dinner' } : { type: 'weigh' },
      priority: 95,
    });
  }

  if (!away && !input.weighedToday && h >= 4.5 && h < 11 && loggedMeals.size === 0 && (input.daysSinceWeighIn ?? 9) >= 1) {
    out.push({
      id: 'weigh',
      titleZh: '先称一下体重',
      titleEn: 'Step on the scale first',
      whyZh: '起床后、吃东西前称最准。一周称三四次就够画出趋势。',
      whyEn: 'Before breakfast is most reliable. Three or four times a week is enough for a trend.',
      action: { type: 'weigh' },
      priority: 90,
    });
  }

  if (input.fast) {
    const left = input.fast.targetHours - input.fast.hours;
    if (left > 0 && left <= 4) {
      const t = fmtHours(left);
      out.push({
        id: 'fast-wait',
        titleZh: `再等 ${t.zh}，断食满 ${input.fast.targetHours} 小时`,
        titleEn: `${t.en} left of your ${input.fast.targetHours}-hour fast`,
        whyZh: '水和黑咖啡都可以喝。如果头晕或心慌，现在就吃。',
        whyEn: 'Water and black coffee are fine. If you feel dizzy or shaky, eat now.',
        action: { type: 'water', ml: 250 },
        priority: 85,
      });
    } else if (left <= 0) {
      out.push({
        id: 'fast-done',
        titleZh: `断食满 ${input.fast.targetHours} 小时了，可以吃饭了`,
        titleEn: `${input.fast.targetHours} hours done. Time to eat`,
        whyZh: '记下这一餐，断食会自动结束。',
        whyEn: 'Log this meal and the fast ends by itself.',
        action: { type: 'log-meal', mealType: h < 10.5 ? 'breakfast' : h < 15 ? 'lunch' : 'dinner' },
        priority: 88,
      });
    }
  }

  const due: 'breakfast' | 'lunch' | 'dinner' | null =
    h >= 6 && h < 10.5 ? 'breakfast' : h >= 10.75 && h < 14.5 ? 'lunch' : h >= 16 && h < 21 ? 'dinner' : null;
  const waiting = input.fast !== null && input.fast.hours < input.fast.targetHours;
  if (due && !loggedMeals.has(due) && !waiting && remaining > 150) {
    const kcal = kcalForMeal(remaining, due, loggedMeals);
    const share = Math.min(proteinLeft, Math.max(20, Math.round((proteinLeft * kcal) / Math.max(1, remaining))));
    const food = proteinAsFood(share);
    out.push({
      id: `meal-${due}`,
      titleZh: `${MEAL_ZH[due]}可以吃到 ${kcal.toLocaleString()} 千卡`,
      titleEn: `${MEAL_EN[due]} can run to ${kcal.toLocaleString()} kcal`,
      whyZh:
        proteinLeft > 8
          ? `其中蛋白质留 ${share} 克，差不多是${food.zh}。`
          : '蛋白质已经够了，这餐多吃点蔬菜和喜欢的主食。',
      whyEn:
        proteinLeft > 8
          ? `Keep ${share} g of that for protein, about ${food.en}.`
          : 'Protein is covered. Fill this one with vegetables and a carb you like.',
      action: { type: 'meal-ideas', mealType: due },
      priority: due === 'breakfast' ? 70 : 80,
    });
  }

  if (remaining < -100) {
    const over = Math.abs(remaining);
    const days = input.pool.daysRemaining;
    out.push({
      id: 'over',
      titleZh: `今天多吃了 ${over.toLocaleString()} 千卡，不用补偿`,
      titleEn: `${over.toLocaleString()} kcal over today. Nothing to make up for`,
      whyZh:
        days > 0 && input.pool.bankedKcal < 0
          ? `摊到这周剩下的 ${days} 天，每天吃到 ${input.pool.suggestedDailyForRestOfWeek.toLocaleString()} 千卡左右就平了。`
          : '明天照常吃。明早体重涨一点多半是水分。',
      whyEn:
        days > 0 && input.pool.bankedKcal < 0
          ? `Spread over the ${days} days left this week, about ${input.pool.suggestedDailyForRestOfWeek.toLocaleString()} kcal a day evens it out.`
          : 'Eat normally tomorrow. A higher number in the morning is mostly water.',
      action: { type: 'walk' },
      priority: 78,
    });
  }

  if (h >= 19.5 && proteinLeft >= 15 && remaining > 100) {
    const food = proteinAsFood(proteinLeft);
    out.push({
      id: 'protein-late',
      titleZh: `蛋白质还差 ${proteinLeft} 克`,
      titleEn: `${proteinLeft} g of protein to go`,
      whyZh: `差不多是${food.zh}。减脂时蛋白质吃够，掉的才更多是脂肪。`,
      whyEn: `About ${food.en}. Enough protein keeps the loss coming from fat.`,
      action: { type: 'meal-ideas', mealType: 'snack' },
      priority: 74,
    });
  }

  // Drinking pace from 7:30 to 21:30
  const pace = Math.min(1, Math.max(0, (now - 450) / 840));
  const waterGap = Math.round(input.waterTargetMl * pace - input.waterMl);
  if (waterGap >= 450 && h < 22) {
    out.push({
      id: 'water',
      titleZh: '喝杯水',
      titleEn: 'Have a glass of water',
      whyZh: `到这个点一般喝了 ${Math.round((input.waterTargetMl * pace) / 100) * 100} 毫升，你现在是 ${input.waterMl}。`,
      whyEn: `On pace would be ${Math.round((input.waterTargetMl * pace) / 100) * 100} ml by now. You are at ${input.waterMl}.`,
      action: { type: 'water', ml: 300 },
      priority: 55 + Math.min(12, waterGap / 100),
    });
  }

  if (input.checkIn?.eligible) {
    const c = input.checkIn;
    out.push({
      id: 'calibrate',
      titleZh: `每天的目标可以改成 ${c.proposedCalories.toLocaleString()} 千卡`,
      titleEn: `Your daily target could move to ${c.proposedCalories.toLocaleString()} kcal`,
      whyZh: `按近三周的饮食和体重倒推，你每天实际消耗约 ${c.observedTdee.toLocaleString()} 千卡。`,
      whyEn: `Your last three weeks of food and weight point to about ${c.observedTdee.toLocaleString()} kcal burned a day.`,
      action: { type: 'calibrate' },
      priority: 50,
    });
  }

  if (h >= 17 && h < 22 && input.steps > 0 && input.steps < input.stepTarget * 0.7) {
    const left = input.stepTarget - input.steps;
    const mins = Math.min(45, Math.max(10, Math.round(left / 100 / 5) * 5));
    out.push({
      id: 'walk',
      titleZh: `饭后走 ${mins} 分钟`,
      titleEn: `Walk ${mins} minutes after dinner`,
      whyZh: `今天走了 ${input.steps.toLocaleString()} 步，离目标还有 ${left.toLocaleString()} 步。`,
      whyEn: `${input.steps.toLocaleString()} steps so far, ${left.toLocaleString()} to your goal.`,
      action: { type: 'walk' },
      priority: 45,
    });
  }

  out.sort((a, b) => b.priority - a.priority);
  if (out.length === 0) {
    const late = h >= 20.5 || h < 4.5;
    out.push(
      late && loggedMeals.size > 0
        ? {
            id: 'done',
            titleZh: '今天可以收工了',
            titleEn: 'That is today done',
            whyZh: `吃了 ${Math.round(input.eatenKcal).toLocaleString()} 千卡，蛋白质 ${Math.round(input.eatenProtein)} 克。早点睡，睡眠不足时更容易饿。`,
            whyEn: `${Math.round(input.eatenKcal).toLocaleString()} kcal and ${Math.round(input.eatenProtein)} g of protein. Sleep well: short nights make you hungrier.`,
            action: { type: 'none' },
            priority: 0,
          }
        : {
            id: 'steady',
            titleZh: remaining > 0 ? `节奏正好，还能吃 ${remaining.toLocaleString()} 千卡` : '节奏正好',
            titleEn: remaining > 0 ? `Right on pace, ${remaining.toLocaleString()} kcal left` : 'Right on pace',
            whyZh: '下一餐吃的时候记一句就行。',
            whyEn: 'Log the next meal when you get to it.',
            action: { type: 'log-meal', mealType: h < 10.5 ? 'breakfast' : h < 14.5 ? 'lunch' : h < 17 ? 'snack' : 'dinner' },
            priority: 0,
          },
    );
  }
  return out;
}
