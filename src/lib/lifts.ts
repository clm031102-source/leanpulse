import { LIFTS, type Lift } from '@/data/lifts';
import { addDaysIso, diffDaysIso } from '@/lib/date';
import type { WeightUnit } from '@/lib/units';
import type { ExerciseLogEntry, LiftEntry, LiftSet, WeightLogEntry } from '@/types/health';

export const LB = 0.45359237;
export const OWN = 'own:';

/** Plates are marked in kilos or pounds, never in 斤 */
export type LiftUnit = 'kg' | 'lbs';
export const liftUnit = (unit: WeightUnit): LiftUnit => (unit === 'lbs' ? 'lbs' : 'kg');

const byId = new Map(LIFTS.map((l) => [l.id, l]));
const byName = new Map(LIFTS.flatMap((l) => [l.zh, l.en, ...l.aka].map((n) => [n.toLowerCase(), l] as const)));
/** Longest first, for finding them in a sentence */
export const LIFT_NAMES = [...byName.keys()].sort((a, b) => b.length - a.length);

export const findLift = (name: string): Lift | undefined => byName.get(name.trim().toLowerCase());
export const liftById = (id: string): Lift | undefined => byId.get(id);

export function liftLabel(entry: Pick<LiftEntry, 'id' | 'name'>, locale: 'zh' | 'en'): string {
  const lift = byId.get(entry.id);
  if (!lift) return entry.name ?? entry.id.replace(OWN, '');
  return locale === 'en' ? lift.en : lift.zh;
}

/** An entry for a name typed by hand: a known exercise, or their own */
export function liftNamed(name: string): Pick<LiftEntry, 'id' | 'name'> {
  const known = findLift(name);
  return known ? { id: known.id } : { id: OWN + name.trim(), name: name.trim() };
}

// ---------------------------------------------------------------- sets

export function mergeLifts(into: LiftEntry[], more: LiftEntry[]): LiftEntry[] {
  const out = into.map((l) => ({ ...l, sets: [...l.sets] }));
  for (const l of more) {
    const same = out.find((x) => x.id === l.id);
    if (same) same.sets.push(...l.sets);
    else out.push({ ...l, sets: [...l.sets] });
  }
  return out;
}

/** About three minutes a set, rest included */
export const workoutMinutes = (lifts: LiftEntry[]): number => Math.max(5, lifts.reduce((n, l) => n + l.sets.length, 0) * 3);

const round = (n: number) => Math.round(n * 2) / 2;
export const shownWeight = (kg: number, unit: LiftUnit): number => (unit === 'lbs' ? round(kg / LB) : Math.round(kg * 100) / 100);
export const fromShownWeight = (n: number, unit: LiftUnit): number => (unit === 'lbs' ? n * LB : n);

/** "60 公斤 8 次，3 组" when every set is the same, "60×8 60×8 55×10" when not */
export function setsText(sets: LiftSet[], unit: LiftUnit, locale: 'zh' | 'en', timed = false): string {
  if (!sets.length) return '';
  const zh = locale === 'zh';
  const w = (kg: number) => String(shownWeight(kg, unit));
  const unitName = zh ? (unit === 'lbs' ? '磅' : '公斤') : unit === 'lbs' ? 'lb' : 'kg';
  const rep = timed ? (zh ? '秒' : 's') : zh ? '次' : 'reps';
  const same = sets.every((s) => s.reps === sets[0].reps && s.kg === sets[0].kg);
  const count = zh ? `，${sets.length} 组` : `, ${sets.length} ${sets.length === 1 ? 'set' : 'sets'}`;
  if (sets.every((s) => s.kg === 0)) {
    return same ? `${sets[0].reps} ${rep}${count}` : `${sets.map((s) => s.reps).join(zh ? '、' : ', ')} ${rep}`;
  }
  if (same) return zh ? `${w(sets[0].kg)} ${unitName} ${sets[0].reps} ${rep}${count}` : `${w(sets[0].kg)} ${unitName} × ${sets[0].reps}${count}`;
  return sets.map((s) => (s.kg === 0 ? String(s.reps) : `${w(s.kg)}×${s.reps}`)).join(' ');
}

/** The sets done on the last day before `date` that had this lift */
export function lastSets(logs: ExerciseLogEntry[], liftId: string, date: string): { date: string; sets: LiftSet[] } | null {
  let best: { date: string; sets: LiftSet[] } | null = null;
  for (const e of logs) {
    if (e.date >= date || !e.lifts) continue;
    const sets = e.lifts.filter((l) => l.id === liftId).flatMap((l) => l.sets);
    if (!sets.length) continue;
    if (!best || e.date > best.date) best = { date: e.date, sets };
    else if (e.date === best.date) best = { date: e.date, sets: [...best.sets, ...sets] };
  }
  return best;
}

/** Epley's estimate. Past a dozen reps it says more about endurance than strength. */
export function oneRepMax({ kg, reps }: LiftSet): number | null {
  if (kg <= 0 || reps < 1 || reps > 12) return null;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

export function bestOneRepMax(entry: LiftEntry, bodyKg: number): number | null {
  const lift = byId.get(entry.id);
  if (lift?.timed || lift?.group === '核心') return null;
  const all = entry.sets.flatMap((s) => oneRepMax({ kg: s.kg + (lift?.body ?? 0) * bodyKg, reps: s.reps }) ?? []);
  return all.length ? Math.max(...all) : null;
}

// ---------------------------------------------------------------- did it hold

export interface LiftTrend {
  id: string;
  name?: string;
  /** Best estimated one-rep max on each day */
  points: { date: string; kg: number }[];
  /** Best of the last two weeks against the best of the first two, in percent */
  changePct: number | null;
}

export interface StrengthReport {
  lifts: LiftTrend[];
  /** Average change over the lifts that can be compared */
  changePct: number | null;
  weightChangeKg: number | null;
  verdict: 'up' | 'held' | 'down' | 'early';
}

const WINDOW_DAYS = 56;
const EDGE_DAYS = 14;

/**
 * Whether strength survived the cut, which is the closest thing to a muscle gauge that needs
 * no scale. Two-week windows at each end keep one good or bad day from deciding it.
 */
export function strengthReport(logs: ExerciseLogEntry[], weightLogs: WeightLogEntry[], date: string): StrengthReport {
  const from = addDaysIso(date, -WINDOW_DAYS);
  const weights = weightLogs.filter((w) => w.date <= date).sort((a, b) => (a.date < b.date ? -1 : 1));
  const bodyOn = (day: string) => {
    const near = weights.filter((w) => Math.abs(diffDaysIso(w.date, day)) <= 4);
    const pick = near.length ? near : weights.filter((w) => w.date <= day).slice(-1);
    return pick.length ? pick.reduce((s, w) => s + w.weightKg, 0) / pick.length : 70;
  };

  const byLift = new Map<string, { name?: string; days: Map<string, number> }>();
  for (const e of logs) {
    if (!e.lifts || e.date <= from || e.date > date) continue;
    for (const l of e.lifts) {
      const max = bestOneRepMax(l, bodyOn(e.date));
      if (max === null) continue;
      const entry = byLift.get(l.id) ?? { name: l.name, days: new Map<string, number>() };
      entry.days.set(e.date, Math.max(max, entry.days.get(e.date) ?? 0));
      byLift.set(l.id, entry);
    }
  }

  const lifts: LiftTrend[] = [...byLift.entries()].map(([id, { name, days }]) => {
    const points = [...days.entries()].map(([d, kg]) => ({ date: d, kg })).sort((a, b) => (a.date < b.date ? -1 : 1));
    const [first, last] = [points[0].date, points[points.length - 1].date];
    let changePct: number | null = null;
    if (diffDaysIso(first, last) >= EDGE_DAYS) {
      const best = (list: typeof points) => Math.max(...list.map((p) => p.kg));
      const start = best(points.filter((p) => diffDaysIso(first, p.date) < EDGE_DAYS));
      const end = best(points.filter((p) => diffDaysIso(p.date, last) < EDGE_DAYS));
      changePct = Math.round((end / start - 1) * 1000) / 10;
    }
    return { id, name, points, changePct };
  });
  lifts.sort((a, b) => Number(b.changePct !== null) - Number(a.changePct !== null) || b.points.length - a.points.length);

  const compared = lifts.filter((l) => l.changePct !== null).slice(0, 5);
  const changePct = compared.length ? compared.reduce((s, l) => s + l.changePct!, 0) / compared.length : null;
  const inWindow = weights.filter((w) => w.date > from);
  const mean = (list: WeightLogEntry[]) => list.reduce((s, w) => s + w.weightKg, 0) / list.length;
  const weightChangeKg =
    inWindow.length >= 2
      ? mean(inWindow.filter((w) => diffDaysIso(w.date, inWindow[inWindow.length - 1].date) < 7)) - mean(inWindow.filter((w) => diffDaysIso(inWindow[0].date, w.date) < 7))
      : null;
  return {
    lifts,
    changePct: changePct === null ? null : Math.round(changePct * 10) / 10,
    weightChangeKg,
    verdict: changePct === null ? 'early' : changePct >= 3 ? 'up' : changePct <= -5 ? 'down' : 'held',
  };
}

/** The last session and the trend, for the coach to read */
export function trainingLine(logs: ExerciseLogEntry[], weightLogs: WeightLogEntry[], date: string): string | undefined {
  const last = logs.filter((e) => e.lifts?.length && e.date <= date).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (!last || diffDaysIso(last.date, date) > 21) return undefined;
  const { changePct } = strengthReport(logs, weightLogs, date);
  const done = last.lifts!.slice(0, 6).map((l) => `${liftLabel(l, 'zh')} ${setsText(l.sets, 'kg', 'zh', byId.get(l.id)?.timed)}`).join('；');
  return `最近一次 ${last.date}：${done}${changePct === null ? '' : `。近 8 周主要动作力量变化 ${changePct > 0 ? '+' : ''}${changePct}%`}`;
}
