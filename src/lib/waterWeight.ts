import { addDaysIso, diffDaysIso } from '@/lib/date';
import type { DailyWeightPoint } from '@/lib/nutrition';
import type { SleepLogEntry } from '@/types/health';

export interface TwoWeeks {
  weights: DailyWeightPoint[];
  /** Trend over the two weeks, kg per week; null with fewer than four weigh-ins */
  ratePerWeek: number | null;
  shortNights: number;
  swollenDays: number;
}

export function readTwoWeeks(series: DailyWeightPoint[], sleepLogs: SleepLogEntry[], date: string): TwoWeeks {
  const from = addDaysIso(date, -13);
  const weights = series.filter((p) => p.date >= from && p.date <= date);
  const [first, last] = [weights[0], weights[weights.length - 1]];
  return {
    weights,
    ratePerWeek: weights.length < 4 ? null : Number((((last.trendKg - first.trendKg) / Math.max(1, diffDaysIso(first.date, last.date))) * 7).toFixed(2)),
    shortNights: sleepLogs.filter((s) => s.date >= from && s.date <= date && s.hours < 6.5).length,
    swollenDays: weights.filter((p) => p.mood === 'bloated' || p.mood === 'tired').length,
  };
}

/** The least that counts as losing; a gentle plan needs less */
export const losingFrom = (goalKgPerWeek: number) => Math.min(0.2, Math.abs(goalKgPerWeek) * 0.6);

/**
 * Someone who eats to plan, whose weight stands still, and who slept badly or felt swollen:
 * the scale is most likely holding water. The burn worked out from these weeks reads low, so
 * nothing should be built on it yet.
 */
export function likelyWater({ ratePerWeek, shortNights, swollenDays }: TwoWeeks, goalKgPerWeek: number, shareWithin: number | null): boolean {
  return (
    goalKgPerWeek < 0 && ratePerWeek !== null && ratePerWeek > -losingFrom(goalKgPerWeek) && ratePerWeek <= 0.2 &&
    shareWithin !== null && shareWithin >= 0.75 && (shortNights >= 3 || swollenDays >= 3)
  );
}
