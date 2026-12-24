import type {
  BodyMeasurementEntry,
  ExerciseLogEntry,
  FoodLogEntry,
  HabitDefinition,
  HealthDataState,
  LiftEntry,
  SleepLogEntry,
  UserProfile,
  WaterLogEntry,
  WeightLogEntry,
} from '@/types/health';
import { dateAtMinutes, toHhMm } from '@/lib/clock';
import { addDaysIso, getWeekdayKey, toLocalIsoDate } from '@/lib/date';
import { DEFAULT_MEAL_TEMPLATES } from '@/data/foodCatalog';

export const DEFAULT_HABITS: HabitDefinition[] = [
  {
    id: 'h-protein',
    name: '优质蛋白达标',
    description: '吃到每天蛋白质目标的九成以上',
    category: 'nutrition',
    color: '#10b981',
    targetPerWeek: 6,
  },
  {
    id: 'h-water',
    name: '喝够 2000ml 水',
    description: '分几次喝，别等渴了再喝',
    category: 'hydration',
    color: '#06b6d4',
    targetPerWeek: 7,
  },
  {
    id: 'h-steps',
    name: '日常步数 8000+',
    description: '通勤多走一站，饭后走一圈',
    category: 'movement',
    color: '#f59e0b',
    targetPerWeek: 5,
  },
  {
    id: 'h-no-sugar-drink',
    name: '戒含糖饮料与夜宵',
    description: '换成美式、茶或无糖气泡水',
    category: 'nutrition',
    color: '#8b5cf6',
    targetPerWeek: 6,
  },
  {
    id: 'h-sleep',
    name: '睡满 7.5 小时',
    description: '睡不够，第二天会更容易饿',
    category: 'recovery',
    color: '#3b82f6',
    targetPerWeek: 6,
  },
  {
    id: 'h-log-meals',
    name: '记录三餐与晨重',
    description: '记得越全，算得越准',
    category: 'mindfulness',
    color: '#ec4899',
    targetPerWeek: 6,
  },
];

/** The sample starts this many days before the day it is paused on */
const SAMPLE_DAYS = 84;

export function createDefaultProfile(todayIso: string): UserProfile {
  return {
    name: '林晨',
    gender: 'male',
    age: 29,
    heightCm: 176,
    startWeightKg: 81.2,
    targetWeightKg: 70.0,
    bodyFatPct: 24.8,
    activityLevel: 'moderate',
    bmrAlgorithm: 'mifflin',
    goalMode: 'lose',
    weeklyRateKg: -0.5,
    calibratedTdee: null,
    exerciseEatBackRatio: 0.3,
    proteinPerKg: 1.8,
    fatCalorieShare: 0.27,
    waterTargetMl: 2200,
    stepTarget: 8500,
    sleepTargetHours: 7.5,
    calorieCyclingEnabled: true,
    calorieCyclingOffsets: {
      mon: -80,
      tue: 100,
      wed: -80,
      thu: 100,
      fri: -100,
      sat: 160,
      sun: -100,
    },
    fastingProtocol: '16:8',
    customFastingHours: 16,
    onboardingCompleted: true,
    startDate: addDaysIso(todayIso, -SAMPLE_DAYS),
  };
}

/** The sample's person has already been calibrated once, and eats inside a 14:10 window */
function sampleProfile(todayIso: string): UserProfile {
  return { ...createDefaultProfile(todayIso), calibratedTdee: 2150, fastingProtocol: '14:10' };
}

/** Deterministic pseudo-random helper so demo data stays realistic and reproducible */
function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Two sessions taken in turn. The bar stays up while body weight comes down; a short night costs a rep. */
function sampleLifts(turn: number, progress: number, tired: boolean): LiftEntry[] {
  const lift = (id: string, kg: number, reps: number, sets: number): LiftEntry => ({
    id,
    sets: Array.from({ length: sets }, () => ({ kg, reps: tired ? reps - 1 : reps })),
  });
  return turn % 2 === 0
    ? [progress < 0.7 ? lift('bench-press', 60, 8, 5) : lift('bench-press', 62.5, 7, 5), lift('squat', 90, progress < 0.6 ? 5 : 6, 4)]
    : [lift('deadlift', 110, 5, 4), lift('pull-up', 0, progress < 0.5 ? 6 : progress < 0.8 ? 7 : 8, 4)];
}

/** Days ago with a dinner out. Irregular on purpose, like real life. */
const DINNERS_OUT = new Set([1, 9, 13, 20, 26, 37, 44, 48, 57, 66, 73, 80]);

/**
 * Generates a realistic 84-day fat-loss journey with natural water-weight oscillations,
 * occasional social dinners, sleep correlations, strength/cardio sessions, and habit streaks.
 */
export function createDemoHealthState(todayIso: string = toLocalIsoDate()): HealthDataState {
  const profile = sampleProfile(todayIso);
  const foodLogs: FoodLogEntry[] = [];
  const weightLogs: WeightLogEntry[] = [];
  const bodyMeasurements: BodyMeasurementEntry[] = [];
  const waterLogs: WaterLogEntry[] = [];
  const exerciseLogs: ExerciseLogEntry[] = [];
  const sleepLogs: SleepLogEntry[] = [];
  const dailySteps: Record<string, number> = {};
  const habitCheckIns: Record<string, string[]> = {};

  let strengthDays = 0;
  const totalDays = SAMPLE_DAYS;
  const startW = 81.2;
  const endTrueW = 75.3; // ~5.9 kg true fat loss over 12 weeks (~0.49 kg/wk)

  for (let i = totalDays; i >= 0; i--) {
    const date = addDaysIso(todayIso, -i);
    const progress = (totalDays - i) / totalDays;
    const n1 = seededNoise(i + 11);
    const n2 = seededNoise(i * 3 + 7);
    const n3 = seededNoise(i * 7 + 19);

    const isToday = i === 0;
    const weekend = ['sat', 'sun'].includes(getWeekdayKey(date));
    const at = (minutes: number) => dateAtMinutes(date, Math.round(minutes));
    const wake = (weekend ? 8 * 60 + 10 : 6 * 60 + 50) + n1 * 35;
    const tBreakfast = wake + 70 + n2 * 25;
    const tLunch = 12 * 60 + (weekend ? 30 : 5) + n3 * 45;
    const tSnack = 15 * 60 + 10 + n1 * 80;
    const isSocialDay = DINNERS_OUT.has(i);
    // Some weekends start with lunch; some days skip the snack; some end with fruit
    const isBrunchDay = weekend && !isToday && n3 > 0.45;
    const hasSnack = isToday || n2 < 0.78;
    const hasEveningFruit = !isToday && !isSocialDay && n3 < 0.34;
    const isPoorSleep = i % 9 === 3;
    const tDinner = isSocialDay ? 19 * 60 + 20 + n2 * 40 : 18 * 60 + 5 + n2 * 50;

    // Sleep record
    const sleepHours = isPoorSleep
      ? Number((5.6 + n1 * 0.7).toFixed(1))
      : Number((7.1 + n2 * 1.1).toFixed(1));
    if (!isToday || n1 > 0.2) {
      sleepLogs.push({
        id: `slp-${date}`,
        date,
        hours: sleepHours,
        quality: isPoorSleep ? 2 : n1 > 0.5 ? 5 : 4,
        highSodium: isSocialDay,
        note: isSocialDay ? '朋友聚餐略重口' : isPoorSleep ? '加班晚睡' : undefined,
      });
    }

    // Weight entry (skip ~15% days realistically, always include today & recent days)
    const prevNightPoorSleep = (i + 1) % 9 === 3;
    const prevNightSocial = DINNERS_OUT.has(i + 1);
    const shouldWeigh = i <= 6 || prevNightPoorSleep || isPoorSleep || n2 > 0.14;
    if (shouldWeigh) {
      const trueWeight = startW + (endTrueW - startW) * progress;
      // Poor sleep or high-sodium social meal on night (d-1) causes realistic water retention on morning d!
      const spike = (prevNightSocial ? 0.52 : 0) + (prevNightPoorSleep ? 0.44 : 0);
      const dailyJitter = (n1 - 0.5) * 0.36;
      const scaleKg = Number((trueWeight + spike + dailyJitter).toFixed(1));
      const bfPct = Number((24.8 - progress * 2.4 + (n3 - 0.5) * 0.25).toFixed(1));
      weightLogs.push({
        id: `wt-${date}`,
        date,
        weightKg: scaleKg,
        bodyFatPct: i % 3 === 0 || isToday ? bfPct : undefined,
        mood: prevNightPoorSleep ? 'tired' : prevNightSocial ? 'bloated' : n1 > 0.55 ? 'great' : 'calm',
        note: prevNightSocial
          ? '昨晚聚餐轻微水肿，看趋势线稳住'
          : prevNightPoorSleep
            ? '昨晚睡眠不足导致晨重略涨，属正常水分波动'
            : isToday
              ? '晨起空腹称重'
              : undefined,
        createdAt: at(wake + 12),
      });
    }

    // Body measurements weekly
    if (i % 7 === 0) {
      bodyMeasurements.push({
        id: `bm-${date}`,
        date,
        waistCm: Number((88.5 - progress * 4.3).toFixed(1)),
        hipCm: Number((98.2 - progress * 2.1).toFixed(1)),
        chestCm: Number((97.0 - progress * 0.8).toFixed(1)),
        armCm: Number((33.4 - progress * 0.2).toFixed(1)),
        thighCm: Number((57.6 - progress * 1.4).toFixed(1)),
      });
    }

    // Steps
    dailySteps[date] = isToday ? 6420 : Math.round(6200 + n2 * 5200);

    // Water logs
    const targetCups = isToday ? 5 : Math.round(6 + n1 * 3);
    for (let c = 0; c < targetCups; c++) {
      waterLogs.push({
        id: `wtr-${date}-${c}`,
        date,
        amountMl: c % 2 === 0 ? 350 : 300,
        timestamp: at(wake + 25 + c * (isToday ? 118 : 104) + seededNoise(i * 13 + c) * 40),
      });
    }

    // Exercise logs (~4x per week)
    if (i > 0 && (i % 7 === 0 || i % 7 === 2 || i % 7 === 4 || i % 7 === 5)) {
      const isStrength = i % 2 === 0;
      exerciseLogs.push({
        id: `ex-${date}`,
        date,
        name: isStrength ? '器械抗阻 / 力量训练' : i % 3 === 0 ? '慢跑 (配速 6:30-7:30)' : '快走 / 爬坡散步',
        category: isStrength ? 'strength' : i % 3 === 0 ? 'cardio' : 'walking',
        durationMin: isStrength ? 45 : 35,
        met: isStrength ? 5.0 : i % 3 === 0 ? 7.2 : 4.3,
        caloriesBurned: isStrength ? 295 : i % 3 === 0 ? 320 : 198,
        lifts: isStrength ? sampleLifts(strengthDays++, progress, (i + 1) % 9 === 3) : undefined,
        timestamp: at((weekend ? 10 * 60 + 40 : 20 * 60 + 25) + n3 * 35),
      });
    } else if (isToday) {
      exerciseLogs.push({
        id: `ex-${date}`,
        date,
        name: '快走 / 爬坡散步',
        category: 'walking',
        durationMin: 30,
        met: 4.3,
        caloriesBurned: 170,
        timestamp: at(13 * 60 + 25),
      });
    }

    // Food logs (for past days full day; for today breakfast + lunch + snack so user has room to log dinner!)
    // Breakfast
    if (!isBrunchDay) foodLogs.push(
      {
        id: `fl-${date}-b1`,
        date,
        mealType: 'breakfast',
        foodId: 'boiled-egg',
        name: '水煮鸡蛋 / 茶叶蛋',
        grams: 110,
        servingLabel: '2个 (110g)',
        calories: 158,
        protein: 13.9,
        carbs: 1.2,
        fat: 10.8,
        fiber: 0,
        eatenAt: toHhMm(tBreakfast),
        timestamp: at(tBreakfast),
      },
      {
        id: `fl-${date}-b2`,
        date,
        mealType: 'breakfast',
        foodId: n1 > 0.5 ? 'whole-wheat-bread' : 'rolled-oats',
        name: n1 > 0.5 ? '100%全麦吐司面包' : '即食纯燕麦片 (干)',
        grams: n1 > 0.5 ? 70 : 45,
        servingLabel: n1 > 0.5 ? '2片 (70g)' : '4勺 (45g)',
        calories: n1 > 0.5 ? 172 : 170,
        protein: n1 > 0.5 ? 7.3 : 6.1,
        carbs: n1 > 0.5 ? 30.2 : 29.8,
        fat: n1 > 0.5 ? 2.5 : 3.0,
        fiber: n1 > 0.5 ? 4.8 : 4.5,
        eatenAt: toHhMm(tBreakfast),
        timestamp: at(tBreakfast),
      },
      {
        id: `fl-${date}-b3`,
        date,
        mealType: 'breakfast',
        foodId: 'skim-latte',
        name: '脱脂/燕麦无糖拿铁',
        grams: 380,
        servingLabel: '1大杯 (380ml)',
        calories: 118,
        protein: 8.7,
        carbs: 13.7,
        fat: 2.7,
        fiber: 0,
        eatenAt: toHhMm(tBreakfast + 4),
        timestamp: at(tBreakfast + 4),
      },
    );

    // Lunch
    if (n2 > 0.45) {
      foodLogs.push(
        {
          id: `fl-${date}-l1`,
          date,
          mealType: 'lunch',
          foodId: 'chicken-breast-cooked',
          name: '香煎/水煮鸡胸肉',
          grams: 170,
          servingLabel: '1大块 (170g)',
          calories: 226,
          protein: 46.9,
          carbs: 0.9,
          fat: 3.6,
          fiber: 0,
          eatenAt: toHhMm(tLunch),
        timestamp: at(tLunch),
        },
        {
          id: `fl-${date}-l2`,
          date,
          mealType: 'lunch',
          foodId: 'brown-quinoa-rice',
          name: '糙米藜麦杂粮饭 (熟)',
          grams: 180,
          servingLabel: '1碗 (180g)',
          calories: 202,
          protein: 6.5,
          carbs: 40.3,
          fat: 2.0,
          fiber: 5.0,
          eatenAt: toHhMm(tLunch),
        timestamp: at(tLunch),
        },
        {
          id: `fl-${date}-l3`,
          date,
          mealType: 'lunch',
          foodId: 'broccoli-steamed',
          name: '白灼/清炒西兰花',
          grams: 200,
          servingLabel: '1盘 (200g)',
          calories: 70,
          protein: 5.6,
          carbs: 13.2,
          fat: 0.8,
          fiber: 6.6,
          eatenAt: toHhMm(tLunch),
        timestamp: at(tLunch),
        },
      );
    } else {
      foodLogs.push({
        id: `fl-${date}-l1`,
        date,
        mealType: 'lunch',
        foodId: 'light-salad-chicken',
        name: '轻食鸡胸肉藜麦能量碗 (油醋汁)',
        grams: 450,
        servingLabel: '1份标准碗 (450g)',
        calories: 531,
        protein: 44.1,
        carbs: 50.4,
        fat: 16.2,
        fiber: 11.3,
        eatenAt: toHhMm(tLunch),
        timestamp: at(tLunch),
      });
    }

    // Afternoon Snack
    if (hasSnack) foodLogs.push({
      id: `fl-${date}-s1`,
      date,
      mealType: 'snack',
      foodId: n3 > 0.5 ? 'greek-yogurt-unsweetened' : 'whey-protein-scoop',
      name: n3 > 0.5 ? '无糖希腊酸奶' : '乳清蛋白粉 (冲饮)',
      grams: n3 > 0.5 ? 160 : 32,
      servingLabel: n3 > 0.5 ? '1杯 (160g)' : '1勺 (32g)',
      calories: n3 > 0.5 ? 117 : 122,
      protein: n3 > 0.5 ? 15.7 : 25.6,
      carbs: n3 > 0.5 ? 6.2 : 2.1,
      fat: n3 > 0.5 ? 3.0 : 1.1,
      fiber: n3 > 0.5 ? 0 : 0.3,
      eatenAt: toHhMm(tSnack),
        timestamp: at(tSnack),
    });

    // Dinner (for past days complete; for today leave open or add a light snack so user sees realistic in-progress day)
    if (!isToday) {
      if (isSocialDay) {
        foodLogs.push(
          {
            id: `fl-${date}-d1`,
            date,
            mealType: 'dinner',
            foodId: 'hotpot-beef-clear',
            name: '潮汕牛肉火锅 (清汤涮肉+蔬菜)',
            grams: 620,
            servingLabel: '聚餐份 (620g)',
            calories: 694,
            protein: 85.6,
            carbs: 21.7,
            fat: 28.5,
            fiber: 11.2,
            eatenAt: toHhMm(tDinner),
        timestamp: at(tDinner),
          },
          {
            id: `fl-${date}-d2`,
            date,
            mealType: 'dinner',
            foodId: 'light-milk-tea',
            name: '轻乳茶 / 伯牙绝弦 (不另加糖)',
            grams: 450,
            servingLabel: '1中杯 (450ml)',
            calories: 162,
            protein: 5.4,
            carbs: 18.5,
            fat: 7.2,
            fiber: 0,
            eatenAt: toHhMm(tDinner + 35),
        timestamp: at(tDinner + 35),
          },
        );
      } else {
        foodLogs.push(
          {
            id: `fl-${date}-d1`,
            date,
            mealType: 'dinner',
            foodId: n1 > 0.45 ? 'lean-beef-cooked' : 'shrimp-cooked',
            name: n1 > 0.45 ? '卤牛腱子 / 瘦牛肉' : '白灼基围虾 / 虾仁',
            grams: 150,
            servingLabel: '1份 (150g)',
            calories: n1 > 0.45 ? 222 : 149,
            protein: n1 > 0.45 ? 39.3 : 32.7,
            carbs: n1 > 0.45 ? 1.8 : 0.6,
            fat: n1 > 0.45 ? 6.2 : 1.4,
            fiber: 0,
            eatenAt: toHhMm(tDinner),
        timestamp: at(tDinner),
          },
          {
            id: `fl-${date}-d2`,
            date,
            mealType: 'dinner',
            foodId: 'sweet-potato-steamed',
            name: '蒸红薯 / 紫薯',
            grams: 200,
            servingLabel: '1个 (200g)',
            calories: 172,
            protein: 3.2,
            carbs: 40.2,
            fat: 0.2,
            fiber: 6.0,
            eatenAt: toHhMm(tDinner),
        timestamp: at(tDinner),
          },
          {
            id: `fl-${date}-d3`,
            date,
            mealType: 'dinner',
            foodId: 'leafy-greens-stirfry',
            name: '清炒时蔬 (油麦菜/生菜/菠菜)',
            grams: 220,
            servingLabel: '1盘 (220g)',
            calories: 101,
            protein: 4.6,
            carbs: 7.9,
            fat: 6.2,
            fiber: 4.8,
            eatenAt: toHhMm(tDinner),
        timestamp: at(tDinner),
          },
        );
      }
    }

    if (hasEveningFruit) {
      foodLogs.push({
        id: `fl-${date}-s2`,
        date,
        mealType: 'snack',
        foodId: 'apple-fresh',
        name: '苹果',
        grams: 200,
        servingLabel: '1个 (200g)',
        calories: 106,
        protein: 0.4,
        carbs: 27,
        fat: 0.4,
        fiber: 4.2,
        eatenAt: toHhMm(tDinner + 95),
        timestamp: at(tDinner + 95),
      });
    }

    // The rest are read from the log, so only this one is ticked by hand
    habitCheckIns[date] = isToday || (!isSocialDay && (i <= 14 || (i % 11 !== 0 && n3 > 0.3))) ? ['h-no-sugar-drink'] : [];
  }

  // One hand-timed fast; the rest are read straight from the meal times
  const fastingSessions = [
    {
      id: 'fast-prev-1',
      startAt: dateAtMinutes(addDaysIso(todayIso, -3), 18 * 60 + 50),
      targetHours: 14,
      endAt: dateAtMinutes(addDaysIso(todayIso, -2), 9 * 60 + 20),
    },
  ];

  return {
    version: 1,
    profile,
    preferences: {
      theme: 'dark',
      locale: 'zh',
      weightUnit: 'kg',
      showDemoBanner: true,
    },
    favoriteFoodIds: [
      'boiled-egg',
      'chicken-breast-cooked',
      'skim-latte',
      'brown-quinoa-rice',
      'shrimp-cooked',
      'greek-yogurt-unsweetened',
      'broccoli-steamed',
      'light-salad-chicken',
    ],
    customFoods: [],
    mealTemplates: DEFAULT_MEAL_TEMPLATES,
    foodLogs,
    weightLogs,
    bodyMeasurements,
    waterLogs,
    exerciseLogs,
    sleepLogs,
    dailySteps,
    habits: DEFAULT_HABITS,
    habitCheckIns,
    streakFreezeDates: [addDaysIso(todayIso, -15)],
    fastingSessions,
    checkInHistory: [],
  };
}

/** The day the sample is paused on */
export function sampleDay(sample: Pick<HealthDataState, 'profile'>): string {
  return addDaysIso(sample.profile.startDate, SAMPLE_DAYS);
}

/**
 * The sample made again for today, so that someone who looked around and comes back another
 * day finds it full and not abandoned. Null means leave things as they are: as soon as anything
 * in it is theirs, it stays word for word.
 */
export function sampleForToday(state: HealthDataState, todayIso: string): HealthDataState | null {
  if (!state.preferences?.showDemoBanner || state.updatedAt || !state.profile?.startDate) return null;
  const made = sampleDay(state);
  if (made === todayIso) return null;
  // 2.x did not note every change. The person in its sample was another one, so it stays too.
  const { clock } = state.profile;
  if (JSON.stringify(state.profile) !== JSON.stringify({ ...sampleProfile(made), clock })) return null;
  const fresh = createDemoHealthState(todayIso);
  return { ...fresh, profile: { ...fresh.profile, clock }, preferences: state.preferences, updatedAt: 0 };
}

/** Creates a clean fresh user state when user chooses "清空演示数据，开启我的真实记录" */
export function createFreshHealthState(profileOverrides?: Partial<UserProfile>): HealthDataState {
  const todayIso = toLocalIsoDate();
  const baseProfile = createDefaultProfile(todayIso);
  const startWeight = profileOverrides?.startWeightKg ?? baseProfile.startWeightKg;
  return {
    version: 1,
    profile: {
      ...baseProfile,
      name: '我',
      startDate: todayIso,
      calibratedTdee: null,
      onboardingCompleted: true,
      ...profileOverrides,
    },
    preferences: {
      theme: 'dark',
      locale: 'zh',
      weightUnit: 'kg',
      showDemoBanner: false,
    },
    favoriteFoodIds: ['boiled-egg', 'chicken-breast-cooked', 'skim-latte', 'brown-quinoa-rice'],
    customFoods: [],
    mealTemplates: DEFAULT_MEAL_TEMPLATES,
    foodLogs: [],
    weightLogs: [
      {
        id: `wt-init-${todayIso}`,
        date: todayIso,
        weightKg: startWeight,
        bodyFatPct: profileOverrides?.bodyFatPct ?? undefined,
        mood: 'great',
        note: '起始体重记录',
        createdAt: Date.now(),
      },
    ],
    bodyMeasurements: [],
    waterLogs: [],
    exerciseLogs: [],
    sleepLogs: [],
    dailySteps: {},
    habits: DEFAULT_HABITS,
    habitCheckIns: {},
    streakFreezeDates: [],
    fastingSessions: [],
    checkInHistory: [],
  };
}
