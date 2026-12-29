import { addDaysIso } from '@/lib/date';
import { computeWeightTrendSeries } from '@/lib/nutrition';
import type { UserProfile, WeightLogEntry } from '@/types/health';

export interface BodyCompositionPoint {
  date: string;
  trendKg: number;
  bodyFatPct: number;
  fatMassKg: number;
  leanMassKg: number;
  /** False when the body-fat reading was carried forward from an earlier weigh-in */
  measured: boolean;
}

export interface BodyComposition {
  windowDays: number;
  series: BodyCompositionPoint[];
  latestLeanKg: number | null;
  latestFatKg: number | null;
  latestBodyFatPct: number | null;
  leanDeltaKg: number | null;
  fatDeltaKg: number | null;
  /** Share of the weight lost that was fat, when weight went down */
  fatSharePct: number | null;
  /** none: no body-fat readings. fat: mostly fat came off. lean: lean mass dropped too. steady: little change. */
  verdict: 'none' | 'fat' | 'lean' | 'steady';
}

const plausible = (pct: unknown): pct is number => typeof pct === 'number' && pct > 3 && pct < 60;

/**
 * Splits the trend weight into fat and lean mass using the body-fat readings logged with
 * weigh-ins. A reading is carried forward until the next one. Home scales are rough, so this
 * is for reading the direction over weeks, not the absolute numbers.
 */
export function analyzeBodyComposition(params: {
  profile: UserProfile;
  weightLogs: WeightLogEntry[];
  referenceDateIso: string;
  windowDays?: number;
}): BodyComposition {
  const { profile, weightLogs, referenceDateIso, windowDays = 30 } = params;
  const weights = computeWeightTrendSeries(weightLogs);
  const from = addDaysIso(referenceDateIso, -(windowDays - 1));
  const firstMeasured = weights.find((w) => plausible(w.bodyFatPct))?.bodyFatPct;
  let known = firstMeasured ?? (plausible(profile.bodyFatPct) ? profile.bodyFatPct : null);

  const series: BodyCompositionPoint[] = [];
  if (known !== null) {
    for (const p of weights) {
      const measured = plausible(p.bodyFatPct);
      if (measured) known = p.bodyFatPct as number;
      if (p.date < from || p.date > referenceDateIso) continue;
      const fatMassKg = Number(((p.trendKg * known) / 100).toFixed(2));
      series.push({
        date: p.date, trendKg: p.trendKg, bodyFatPct: Number(known.toFixed(1)), fatMassKg,
        leanMassKg: Number((p.trendKg - fatMassKg).toFixed(2)), measured,
      });
    }
  }

  const first = series[0] ?? null;
  const last = series[series.length - 1] ?? null;
  const paired = series.length >= 2 && first !== null && last !== null;
  const leanDeltaKg = paired ? Number((last.leanMassKg - first.leanMassKg).toFixed(2)) : null;
  const fatDeltaKg = paired ? Number((last.fatMassKg - first.fatMassKg).toFixed(2)) : null;

  let fatSharePct: number | null = null;
  if (paired && first.trendKg - last.trendKg >= 0.2) {
    const drop = first.trendKg - last.trendKg;
    fatSharePct = Math.min(100, Math.round((Math.max(0, first.fatMassKg - last.fatMassKg) / drop) * 100));
  }

  let verdict: BodyComposition['verdict'] = 'none';
  if (leanDeltaKg !== null && fatDeltaKg !== null) {
    verdict = fatDeltaKg <= -0.3 && leanDeltaKg >= -0.35 ? 'fat' : leanDeltaKg < -0.5 ? 'lean' : 'steady';
  }

  return {
    windowDays, series,
    latestLeanKg: last?.leanMassKg ?? null,
    latestFatKg: last?.fatMassKg ?? null,
    latestBodyFatPct: last?.bodyFatPct ?? null,
    leanDeltaKg, fatDeltaKg, fatSharePct, verdict,
  };
}
