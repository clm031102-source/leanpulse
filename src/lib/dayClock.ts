import type {
  ExerciseLogEntry,
  FastingSession,
  FoodLogEntry,
  MealType,
  WaterLogEntry,
  WeightLogEntry,
} from '@/types/health';
import { addDaysIso, formatTime } from './date.ts';
import { dateAtMinutes, isSameLocalDate, minutesOfDay, parseHhMm } from './clock.ts';

/**
 * Turns a day's records into positions on a 24-hour dial.
 *
 * Older records only store when they were *typed in*. That is a good stand-in for when
 * the food was eaten only if it falls inside a believable window for that meal, so a
 * breakfast entered at 9pm is placed at breakfast time and marked as estimated.
 */
export const MEAL_DEFAULT_MINUTES: Record<MealType, number> = {
  breakfast: 8 * 60,
  lunch: 12 * 60 + 15,
  dinner: 18 * 60 + 40,
  snack: 15 * 60 + 30,
};

const MEAL_WINDOW: Record<MealType, [number, number]> = {
  breakfast: [4 * 60 + 30, 11 * 60 + 30],
  lunch: [10 * 60 + 30, 15 * 60 + 30],
  dinner: [16 * 60, 22 * 60 + 30],
  snack: [0, 1440],
};

/** Below this a drink such as black coffee does not break a fast */
export const FAST_BREAKING_KCAL = 25;

/** v2.2 used epoch milliseconds. Keep the diary date even for older backfills. */
export function normalizeMealTimes(foods: FoodLogEntry[]): FoodLogEntry[] {
  if (!foods.some((f) => typeof f.eatenAt === 'number')) return foods;
  return foods.map((f) => {
    const time: unknown = f.eatenAt;
    if (typeof time !== 'number') return f;
    return { ...f, eatenAt: time > 0 && Number.isFinite(new Date(time).getTime()) ? formatTime(time) : undefined };
  });
}

export interface EatenTime {
  minutes: number;
  estimated: boolean;
}

export function foodMinutes(log: Pick<FoodLogEntry, 'date' | 'mealType' | 'timestamp' | 'eatenAt'>): EatenTime {
  const explicit = parseHhMm(log.eatenAt);
  if (explicit !== null) return { minutes: explicit, estimated: false };
  if (Number.isFinite(log.timestamp) && isSameLocalDate(log.timestamp, log.date)) {
    const m = minutesOfDay(new Date(log.timestamp));
    const [from, to] = MEAL_WINDOW[log.mealType];
    if (m >= from && m <= to) return { minutes: m, estimated: false };
  }
  return { minutes: MEAL_DEFAULT_MINUTES[log.mealType], estimated: true };
}

/** Time to store on a new record: now, if that is believable for this meal */
export function defaultEatenAt(mealType: MealType, dateIso: string, now: Date): number | null {
  if (!isSameLocalDate(now.getTime(), dateIso)) return null;
  const m = minutesOfDay(now);
  const [from, to] = MEAL_WINDOW[mealType];
  return m >= from && m <= to ? m : null;
}

export function guessMealType(minutes: number): MealType {
  if (minutes >= 4 * 60 + 30 && minutes < 10 * 60 + 30) return 'breakfast';
  if (minutes >= 10 * 60 + 30 && minutes < 14 * 60) return 'lunch';
  if (minutes >= 16 * 60 + 45 && minutes < 21 * 60) return 'dinner';
  return 'snack';
}

export interface DialMeal {
  key: string;
  mealType: MealType;
  minutes: number;
  estimated: boolean;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  items: FoodLogEntry[];
}

export interface DayDialModel {
  date: string;
  meals: DialMeal[];
  water: { id: string; minutes: number; ml: number }[];
  exercise: { id: string; name: string; startMinutes: number; durationMin: number; kcal: number; estimated: boolean }[];
  weighInMinutes: number | null;
  /** Longest stretches without food on this day, in minutes of the day */
  fasts: { from: number; to: number; open: boolean }[];
}

const SNACK_JOIN_MINUTES = 40;

export function groupMeals(dayFoods: FoodLogEntry[]): DialMeal[] {
  const groups: DialMeal[] = [];
  const timed = dayFoods
    .map((f) => ({ f, t: foodMinutes(f) }))
    .sort((a, b) => a.t.minutes - b.t.minutes);

  for (const { f, t } of timed) {
    const home = groups.find(
      (g) =>
        g.mealType === f.mealType &&
        (f.mealType !== 'snack' || Math.abs(g.minutes - t.minutes) <= SNACK_JOIN_MINUTES),
    );
    if (home) {
      home.items.push(f);
      home.calories += f.calories;
      home.protein += f.protein;
      home.carbs += f.carbs;
      home.fat += f.fat;
      home.estimated = home.estimated && t.estimated;
    } else {
      groups.push({
        key: `${f.mealType}-${f.id}`,
        mealType: f.mealType,
        minutes: t.minutes,
        estimated: t.estimated,
        calories: f.calories,
        protein: f.protein,
        carbs: f.carbs,
        fat: f.fat,
        items: [f],
      });
    }
  }
  return groups.sort((a, b) => a.minutes - b.minutes);
}

export function buildDayDial(params: {
  date: string;
  foodLogs: FoodLogEntry[];
  waterLogs: WaterLogEntry[];
  exerciseLogs: ExerciseLogEntry[];
  weightLogs: WeightLogEntry[];
  /** Minute of the day the dial is read at; 1440 for a finished day */
  nowMinutes: number;
}): DayDialModel {
  const { date, nowMinutes } = params;
  const meals = groupMeals(params.foodLogs.filter((f) => f.date === date));

  const water = params.waterLogs
    .filter((w) => w.date === date && isSameLocalDate(w.timestamp, date))
    .map((w) => ({ id: w.id, minutes: minutesOfDay(new Date(w.timestamp)), ml: w.amountMl }))
    .sort((a, b) => a.minutes - b.minutes);

  // Written down on another day, a workout has no known time, so it sits before dinner
  const exercise = params.exerciseLogs
    .filter((e) => e.date === date)
    .map((e) => {
      const estimated = !isSameLocalDate(e.timestamp, date);
      const end = estimated ? MEAL_DEFAULT_MINUTES.dinner - 30 : minutesOfDay(new Date(e.timestamp));
      return {
        estimated,
        id: e.id,
        name: e.name,
        startMinutes: Math.max(0, end - e.durationMin),
        durationMin: e.durationMin,
        kcal: e.caloriesBurned,
      };
    });

  const weigh = params.weightLogs
    .filter((w) => w.date === date && isSameLocalDate(w.createdAt, date))
    .sort((a, b) => b.createdAt - a.createdAt)[0];

  const eating = meals.filter((m) => m.calories >= FAST_BREAKING_KCAL).map((m) => m.minutes);
  const fasts: DayDialModel['fasts'] = [];
  if (eating.length > 0) {
    if (eating[0] >= 180) fasts.push({ from: 0, to: eating[0], open: false });
    const last = eating[eating.length - 1];
    if (nowMinutes - last >= 180) fasts.push({ from: last, to: nowMinutes, open: true });
  }

  return {
    date,
    meals,
    water,
    exercise,
    weighInMinutes: weigh ? minutesOfDay(new Date(weigh.createdAt)) : null,
    fasts,
  };
}

/** The main meal they sat down to within the last three quarters of an hour */
export function mealUnderWay(meals: DialMeal[], nowMinutes: number): { mealType: 'breakfast' | 'lunch' | 'dinner'; kcal: number } | null {
  const m = meals.filter((x) => x.minutes <= nowMinutes + 20 && x.minutes >= nowMinutes - 45 && !x.estimated).at(-1);
  return m && m.mealType !== 'snack' ? { mealType: m.mealType, kcal: m.calories } : null;
}

export interface FoodGap {
  /** Epoch ms of the last food that breaks a fast */
  since: number;
  hours: number;
  estimated: boolean;
}

/** How long it has been since the last meal, read straight from the food log */
export function timeSinceLastMeal(foodLogs: FoodLogEntry[], todayIso: string, nowMs: number): FoodGap | null {
  const recentDates = new Set([todayIso, addDaysIso(todayIso, -1)]);
  let best: { ms: number; estimated: boolean } | null = null;
  for (const f of foodLogs) {
    if (!recentDates.has(f.date) || f.calories < FAST_BREAKING_KCAL) continue;
    const t = foodMinutes(f);
    const ms = dateAtMinutes(f.date, t.minutes);
    if (ms > nowMs) continue;
    if (!best || ms > best.ms) best = { ms, estimated: t.estimated };
  }
  if (!best) return null;
  return { since: best.ms, hours: (nowMs - best.ms) / 3_600_000, estimated: best.estimated };
}

export interface OvernightFast {
  /** The morning the fast ended */
  date: string;
  hours: number;
  estimated: boolean;
}

/**
 * Overnight fasts reconstructed from the food log (last meal of one day to the first of
 * the next). Days covered by a hand-started timer are left to that timer.
 */
export function deriveOvernightFasts(
  foodLogs: FoodLogEntry[],
  sessions: FastingSession[],
  todayIso: string,
  days = 14,
): OvernightFast[] {
  const first = new Map<string, EatenTime>();
  const last = new Map<string, EatenTime>();
  const from = addDaysIso(todayIso, -days);
  for (const f of foodLogs) {
    if (f.date < from || f.date > todayIso || f.calories < FAST_BREAKING_KCAL) continue;
    const t = foodMinutes(f);
    const a = first.get(f.date);
    const b = last.get(f.date);
    if (!a || t.minutes < a.minutes) first.set(f.date, t);
    if (!b || t.minutes > b.minutes) last.set(f.date, t);
  }
  const timed = sessions.filter((s) => s.endAt !== null);
  const out: OvernightFast[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDaysIso(todayIso, -i);
    const start = last.get(addDaysIso(date, -1));
    const end = first.get(date);
    if (!start || !end) continue;
    const startMs = dateAtMinutes(addDaysIso(date, -1), start.minutes);
    const endMs = dateAtMinutes(date, end.minutes);
    if (timed.some((s) => s.startAt < endMs && (s.endAt as number) > startMs)) continue;
    const hours = (endMs - startMs) / 3_600_000;
    if (hours >= 8) out.push({ date, hours: Number(hours.toFixed(1)), estimated: start.estimated || end.estimated });
  }
  return out;
}
