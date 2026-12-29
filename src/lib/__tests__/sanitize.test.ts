import { describe, expect, it } from 'vitest';
import { createDemoHealthState, createFreshHealthState } from '@/data/demoSeed';
import { findDamagedField, looksLikeHealthData, sanitizeHealthData } from '@/lib/sanitize';
import type { HealthDataState } from '@/types/health';

const base = createFreshHealthState();
const food = (over: Record<string, unknown> = {}) => ({
  id: 'fl-1', date: '2026-12-01', mealType: 'lunch', name: '牛肉面', grams: 400, servingLabel: '1碗',
  calories: 520, protein: 24, carbs: 70, fat: 14, fiber: 3, timestamp: 1_800_000_000_000, ...over,
});

describe('checking a diary before trusting it', () => {
  it('leaves a healthy diary exactly as it is, record for record', () => {
    const demo = createDemoHealthState('2026-12-20');
    const { state, report } = sanitizeHealthData(JSON.parse(JSON.stringify(demo)), base);
    expect(report).toEqual({ repaired: 0, dropped: 0 });
    expect(state.foodLogs).toEqual(demo.foodLogs);
    expect(state.weightLogs).toEqual(demo.weightLogs);
    expect(state.habitCheckIns).toEqual(demo.habitCheckIns);
    expect(state.profile).toEqual(demo.profile);
  });

  it('returns the same record objects when nothing needs fixing, so sync sees no change', () => {
    const input = { ...createFreshHealthState(), foodLogs: [food()] } as HealthDataState;
    const { state } = sanitizeHealthData(input, base);
    expect(state.foodLogs).toBe(input.foodLogs);
    expect(sanitizeHealthData(state, base).state.foodLogs).toBe(input.foodLogs);
  });

  it('repairs numbers that cannot be used and keeps the record', () => {
    const { state, report } = sanitizeHealthData(
      { ...base, foodLogs: [food({ calories: null, protein: 'lots', grams: -5 }), food({ id: 'fl-2', mealType: 'brunch' })] },
      base,
    );
    expect(state.foodLogs).toHaveLength(2);
    expect(state.foodLogs[0]).toMatchObject({ calories: 0, protein: 0, grams: 0, name: '牛肉面' });
    expect(state.foodLogs[1].mealType).toBe('snack');
    expect(report.repaired).toBe(2);
  });

  it('drops what is not a record at all: no id, no date, a repeated id', () => {
    const { state, report } = sanitizeHealthData(
      { ...base, foodLogs: [food(), food(), food({ id: '' }), food({ id: 'fl-3', date: 'yesterday' }), 'x', null] },
      base,
    );
    expect(state.foodLogs.map((f) => f.id)).toEqual(['fl-1']);
    expect(report.dropped).toBe(5);
  });

  it('keeps fields it does not know about on a record', () => {
    const { state } = sanitizeHealthData({ ...base, foodLogs: [food({ photoId: 'p-9' })] }, base);
    expect((state.foodLogs[0] as unknown as { photoId: string }).photoId).toBe('p-9');
  });

  it('converts the 2.2 millisecond meal time and clears one that is not a time', () => {
    const at = Date.parse('2026-12-01T12:34:00+08:00');
    const { state } = sanitizeHealthData({ ...base, foodLogs: [food({ eatenAt: at }), food({ id: 'fl-2', eatenAt: '25:99' })] }, base);
    expect(state.foodLogs[0].eatenAt).toBe('12:34');
    expect(state.foodLogs[1].eatenAt).toBeUndefined();
  });

  it('rejects impossible body readings instead of drawing them', () => {
    const { state } = sanitizeHealthData(
      {
        ...base,
        weightLogs: [
          { id: 'w1', date: '2026-12-01', weightKg: 76.2, createdAt: 1 },
          { id: 'w2', date: '2026-12-02', weightKg: 7620, createdAt: 2 },
          { id: 'w3', date: '2026-12-03', weightKg: 75.9, bodyFatPct: 220, createdAt: 3 },
        ],
        sleepLogs: [{ id: 's1', date: '2026-12-01', hours: 40, quality: 3 }],
        waterLogs: [{ id: 'wt1', date: '2026-12-01', amountMl: -300, timestamp: 1 }],
      },
      base,
    );
    expect(state.weightLogs.map((w) => w.id)).toEqual(['w1', 'w3']);
    expect(state.weightLogs[1].bodyFatPct).toBeUndefined();
    expect(state.sleepLogs).toHaveLength(0);
    expect(state.waterLogs).toHaveLength(0);
  });

  it('fills a damaged profile from the fallback and keeps targets inside safe ranges', () => {
    const { state } = sanitizeHealthData(
      { ...base, profile: { name: '小林', age: 'thirty', heightCm: 172, weeklyRateKg: -9, calibratedTdee: 90000, gender: 'x', calorieCyclingOffsets: { sat: 5000 } } },
      base,
    );
    expect(state.profile.name).toBe('小林');
    expect(state.profile.heightCm).toBe(172);
    expect(state.profile.age).toBe(base.profile.age);
    expect(state.profile.gender).toBe(base.profile.gender);
    expect(state.profile.weeklyRateKg).toBe(-1.2);
    expect(state.profile.calibratedTdee).toBeNull();
    expect(state.profile.calorieCyclingOffsets.sat).toBe(600);
    expect(state.profile.calorieCyclingOffsets.mon).toBe(0);
  });

  it('never throws on rubbish', () => {
    for (const junk of [null, undefined, 3, 'diary', [], { foodLogs: {}, habits: 'x', dailySteps: [], habitCheckIns: 9, deletedIds: 'none' }]) {
      const { state } = sanitizeHealthData(junk, base);
      expect(Array.isArray(state.foodLogs)).toBe(true);
      expect(state.profile.heightCm).toBeGreaterThan(0);
      expect(state.dailySteps).toEqual({});
    }
  });

  it('tidies the maps: steps, check-ins and tombstones', () => {
    const { state } = sanitizeHealthData(
      {
        ...base,
        dailySteps: { '2026-12-01': 8123.6, nope: 5, '2026-12-02': -4 },
        habitCheckIns: { '2026-12-01': ['h-water', 7], bad: ['h-water'] },
        streakFreezeDates: ['2026-12-01', '2026-12-01', 'soon'],
        deletedIds: { a: 5, b: 'x' },
      },
      base,
    );
    expect(state.dailySteps).toEqual({ '2026-12-01': 8124 });
    expect(state.habitCheckIns).toEqual({ '2026-12-01': ['h-water'] });
    expect(state.streakFreezeDates).toEqual(['2026-12-01']);
    expect(state.deletedIds).toEqual({ a: 5 });
  });

  it('tells a diary from another file, and names the broken list in a backup', () => {
    expect(looksLikeHealthData({ profile: {}, foodLogs: [] })).toBe(true);
    expect(looksLikeHealthData({ foodLogs: [] })).toBe(false);
    expect(looksLikeHealthData('[]')).toBe(false);
    expect(findDamagedField({ profile: {}, foodLogs: [], weightLogs: 'oops' })).toBe('weightLogs');
    expect(findDamagedField({ profile: {}, foodLogs: [], habitCheckIns: [] })).toBe('habitCheckIns');
    expect(findDamagedField({ profile: {}, foodLogs: [] })).toBeNull();
  });
});
