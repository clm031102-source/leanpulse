import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeHealthStates } from '@/lib/cloudSync';
import { beijingDateTimeMs } from '@/lib/date';
import { useHealthStore, type NewFoodLog } from '@/store/useHealthStore';

const get = useHealthStore.getState;
const date = '2026-12-22';
const at = (time: string) => beijingDateTimeMs(date, time);
const meal: NewFoodLog = {
  date, name: '米饭', grams: 100, servingLabel: '100g', mealType: 'lunch',
  calories: 116, protein: 3, carbs: 26, fat: 0.3, fiber: 1,
};

describe('meal receipts on the 3.0 dial', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(at('12:10'));
    get().resetToFreshProfile();
    get().startFasting(16);
    get().adjustFastingStart(16);
  });
  afterEach(() => vi.useRealTimers());

  it('keeps the same-day, 25 kcal and over 30 minute rules for every food in a batch', () => {
    get().adjustFastingStart(1);
    get().addFoodBatch([
      { ...meal, date: '2026-12-21', eatenAt: '23:00' },
      { ...meal, calories: 24 },
      { ...meal, eatenAt: '11:40' },
      { ...meal, eatenAt: '16:00' },
    ]);
    expect(get().fastingSessions[0].endAt).toBeNull();
    const ids = get().addFoodBatch([{ ...meal, calories: 25, eatenAt: '11:42' }, { ...meal, eatenAt: '11:41' }]);
    expect(get().fastingSessions[0]).toMatchObject({ endAt: at('11:41'), endedByFoodId: ids[1] });
  });

  it('reassigns the fast to a later meal and the final undo survives a stale cloud response', () => {
    const ids = get().addFoodBatch([meal, meal]);
    const old = get().getHealthDataSnapshot();
    vi.setSystemTime(at('12:30'));
    const next = get().addFoodBatch([meal]);
    get().undoFoodBatch(ids);
    expect(get().foodLogs.map((f) => f.id)).toEqual(next);
    expect(get().fastingSessions[0]).toMatchObject({ endAt: at('12:30'), endedByFoodId: next[0] });
    get().undoFoodBatch(next);
    get().undoFoodBatch(ids);
    const merged = mergeHealthStates(get().getHealthDataSnapshot(), old);
    expect(merged.foodLogs).toHaveLength(0);
    expect(merged.fastingSessions[0].endAt).toBeNull();
  });

  it('keeps a newer timer running when undoing the previous day’s receipt', () => {
    const ids = get().addFoodBatch([meal]);
    vi.setSystemTime(at('20:30'));
    get().startFasting();
    vi.setSystemTime(beijingDateTimeMs('2026-12-23', '08:30'));
    get().undoFoodBatch(ids);
    expect(get().fastingSessions.map((f) => f.endAt)).toEqual([at('12:10'), null]);
    expect(get().fastingSessions[0].endedByFoodId).toBeUndefined();
  });

  it('relinks the automatically closed session after undoing deletion under a fresh id', () => {
    const [oldId] = get().addFoodBatch([meal]);
    get().deleteFoodLog(oldId);
    expect(get().fastingSessions[0].endAt).toBeNull();
    get().toast?.undo?.();
    const restored = get().foodLogs[0];
    expect(restored.id).not.toBe(oldId);
    expect(get().fastingSessions[0]).toMatchObject({ endAt: at('12:10'), endedByFoodId: restored.id });
    get().undoFoodBatch([oldId]);
    expect(get().foodLogs).toEqual([restored]);
  });

  it('keeps old diary dates, converts numeric eatenAt and never replays synced food', () => {
    const backup = get().getHealthDataSnapshot();
    const old = { ...meal, id: 'old', timestamp: at('12:10'), eatenAt: at('11:45') };
    const raw = JSON.stringify({ ...backup, foodLogs: [old, { ...old, id: 'new', eatenAt: '08:10' }] });
    expect(get().importJsonBackup(raw).ok).toBe(true);
    expect(get().foodLogs.map((f) => f.eatenAt)).toEqual(['11:45', '08:10']);
    expect(get().fastingSessions[0].endAt).toBeNull();
    get().applyCloudSyncedState(JSON.parse(raw), { rev: 1, updatedAt: null, updatedBy: null });
    expect(get().foodLogs[0]).toMatchObject({ date, eatenAt: '11:45', timestamp: at('12:10') });
    expect(get().fastingSessions[0].endAt).toBeNull();
  });

  it('rejects invalid, future and overlapping fasts but permits adjacent periods', () => {
    const start = get().fastingSessions[0].startAt;
    for (const n of [NaN, 0, 3, 49]) get().logCompletedFast(n, 16, start);
    get().logCompletedFast(16, 16, at('12:11'));
    get().logCompletedFast(16, 16, start + 1);
    expect(get().fastingSessions).toHaveLength(1);
    get().logCompletedFast(48, 16, start);
    expect(get().fastingSessions).toHaveLength(2);
    get().toast?.undo?.();
    expect(get().fastingSessions).toHaveLength(1);
  });
});
