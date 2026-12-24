import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest';
import { createDefaultProfile, createDemoHealthState } from '@/data/demoSeed';
import { dateAtMinutes, getNow, minutesOfDay } from '@/lib/clock';
import {
  buildDayDial,
  deriveOvernightFasts,
  foodMinutes,
  groupMeals,
  timeSinceLastMeal,
} from '@/lib/dayClock';
import { usualFoodsAt } from '@/lib/foodMemory';
import { getNextSteps, kcalForMeal, type NextStepInput } from '@/lib/nextStep';
import { calculateDailyTargetPlan, computeAdaptiveTdee, computeWeeklyCaloriePool } from '@/lib/nutrition';
import { analyzeBodyCompositionAndDeficit } from '@/lib/bodyComposition';
import { mergeHealthStates } from '@/lib/cloudSync';
import { useHealthStore } from '@/store/useHealthStore';
import type { FoodLogEntry, MealType } from '@/types/health';

const TODAY = '2026-12-24'; // Thursday
const profile = { ...createDefaultProfile(TODAY), calorieCyclingEnabled: false, calibratedTdee: 2550 };

let n = 0;
function food(date: string, mealType: MealType, calories: number, over: Partial<FoodLogEntry> = {}): FoodLogEntry {
  n += 1;
  return {
    id: `f${n}`, date, mealType, name: `食物${n}`, grams: 100, servingLabel: '100g',
    calories, protein: 10, carbs: 10, fat: 5, fiber: 1,
    timestamp: dateAtMinutes(date, 720), ...over,
  };
}

describe('weekly flexible budget', () => {
  const target = calculateDailyTargetPlan(profile, 76, TODAY, 0).targetCalories;

  it('never counts the uneaten part of today as saved', () => {
    const logs = ['2026-12-21', '2026-12-22', '2026-12-23'].map((d) => food(d, 'lunch', target));
    const morning = computeWeeklyCaloriePool(profile, 76, logs, [], TODAY, TODAY);
    expect(morning.bankedKcal).toBe(0);
    expect(morning.status).toBe('on-track');
  });

  it('treats unlogged days as neutral and says so', () => {
    const logs = [food('2026-12-21', 'lunch', target)];
    const pool = computeWeeklyCaloriePool(profile, 76, logs, [], TODAY, TODAY);
    expect(pool.unloggedDays).toBe(2);
    expect(pool.bankedKcal).toBe(0);
    expect(pool.messageZh).toContain('2 天没记');
  });

  it('spreads an overshoot over the days left and respects the safety floor', () => {
    const logs = ['2026-12-21', '2026-12-22', '2026-12-23'].map((d) => food(d, 'dinner', target + 200));
    const pool = computeWeeklyCaloriePool(profile, 76, logs, [], TODAY, TODAY);
    expect(pool.status).toBe('gentle-rebalance');
    expect(pool.daysRemaining).toBe(3);
    expect(pool.suggestedDailyForRestOfWeek).toBe(target - 200);

    const binge = computeWeeklyCaloriePool(profile, 76, [food('2026-12-21', 'dinner', 9000)], [], TODAY, TODAY);
    expect(binge.suggestedDailyForRestOfWeek).toBe(1400);
  });
});

describe('engines ignore the day still in progress', () => {
  it('adaptive TDEE and the 30-day deficit do not move when today is half logged', () => {
    const demo = createDemoHealthState(TODAY);
    const noToday = demo.foodLogs.filter((f) => f.date !== TODAY);
    const half = [...noToday, food(TODAY, 'lunch', 1200)];
    const a = computeAdaptiveTdee(demo.profile, noToday, demo.weightLogs, TODAY, TODAY);
    const b = computeAdaptiveTdee(demo.profile, half, demo.weightLogs, TODAY, TODAY);
    expect(b.observedTdee).toBe(a.observedTdee);

    const base = { profile: demo.profile, weightLogs: demo.weightLogs, exerciseLogs: [], referenceDateIso: TODAY, todayIso: TODAY };
    expect(analyzeBodyCompositionAndDeficit({ ...base, foodLogs: half }).cumulativeDeficitKcal).toBe(
      analyzeBodyCompositionAndDeficit({ ...base, foodLogs: noToday }).cumulativeDeficitKcal,
    );
  });
});

describe('day dial', () => {
  it('uses the stated time, then a believable log time, then a default marked as estimated', () => {
    expect(foodMinutes(food(TODAY, 'lunch', 1, { eatenAt: '13:05' }))).toEqual({ minutes: 785, estimated: false });
    expect(foodMinutes(food(TODAY, 'lunch', 1, { timestamp: dateAtMinutes(TODAY, 745) }))).toEqual({ minutes: 745, estimated: false });
    // Breakfast typed in at 21:00
    expect(foodMinutes(food(TODAY, 'breakfast', 1, { timestamp: dateAtMinutes(TODAY, 1260) }))).toEqual({ minutes: 480, estimated: true });
  });

  it('joins items of one meal and keeps separate snacks apart', () => {
    const meals = groupMeals([
      food(TODAY, 'breakfast', 150, { eatenAt: '08:00' }),
      food(TODAY, 'breakfast', 90, { eatenAt: '08:10' }),
      food(TODAY, 'snack', 100, { eatenAt: '10:30' }),
      food(TODAY, 'snack', 120, { eatenAt: '16:00' }),
    ]);
    expect(meals.map((m) => [m.minutes, m.calories])).toEqual([[480, 240], [630, 100], [960, 120]]);
  });

  it('finds fasting stretches and ignores black coffee', () => {
    const logs = [
      food('2026-12-23', 'dinner', 600, { eatenAt: '18:30' }),
      food(TODAY, 'snack', 9, { eatenAt: '07:30' }),
      food(TODAY, 'breakfast', 300, { eatenAt: '09:00' }),
    ];
    const [fast] = deriveOvernightFasts(logs, [], TODAY);
    expect(fast).toMatchObject({ date: TODAY, hours: 14.5 });
    expect(timeSinceLastMeal(logs, TODAY, dateAtMinutes(TODAY, 660))?.hours).toBeCloseTo(2, 5);
    const dial = buildDayDial({ date: TODAY, foodLogs: logs, waterLogs: [], exerciseLogs: [], weightLogs: [], nowMinutes: 1000 });
    expect(dial.fasts).toEqual([{ from: 0, to: 540, open: false }, { from: 540, to: 1000, open: true }]);
  });

  it('shows the sample profile at late afternoon when opened early', () => {
    const early = new Date('2026-12-24T03:20:00+08:00');
    expect(minutesOfDay(getNow(true, early))).toBe(17 * 60 + 20);
    expect(getNow(false, early)).toBe(early);
  });
});

describe('usual foods', () => {
  it('suggests what is normally eaten at this hour, not later in the day', () => {
    const demo = createDemoHealthState(TODAY);
    const past = demo.foodLogs.filter((f) => f.date < TODAY);
    const morning = usualFoodsAt(past, TODAY, 8 * 60).map((u) => u.key);
    expect(morning[0]).toMatch(/boiled-egg|skim-latte/);
    expect(morning).not.toContain('sweet-potato-steamed');
  });
});

describe('next step', () => {
  const pool = computeWeeklyCaloriePool(profile, 76, [], [], TODAY, TODAY);
  const base: NextStepInput = {
    isToday: true, nowMinutes: 18 * 60, targetKcal: 1800, eatenKcal: 1100, targetProtein: 126, eatenProtein: 96,
    loggedMeals: new Set<MealType>(['breakfast', 'lunch']), waterMl: 1700, waterTargetMl: 2200, steps: 8000,
    stepTarget: 8500, weighedToday: true, daysSinceWeighIn: 0, fast: null, pool, checkIn: null,
  };

  it('gives dinner everything that is left, and splits earlier meals', () => {
    expect(kcalForMeal(700, 'dinner', new Set(['breakfast', 'lunch']))).toBe(700);
    expect(kcalForMeal(1800, 'lunch', new Set(['breakfast']))).toBe(940);
    const [first] = getNextSteps(base);
    expect(first.id).toBe('meal-dinner');
    expect(first.titleZh).toContain('700');
  });

  it('asks for a weigh-in first thing, and never tells anyone to skip a meal after overeating', () => {
    expect(getNextSteps({ ...base, nowMinutes: 420, eatenKcal: 0, eatenProtein: 0, loggedMeals: new Set(), weighedToday: false, daysSinceWeighIn: 1 })[0].id).toBe('weigh');
    const over = getNextSteps({ ...base, nowMinutes: 1290, eatenKcal: 2300, loggedMeals: new Set(['breakfast', 'lunch', 'dinner']) })[0];
    expect(over.id).toBe('over');
    expect(over.titleZh).toContain('不用补偿');
  });

  it('does not push food while a fast is still running', () => {
    const steps = getNextSteps({ ...base, nowMinutes: 11 * 60, eatenKcal: 0, loggedMeals: new Set(), fast: { hours: 14.5, targetHours: 16 } });
    expect(steps[0].id).toBe('fast-wait');
    expect(steps.some((s) => s.id.startsWith('meal-'))).toBe(false);
  });
});

describe('store: logging, undo and sync', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: dateAtMinutes(TODAY, 12 * 60 + 5), toFake: ['Date'] });
    useHealthStore.getState().resetToFreshProfile({ startWeightKg: 76 });
  });
  afterEach(() => vi.useRealTimers());
  const get = () => useHealthStore.getState();

  it('saves a whole sentence and undoes it in one tap', () => {
    const snap = get().getHealthDataSnapshot();
    const count = get().commitQuickLog({
      foods: [
        { date: TODAY, mealType: 'lunch', name: '牛肉面', grams: 450, servingLabel: '1碗', calories: 518, protein: 30, carbs: 60, fat: 14, fiber: 3 },
      ],
      waterMl: [{ date: TODAY, ml: 500 }],
      weight: [{ date: TODAY, weightKg: 75.6, bodyFatPct: 21 }],
      steps: [{ date: TODAY, steps: 5200 }],
      sleep: [{ date: TODAY, hours: 7, quality: 4 }],
    });
    expect(count).toBe(5);
    expect(get().foodLogs[0].eatenAt).toBe('12:05');
    expect(get().profile.bodyFatPct).toBe(21);
    get().toast!.undo!();
    expect(get().foodLogs).toHaveLength(0);
    expect(get().dailySteps[TODAY]).toBeUndefined();
    expect(get().sleepLogs).toHaveLength(0);
    expect(get().weightLogs).toHaveLength(snap.weightLogs.length);
    expect(get().profile.bodyFatPct).toBe(snap.profile.bodyFatPct);
  });

  it('an undone record does not come back from another device', () => {
    get().addFoodLog({ date: TODAY, mealType: 'lunch', name: '误记', grams: 100, servingLabel: '100g', calories: 500, protein: 1, carbs: 1, fat: 1, fiber: 0 });
    const alreadySynced = get().getHealthDataSnapshot();
    get().toast!.undo!();
    expect(mergeHealthStates(get().getHealthDataSnapshot(), alreadySynced).foodLogs).toHaveLength(0);
  });

  it('a delete that was undone survives a merge with a device that saw the delete', () => {
    get().addFoodLog({ date: TODAY, mealType: 'lunch', name: '留下', grams: 100, servingLabel: '100g', calories: 500, protein: 1, carbs: 1, fat: 1, fiber: 0 });
    get().deleteFoodLog(get().foodLogs[0].id);
    const sawDelete = get().getHealthDataSnapshot();
    get().toast!.undo!();
    const merged = mergeHealthStates(get().getHealthDataSnapshot(), sawDelete);
    expect(merged.foodLogs.map((f) => f.name)).toEqual(['留下']);
  });

  it('stamps updatedAt on every kind of change so the newer device wins', () => {
    useHealthStore.setState({ updatedAt: 1 });
    get().toggleHabitCheckIn(TODAY, 'h-water');
    expect(get().updatedAt).toBeGreaterThan(1);
    useHealthStore.setState({ updatedAt: 1 });
    get().setQuickWeighOpen(true);
    expect(get().updatedAt).toBe(1);
  });

  it('eating ends a running fast; undo resumes it', () => {
    useHealthStore.setState({
      fastingSessions: [{ id: 'x', startAt: dateAtMinutes('2026-12-23', 20 * 60), targetHours: 16, endAt: null }],
    });
    get().addFoodLog({ date: TODAY, mealType: 'snack', name: '黑咖啡', grams: 300, servingLabel: '1杯', calories: 9, protein: 0, carbs: 1, fat: 0, fiber: 0 });
    expect(get().fastingSessions[0].endAt).toBeNull();
    get().addFoodLog({ date: TODAY, mealType: 'lunch', name: '午饭', grams: 300, servingLabel: '1份', calories: 600, protein: 30, carbs: 60, fat: 20, fiber: 4 });
    expect(get().fastingSessions[0].endAt).toBe(dateAtMinutes(TODAY, 12 * 60 + 5));
    expect(get().toast!.message).toContain('16.1 小时');
    get().toast!.undo!();
    expect(get().fastingSessions[0].endAt).toBeNull();
  });

  it('edits the amount and time of a logged food', () => {
    get().addFoodLog({ date: TODAY, mealType: 'lunch', name: '米饭', grams: 150, servingLabel: '小半碗', calories: 174, protein: 3.9, carbs: 38.9, fat: 0.5, fiber: 0.5 });
    const id = get().foodLogs[0].id;
    get().setFoodGrams(id, 300);
    get().setFoodTime([id], 755);
    expect(get().foodLogs[0]).toMatchObject({ grams: 300, calories: 348, protein: 7.8, eatenAt: '12:35' });
  });

  it('moves a view left on yesterday to the new day, but not a day opened on purpose', () => {
    get().setSelectedDate('2026-12-23');
    get().rollToToday('2026-12-23', TODAY);
    expect(get().selectedDate).toBe(TODAY);
    get().setSelectedDate('2026-12-20');
    get().rollToToday('2026-12-23', TODAY);
    expect(get().selectedDate).toBe('2026-12-20');
  });

  it('starting a fresh profile keeps the language and unit', () => {
    get().setLocale('en');
    get().setWeightUnit('lbs');
    get().resetToFreshProfile({});
    expect(get().preferences).toMatchObject({ locale: 'en', weightUnit: 'lbs' });
    get().setLocale('zh');
    get().setWeightUnit('kg');
  });
});
