import { describe, expect, it } from 'vitest';
import { createDefaultProfile } from '@/data/demoSeed';
import { directionOf, pacesFor, profileFrom, slimness, suggestGoal, usualPace, weeksToGoal, type Answers } from '../setup';

const base = { ...createDefaultProfile('2026-12-24'), name: '林晨', bodyFatPct: 24, calibratedTdee: 2000, calorieCyclingEnabled: true };
const her: Answers = { gender: 'female', age: 30, heightCm: 165, nowKg: 68, goalKg: 62, activity: 'light', pace: null, clock: undefined };

describe('the goal offered before anyone says one', () => {
  it('is a first stretch, not the whole way', () => {
    expect(suggestGoal(68, 165)).toBe(62.5);
    expect(suggestGoal(110, 175)).toBe(101);
  });
  it('is smaller for someone near a healthy weight already, and to stay for someone slim', () => {
    expect(suggestGoal(60, 165)).toBe(57);
    expect(suggestGoal(55, 165)).toBe(55);
  });
  it('is to gain for someone underweight', () => {
    expect(suggestGoal(48, 165)).toBe(51.5);
  });
});

describe('which way it goes', () => {
  it('follows from the goal', () => {
    expect(directionOf(her)).toBe(-1);
    expect(directionOf({ ...her, goalKg: 68.1 })).toBe(0);
    expect(directionOf({ ...her, goalKg: 71 })).toBe(1);
  });
  it('is to stay for anyone still growing', () => {
    expect(directionOf({ ...her, age: 16 })).toBe(0);
    expect(profileFrom(base, { ...her, age: 16 }, '我')).toMatchObject({ weeklyRateKg: 0, targetWeightKg: 68, goalMode: 'maintain' });
  });
});

describe('the pace', () => {
  it('starts gently for someone with little to lose', () => {
    expect(usualPace(-1, 85, 170)).toBe(0.5);
    expect(usualPace(-1, 60, 165)).toBe(0.35);
    expect(usualPace(1, 55, 170)).toBe(0.15);
    expect(usualPace(0, 55, 170)).toBe(0);
  });
  it('is chosen from what suits the direction', () => {
    expect(pacesFor(-1).map((p) => p.kg)).toEqual([0.35, 0.5, 0.7]);
    expect(pacesFor(1).map((p) => p.kg)).toEqual([0.15, 0.25]);
    expect(pacesFor(0)).toEqual([]);
  });
});

describe('the plan made from the answers', () => {
  it('carries nothing over from the sample journey', () => {
    expect(profileFrom(base, her, '我')).toMatchObject({
      name: '我', gender: 'female', age: 30, heightCm: 165, startWeightKg: 68, targetWeightKg: 62, activityLevel: 'light',
      weeklyRateKg: -0.5, goalMode: 'lose', bodyFatPct: null, calibratedTdee: null, calorieCyclingEnabled: false,
    });
  });
  it('goes up for someone who wants to weigh more', () => {
    expect(profileFrom(base, { ...her, goalKg: 72, pace: 0.25 }, '我')).toMatchObject({ weeklyRateKg: 0.25, goalMode: 'gain', targetWeightKg: 72 });
  });
  it('forgets a pace that belongs to the other direction', () => {
    expect(profileFrom(base, { ...her, goalKg: 72, pace: 0.7 }, '我').weeklyRateKg).toBe(0.15);
  });
  it('knows how long it takes', () => {
    expect(weeksToGoal(profileFrom(base, her, '我'))).toBe(12);
    expect(weeksToGoal(profileFrom(base, { ...her, goalKg: 68 }, '我'))).toBeNull();
  });
});

describe('how heavy a weight looks', () => {
  it('goes by the height it belongs to', () => {
    expect(slimness(90, 165)).toBe(0);
    expect(slimness(50, 165)).toBeCloseTo(1, 1);
    expect(slimness(68, 185)).toBeGreaterThan(slimness(68, 165));
  });
});
