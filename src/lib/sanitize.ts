import type {
  ActivityLevel,
  AppPreferences,
  BmrAlgorithm,
  FastingProtocol,
  HealthDataState,
  MealType,
  UserProfile,
  WeekdayKey,
} from '@/types/health';
import { formatBeijingTime } from './date.ts';
import { parseHhMm } from './clock.ts';

/**
 * The one gate every outside copy of the diary passes through before the app trusts it:
 * what was saved on this device, a backup file, and whatever another device synced.
 *
 * It repairs what it can and drops only what cannot be a record at all. A record that is
 * already fine is returned as the same object, fields it does not know are left alone, so
 * running it twice (or on another device) changes nothing.
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const WEEKDAYS: WeekdayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const ACTIVITY: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active', 'athlete'];
const BMR: BmrAlgorithm[] = ['mifflin', 'katch', 'cunningham', 'harris'];
const FASTING: FastingProtocol[] = ['14:10', '16:8', '18:6', '20:4', 'custom'];

type Dict = Record<string, unknown>;

const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v);
const isDate = (v: unknown): v is string => typeof v === 'string' && DATE.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`));
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export interface SanitizeReport {
  /** Records that had to be changed to be usable */
  repaired: number;
  /** Entries that could not be records at all */
  dropped: number;
}

class Pass {
  repaired = 0;
  dropped = 0;

  /** A number inside a range, or the fallback */
  num(v: unknown, min: number, max: number, fallback: number): number {
    return finite(v) ? Math.min(max, Math.max(min, v)) : fallback;
  }

  /**
   * Checks every entry of a list. `fix` returns the entry itself when nothing is wrong,
   * a corrected copy, or null when it is not a record.
   */
  list<T>(raw: unknown, fix: (item: Dict) => Dict | null, withId = true): T[] {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    let changed = false;
    const out: unknown[] = [];
    for (const item of raw) {
      if (!isDict(item) || (withId && (typeof item.id !== 'string' || !item.id || seen.has(item.id)))) {
        this.dropped++;
        changed = true;
        continue;
      }
      if (withId) seen.add(item.id as string);
      const fixed = fix(item);
      if (fixed === null) {
        this.dropped++;
        changed = true;
        continue;
      }
      if (fixed !== item) {
        this.repaired++;
        changed = true;
      }
      out.push(fixed);
    }
    return (changed ? out : raw) as T[];
  }

  /** Copies an item only when one of its numbers is unusable */
  numbers(item: Dict, spec: Record<string, [min: number, max: number, fallback: number]>): Dict {
    let next = item;
    for (const key in spec) {
      const [min, max, fallback] = spec[key];
      const v = item[key];
      const ok = this.num(v, min, max, fallback);
      if (ok !== v) {
        if (next === item) next = { ...item };
        next[key] = ok;
      }
    }
    return next;
  }
}

const MACROS = {
  calories: [0, 20000, 0],
  protein: [0, 2000, 0],
  carbs: [0, 2000, 0],
  fat: [0, 2000, 0],
  fiber: [0, 500, 0],
} satisfies Record<string, [number, number, number]>;

function profileFrom(raw: unknown, base: UserProfile, pass: Pass): UserProfile {
  if (!isDict(raw)) {
    pass.repaired++;
    return base;
  }
  const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(v as T) ? (v as T) : fallback;
  const offsets = isDict(raw.calorieCyclingOffsets) ? raw.calorieCyclingOffsets : {};
  const next: UserProfile = {
    ...base,
    ...(raw as Partial<UserProfile>),
    name: typeof raw.name === 'string' ? raw.name.slice(0, 40) : base.name,
    gender: pick(raw.gender, ['male', 'female'] as const, base.gender),
    age: pass.num(raw.age, 10, 110, base.age),
    heightCm: pass.num(raw.heightCm, 100, 250, base.heightCm),
    startWeightKg: pass.num(raw.startWeightKg, 25, 300, base.startWeightKg),
    targetWeightKg: pass.num(raw.targetWeightKg, 25, 300, base.targetWeightKg),
    bodyFatPct: finite(raw.bodyFatPct) && raw.bodyFatPct > 3 && raw.bodyFatPct < 65 ? raw.bodyFatPct : null,
    activityLevel: pick(raw.activityLevel, ACTIVITY, base.activityLevel),
    bmrAlgorithm: pick(raw.bmrAlgorithm, BMR, base.bmrAlgorithm),
    goalMode: pick(raw.goalMode, ['lose', 'maintain', 'gain'] as const, base.goalMode),
    weeklyRateKg: pass.num(raw.weeklyRateKg, -1.2, 0.6, base.weeklyRateKg),
    calibratedTdee: finite(raw.calibratedTdee) && raw.calibratedTdee >= 1000 && raw.calibratedTdee <= 6000 ? raw.calibratedTdee : null,
    exerciseEatBackRatio: pass.num(raw.exerciseEatBackRatio, 0, 1, base.exerciseEatBackRatio),
    proteinPerKg: pass.num(raw.proteinPerKg, 0.8, 3, base.proteinPerKg),
    fatCalorieShare: pass.num(raw.fatCalorieShare, 0.15, 0.5, base.fatCalorieShare),
    waterTargetMl: pass.num(raw.waterTargetMl, 500, 8000, base.waterTargetMl),
    stepTarget: pass.num(raw.stepTarget, 1000, 60000, base.stepTarget),
    sleepTargetHours: pass.num(raw.sleepTargetHours, 4, 12, base.sleepTargetHours),
    calorieCyclingEnabled: raw.calorieCyclingEnabled === true,
    calorieCyclingOffsets: Object.fromEntries(
      WEEKDAYS.map((k) => [k, pass.num(offsets[k], -600, 600, 0)]),
    ) as Record<WeekdayKey, number>,
    fastingProtocol: pick(raw.fastingProtocol, FASTING, base.fastingProtocol),
    customFastingHours: pass.num(raw.customFastingHours, 10, 24, base.customFastingHours),
    onboardingCompleted: raw.onboardingCompleted === true,
    startDate: isDate(raw.startDate) ? raw.startDate : base.startDate,
  };
  // Same content means the stored object can stay as it is
  return JSON.stringify(next) === JSON.stringify(raw) ? (raw as unknown as UserProfile) : next;
}

/** A profile with every field inside its believable range, falling back to `base` field by field */
export function sanitizeProfile(raw: unknown, base: UserProfile): UserProfile {
  return profileFrom(raw, base, new Pass());
}

function preferencesFrom(raw: unknown, base: AppPreferences): AppPreferences {
  const p = isDict(raw) ? raw : {};
  return {
    theme: p.theme === 'light' || p.theme === 'dark' ? p.theme : base.theme,
    locale: p.locale === 'en' || p.locale === 'zh' ? p.locale : base.locale,
    weightUnit: p.weightUnit === 'jin' || p.weightUnit === 'lbs' || p.weightUnit === 'kg' ? p.weightUnit : base.weightUnit,
    showDemoBanner: typeof p.showDemoBanner === 'boolean' ? p.showDemoBanner : base.showDemoBanner,
  };
}

function record<V>(raw: unknown, keep: (key: string, value: unknown) => V | undefined, pass: Pass): Record<string, V> {
  if (!isDict(raw)) return {};
  let changed = false;
  const out: Record<string, V> = {};
  for (const [key, value] of Object.entries(raw)) {
    const v = keep(key, value);
    if (v === undefined) {
      pass.dropped++;
      changed = true;
      continue;
    }
    if (v !== value) changed = true;
    out[key] = v;
  }
  return changed ? out : (raw as Record<string, V>);
}

function strings(raw: unknown, ok: (s: string) => boolean): string[] {
  if (!Array.isArray(raw)) return [];
  const out = [...new Set(raw.filter((s): s is string => typeof s === 'string' && ok(s)))];
  return out.length === raw.length ? (raw as string[]) : out;
}

/**
 * Returns a diary the whole app can rely on. `base` supplies anything missing, normally a
 * fresh profile or what the device already holds.
 */
export function sanitizeHealthData(
  input: unknown,
  base: HealthDataState,
): { state: HealthDataState; report: SanitizeReport } {
  const raw = isDict(input) ? input : {};
  const pass = new Pass();
  const text = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
  const withText = (item: Dict, keys: string[]): Dict => {
    let next = item;
    for (const k of keys) {
      if (typeof item[k] !== 'string') {
        if (next === item) next = { ...item };
        next[k] = text(item[k]);
      }
    }
    return next;
  };

  const foodLogs = pass.list<HealthDataState['foodLogs'][number]>(raw.foodLogs, (f) => {
    if (!isDate(f.date)) return null;
    let next = pass.numbers(withText(f, ['name', 'servingLabel']), { ...MACROS, grams: [0, 10000, 100], timestamp: [0, Number.MAX_SAFE_INTEGER, 0] });
    if (!MEALS.includes(f.mealType as MealType)) next = { ...next, mealType: 'snack' };
    // 2.2 stored the eating time as epoch milliseconds
    if (finite(f.eatenAt)) next = { ...next, eatenAt: f.eatenAt > 0 ? formatBeijingTime(f.eatenAt) : undefined };
    else if (f.eatenAt !== undefined && parseHhMm(text(f.eatenAt)) === null) next = { ...next, eatenAt: undefined };
    return next;
  });

  const weightLogs = pass.list<HealthDataState['weightLogs'][number]>(raw.weightLogs, (w) => {
    if (!isDate(w.date) || !finite(w.weightKg) || w.weightKg < 20 || w.weightKg > 400) return null;
    let next = pass.numbers(w, { createdAt: [0, Number.MAX_SAFE_INTEGER, 0] });
    if (w.bodyFatPct !== undefined && !(finite(w.bodyFatPct) && w.bodyFatPct > 3 && w.bodyFatPct < 65)) {
      next = { ...next, bodyFatPct: undefined };
    }
    return next;
  });

  const cm = (v: unknown) => v === undefined || (finite(v) && v > 0 && v < 400);
  const bodyMeasurements = pass.list<HealthDataState['bodyMeasurements'][number]>(raw.bodyMeasurements, (m) => {
    if (!isDate(m.date)) return null;
    const fields = ['waistCm', 'hipCm', 'chestCm', 'armCm', 'thighCm'];
    if (fields.every((k) => cm(m[k]))) return m;
    const next = { ...m };
    for (const k of fields) if (!cm(m[k])) delete next[k];
    return next;
  });

  const waterLogs = pass.list<HealthDataState['waterLogs'][number]>(raw.waterLogs, (w) =>
    isDate(w.date) && finite(w.amountMl) && w.amountMl > 0 && w.amountMl <= 20000
      ? pass.numbers(w, { timestamp: [0, Number.MAX_SAFE_INTEGER, 0] })
      : null,
  );

  const exerciseLogs = pass.list<HealthDataState['exerciseLogs'][number]>(raw.exerciseLogs, (e) =>
    isDate(e.date)
      ? pass.numbers(withText(e, ['name']), {
          durationMin: [0, 1440, 0], met: [0, 30, 4], caloriesBurned: [0, 20000, 0], timestamp: [0, Number.MAX_SAFE_INTEGER, 0],
        })
      : null,
  );

  const sleepLogs = pass.list<HealthDataState['sleepLogs'][number]>(raw.sleepLogs, (s) =>
    isDate(s.date) && finite(s.hours) && s.hours > 0 && s.hours <= 24 ? pass.numbers(s, { quality: [1, 5, 3] }) : null,
  );

  const customFoods = pass.list<HealthDataState['customFoods'][number]>(raw.customFoods, (f) => {
    if (typeof f.name !== 'string' || !f.name.trim()) return null;
    let next = pass.numbers(withText(f, ['defaultServingName']), {
      caloriesPer100g: [0, 950, 0], proteinPer100g: [0, 100, 0], carbsPer100g: [0, 100, 0], fatPer100g: [0, 100, 0],
      fiberPer100g: [0, 100, 0], defaultServingGrams: [1, 5000, 100],
    });
    if (!Array.isArray(f.tags)) next = { ...next, tags: [] };
    if (typeof f.category !== 'string') next = { ...next, category: 'custom' };
    return next;
  });

  const mealTemplates = pass.list<HealthDataState['mealTemplates'][number]>(raw.mealTemplates, (t) => {
    if (typeof t.name !== 'string') return null;
    const items = pass.list<Dict>(t.items, (i) => pass.numbers(withText(i, ['name', 'servingLabel']), { ...MACROS, grams: [0, 10000, 100] }), false);
    let next = t;
    if (items !== t.items) next = { ...next, items };
    if (!MEALS.includes(t.mealType as MealType)) next = { ...next, mealType: 'snack' };
    return items.length ? next : null;
  });

  const habits = pass.list<HealthDataState['habits'][number]>(raw.habits, (h) =>
    typeof h.name === 'string' && h.name.trim()
      ? pass.numbers(withText(h, ['description', 'color', 'category']), { targetPerWeek: [1, 7, 5] })
      : null,
  );

  const fastingSessions = pass.list<HealthDataState['fastingSessions'][number]>(raw.fastingSessions, (s) => {
    if (!finite(s.startAt) || s.startAt <= 0) return null;
    if (s.endAt !== null && !(finite(s.endAt) && s.endAt >= s.startAt)) return null;
    return pass.numbers(s, { targetHours: [1, 72, 16] });
  });

  const checkInHistory = pass.list<HealthDataState['checkInHistory'][number]>(raw.checkInHistory, (c) =>
    isDate(c.date) ? pass.numbers(c, { observedTdee: [0, 10000, 0], previousTarget: [0, 10000, 0], newTarget: [0, 10000, 0] }) : null,
  );

  const state: HealthDataState = {
    version: pass.num(raw.version, 1, 1000, base.version),
    profile: profileFrom(raw.profile, base.profile, pass),
    preferences: preferencesFrom(raw.preferences, base.preferences),
    favoriteFoodIds: strings(raw.favoriteFoodIds, Boolean),
    customFoods,
    mealTemplates,
    foodLogs,
    weightLogs,
    bodyMeasurements,
    waterLogs,
    exerciseLogs,
    sleepLogs,
    dailySteps: record(raw.dailySteps, (k, v) => (isDate(k) && finite(v) && v >= 0 ? Math.min(200000, Math.round(v)) : undefined), pass),
    habits,
    habitCheckIns: record(
      raw.habitCheckIns,
      (k, v) => (isDate(k) && Array.isArray(v) ? (v.every((x) => typeof x === 'string') ? (v as string[]) : v.filter((x): x is string => typeof x === 'string')) : undefined),
      pass,
    ),
    streakFreezeDates: strings(raw.streakFreezeDates, isDate),
    fastingSessions,
    checkInHistory,
    deletedIds: record(raw.deletedIds, (_k, v) => (finite(v) ? v : undefined), pass),
    updatedAt: pass.num(raw.updatedAt, 0, Number.MAX_SAFE_INTEGER, 0),
  };
  // Settings written by 3.0's command palette. Kept so an older device that still has the
  // palette does not see them vanish on sync.
  if (isDict(raw.commandPaletteConfig)) state.commandPaletteConfig = raw.commandPaletteConfig;

  return { state, report: { repaired: pass.repaired, dropped: pass.dropped } };
}

/** True when a file is a LeanPulse diary at all, before any repair is tried */
export function looksLikeHealthData(input: unknown): boolean {
  return isDict(input) && isDict(input.profile) && Array.isArray(input.foodLogs);
}

/** Lists that a backup must not carry in a broken shape. A wrong type here means a damaged file. */
export function findDamagedField(input: unknown): string | null {
  if (!isDict(input)) return 'file';
  const lists = [
    'favoriteFoodIds', 'customFoods', 'mealTemplates', 'foodLogs', 'weightLogs', 'bodyMeasurements', 'waterLogs',
    'exerciseLogs', 'sleepLogs', 'habits', 'streakFreezeDates', 'fastingSessions', 'checkInHistory',
  ];
  for (const key of lists) {
    const v = input[key];
    if (v !== undefined && v !== null && !Array.isArray(v)) return key;
  }
  for (const key of ['profile', 'dailySteps', 'habitCheckIns']) {
    const v = input[key];
    if (v !== undefined && v !== null && !isDict(v)) return key;
  }
  return null;
}
