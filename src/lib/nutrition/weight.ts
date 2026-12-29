import type { WeightLogEntry } from '@/types/health';
import { addDaysIso, diffDaysIso } from '@/lib/date';
import { fitWeightTrend } from '@/lib/weightTrend';

export interface DailyWeightPoint {
  date: string;
  scaleKg: number;
  trendKg: number;
  /** Slope of the trend on this day, kg per week */
  weeklyRateKg: number;
  /** One standard deviation of the trend value */
  trendSdKg: number;
  bodyFatPct?: number;
  mood?: WeightLogEntry['mood'];
  entryId: string;
}

/** One reading per day (the latest wins), with the lag-free trend from weightTrend.ts */
export function computeWeightTrendSeries(entries: WeightLogEntry[]): DailyWeightPoint[] {
  const byDate = new Map<string, WeightLogEntry>();
  for (const e of entries) {
    if (!Number.isFinite(e.weightKg) || e.weightKg <= 0) continue;
    const prev = byDate.get(e.date);
    if (!prev || e.createdAt >= prev.createdAt) {
      byDate.set(e.date, e);
    }
  }

  const sorted = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (sorted.length === 0) return [];
  const trend = fitWeightTrend(
    sorted.map((e) => ({ day: diffDaysIso(sorted[0].date, e.date), kg: e.weightKg })),
  );
  return sorted.map((e, i) => ({
    date: e.date,
    scaleKg: Number(e.weightKg.toFixed(2)),
    trendKg: Number(trend[i].trendKg.toFixed(2)),
    weeklyRateKg: Number(trend[i].weeklyRateKg.toFixed(2)),
    trendSdKg: Number(trend[i].sdKg.toFixed(2)),
    bodyFatPct: e.bodyFatPct,
    mood: e.mood,
    entryId: e.id,
  }));
}

/** Trend change over the last `days` calendar days (not the last `days` readings) */
export function trendDeltaOverDays(series: DailyWeightPoint[], endIso: string, days: number): number {
  const upTo = series.filter((p) => p.date <= endIso);
  const last = upTo[upTo.length - 1];
  if (!last || upTo.length < 2) return 0;
  const from = addDaysIso(last.date, -days);
  const base = [...upTo].reverse().find((p) => p.date <= from) ?? upTo[0];
  return Number((last.trendKg - base.trendKg).toFixed(2));
}
