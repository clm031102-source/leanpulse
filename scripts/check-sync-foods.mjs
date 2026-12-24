// Run with node --test scripts/check-sync-foods.mjs. Uses only in-memory, synthetic records.
import assert from 'node:assert/strict';
import test from 'node:test';
import { applyPatchToState, applyRecordPatch, decryptEnvelope, encryptState } from './sync-cli.mjs';

const now = Date.parse('2026-12-20T16:10:00Z'); // 00:10 Beijing time on Dec 21
const minute = 60_000;
const active = { id: 'fast', startAt: now - 60 * minute, targetHours: 16, endAt: null };
const base = { foodLogs: [], fastingSessions: [active] };
const meal = { id: 'rice', calories: 123 };

test('an instant meal uses the Beijing day, and a retry uses the original report time', () => {
  const patch = { foodLogs: [meal, meal] };
  const result = applyRecordPatch(base, patch, now);
  assert.deepEqual(result.foodLogs, [
    { ...meal, date: '2026-12-21', timestamp: now, eatenAt: '00:10' },
  ]);
  assert.equal(result.fastingSessions[0].endAt, now);
  assert.equal(result.fastingSessions[0].endedByFoodId, meal.id);
  const retryBase = { ...base, fastingSessions: [{ ...active, startAt: now + minute }] };
  const retry = applyRecordPatch(retryBase, patch, now);
  assert.deepEqual(retry.foodLogs, result.foodLogs);
  assert.equal(retry.fastingSessions[0].endAt, null);
  assert.equal(active.endAt, null);
});

test('a meal is filed on the computer\'s own day when the profile follows the device', () => {
  const tz = process.env.TZ;
  process.env.TZ = 'America/Los_Angeles'; // 08:10 on Dec 20
  try {
    const own = { ...base, profile: { clock: 'device' } };
    const result = applyRecordPatch(own, { foodLogs: [meal, { ...meal, id: 'early', eatenAt: '07:40' }] }, now);
    assert.deepEqual(result.foodLogs.map((f) => [f.id, f.date, f.eatenAt]).sort(), [['early', '2026-12-20', '07:40'], ['rice', '2026-12-20', '08:10']]);
    // The next vault may keep Beijing time
    assert.equal(applyRecordPatch(base, { foodLogs: [meal] }, now).foodLogs[0].date, '2026-12-21');
  } finally {
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  }
});

test('a batch closes only active sessions at the first qualifying meal today', () => {
  const closed = { ...active, id: 'old', endAt: now - 30 * minute };
  const first = now - 5 * minute;
  const result = applyRecordPatch(
    { ...base, fastingSessions: [closed, active] },
    { foodLogs: [
      { ...meal, id: 'late', date: '2026-12-21' },
      { ...meal, id: 'yesterday', timestamp: now - 20 * minute },
      { ...meal, id: 'first', timestamp: first },
      { ...meal, id: 'water', calories: 0, timestamp: first - minute },
    ] },
    now,
  );
  assert.deepEqual(result.fastingSessions[0], closed);
  assert.equal(result.fastingSessions[1].endAt, first);
  assert.equal(result.fastingSessions[1].endedByFoodId, 'first');
  const early = result.foodLogs.find((food) => food.id === 'first');
  assert.equal(early.date, '2026-12-21');
  assert.equal(early.eatenAt, '00:05');
  assert.equal(result.foodLogs.find((food) => food.id === 'yesterday').eatenAt, '23:50');
});

test('v3 thresholds, explicit clock times and legacy milliseconds work together', () => {
  const fast = { ...active, startAt: now - 35 * minute };
  const result = applyRecordPatch({ ...base, fastingSessions: [fast] }, { foodLogs: [
    { ...meal, id: '30-minutes', eatenAt: '00:05' },
    { ...meal, id: 'coffee', calories: 24, eatenAt: '00:06' },
    { ...meal, id: 'legacy', eatenAt: now - 2 * minute },
    { ...meal, id: 'first', calories: 25, eatenAt: '00:07' },
  ] }, now);
  assert.equal(result.fastingSessions[0].endedByFoodId, 'first');
  assert.equal(result.fastingSessions[0].endAt, now - 3 * minute);
  assert.equal(result.foodLogs.find((f) => f.id === 'legacy').eatenAt, '00:08');
});

test('ambiguous backfills, future meals, invalid times and zero calories leave the timer alone', () => {
  const result = applyRecordPatch(base, { foodLogs: [
    { ...meal, id: 'day-only', date: '2026-12-20' },
    { ...meal, id: 'mismatch', date: '2026-12-21', timestamp: now - 20 * minute },
    { ...meal, id: 'planned', timestamp: now + minute },
    { ...meal, id: 'old', timestamp: active.startAt - minute },
    { ...meal, id: 'invalid', timestamp: 0 },
    { ...meal, id: 'water', calories: 0 },
  ] }, now);
  assert.equal(result.foodLogs.length, 6);
  assert.deepEqual(result.fastingSessions, [active]);
  for (const food of result.foodLogs) {
    if (!['old', 'water'].includes(food.id)) assert.equal(food.eatenAt, undefined);
  }
});

test('replays skip known and deleted ids without moving their time or ending a new fast', () => {
  const prior = { ...meal, timestamp: now - 30 * minute };
  const result = applyRecordPatch(
    { ...base, foodLogs: [prior], deletedIds: { gone: now - minute } },
    { foodLogs: [meal, { ...meal, id: 'gone' }, { ...meal, id: 'drop' }], deletedIds: { drop: now } },
    now,
  );
  assert.deepEqual(result.foodLogs, [prior]);
  assert.deepEqual(result.fastingSessions, [active]);
  assert.throws(() => applyRecordPatch(base, { foodLogs: [{ calories: 10 }] }, now), /id/);
});

test('push-file and unrelated patches never replay historical meals', () => {
  const food = { ...meal, date: '2026-12-21', timestamp: now };
  const merged = applyPatchToState(base, { foodLogs: [food] });
  assert.deepEqual(merged.foodLogs, [food]);
  assert.deepEqual(merged.fastingSessions, [active]);
  const withSteps = applyRecordPatch(merged, { dailySteps: { '2026-12-21': 1234 } }, now);
  assert.deepEqual(withSteps.fastingSessions, [active]);
  assert.equal(withSteps.dailySteps['2026-12-21'], 1234);
});

test('a vault too big for the server is compressed, and both kinds read back', async () => {
  const small = { ...base, foodLogs: [{ ...meal, name: '米饭' }] };
  const plain = await encryptState(small, 'test-pass');
  assert.equal(plain.compression, undefined);
  assert.deepEqual(await decryptEnvelope(plain, 'test-pass'), small);

  const big = { ...base, foodLogs: Array.from({ length: 6000 }, (_, i) => ({
    ...meal, id: `fl-${i}`, date: '2026-12-21', name: '香煎/水煮鸡胸肉', servingLabel: '1块 (150g)', mealType: 'lunch', timestamp: now + i,
  })) };
  const packed = await encryptState(big, 'test-pass');
  assert.equal(packed.compression, 'gzip');
  assert.ok(JSON.stringify(packed).length < 950_000);
  assert.deepEqual(await decryptEnvelope(packed, 'test-pass'), big);
});
