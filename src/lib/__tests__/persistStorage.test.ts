import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { diaryStorage, getStorageIssue, onStorageIssue, recoverDiary, resetDiaryStorage, savedAt, STORAGE_KEY } from '@/lib/persistStorage';

const mirror = vi.hoisted(() => ({ value: null as { rawJson: string; updatedAt: string } | null, writes: [] as string[] }));

vi.mock('@/lib/durableStorage', () => ({
  mirrorSnapshotToIndexedDb: vi.fn(async (raw: string) => {
    mirror.writes.push(raw);
    return true;
  }),
  readSnapshotFromIndexedDb: vi.fn(async () => mirror.value),
  requestOsPersistentStorage: vi.fn(async () => true),
}));

const diary = (updatedAt: number, name = 'a') => JSON.stringify({ state: { foodLogs: [], profile: { name }, updatedAt }, version: 0 });

describe('where the diary is kept', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetDiaryStorage();
    mirror.value = null;
    mirror.writes.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('writes to localStorage and then to the second copy', () => {
    diaryStorage.setItem(STORAGE_KEY, diary(5));
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(diary(5));
    expect(getStorageIssue()).toBeNull();
    vi.advanceTimersByTime(700);
    expect(mirror.writes).toEqual([diary(5)]);
  });

  it('does not throw when the browser refuses the write, keeps the data readable and says so', () => {
    const seen: unknown[] = [];
    const off = onStorageIssue((i) => seen.push(i));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(() => diaryStorage.setItem(STORAGE_KEY, diary(9))).not.toThrow();
    expect(getStorageIssue()).toBe('write-failed');
    expect(seen).toEqual(['write-failed']);
    // Still what the app reads back, and still mirrored
    expect(diaryStorage.getItem(STORAGE_KEY)).toBe(diary(9));
    vi.advanceTimersByTime(700);
    expect(mirror.writes).toEqual([diary(9)]);

    vi.restoreAllMocks();
    diaryStorage.setItem(STORAGE_KEY, diary(10));
    expect(getStorageIssue()).toBeNull();
    expect(seen).toEqual(['write-failed', null]);
    off();
  });

  it('refills a wiped localStorage from the second copy', async () => {
    mirror.value = { rawJson: diary(7, 'mirror'), updatedAt: '' };
    expect(await recoverDiary()).toBe(true);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(diary(7, 'mirror'));
  });

  it('prefers whichever copy was changed last', async () => {
    window.localStorage.setItem(STORAGE_KEY, diary(3, 'local'));
    mirror.value = { rawJson: diary(8, 'mirror'), updatedAt: '' };
    expect(await recoverDiary()).toBe(true);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(diary(8, 'mirror'));

    window.localStorage.setItem(STORAGE_KEY, diary(12, 'local'));
    expect(await recoverDiary()).toBe(false);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(diary(12, 'local'));
  });

  it('sets a damaged local copy aside instead of overwriting it', async () => {
    window.localStorage.setItem(STORAGE_KEY, '{"state":{"foodLogs":[');
    mirror.value = { rawJson: diary(4, 'mirror'), updatedAt: '' };
    expect(await recoverDiary()).toBe(true);
    expect(window.localStorage.getItem(`${STORAGE_KEY}.damaged`)).toBe('{"state":{"foodLogs":[');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(diary(4, 'mirror'));
  });

  it('leaves everything alone when there is no second copy, or it is not a diary', async () => {
    window.localStorage.setItem(STORAGE_KEY, diary(2));
    expect(await recoverDiary()).toBe(false);
    mirror.value = { rawJson: '{"hello":1}', updatedAt: '' };
    expect(await recoverDiary()).toBe(false);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(diary(2));
  });

  it('reads the change time of a saved diary', () => {
    expect(savedAt(diary(42))).toBe(42);
    expect(savedAt('{"state":{"foodLogs":[]}}')).toBe(0);
    expect(savedAt('nope')).toBeNull();
    expect(savedAt(null)).toBeNull();
  });
});
