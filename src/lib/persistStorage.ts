import type { StateStorage } from 'zustand/middleware';
import { mirrorSnapshotToIndexedDb, readSnapshotFromIndexedDb, requestOsPersistentStorage } from './durableStorage';

export const STORAGE_KEY = 'leanpulse-health-os-v2';
const MIRROR_DELAY_MS = 600;

/**
 * Where the diary is kept on this device.
 *
 * localStorage is the working copy and IndexedDB holds a second one. A browser can refuse
 * a write (storage full, private mode) or wipe localStorage on its own; neither may take
 * the diary with it, and neither may throw into the middle of logging a meal.
 */
export type StorageIssue = null | 'write-failed';

let issue: StorageIssue = null;
const listeners = new Set<(issue: StorageIssue) => void>();
/** A newer or recovered copy chosen at start-up that localStorage could not take */
const boot = new Map<string, string>();
let mirrorTimer: ReturnType<typeof setTimeout> | undefined;
/** The newest text still waiting to be copied to IndexedDB */
let unmirrored: { name: string; value: string } | null = null;

/** Writes the waiting second copy now, e.g. when the tab is about to go away */
export function flushDiaryMirror(): void {
  clearTimeout(mirrorTimer);
  if (!unmirrored) return;
  const { name, value } = unmirrored;
  unmirrored = null;
  void mirrorSnapshotToIndexedDb(value, name);
}

function report(next: StorageIssue) {
  if (next === issue) return;
  issue = next;
  for (const fn of listeners) fn(issue);
}

export function getStorageIssue(): StorageIssue {
  return issue;
}

export function onStorageIssue(fn: (issue: StorageIssue) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function readLocal(name: string): string | null {
  try {
    return window.localStorage.getItem(name);
  } catch {
    return null;
  }
}

function writeLocal(name: string, value: string): boolean {
  try {
    window.localStorage.setItem(name, value);
    return true;
  } catch {
    return false;
  }
}

export const diaryStorage: StateStorage = {
  getItem: (name) => boot.get(name) ?? readLocal(name),
  setItem: (name, value) => {
    const saved = writeLocal(name, value);
    if (saved) boot.delete(name);
    else boot.set(name, value);
    report(saved ? null : 'write-failed');
    // The second copy is written either way, so a failed write still leaves one good copy
    unmirrored = { name, value };
    clearTimeout(mirrorTimer);
    mirrorTimer = setTimeout(flushDiaryMirror, MIRROR_DELAY_MS);
  },
  removeItem: (name) => {
    boot.delete(name);
    try {
      window.localStorage.removeItem(name);
    } catch {
      // nothing to remove
    }
  },
};

/** When the saved diary was last changed, or null if the text is not a saved diary */
export function savedAt(raw: string | null): number | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { state?: { updatedAt?: unknown; foodLogs?: unknown } };
    if (!parsed?.state || !Array.isArray(parsed.state.foodLogs)) return null;
    return typeof parsed.state.updatedAt === 'number' ? parsed.state.updatedAt : 0;
  } catch {
    return null;
  }
}

/**
 * Runs before the app reads its diary. Picks the newer of the two copies, so a wiped or
 * damaged localStorage is refilled from IndexedDB. Returns true when the stored diary
 * changed and has to be read again.
 */
export async function recoverDiary(name = STORAGE_KEY): Promise<boolean> {
  void requestOsPersistentStorage();
  const local = readLocal(name);
  const localAt = savedAt(local);
  const mirror = await readSnapshotFromIndexedDb(name);
  const mirrorAt = savedAt(mirror?.rawJson ?? null);

  if (mirrorAt === null || (localAt !== null && localAt >= mirrorAt)) {
    if (local && localAt !== null) void mirrorSnapshotToIndexedDb(local, name);
    return false;
  }
  // The local copy is missing, unreadable or older. Keep an unreadable one aside rather
  // than overwrite it: it may still be recoverable by hand.
  if (local && localAt === null) writeLocal(`${name}.damaged`, local);
  if (!writeLocal(name, mirror!.rawJson)) {
    boot.set(name, mirror!.rawJson);
    report('write-failed');
  }
  return true;
}

/** Test hook */
export function resetDiaryStorage(): void {
  boot.clear();
  clearTimeout(mirrorTimer);
  unmirrored = null;
  issue = null;
}
