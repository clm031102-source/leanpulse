import { diffDaysIso } from '@/lib/date';
import type { UserProfile } from '@/types/health';

type Goal = Pick<UserProfile, 'startWeightKg' | 'targetWeightKg'>;
type Plan = Goal & Pick<UserProfile, 'weeklyRateKg'>;
type Body = Pick<UserProfile, 'heightCm' | 'age'>;

/** -1 to lose, 1 to gain, 0 to stay where they are */
export function goalDirection(goal: Goal): -1 | 0 | 1 {
  const way = goal.targetWeightKg - goal.startWeightKg;
  return Math.abs(way) < 0.1 ? 0 : way > 0 ? 1 : -1;
}

/** The trend has got to the goal, or past it, coming from where they started */
export function goalReached(goal: Goal, trendKg: number): boolean {
  const way = goalDirection(goal);
  const past = trendKg - goal.targetWeightKg;
  return way === 0 ? Math.abs(past) <= 0.2 : past * way >= -0.05;
}

/** They are where they wanted to be, and the plan would take them further */
export function justArrived(plan: Plan, trendKg: number): boolean {
  return plan.weeklyRateKg !== 0 && Math.sign(plan.weeklyRateKg) === goalDirection(plan) && goalReached(plan, trendKg);
}

/** The lightest that still counts as healthy at this height, a BMI of 18.5 */
export function lowestHealthyKg(heightCm: number): number {
  return 18.5 * (heightCm / 100) ** 2;
}

/** Underweight for their height. The rule is for adults */
export function tooLight(body: Body, kg: number): boolean {
  return body.age >= 18 && kg < lowestHealthyKg(body.heightCm);
}

/** Whether someone at their goal could go on and still be in the healthy range */
export function roomToGoOn(goal: Goal & Body, kg: number): boolean {
  return goalDirection(goal) > 0 || (goal.age >= 18 && kg - lowestHealthyKg(goal.heightCm) >= 1.5);
}

/** What to eat a day to stay: the burn worked out from the records, or the plan's when there is none */
export function holdingKcal(observedTdee: number | null, activeTdee: number): number {
  return Math.round((observedTdee ?? activeTdee) / 10) * 10;
}

/** Days since the trend got to the goal, as long as it has stayed near it */
export function daysHeld(goal: Goal, series: { date: string; trendKg: number }[]): number {
  const near = Math.max(1, goal.targetWeightKg * 0.015);
  let start = series.length;
  while (start > 0 && Math.abs(series[start - 1].trendKg - goal.targetWeightKg) <= near) start--;
  const arrived = series.slice(start).find((p) => goalReached(goal, p.trendKg));
  return arrived ? diffDaysIso(arrived.date, series[series.length - 1].date) : 0;
}
