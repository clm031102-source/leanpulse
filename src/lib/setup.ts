import { lowestHealthyKg } from '@/lib/goal';
import type { ActivityLevel, Gender, UserProfile } from '@/types/health';

/** What someone says about themselves on the first day */
export interface Answers {
  gender: Gender;
  age: number;
  heightCm: number;
  nowKg: number;
  goalKg: number;
  activity: ActivityLevel;
  /** Kilograms a week, null for the pace that suits them */
  pace: number | null;
  clock: UserProfile['clock'];
}

export type Direction = -1 | 0 | 1;

export interface Pace {
  kg: number;
  zh: string;
  en: string;
  noteZh: string;
  noteEn: string;
}

const DOWN: Pace[] = [
  { kg: 0.35, zh: '慢慢来', en: 'Gentle', noteZh: '几乎不觉得饿', noteEn: 'Barely hungry' },
  { kg: 0.5, zh: '正常速度', en: 'Steady', noteZh: '多数人坚持得住', noteEn: 'Most people can keep it' },
  { kg: 0.7, zh: '快一点', en: 'Faster', noteZh: '体重基数大的人适合', noteEn: 'If you have more to lose' },
];
const UP: Pace[] = [
  { kg: 0.15, zh: '慢慢长', en: 'Slow', noteZh: '配合训练，长得更结实', noteEn: 'With training, mostly muscle' },
  { kg: 0.25, zh: '快一点', en: 'Faster', noteZh: '脂肪也会多长一点', noteEn: 'A little more fat comes along' },
];

/** Where the tapes stand before anyone has touched them */
export const typicalBody = (gender: Gender) => (gender === 'male' ? { heightCm: 172, kg: 74 } : { heightCm: 160, kg: 60 });

const bmi = (kg: number, heightCm: number) => kg / (heightCm / 100) ** 2;
const half = (kg: number) => Math.round(kg * 2) / 2;

/** A first stretch to aim for. The tape can be pulled anywhere from there */
export function suggestGoal(nowKg: number, heightCm: number): number {
  const b = bmi(nowKg, heightCm);
  const floor = Math.ceil((lowestHealthyKg(heightCm) + 1) * 2) / 2;
  if (b < 18.5) return floor;
  if (b < 21) return nowKg;
  return Math.max(floor, half(nowKg * (b < 24 ? 0.95 : 0.92)));
}

export const growing = (age: number) => age < 18;

/** Growing bodies get a target that keeps them where they are, never a deficit */
export function directionOf(a: Pick<Answers, 'nowKg' | 'goalKg' | 'age'>): Direction {
  const way = a.goalKg - a.nowKg;
  return growing(a.age) || Math.abs(way) < 0.25 ? 0 : way > 0 ? 1 : -1;
}

export const pacesFor = (direction: Direction): Pace[] => (direction < 0 ? DOWN : direction > 0 ? UP : []);

export function usualPace(direction: Direction, nowKg: number, heightCm: number): number {
  if (direction === 0) return 0;
  return direction > 0 ? 0.15 : bmi(nowKg, heightCm) >= 24 ? 0.5 : 0.35;
}

export function profileFrom(base: UserProfile, a: Answers, name: string): UserProfile {
  const direction = directionOf(a);
  const pace = pacesFor(direction).some((p) => p.kg === a.pace) ? a.pace! : usualPace(direction, a.nowKg, a.heightCm);
  return {
    ...base,
    name,
    gender: a.gender,
    age: a.age,
    heightCm: a.heightCm,
    startWeightKg: a.nowKg,
    targetWeightKg: direction === 0 ? a.nowKg : a.goalKg,
    bodyFatPct: null,
    activityLevel: a.activity,
    weeklyRateKg: direction * pace,
    goalMode: direction < 0 ? 'lose' : direction > 0 ? 'gain' : 'maintain',
    calibratedTdee: null,
    calorieCyclingEnabled: false,
    clock: a.clock,
  };
}

export function weeksToGoal(p: Pick<UserProfile, 'startWeightKg' | 'targetWeightKg' | 'weeklyRateKg'>): number | null {
  return p.weeklyRateKg === 0 ? null : Math.ceil(Math.abs(p.targetWeightKg - p.startWeightKg) / Math.abs(p.weeklyRateKg));
}

/** How light a weight is for a height, 0 to 1, for setting its figure in a type to match */
export function slimness(kg: number, heightCm: number): number {
  return Math.max(0, Math.min(1, (32 - bmi(kg, heightCm)) / (32 - 18.5)));
}
