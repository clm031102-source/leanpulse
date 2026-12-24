import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { useHealthStore as Store } from '@/store/useHealthStore';
import type * as Vault from '@/lib/vaultStorage';

const MAIN = 'leanpulse-health-os-v2';
const STAMP = 'leanpulse-vault-stamp';

/** Each window has its own copy of the code and memory, and shares the disk with the others */
async function openWindow(): Promise<{ store: typeof Store; vault: typeof Vault; close: () => void }> {
  vi.resetModules();
  const vault = await import('@/lib/vaultStorage');
  const { useHealthStore: store } = await import('@/store/useHealthStore');
  if (await vault.openVault()) await store.persist.rehydrate();
  const close = vault.connectVault({
    adopt: (state) => store.getState().adoptLocalState(state),
    setProblem: (p) => store.getState().setStorageProblem(p),
  });
  return { store, vault, close };
}

const log = (w: { store: typeof Store }, name: string, calories = 100) =>
  w.store.getState().addFoodLog({
    date: '2026-12-22', mealType: 'lunch', name, grams: 100, servingLabel: '1份', calories, protein: 5, carbs: 10, fat: 3, fiber: 1,
  });
const names = (w: { store: typeof Store }) => w.store.getState().foodLogs.map((f) => f.name).sort();
const onDisk = () => (JSON.parse(localStorage.getItem(MAIN)!) as { state: { foodLogs: { name: string }[] } }).state.foodLogs.map((f) => f.name).sort();
const settle = () => new Promise((r) => setTimeout(r, 30));

let open: { close: () => void }[] = [];
async function start() {
  const w = await openWindow();
  open.push(w);
  return w;
}

beforeEach(() => {
  localStorage.clear();
  globalThis.indexedDB = new IDBFactory();
  open = [];
});
afterEach(() => {
  open.forEach((w) => w.close());
  vi.restoreAllMocks();
});

describe('two windows on the same records', () => {
  it('joins what both windows logged, even when one never heard of the other', async () => {
    const a = await start();
    a.store.getState().resetToFreshProfile();
    const b = await start();
    b.close(); // no messages reach it, like a window the phone had frozen
    log(a, '牛肉面');
    expect(names(b)).toEqual([]);
    log(b, '香蕉');
    expect(onDisk()).toEqual(['牛肉面', '香蕉'].sort());
  });

  it('shows the other window’s records without a reload', async () => {
    const a = await start();
    a.store.getState().resetToFreshProfile();
    const b = await start();
    log(a, '牛肉面');
    await settle();
    expect(names(b)).toEqual(['牛肉面']);
    log(b, '香蕉');
    await settle();
    expect(names(a)).toEqual(['牛肉面', '香蕉'].sort());
    expect(onDisk()).toEqual(['牛肉面', '香蕉'].sort());
  });

  it('keeps a deletion made in the other window', async () => {
    const a = await start();
    a.store.getState().resetToFreshProfile();
    log(a, '记错的');
    const b = await start();
    b.close();
    a.store.getState().deleteFoodLog(a.store.getState().foodLogs[0].id);
    log(b, '香蕉');
    expect(onDisk()).toEqual(['香蕉']);
  });

  it('keeps the later edit of the same record', async () => {
    const a = await start();
    a.store.getState().resetToFreshProfile();
    log(a, '米饭');
    const b = await start();
    b.close();
    const id = a.store.getState().foodLogs[0].id;
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5000);
    a.store.getState().setFoodGrams(id, 250);
    b.store.getState().addWater('2026-12-22', 300);
    const saved = JSON.parse(localStorage.getItem(MAIN)!).state;
    expect(saved.foodLogs[0].grams).toBe(250);
    expect(saved.waterLogs).toHaveLength(1);
  });

  it('never mixes the sample into real records', async () => {
    const sample = await start();
    sample.close();
    expect(sample.store.getState().preferences.showDemoBanner).toBe(true);
    const real = await start();
    real.store.getState().resetToFreshProfile();
    log(real, '牛肉面');
    sample.store.getState().addWater('2026-12-22', 200);
    expect(onDisk()).toEqual(['牛肉面']);
  });

  it('puts records back that a window still running 3.0 wrote over', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const a = await start();
    a.store.getState().resetToFreshProfile();
    const old = localStorage.getItem(MAIN)!;
    log(a, '牛肉面');
    const theirs = JSON.parse(old);
    theirs.state.waterLogs = [{ id: 'w-old', date: '2026-12-22', amountMl: 250, timestamp: 1 }];
    localStorage.setItem(MAIN, JSON.stringify(theirs));
    window.dispatchEvent(new StorageEvent('storage', { key: MAIN, newValue: JSON.stringify(theirs) }));
    await vi.advanceTimersByTimeAsync(500);
    vi.useRealTimers();
    expect(onDisk()).toEqual(['牛肉面']);
    expect(a.store.getState().waterLogs).toHaveLength(1);
  });
});

describe('writing', () => {
  it('does not rewrite the records when only the screen changed', async () => {
    const a = await start();
    a.store.getState().resetToFreshProfile();
    const before = localStorage.getItem(STAMP);
    a.store.getState().setActiveTab('trends');
    a.store.getState().showToast('你好');
    a.store.getState().openQuickLog();
    expect(localStorage.getItem(STAMP)).toBe(before);
    a.store.getState().addWater('2026-12-22', 200);
    expect(localStorage.getItem(STAMP)).not.toBe(before);
  });

  const fillDisk = () => {
    const setItem = Storage.prototype.setItem;
    return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === MAIN) throw new DOMException('full', 'QuotaExceededError');
      setItem.call(this, k, v);
    });
  };

  it('moves to IndexedDB when localStorage is full, and finds the records after a restart', async () => {
    const a = await start();
    a.store.getState().resetToFreshProfile();
    log(a, '早饭');
    fillDisk();
    expect(() => log(a, '午饭')).not.toThrow();
    log(a, '晚饭');
    await a.vault.vaultSettled();
    expect(a.store.getState().storageProblem).toBe(false);
    expect(localStorage.getItem(MAIN)).toBeNull();

    const again = await start();
    expect(names(again)).toEqual(['早饭', '午饭', '晚饭'].sort());
    log(again, '夜宵');
    await again.vault.vaultSettled();
    expect(names(await start())).toEqual(['早饭', '午饭', '晚饭', '夜宵'].sort());
  });

  it('joins windows that both save to IndexedDB', async () => {
    const a = await start();
    a.store.getState().resetToFreshProfile();
    fillDisk();
    log(a, '早饭');
    await a.vault.vaultSettled();
    const b = await start();
    b.close();
    log(a, '午饭');
    await a.vault.vaultSettled();
    log(b, '晚饭');
    await b.vault.vaultSettled();
    expect(names(await start())).toEqual(['早饭', '午饭', '晚饭'].sort());
  });

  it('goes back to localStorage once there is room again', async () => {
    const a = await start();
    a.store.getState().resetToFreshProfile();
    const full = fillDisk();
    log(a, '早饭');
    await a.vault.vaultSettled();
    full.mockRestore();
    const again = await start();
    expect(names(again)).toEqual(['早饭']);
    expect(onDisk()).toEqual(['早饭']);
    log(again, '午饭');
    expect(onDisk()).toEqual(['早饭', '午饭'].sort());
  });

  it('says so when the records cannot be saved anywhere', async () => {
    const a = await start();
    a.store.getState().resetToFreshProfile();
    fillDisk();
    vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new Error('no disk');
    });
    log(a, '早饭');
    await a.vault.vaultSettled();
    expect(a.store.getState().storageProblem).toBe(true);
    expect(names(a)).toEqual(['早饭']);
  });

  it('tells a full device from a browser that keeps nothing', async () => {
    const a = await start();
    expect(a.vault.storageBlocked()).toBe(false);
    fillDisk();
    expect(a.vault.storageBlocked()).toBe(false);
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    const b = await start();
    b.store.getState().resetToFreshProfile();
    log(b, '早饭');
    await b.vault.vaultSettled();
    expect(b.store.getState().storageProblem).toBe(true);
    expect(b.vault.storageBlocked()).toBe(true);
    expect(names(b)).toEqual(['早饭']);
  });

  it('recovers from the second copy when the first one is damaged', async () => {
    const a = await start();
    a.store.getState().resetToFreshProfile();
    log(a, '早饭');
    const { mirrorSnapshotToIndexedDb } = await import('@/lib/durableStorage');
    await mirrorSnapshotToIndexedDb(localStorage.getItem(MAIN)!);
    localStorage.setItem(MAIN, '{"state":{"foodLo');
    expect(names(await start())).toEqual(['早饭']);
  });
});

describe('someone who looked at the sample and comes back days later', () => {
  const at = (day: string) => vi.setSystemTime(new Date(`${day}T09:20:00Z`));
  const lastDay = (w: { store: typeof Store }) => w.store.getState().foodLogs.map((f) => f.date).sort().at(-1);
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at('2026-12-24');
  });
  afterEach(() => vi.useRealTimers());

  it('finds it full, paused on the new day', async () => {
    const a = await start();
    a.store.getState().setActiveTab('trends');
    a.close();
    expect(localStorage.getItem(MAIN)).toContain('2026-12-24');
    at('2026-12-27');
    const b = await start();
    expect(lastDay(b)).toBe('2026-12-27');
    expect(b.store.getState().selectedDate).toBe('2026-12-27');
  });

  it('finds what they logged into it, untouched', async () => {
    const a = await start();
    log(a, '我自己记的面');
    const before = names(a);
    a.close();
    at('2026-12-27');
    const b = await start();
    expect(names(b)).toEqual(before);
    expect(lastDay(b)).toBe('2026-12-24');
  });

  it('gets a new one after asking for the sample again', async () => {
    const a = await start();
    a.store.getState().resetToFreshProfile();
    a.store.getState().loadDemoData();
    a.close();
    at('2026-12-30');
    expect(lastDay(await start())).toBe('2026-12-30');
  });

  it('sees it move on when the app stays open past midnight', async () => {
    const a = await start();
    at('2026-12-25');
    a.store.getState().rollToToday('2026-12-24', '2026-12-25');
    expect(lastDay(a)).toBe('2026-12-25');
    expect(a.store.getState().selectedDate).toBe('2026-12-25');
    log(a, '我自己记的面');
    at('2026-12-26');
    a.store.getState().rollToToday('2026-12-25', '2026-12-26');
    expect(lastDay(a)).toBe('2026-12-25');
    expect(a.store.getState().selectedDate).toBe('2026-12-26');
  });
});
