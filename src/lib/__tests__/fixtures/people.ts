import { createDemoHealthState } from '@/data/demoSeed';
import { addDaysIso, diffDaysIso } from '@/lib/date';
import type { HealthDataState } from '@/types/health';

/** People the sample journey says nothing about. All of them are looked at on this day, at 17:20 in Beijing. */
export const TODAY = '2026-12-24';
export const NOW = new Date('2026-12-24T09:20:00Z');

const DAY = 86_400_000;
const sample = () => {
  const s = createDemoHealthState(TODAY);
  return { ...s, preferences: { ...s.preferences, showDemoBanner: false } };
};
const wobble = (i: number) => Math.sin(i * 12.9898) * 0.25;
const weighed = (s: HealthDataState, at: (daysAgo: number) => number) =>
  s.weightLogs.map((w, i) => ({ ...w, weightKg: Math.round((at(diffDaysIso(w.date, TODAY)) + wobble(i)) * 10) / 10 }));
const eating = (s: HealthDataState, k: number) =>
  s.foodLogs.map((f) => ({ ...f, calories: Math.round(f.calories * k), protein: f.protein * k, carbs: f.carbs * k, fat: f.fat * k, grams: Math.round(f.grams * k) }));

/** Reached 72 kg five weeks ago and holds it */
export function holding(): HealthDataState {
  const s = sample();
  return {
    ...s, profile: { ...s.profile, targetWeightKg: 72, weeklyRateKg: 0, calibratedTdee: 2150 },
    foodLogs: eating(s, 1.38), weightLogs: weighed(s, (ago) => (ago > 35 ? 72 + (ago - 35) * 0.09 : 72)),
  };
}

/** Loses half a kilo a week and has just got to where they wanted to be, 75.8 kg */
export function arrived(): HealthDataState {
  const s = sample();
  return { ...s, profile: { ...s.profile, targetWeightKg: 75.8 } };
}

/** 165 cm, on the way to 47 kg. The healthy range for that height starts at 50.4 */
export function tooLight(nowKg = 49.6, targetWeightKg = 47): HealthDataState {
  const s = sample();
  return {
    ...s, profile: { ...s.profile, gender: 'female', heightCm: 165, startWeightKg: nowKg + 5.5, targetWeightKg, calibratedTdee: 1700 },
    weightLogs: weighed(s, (ago) => nowKg + ago * 0.065), foodLogs: eating(s, 0.78),
  };
}

/** Gains 0.2 kg a week on purpose */
export function gaining(): HealthDataState {
  const s = sample();
  return {
    ...s, profile: { ...s.profile, startWeightKg: 66, targetWeightKg: 72, weeklyRateKg: 0.2, calibratedTdee: 2280 },
    foodLogs: eating(s, 1.6), weightLogs: weighed(s, (ago) => 68.4 - ago * 0.028),
  };
}

/** Mostly forgets dinner, and the weight has stood still for four weeks */
export function forgetsDinner(): HealthDataState {
  const s = sample();
  return {
    ...s,
    foodLogs: s.foodLogs.filter((f) => f.mealType !== 'dinner' || Number(f.date.slice(8)) % 3 === 0),
    sleepLogs: s.sleepLogs.map((x) => ({ ...x, hours: 7.6 })),
    weightLogs: weighed(s, (ago) => (ago > 28 ? 78 + (ago - 28) * 0.05 : 78)).map((w) => ({ ...w, mood: 'calm' })),
  };
}

/** The same records, `days` earlier */
function earlier(s: HealthDataState, days: number): HealthDataState {
  const move = <T extends { id: string; date: string }>(list: T[]): T[] =>
    list.map((x) => {
      const y = { ...x, id: `${x.id}-${days}`, date: addDaysIso(x.date, -days) } as T & { timestamp?: number; createdAt?: number };
      if (y.timestamp) y.timestamp -= days * DAY;
      if (y.createdAt) y.createdAt -= days * DAY;
      return y;
    });
  const moveKeys = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).map(([d, v]) => [addDaysIso(d, -days), v]));
  return {
    ...s, foodLogs: move(s.foodLogs), weightLogs: move(s.weightLogs), waterLogs: move(s.waterLogs), exerciseLogs: move(s.exerciseLogs),
    sleepLogs: move(s.sleepLogs), bodyMeasurements: move(s.bodyMeasurements), dailySteps: moveKeys(s.dailySteps),
    habitCheckIns: moveKeys(s.habitCheckIns), fastingSessions: [],
  };
}

/** Everything of the sample, last touched `days` ago */
export function back(days = 24): HealthDataState {
  return earlier(sample(), days);
}

/**
 * Two years in. 15 kg down in the first fifteen months and held since. Missed twenty single days
 * and gave each a rest pass, and was away for five days last summer.
 */
export function twoYears(): HealthDataState {
  const s = sample();
  const oldest = addDaysIso(TODAY, -84);
  const missed = new Set(Array.from({ length: 20 }, (_, i) => addDaysIso(TODAY, -(150 + i * 28))));
  const away = new Set(Array.from({ length: 5 }, (_, i) => addDaysIso(TODAY, -(130 + i))));
  const there = (d: string) => !missed.has(d) && !away.has(d);
  const blocks = Array.from({ length: 9 }, (_, i) => earlier(s, i * 84));
  const all = <T extends { date: string }>(of: (b: HealthDataState) => T[]): T[] =>
    blocks.flatMap((b, i) => of(b).filter((x) => x.date > addDaysIso(oldest, -i * 84) && there(x.date)));
  const allKeys = <T,>(of: (b: HealthDataState) => Record<string, T>): Record<string, T> =>
    Object.fromEntries(blocks.flatMap((b) => Object.entries(of(b))).filter(([d]) => there(d)));
  const both = {
    ...s, foodLogs: all((b) => b.foodLogs), weightLogs: all((b) => b.weightLogs), waterLogs: all((b) => b.waterLogs), exerciseLogs: all((b) => b.exerciseLogs),
    sleepLogs: all((b) => b.sleepLogs), bodyMeasurements: all((b) => b.bodyMeasurements), dailySteps: allKeys((b) => b.dailySteps), habitCheckIns: allKeys((b) => b.habitCheckIns),
  };
  return {
    ...both, profile: { ...s.profile, startDate: addDaysIso(TODAY, -755), startWeightKg: 87.5, targetWeightKg: 72, weeklyRateKg: 0, goalMode: 'maintain', calibratedTdee: 2150 },
    foodLogs: eating(both, 1.38), weightLogs: weighed(both, (ago) => (ago > 300 ? 72 + (ago - 300) * 0.034 : 72)),
    streakFreezeDates: [...missed].sort(), fastingSessions: s.fastingSessions,
  };
}

/** Started `days` days ago, today included */
export function newcomer(days = 3): HealthDataState {
  const s = sample();
  const from = addDaysIso(TODAY, 1 - days);
  const keep = <T extends { date: string }>(list: T[]) => list.filter((x) => x.date >= from);
  const keepKeys = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([d]) => d >= from));
  return {
    ...s, profile: { ...s.profile, startWeightKg: 75.6, calibratedTdee: null },
    foodLogs: keep(s.foodLogs), weightLogs: keep(s.weightLogs), waterLogs: keep(s.waterLogs), exerciseLogs: keep(s.exerciseLogs),
    sleepLogs: keep(s.sleepLogs), bodyMeasurements: [], dailySteps: keepKeys(s.dailySteps), habitCheckIns: keepKeys(s.habitCheckIns), fastingSessions: [],
  };
}

/** Steps on the scale every morning and logs no food */
export function onlyWeighs(): HealthDataState {
  return { ...sample(), foodLogs: [], waterLogs: [], exerciseLogs: [], dailySteps: {}, habitCheckIns: {}, fastingSessions: [] };
}
