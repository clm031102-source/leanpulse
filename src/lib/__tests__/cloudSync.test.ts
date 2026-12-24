import { describe, expect, it } from 'vitest';
import { createDemoHealthState, createFreshHealthState } from '@/data/demoSeed';
import {
  deriveVaultCredentials,
  mergeHealthStates,
  syncCloudVault,
  type CloudSyncConfig,
} from '@/lib/cloudSync';
import type { HealthDataState } from '@/types/health';

function makeConfig(overrides: Partial<CloudSyncConfig> = {}): CloudSyncConfig {
  return {
    enabled: true,
    serverUrl: 'https://sync.example.test',
    namespace: 'default',
    passphrase: 'test-sync-pass',
    rememberPassphrase: true,
    deviceName: 'UnitTest Device',
    lastSyncedRev: 0,
    lastSyncedAt: null,
    lastSyncedBy: null,
    ...overrides,
  };
}

describe('cloudSync E2EE & multi-device merge', () => {
  it('derives deterministic, domain-separated vaultId and authProof', async () => {
    const a = await deriveVaultCredentials('my-pass-1234', 'default');
    const b = await deriveVaultCredentials('my-pass-1234', 'default');
    const c = await deriveVaultCredentials('other-pass-5678', 'default');

    expect(a.vaultId).toBe(b.vaultId);
    expect(a.authProof).toBe(b.authProof);
    expect(a.vaultId).not.toBe(a.authProof);
    expect(a.vaultId).toMatch(/^[0-9a-f]{64}$/);
    expect(a.vaultId).not.toBe(c.vaultId);

    await expect(deriveVaultCredentials('123')).rejects.toThrow();
  });

  it('replaces local demo data cleanly with real cloud data instead of polluting cloud', () => {
    const demoLocal = createDemoHealthState('2026-12-02');
    const realRemote = createFreshHealthState({ name: 'lm', startWeightKg: 65, targetWeightKg: 60 });
    realRemote.preferences.showDemoBanner = false;
    realRemote.foodLogs = [
      {
        id: 'fl-real-1',
        date: '2026-12-02',
        mealType: 'breakfast',
        name: '全麦恰巴塔',
        grams: 97,
        servingLabel: '2个',
        calories: 258,
        protein: 11.7,
        carbs: 43,
        fat: 2.8,
        fiber: 5.9,
        timestamp: 1000,
      },
    ];

    demoLocal.preferences.theme = 'light';
    demoLocal.preferences.weightUnit = 'jin';

    const merged = mergeHealthStates(demoLocal, realRemote);
    expect(merged.profile.name).toBe('lm');
    expect(merged.foodLogs).toHaveLength(1);
    expect(merged.foodLogs[0].id).toBe('fl-real-1');
    expect(merged.preferences.showDemoBanner).toBe(false);
    // Preserves device-local UI preferences
    expect(merged.preferences.theme).toBe('light');
    expect(merged.preferences.weightUnit).toBe('jin');
  });

  it('unions records from two devices and honors deletion tombstones', () => {
    const base = createFreshHealthState({ name: 'lm' });
    base.preferences.showDemoBanner = false;

    const phoneState: HealthDataState = {
      ...base,
      updatedAt: 2000,
      foodLogs: [
        {
          id: 'fl-phone',
          date: '2026-12-02',
          mealType: 'dinner',
          name: '鸡胸肉',
          grams: 150,
          servingLabel: '1块',
          calories: 200,
          protein: 41,
          carbs: 1,
          fat: 3,
          fiber: 0,
          timestamp: 2000,
        },
        {
          id: 'fl-to-delete',
          date: '2026-12-02',
          mealType: 'snack',
          name: '误录零食',
          grams: 50,
          servingLabel: '1袋',
          calories: 250,
          protein: 3,
          carbs: 30,
          fat: 12,
          fiber: 1,
          timestamp: 1500,
        },
      ],
      dailySteps: { '2026-12-02': 7200 },
    };

    const assistantState: HealthDataState = {
      ...base,
      updatedAt: 3000,
      foodLogs: [
        {
          id: 'fl-assistant',
          date: '2026-12-02',
          mealType: 'lunch',
          name: '乳清蛋白粉',
          grams: 60,
          servingLabel: '60g',
          calories: 226,
          protein: 48.4,
          carbs: 6.1,
          fat: 0.9,
          fiber: 0,
          timestamp: 1800,
        },
      ],
      exerciseLogs: [
        {
          id: 'ex-gym',
          date: '2026-12-02',
          name: '室内健身',
          category: 'strength',
          durationMin: 54,
          met: 5.6,
          caloriesBurned: 329,
          timestamp: 1900,
        },
      ],
      dailySteps: { '2026-12-02': 5000 },
      deletedIds: { 'fl-to-delete': 2500 },
    };

    const merged = mergeHealthStates(phoneState, assistantState, { nowMs: 4000 });
    const foodIds = merged.foodLogs.map((f) => f.id);
    expect(foodIds).toContain('fl-phone');
    expect(foodIds).toContain('fl-assistant');
    expect(foodIds).not.toContain('fl-to-delete');
    expect(merged.exerciseLogs).toHaveLength(1);
    expect(merged.dailySteps['2026-12-02']).toBe(7200);
  });

  it('merges a reopened fast by its edit time while respecting legacy completion times', () => {
    const base = createFreshHealthState();
    const fast = { id: 'fast-1', startAt: 1000, targetHours: 16 };
    const reopened = { ...fast, endAt: null, updatedAt: 3000 };
    const old = { ...base, fastingSessions: [{ ...fast, endAt: 2000 }] };
    const corrected = { ...base, fastingSessions: [reopened] };
    expect(mergeHealthStates(corrected, old).fastingSessions).toEqual([reopened]);
    expect(mergeHealthStates(old, corrected).fastingSessions).toEqual([reopened]);
    const completed = { ...base, fastingSessions: [{ ...fast, endAt: 4000 }] };
    expect(mergeHealthStates(corrected, completed).fastingSessions).toEqual(completed.fastingSessions);
  });

  it('keeps the later edit of a record, whichever device it was made on', () => {
    const base = createFreshHealthState();
    const food = { id: 'f', date: '2026-12-02', mealType: 'lunch' as const, name: '米饭', servingLabel: '1碗', calories: 170, protein: 4, carbs: 38, fat: 0, fiber: 0, timestamp: 1000 };
    const edited = { ...base, updatedAt: 3000, foodLogs: [{ ...food, grams: 250, updatedAt: 2500 }] };
    // This device logged water afterwards, so its records as a whole are newer
    const other = { ...base, updatedAt: 9000, foodLogs: [{ ...food, grams: 150 }] };
    expect(mergeHealthStates(other, edited).foodLogs[0].grams).toBe(250);
    expect(mergeHealthStates(edited, other).foodLogs[0].grams).toBe(250);
    const slept = (hours: number, updatedAt?: number) => ({ id: `s${hours}`, date: '2026-12-02', hours, quality: 4 as const, updatedAt });
    expect(mergeHealthStates({ ...other, sleepLogs: [slept(6)] }, { ...edited, sleepLogs: [slept(8, 2500)] }).sleepLogs[0].hours).toBe(8);
  });

  it('brings a habit back on devices that already deleted it', () => {
    const base = createFreshHealthState();
    const [habit, ...rest] = base.habits;
    const undone = { ...base, habits: [{ ...habit, updatedAt: 5000 }, ...rest], deletedIds: {} };
    const heard = { ...base, habits: rest, deletedIds: { [habit.id]: 4000 } };
    expect(mergeHealthStates(undone, heard, { nowMs: 6000 }).habits.map((h) => h.id)).toContain(habit.id);
  });

  it('encrypts end-to-end, strips API keys, and resolves 409 conflicts via merge-retry', async () => {
    const store = new Map<string, { rev: number; updatedAt: string; updatedBy: string; envelope: unknown }>();
    let lastUploadedBody = '';

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const vaultId = url.split('/v1/vault/')[1].split('?')[0];
      const method = init?.method ?? 'GET';

      if (method === 'GET') {
        const row = store.get(vaultId);
        if (!row) return new Response(JSON.stringify({ ok: false, exists: false }), { status: 404 });
        return new Response(
          JSON.stringify({
            ok: true,
            exists: true,
            unchanged: false,
            ...row,
          }),
          { status: 200 },
        );
      }

      if (method === 'PUT') {
        lastUploadedBody = String(init?.body ?? '');
        const body = JSON.parse(lastUploadedBody) as {
          baseRev: number;
          updatedBy: string;
          envelope: unknown;
        };
        const existing = store.get(vaultId);
        if (!existing) {
          const created = {
            rev: 1,
            updatedAt: '2026-12-03T06:00:00.000Z',
            updatedBy: body.updatedBy,
            envelope: body.envelope,
          };
          store.set(vaultId, created);
          return new Response(JSON.stringify({ ok: true, rev: 1, updatedAt: created.updatedAt, updatedBy: created.updatedBy }), { status: 200 });
        }
        if (existing.rev !== body.baseRev) {
          return new Response(
            JSON.stringify({ ok: false, conflict: true, ...existing }),
            { status: 409 },
          );
        }
        const updated = {
          rev: existing.rev + 1,
          updatedAt: '2026-12-03T06:01:00.000Z',
          updatedBy: body.updatedBy,
          envelope: body.envelope,
        };
        store.set(vaultId, updated);
        return new Response(JSON.stringify({ ok: true, rev: updated.rev, updatedAt: updated.updatedAt, updatedBy: updated.updatedBy }), { status: 200 });
      }
      return new Response(null, { status: 405 });
    };

    const cfg = makeConfig({ deviceName: 'Windows 桌面端' });

    // Demo state must never initialize an empty cloud vault
    const demoState = createDemoHealthState('2026-12-02');
    const demoBlocked = await syncCloudVault({
      config: cfg,
      localState: demoState,
      localDirty: false,
      mode: 'connect',
      fetchImpl: mockFetch,
    });
    expect(demoBlocked.ok).toBe(false);
    expect(demoBlocked.action).toBe('blocked_demo');

    // Device A creates rev 1 with an accidental apiKey field that MUST be stripped
    const deviceA = createFreshHealthState({ name: 'lm' }) as HealthDataState & { apiKey?: string };
    deviceA.preferences.showDemoBanner = false;
    deviceA.apiKey = 'sk-must-never-leak';
    deviceA.foodLogs = [
      {
        id: 'fl-a',
        date: '2026-12-02',
        mealType: 'breakfast',
        name: '恰巴塔',
        grams: 97,
        servingLabel: '2个',
        calories: 258,
        protein: 11.7,
        carbs: 43,
        fat: 2.8,
        fiber: 5.9,
        timestamp: 1000,
      },
    ];

    const push1 = await syncCloudVault({
      config: cfg,
      localState: deviceA,
      localDirty: true,
      mode: 'connect',
      fetchImpl: mockFetch,
    });
    expect(push1.ok).toBe(true);
    expect(push1.rev).toBe(1);
    expect(lastUploadedBody).not.toContain('sk-must-never-leak');
    expect(lastUploadedBody).not.toContain('恰巴塔'); // Ciphertext only!

    // Device B (stale baseRev = 0) pushes a different meal -> triggers 409 -> auto-merges into rev 2!
    const deviceB = createFreshHealthState({ name: 'lm' });
    deviceB.preferences.showDemoBanner = false;
    deviceB.foodLogs = [
      {
        id: 'fl-b',
        date: '2026-12-02',
        mealType: 'lunch',
        name: '冷卡面饼',
        grams: 120,
        servingLabel: '2个',
        calories: 444,
        protein: 16.3,
        carbs: 92.9,
        fat: 0,
        fiber: 4.8,
        timestamp: 2000,
      },
    ];

    const pushConflict = await syncCloudVault({
      config: makeConfig({ deviceName: 'iPhone 客户端', lastSyncedRev: 0 }),
      localState: deviceB,
      localDirty: true,
      mode: 'push',
      fetchImpl: mockFetch,
    });
    expect(pushConflict.ok).toBe(true);
    expect(pushConflict.action).toBe('merged');
    expect(pushConflict.rev).toBe(2);
    expect(pushConflict.nextState?.foodLogs.map((f) => f.id).sort()).toEqual(['fl-a', 'fl-b']);
  });
});
