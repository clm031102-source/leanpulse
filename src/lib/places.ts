import type { DailyWeightPoint } from '@/lib/nutrition';
import { formatWeight, fromDisplayWeight, type WeightUnit } from '@/lib/units';
import type { HealthDataState } from '@/types/health';

export interface Place {
  zh: string;
  en: string;
  has: number;
  need: number;
}

const PLACES = 8;

/**
 * Places a person has been, or is on the way to. The weight ones go the way they want to go and
 * never past their own goal, and coming back some of the way does not undo them.
 */
export function places({
  profile, series, foodLogs, waterLogs, exerciseLogs, bestStreak, unit,
}: Pick<HealthDataState, 'profile' | 'foodLogs' | 'waterLogs' | 'exerciseLogs'> & {
  series: DailyWeightPoint[];
  bestStreak: number;
  unit: WeightUnit;
}): Place[] {
  const foodDays = new Set(foodLogs.map((f) => f.date)).size;
  const water = new Map<string, number>();
  for (const w of waterLogs) water.set(w.date, (water.get(w.date) ?? 0) + w.amountMl);
  const waterDays = [...water.values()].filter((ml) => ml >= profile.waterTargetMl * 0.9).length;

  const up = profile.targetWeightKg > profile.startWeightKg;
  const wanted = Math.abs(profile.targetWeightKg - profile.startWeightKg);
  const farthest = series
    .filter((p) => p.date >= profile.startDate)
    .reduce((far, p) => Math.max(far, up ? p.trendKg - profile.startWeightKg : profile.startWeightKg - p.trendKg), 0);
  const steps = unit === 'lbs' ? [2, 5, 10].map((lb) => fromDisplayWeight(lb, 'lbs')) : [1, 3, 5];
  const weight = steps
    .filter((kg) => kg <= wanted + 0.05)
    .map((kg) => {
      const n = formatWeight(kg, unit, 0);
      return { zh: `${up ? '重' : '轻'}了 ${n}`, en: `${up ? 'Up' : 'Down'} ${n}`, has: farthest, need: kg };
    });

  const first: Place[] = [
    { zh: '连续 7 天', en: '7 days in a row', has: bestStreak, need: 7 },
    { zh: '连续 21 天', en: '21 days in a row', has: bestStreak, need: 21 },
    { zh: '记满 14 天饮食', en: '14 days of food logged', has: foodDays, need: 14 },
    { zh: '运动 12 次', en: '12 workouts', has: exerciseLogs.length, need: 12 },
    { zh: '喝够水 15 天', en: '15 days of enough water', has: waterDays, need: 15 },
  ];
  const instead: Place[] = [
    { zh: '连续 60 天', en: '60 days in a row', has: bestStreak, need: 60 },
    { zh: '记满 60 天饮食', en: '60 days of food logged', has: foodDays, need: 60 },
    { zh: '运动 50 次', en: '50 workouts', has: exerciseLogs.length, need: 50 },
  ];
  return [...first, ...weight, ...instead].slice(0, PLACES);
}
