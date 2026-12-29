import type { ExerciseLogEntry, FoodLogEntry, UserProfile } from '@/types/health';
import { getWeekDates, toLocalIsoDate } from '@/lib/date';
import { calculateDailyTargetPlan, calorieFloor } from './energy';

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
  /** Budget minus intake over finished, logged days (plus any overshoot so far today) */
  bankedKcal: number;
  status: 'on-track' | 'flex-buffer' | 'gentle-rebalance';
  messageZh: string;
  messageEn: string;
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
  const minFloor = calorieFloor(profile.gender);
  let weeklyBudgetTotal = 0;
  let weeklyConsumedTotal = 0;
  let daysElapsed = 0;
  let unloggedDays = 0;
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

    const finished = d <= selectedDateIso && d < todayIso;
    if (finished) {
      if (consumed > 0) {
        weeklyConsumedTotal += consumed;
        bankedKcal += target - consumed;
      } else {
        unloggedDays++;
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

  if (bankedKcal > 150) {
    status = 'flex-buffer';
    messageZh = `前几天省下 ${bankedKcal} 千卡，周末聚餐可以从这里出。`;
    messageEn = `${bankedKcal} kcal saved on earlier days. Spend it on a dinner out if you like.`;
  } else if (bankedKcal < -250) {
    status = 'gentle-rebalance';
    const over = Math.abs(bankedKcal);
    if (openDays > 0) {
      messageZh = `目前多吃了 ${over} 千卡。后面 ${openDays} 天每天吃到 ${suggestedDailyForRestOfWeek} 千卡左右就能拉平，不用饿一顿来补。`;
      messageEn = `${over} kcal over so far. About ${suggestedDailyForRestOfWeek} kcal a day for the next ${openDays} days evens it out. No need to skip a meal.`;
    } else {
      messageZh = `这周多吃了 ${over} 千卡，过去就过去了，下周照常吃。`;
      messageEn = `${over} kcal over this week. Leave it there and eat normally next week.`;
    }
  }
  if (unloggedDays > 0) {
    messageZh += `有 ${unloggedDays} 天没记，按正常吃算。`;
    messageEn += ` ${unloggedDays} unlogged ${unloggedDays === 1 ? 'day is' : 'days are'} counted as on budget.`;
  }

  return {
    weekDates,
    weeklyBudgetTotal: Math.round(weeklyBudgetTotal),
    weeklyConsumedTotal: Math.round(weeklyConsumedTotal),
    weeklyRemaining,
    daysElapsed,
    daysRemaining: openDays,
    suggestedDailyForRestOfWeek,
    unloggedDays,
    bankedKcal,
    status,
    messageZh,
    messageEn,
  };
}
