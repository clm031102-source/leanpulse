import { describe, expect, it } from 'vitest';
import { createFreshHealthState } from '@/data/demoSeed';
import { buildSevenDayAdherenceWindow } from '@/lib/weekRibbon';

describe('weekRibbon 7-day adherence calendar engine', () => {
  it('builds a 7-day rolling window ending on today with accurate calorie, protein, and water dot statuses', () => {
    const fresh = createFreshHealthState({
      startWeightKg: 75,
      targetWeightKg: 68,
      waterTargetMl: 2000,
    });
    const today = '2026-12-03';

    const result = buildSevenDayAdherenceWindow({
      todayIso: today,
      selectedDate: today,
      profile: fresh.profile,
      currentWeightKg: 75,
      foodLogs: [
        // 2026-12-03: Perfect day (on-target calories + >=85% protein)
        {
          id: 'f1',
          date: '2026-12-03',
          mealType: 'lunch',
          name: '高蛋白减脂餐',
          grams: 500,
          servingLabel: '500g',
          calories: 1650,
          protein: 140,
          carbs: 150,
          fat: 45,
          fiber: 25,
          timestamp: 100,
        },
        // 2026-12-02: Over calorie budget, partial protein
        {
          id: 'f2',
          date: '2026-12-02',
          mealType: 'dinner',
          name: '聚餐火锅',
          grams: 800,
          servingLabel: '800g',
          calories: 3200,
          protein: 80,
          carbs: 280,
          fat: 140,
          fiber: 10,
          timestamp: 90,
        },
      ],
      waterLogs: [
        { id: 'w1', date: '2026-12-03', amountMl: 1800, timestamp: 100 },
        { id: 'w2', date: '2026-12-02', amountMl: 500, timestamp: 90 },
      ],
      exerciseLogs: [],
    });

    expect(result.days).toHaveLength(7);
    expect(result.windowStart).toBe('2026-11-27');
    expect(result.windowEnd).toBe('2026-12-03');

    const dayToday = result.days[6];
    expect(dayToday.isToday).toBe(true);
    expect(dayToday.isSelected).toBe(true);
    expect(dayToday.calorieStatus).toBe('on-target');
    expect(dayToday.proteinStatus).toBe('hit');
    expect(dayToday.waterStatus).toBe('hit');
    expect(dayToday.adherenceScore).toBe(3);

    const dayYesterday = result.days[5];
    expect(dayYesterday.calorieStatus).toBe('over');
    expect(dayYesterday.waterStatus).toBe('empty');

    const dayEmpty = result.days[0];
    expect(dayEmpty.calorieStatus).toBe('empty');
    expect(dayEmpty.adherenceScore).toBe(0);

    expect(result.onTargetCalorieDays).toBe(1);
    expect(result.perfectDays).toBe(1);
    expect(result.loggedDays).toBe(2);
  });

  it('shifts the 7-day window cleanly when selecting a historical date older than 6 days', () => {
    const fresh = createFreshHealthState();
    const result = buildSevenDayAdherenceWindow({
      todayIso: '2026-12-03',
      selectedDate: '2026-11-15',
      profile: fresh.profile,
      currentWeightKg: 75,
      foodLogs: [],
      waterLogs: [],
      exerciseLogs: [],
    });

    expect(result.days).toHaveLength(7);
    expect(result.days.some((d) => d.date === '2026-11-15' && d.isSelected)).toBe(true);
    expect(result.windowStart).toBe('2026-11-12');
    expect(result.windowEnd).toBe('2026-11-18');
  });

  it('counts water-only days as logged without falsely marking calories as on-target', () => {
    const fresh = createFreshHealthState({ waterTargetMl: 2000 });
    const result = buildSevenDayAdherenceWindow({
      todayIso: '2026-12-03',
      selectedDate: '2026-12-03',
      profile: fresh.profile,
      currentWeightKg: 75,
      foodLogs: [],
      waterLogs: [{ id: 'w-only', date: '2026-12-03', amountMl: 2000, timestamp: 1 }],
      exerciseLogs: [],
    });

    const today = result.days[6];
    expect(today.calorieStatus).toBe('empty');
    expect(today.waterStatus).toBe('hit');
    expect(today.adherenceScore).toBe(1);
    expect(result.loggedDays).toBe(1);
    expect(result.onTargetCalorieDays).toBe(0);
    expect(result.waterHitDays).toBe(1);
  });

  it('expands calorie target with exercise burn and anchors future selected dates cleanly', () => {
    const fresh = createFreshHealthState({ startWeightKg: 75, targetWeightKg: 68 });
    const baseRes = buildSevenDayAdherenceWindow({
      todayIso: '2026-12-03',
      selectedDate: '2026-12-05',
      profile: fresh.profile,
      currentWeightKg: 75,
      foodLogs: [],
      waterLogs: [],
      exerciseLogs: [],
    });
    expect(baseRes.windowEnd).toBe('2026-12-05');
    expect(baseRes.days[6].isSelected).toBe(true);

    const exRes = buildSevenDayAdherenceWindow({
      todayIso: '2026-12-03',
      selectedDate: '2026-12-03',
      profile: fresh.profile,
      currentWeightKg: 75,
      foodLogs: [],
      waterLogs: [],
      exerciseLogs: [
        {
          id: 'ex-1',
          date: '2026-12-03',
          name: '慢跑 40 分钟',
          category: 'cardio',
          durationMin: 40,
          met: 8,
          caloriesBurned: 400,
          timestamp: 100,
        },
      ],
    });
    expect(exRes.days[6].calorieTarget).toBeGreaterThan(baseRes.days[4].calorieTarget);
  });
});
