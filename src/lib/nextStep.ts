import { addDaysIso, formatPastDay } from '@/lib/date';
import type { FoodLogEntry, MealType } from '@/types/health';
import type { AdaptiveTdeeReport, WeeklyCaloriePool } from '@/lib/nutrition';

/**
 * Picks the one thing worth doing now. The dashboard used to show a dozen cards of equal
 * weight and leave the user to work out what mattered.
 */
export type NextStepAction =
  | { type: 'weigh' }
  | { type: 'log-meal'; mealType: MealType }
  | { type: 'meal-ideas'; mealType: MealType; missed?: MealType }
  | { type: 'water'; ml: number }
  | { type: 'calibrate' }
  | { type: 'hold'; canGoOn: boolean }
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
  /** The meal they are in the middle of, with what is on record for it so far */
  eating?: { mealType: 'breakfast' | 'lunch' | 'dinner'; kcal: number } | null;
  /** See usualMeals. Without it nothing counts as missed */
  usualMeals?: Set<MealType>;
  waterMl: number;
  waterTargetMl: number;
  /** False for people who do not log water: zero then says nothing about what they drank */
  tracksWater?: boolean;
  steps: number;
  stepTarget: number;
  weighedToday: boolean;
  daysSinceWeighIn: number | null;
  /** Mornings weighed in the seven days before today */
  weighInsLastWeek?: number;
  /** The last day before today with food in it */
  lastFoodDate?: string | null;
  daysSinceFood?: number | null;
  /** Hours into a hand-started fast, with its target */
  fast: { hours: number; targetHours: number } | null;
  pool: WeeklyCaloriePool;
  checkIn: AdaptiveTdeeReport['weeklyCheckIn'];
  /** What they are after, kg a week: below zero to lose, above to gain */
  goalKgPerWeek: number;
  /**
   * Set while the plan takes them further than it should: past their goal, or, with `healthyFrom`,
   * below the lightest weight that is healthy for their height.
   */
  arrived?: { fromKcal: number; holdKcal: number; canGoOn: boolean; healthyFrom?: string } | null;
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
  if (g <= 70) return { zh: '一块鸡胸肉，再加一杯酸奶', en: 'a chicken breast plus a cup of yogurt' };
  if (g <= 105) return { zh: '两块 150 克的鸡胸肉', en: 'two 150 g chicken breasts' };
  return { zh: '两块鸡胸肉，再加两杯酸奶', en: 'two chicken breasts plus two cups of yogurt' };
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

const MAIN_MEALS = ['breakfast', 'lunch', 'dinner'] as const;
type MainMeal = (typeof MAIN_MEALS)[number];

/** The meals they have on most days, going by the last two weeks. With under three days to go by, all of them */
export function usualMeals(foodLogs: Pick<FoodLogEntry, 'date' | 'mealType'>[], todayIso: string): Set<MealType> {
  const from = addDaysIso(todayIso, -14);
  const days = new Map<string, Set<MealType>>();
  for (const f of foodLogs) {
    if (f.date < from || f.date >= todayIso) continue;
    days.set(f.date, (days.get(f.date) ?? new Set<MealType>()).add(f.mealType));
  }
  const seen = [...days.values()];
  return new Set(MAIN_MEALS.filter((m) => seen.length < 3 || seen.filter((d) => d.has(m)).length * 2 >= seen.length));
}

/** Usual meals before this one, or of the whole day, that are not in the log yet. One left out before a logged meal was skipped, not missed */
export function missedMeals(meal: MainMeal | null, logged: Set<MealType>, usual: Set<MealType>): MainMeal[] {
  const before = meal ? MAIN_MEALS.slice(0, MAIN_MEALS.indexOf(meal)) : [...MAIN_MEALS];
  const since = before.reduce((at, m, i) => (logged.has(m) ? i + 1 : at), 0);
  return before.slice(since).filter((m) => usual.has(m));
}

/**
 * How much of what is left belongs to this meal, given the meals still to come. A missed meal was
 * most likely eaten all the same, so its share is kept aside.
 */
export function kcalForMeal(remaining: number, meal: MainMeal, logged: Set<MealType>, missed: MainMeal[] = []): number {
  const open = MAIN_MEALS.slice(MAIN_MEALS.indexOf(meal)).filter((m) => m === meal || !logged.has(m));
  const total = [...missed, ...open].reduce((s, m) => s + MEAL_SHARE[m], 0);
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
    const day = formatPastDay(input.lastFoodDate!, addDaysIso(input.lastFoodDate!, input.daysSinceFood ?? 0));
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

  if (input.arrived) {
    const { fromKcal, holdKcal, canGoOn, healthyFrom } = input.arrived;
    const more = holdKcal > fromKcal;
    const [from, to] = [fromKcal.toLocaleString(), holdKcal.toLocaleString()];
    const change = Math.abs(holdKcal - fromKcal) >= 60;
    out.push(healthyFrom ? {
      id: 'light',
      titleZh: '体重已经够轻了，先别再减',
      titleEn: 'You are light enough. Stop losing for now',
      whyZh: `按你的身高，低于 ${healthyFrom} 就偏瘦了。${more && change ? `每天的量可以从 ${from} 加到 ${to} 千卡。` : ''}最近要是总觉得累、怕冷、头晕，去看看医生。`,
      whyEn: `For your height, anything under ${healthyFrom} is underweight. ${more && change ? `You can go from ${from} to ${to} kcal a day. ` : ''}If you often feel tired, cold or dizzy, see a doctor.`,
      action: { type: 'hold', canGoOn: false },
      priority: 97,
    } : {
      id: 'arrived',
      titleZh: '到目标了，接下来守住它',
      titleEn: 'You made it. Now hold it',
      whyZh: change
        ? `每天的量可以从 ${from} ${more ? '加到' : '减到'} ${to} 千卡，体重大约会停在这附近。${more ? '头几天秤上多出来的多半是水分，不是胖回来。' : ''}`
        : '照现在这样吃，体重大约会停在这附近。',
      whyEn: change
        ? `Go from ${from} to ${to} kcal a day and your weight should settle around here.${more ? ' A little extra on the scale in the first days is mostly water.' : ''}`
        : 'Keep eating like this and your weight should settle around here.',
      action: { type: 'hold', canGoOn },
      priority: 93,
    });
  }

  // Every morning for those who weigh daily, every other for the rest, and once a week for those who stopped
  const since = input.daysSinceWeighIn;
  const weighDue = since === null || (since > 14 ? since % 7 === 0 : since >= ((input.weighInsLastWeek ?? 7) >= 5 ? 1 : 2));
  if (!away && !input.weighedToday && h >= 4.5 && h < 11 && loggedMeals.size === 0 && weighDue) {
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
    const missed = missedMeals(due, loggedMeals, input.usualMeals ?? new Set());
    const kcal = kcalForMeal(remaining, due, loggedMeals, missed);
    const full = kcalForMeal(remaining, due, loggedMeals).toLocaleString();
    const share = Math.min(proteinLeft, Math.max(20, Math.round((proteinLeft * kcal) / Math.max(1, remaining))));
    const food = proteinAsFood(share);
    out.push({
      id: `meal-${due}`,
      titleZh: `${MEAL_ZH[due]}可以吃到 ${kcal.toLocaleString()} 千卡`,
      titleEn: `${MEAL_EN[due]} can run to ${kcal.toLocaleString()} kcal`,
      whyZh: missed.length > 0
        ? `${missed.map((m) => MEAL_ZH[m]).join('和')}还没记，先按吃过了算。想起来就补一句；真没吃的话，可以吃到 ${full} 千卡。`
        : proteinLeft > 8
          ? `其中蛋白质留 ${share} 克，差不多是${food.zh}。`
          : '蛋白质已经够了，这餐多吃点蔬菜和喜欢的主食。',
      whyEn: missed.length > 0
        ? `${missed.map((m, i) => (i ? MEAL_EN[m].toLowerCase() : MEAL_EN[m])).join(' and ')} ${missed.length > 1 ? 'are' : 'is'} not logged, so ${missed.length > 1 ? 'they count' : 'it counts'} as eaten. Add ${missed.length > 1 ? 'them' : 'it'} if you remember. If you skipped ${missed.length > 1 ? 'them' : 'it'}, you can go up to ${full} kcal.`
        : proteinLeft > 8
          ? `Keep ${share} g of that for protein, about ${food.en}.`
          : 'Protein is covered. Fill this one with vegetables and a carb you like.',
      action: { type: 'meal-ideas', mealType: due, ...(missed.length > 0 ? { missed: missed[missed.length - 1] } : {}) },
      priority: due === 'breakfast' ? 70 : 80,
    });
  }

  // One thing logged is not a whole meal: go on from there
  if (input.eating && remaining > 0) {
    const { mealType: meal, kcal: had } = input.eating;
    const others = new Set([...loggedMeals].filter((m) => m !== meal));
    const more = Math.min(remaining, kcalForMeal(remaining + had, meal, others, missedMeals(meal, others, input.usualMeals ?? new Set())) - had);
    if (more >= 90) {
      const share = Math.min(proteinLeft, Math.max(10, Math.round((proteinLeft * more) / Math.max(1, remaining))));
      const food = proteinAsFood(share);
      out.push({
        id: `more-${meal}`,
        titleZh: `${MEAL_ZH[meal]}还能加 ${more.toLocaleString()} 千卡`,
        titleEn: `Room for ${more.toLocaleString()} kcal more at ${MEAL_EN[meal].toLowerCase()}`,
        whyZh: proteinLeft > 8 ? `蛋白质还差 ${share} 克，差不多是${food.zh}。` : '蛋白质已经够了，还想吃就加点蔬菜。',
        whyEn: proteinLeft > 8 ? `${share} g of protein would round it off, about ${food.en}.` : 'Protein is covered. Add vegetables if you are still hungry.',
        action: { type: 'meal-ideas', mealType: meal },
        priority: 79,
      });
    }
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
      action: { type: 'none' },
      priority: 78,
    });
  }

  // What is not logged cannot be added up, so ask for it before working anything out from it
  const unlogged = h >= 19.5 ? missedMeals(h >= 21 ? null : 'dinner', loggedMeals, input.usualMeals ?? new Set()) : [];
  if (h >= 21 && unlogged.length > 0) {
    const nothing = unlogged.length === 3 && loggedMeals.size === 0;
    out.push({
      id: 'unlogged',
      titleZh: nothing ? '今天还没记吃的' : `${unlogged.map((m) => MEAL_ZH[m]).join('和')}还没记`,
      titleEn: nothing ? 'Nothing logged today' : `${unlogged.map((m, i) => (i ? MEAL_EN[m].toLowerCase() : MEAL_EN[m])).join(' and ')} not logged`,
      whyZh: '说个大概就行。真没吃，或者今天不想记，也不影响周预算。',
      whyEn: 'A rough guess is fine. If you skipped it, or would rather not log today, your week is not affected.',
      action: { type: 'log-meal', mealType: unlogged[unlogged.length - 1] },
      priority: 76,
    });
  }

  if (h >= 19.5 && unlogged.length === 0 && proteinLeft >= 15 && remaining > 100) {
    const food = proteinAsFood(proteinLeft);
    const reason = input.goalKgPerWeek < 0
      ? { zh: '减脂时蛋白质吃够，掉的才更多是脂肪。', en: 'Enough protein keeps the loss coming from fat.' }
      : input.goalKgPerWeek > 0
        ? { zh: '蛋白质吃够，长的才更多是肌肉。', en: 'Enough protein makes more of the gain muscle.' }
        : { zh: '蛋白质吃够，肌肉才留得住。', en: 'Enough protein holds on to muscle.' };
    out.push({
      id: 'protein-late',
      titleZh: `蛋白质还差 ${proteinLeft} 克`,
      titleEn: `${proteinLeft} g of protein to go`,
      whyZh: `差不多是${food.zh}。${reason.zh}`,
      whyEn: `About ${food.en}. ${reason.en}`,
      action: { type: 'meal-ideas', mealType: 'snack' },
      priority: 74,
    });
  }

  // Drinking pace from 7:30 to 21:30
  const pace = Math.min(1, Math.max(0, (now - 450) / 840));
  const waterGap = Math.round(input.waterTargetMl * pace - input.waterMl);
  if (input.tracksWater !== false && waterGap >= 450 && h < 22) {
    const usualMl = (Math.round((input.waterTargetMl * pace) / 100) * 100).toLocaleString();
    out.push({
      id: 'water',
      titleZh: '喝杯水',
      titleEn: 'Have a glass of water',
      whyZh: `到这个点一般喝了 ${usualMl} 毫升，你现在是 ${input.waterMl.toLocaleString()}。`,
      whyEn: `On pace would be ${usualMl} ml by now. You are at ${input.waterMl.toLocaleString()}.`,
      action: { type: 'water', ml: 300 },
      priority: 55 + Math.min(12, waterGap / 100),
    });
  }

  // Someone at their goal is asked to hold it, not to diet a little better
  if (input.checkIn?.eligible && !input.arrived) {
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
    out.push(
      h < 4.5
        ? {
            id: 'night',
            titleZh: '很晚了，先睡吧',
            titleEn: 'It is late. Sleep first',
            whyZh: '新的一天从早餐开始算。昨天漏记的，点日期左边的箭头回去补。',
            whyEn: 'The new day starts with breakfast. For anything missing yesterday, tap the arrow left of the date.',
            action: { type: 'none' },
            priority: 0,
          }
        : h >= 20.5 && loggedMeals.size > 0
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
