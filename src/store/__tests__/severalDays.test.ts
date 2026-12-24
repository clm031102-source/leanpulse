import { beforeEach, describe, expect, it } from 'vitest';
import { useHealthStore } from '@/store/useHealthStore';

const s = useHealthStore.getState;
const A = '2026-12-21';
const B = '2026-12-22';

describe('one sentence about several days', () => {
  beforeEach(() => {
    s().resetToFreshProfile({ name: 'Test' });
    useHealthStore.setState({ weightLogs: [], sleepLogs: [], dailySteps: { [A]: 500 }, bodyMeasurements: [] });
  });

  const batch = {
    weight: [{ date: A, weightKg: 70.8, mood: 'calm' as const }, { date: B, weightKg: 70.5, bodyFatPct: 18, mood: 'calm' as const }],
    steps: [{ date: A, steps: 8000 }, { date: B, steps: 12000 }],
    sleep: [{ date: A, hours: 6, quality: 4 as const }, { date: B, hours: 7, quality: 5 as const }],
    measurement: [{ date: A, waistCm: 80 }, { date: B, waistCm: 79.5, hipCm: 95 }],
  };

  it('keeps every one of them', () => {
    expect(s().commitQuickLog(batch)).toBe(8);
    expect(s().weightLogs.map((w) => [w.date, w.weightKg])).toEqual([[A, 70.8], [B, 70.5]]);
    expect(s().dailySteps).toMatchObject({ [A]: 8000, [B]: 12000 });
    expect(s().sleepLogs.map((x) => [x.date, x.hours])).toEqual([[A, 6], [B, 7]]);
    expect(s().bodyMeasurements).toMatchObject([{ date: A, waistCm: 80 }, { date: B, waistCm: 79.5, hipCm: 95 }]);
    expect(s().profile.bodyFatPct).toBe(18);
  });

  it('takes all of them back at once, and puts back what was there', () => {
    s().upsertSleepLog({ date: A, hours: 5, quality: 2 });
    s().commitQuickLog(batch);
    s().toast!.undo!();
    expect(s().weightLogs).toEqual([]);
    expect(s().dailySteps).toEqual({ [A]: 500 });
    expect(s().sleepLogs.map((x) => [x.date, x.hours])).toEqual([[A, 5]]);
    expect(s().bodyMeasurements).toEqual([]);
  });

  it('puts two measurements of one day into one entry', () => {
    s().commitQuickLog({ measurement: [{ date: B, waistCm: 79 }, { date: B, hipCm: 94 }] });
    expect(s().bodyMeasurements).toMatchObject([{ date: B, waistCm: 79, hipCm: 94 }]);
  });
});
