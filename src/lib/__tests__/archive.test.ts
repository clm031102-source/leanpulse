import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoHealthState, createFreshHealthState } from '@/data/demoSeed';
import { keepCopy, listArchive, losesRecords, pruneArchive, readCopy, replaceRecords, type ArchiveEntry } from '@/lib/archive';
import { mergeHealthStates } from '@/lib/cloudSync';
import { addDaysIso } from '@/lib/date';
import type { FoodLogEntry, HealthDataState } from '@/types/health';

const DAY = 86_400_000;
const NOON = Date.parse('2026-12-22T04:00:00Z'); // 12:00 in Beijing
const food = (id: string, date = '2026-12-22', timestamp = NOON): FoodLogEntry => ({
  id, date, mealType: 'lunch', name: id, grams: 100, servingLabel: '1份', calories: 100, protein: 5, carbs: 10, fat: 3, fiber: 1, timestamp,
});
const real = (foods: FoodLogEntry[], updatedAt = 1): HealthDataState => ({
  ...createFreshHealthState({ name: '我' }), foodLogs: foods, updatedAt, deletedIds: {},
});
const ids = (s: HealthDataState) => s.foodLogs.map((f) => f.id).sort();

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe('copies to go back to', () => {
  it('keeps one a day and reads it back unchanged', async () => {
    const state = real([food('a')]);
    expect(await keepCopy(state, 'daily', NOON)).toBe(true);
    expect(await keepCopy(real([food('a'), food('b')], 2), 'daily', NOON + 3_600_000)).toBe(false);
    const [entry] = await listArchive();
    expect(entry).toMatchObject({ day: '2026-12-22', reason: 'daily', lastDay: '2026-12-22', records: 2 });
    expect(await readCopy(entry.key)).toEqual(state);
  });

  it('skips a day on which nothing was recorded, and never keeps the sample or an empty profile', async () => {
    await keepCopy(real([food('a')]), 'daily', NOON);
    expect(await keepCopy(real([food('a')]), 'daily', NOON + DAY)).toBe(false);
    expect(await keepCopy(createDemoHealthState('2026-12-22'), 'clear', NOON)).toBe(false);
    expect(await keepCopy(real([]), 'clear', NOON)).toBe(false);
    expect(await listArchive()).toHaveLength(1);
  });

  it('thins out: ten days, then one a week, and drops the bodies it no longer lists', async () => {
    const entry = (i: number, reason: ArchiveEntry['reason'] = 'daily'): ArchiveEntry => ({
      key: `${reason}${i}`, at: NOON - i * DAY, day: addDaysIso('2026-12-22', -i), reason, records: 1, lastDay: null, updatedAt: i, bytes: 1,
    });
    const kept = pruneArchive([...Array.from({ length: 200 }, (_, i) => entry(i)), ...Array.from({ length: 9 }, (_, i) => entry(i, 'import'))]);
    const daily = kept.filter((e) => e.reason === 'daily');
    expect(daily.slice(0, 10).map((e) => e.updatedAt)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(daily).toHaveLength(22);
    expect(kept.filter((e) => e.reason === 'import')).toHaveLength(6);

    for (let i = 0; i < 8; i++) await keepCopy(real([food(`f${i}`)], i), 'import', NOON + i);
    const list = await listArchive();
    expect(list).toHaveLength(6);
    expect(await readCopy(list[0].key)).not.toBeNull();
    expect(await readCopy(list[0].key.replace(/import-.*/, `import-${NOON.toString(36)}`))).toBeNull();
  });

  it('notices a sync result that drops most records', () => {
    const many = real(Array.from({ length: 40 }, (_, i) => food(`f${i}`)));
    expect(losesRecords(many, real([food('x')]))).toBe(true);
    expect(losesRecords(many, many)).toBe(false);
    expect(losesRecords(real([food('a')]), real([]))).toBe(false);
  });
});

describe('going back while other devices still have the later records', () => {
  it('stays gone back after they merge, in either order', () => {
    const then = real([food('kept'), food('deleted-later')], 10);
    const now: HealthDataState = { ...real([food('kept'), food('added-later')], 20), deletedIds: { 'deleted-later': NOON + 5 } };
    const back = replaceRecords(now, then, NOON + 100);
    expect(ids(back)).toEqual(['deleted-later', 'kept']);
    expect(ids(mergeHealthStates(back, now, { nowMs: NOON + 200 }))).toEqual(['deleted-later', 'kept']);
    expect(ids(mergeHealthStates(now, back, { nowMs: NOON + 200 }))).toEqual(['deleted-later', 'kept']);
  });
});
