import { addDaysIso, diffDaysIso } from '@/lib/date';

export interface Journey {
  /** The date of day 0 */
  first: string;
  /** Day of the last reading that counts as now */
  today: number;
  /** Last day on the map */
  end: number;
  past: { day: number; kg: number; scale: number }[];
  /** Kilograms a day on the road ahead */
  kgPerDay: number;
  targetKg: number;
  /** When the goal is reached, null if that is off the map or nobody can tell */
  goalDay: number | null;
}

const LONGEST = 182;
/** The road ahead is at least this long, so that someone who has just begun can see where it goes */
const IN_SIGHT = 90;

/** The readings behind and the road ahead as one line, so a finger can run along it */
export function weightJourney({ series, date, targetKg, goalDate }: {
  series: { date: string; scaleKg: number; trendKg: number }[];
  date: string;
  targetKg: number;
  goalDate: string | null;
}): Journey | null {
  const seen = series.filter((p) => p.date <= date);
  if (seen.length === 0) return null;
  const floor = addDaysIso(date, -LONGEST);
  const shown = seen.filter((p) => p.date >= floor);
  const first = shown[0]?.date;
  const today = first ? diffDaysIso(first, date) : 0;
  const left = goalDate ? diffDaysIso(date, goalDate) : 0;
  if (!first || (today < 1 && left < 1)) return null;
  const past = shown.map((p) => ({ day: diffDaysIso(first, p.date), kg: p.trendKg, scale: p.scaleKg }));
  const now = past[past.length - 1].kg;
  const ahead = left > 0 ? Math.min(left, LONGEST, Math.max(IN_SIGHT, Math.round(today * 1.5))) : 0;
  return {
    first,
    today,
    end: today + ahead,
    past,
    kgPerDay: left > 0 ? (targetKg - now) / left : 0,
    targetKg,
    goalDay: left > 0 && ahead === left ? today + left : null,
  };
}

/** The weight on a day of the map: measured behind, worked out ahead, at another pace if one is given */
export function kgAt(j: Journey, day: number, pace?: { kgPerDay: number }): number {
  const { past, today, targetKg } = j;
  if (day <= today) {
    let i = 0;
    while (i < past.length - 1 && past[i + 1].day <= day) i++;
    const a = past[i];
    const b = past[Math.min(past.length - 1, i + 1)];
    const f = b.day > a.day ? Math.min(1, Math.max(0, (day - a.day) / (b.day - a.day))) : 0;
    return a.kg + (b.kg - a.kg) * f;
  }
  const now = past[past.length - 1].kg;
  const per = pace?.kgPerDay ?? j.kgPerDay;
  const kg = now + per * (day - today);
  return per < 0 ? Math.max(Math.min(now, targetKg), kg) : Math.min(Math.max(now, targetKg), kg);
}

const LEAST_SPAN = 3;

/** Lowest and highest weight on a map, never so close together that water weight looks like a mountain range */
export function weightSpan(kgs: number[]): [number, number] {
  const lo = Math.min(...kgs);
  const hi = Math.max(...kgs);
  const more = Math.max(0, LEAST_SPAN - (hi - lo)) / 2;
  return [lo - more, hi + more];
}
