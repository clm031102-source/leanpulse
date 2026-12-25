import { describe, expect, it } from 'vitest';
import { addDaysIso } from '@/lib/date';
import { kgAt, weightJourney, weightSpan } from '../journey';

const TODAY = '2026-12-24';
const down = (days: number, from = 80, perDay = 0.05) =>
  Array.from({ length: days }, (_, i) => ({ date: addDaysIso(TODAY, i - days + 1), scaleKg: from - i * perDay + (i % 2 ? 0.3 : -0.3), trendKg: from - i * perDay }));

describe('the way a weight has come and the way it goes on', () => {
  const series = down(61); // 80 → 77
  const j = weightJourney({ series, date: TODAY, targetKg: 75, goalDate: addDaysIso(TODAY, 40) })!;

  it('starts at the first reading and ends at the goal', () => {
    expect(j).toMatchObject({ first: addDaysIso(TODAY, -60), today: 60, end: 100, goalDay: 100 });
    expect(kgAt(j, 0)).toBeCloseTo(80);
    expect(kgAt(j, 60)).toBeCloseTo(77);
    expect(kgAt(j, 100)).toBeCloseTo(75);
  });

  it('reads between two weigh-ins, and in a straight line ahead', () => {
    const gaps = weightJourney({ series: [series[0], series[20], series[60]], date: TODAY, targetKg: 75, goalDate: null })!;
    expect(kgAt(gaps, 10)).toBeCloseTo(79.5);
    expect(kgAt(j, 80)).toBeCloseTo(76);
  });

  it('gets there sooner at another pace, and stays there', () => {
    const faster = { kgPerDay: -0.1 };
    expect(kgAt(j, 70, faster)).toBeCloseTo(76);
    expect(kgAt(j, 80, faster)).toBeCloseTo(75);
    expect(kgAt(j, 100, faster)).toBeCloseTo(75);
    expect(kgAt(j, 30, faster)).toBeCloseTo(78.5);
  });

  it('shows no road ahead when nobody can tell where it goes', () => {
    const none = weightJourney({ series, date: TODAY, targetKg: 75, goalDate: null })!;
    expect(none).toMatchObject({ today: 60, end: 60, goalDay: null });
  });

  it('is cut where the goal is much further away than what lies behind', () => {
    const far = weightJourney({ series, date: TODAY, targetKg: 60, goalDate: addDaysIso(TODAY, 300) })!;
    expect(far.end).toBe(150);
    expect(far.goalDay).toBeNull();
    expect(kgAt(far, 150)).toBeCloseTo(77 - (17 * 90) / 300);
  });

  it('goes back half a year at most, and works for someone who gains', () => {
    const long = weightJourney({ series: down(400, 100, 0.02), date: TODAY, targetKg: 90, goalDate: null })!;
    expect(long.today).toBe(182);
    const up = weightJourney({ series: down(31, 60, -0.03), date: TODAY, targetKg: 63, goalDate: addDaysIso(TODAY, 30) })!;
    expect(kgAt(up, 45)).toBeCloseTo(61.95);
    expect(kgAt(up, 60, { kgPerDay: 0.5 })).toBeCloseTo(63);
  });

  it('needs two days to be a way at all', () => {
    expect(weightJourney({ series: [], date: TODAY, targetKg: 75, goalDate: null })).toBeNull();
    expect(weightJourney({ series: down(1), date: TODAY, targetKg: 75, goalDate: null })).toBeNull();
  });

  it('is all ahead on the first day', () => {
    const first = weightJourney({ series: down(1), date: TODAY, targetKg: 75, goalDate: addDaysIso(TODAY, 84) })!;
    expect(first).toMatchObject({ first: TODAY, today: 0, end: 84, goalDay: 84 });
    expect(kgAt(first, 0)).toBeCloseTo(80);
    expect(kgAt(first, 42)).toBeCloseTo(77.5);
  });

  it('shows a goal three months away to someone who has just begun', () => {
    const early = weightJourney({ series: down(3), date: TODAY, targetKg: 75, goalDate: addDaysIso(TODAY, 90) })!;
    expect(early).toMatchObject({ today: 2, end: 92, goalDay: 92 });
  });

  it('ends on the day that is being looked at', () => {
    const then = weightJourney({ series, date: addDaysIso(TODAY, -20), targetKg: 75, goalDate: null })!;
    expect(then.today).toBe(40);
    expect(kgAt(then, 40)).toBeCloseTo(78);
  });
});

describe('weightSpan', () => {
  it('keeps a weight that hardly moves looking like one', () => {
    const [lo, hi] = weightSpan([71.9, 72.1, 72.0, 72.2]);
    expect(hi - lo).toBeCloseTo(3, 5);
    expect((hi + lo) / 2).toBeCloseTo(72.05, 5);
  });
  it('fits a longer way as it is', () => {
    expect(weightSpan([82, 70, 75])).toEqual([70, 82]);
  });
});
