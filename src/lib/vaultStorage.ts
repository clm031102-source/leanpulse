import type { PersistStorage, StorageValue } from 'zustand/middleware';
import type { HealthDataState } from '@/types/health';
import { mergeHealthStates } from '@/lib/cloudSync';
import {
  MAIN_SNAPSHOT_KEY,
  mirrorSnapshotToIndexedDb,
  readSnapshotFromIndexedDb,
  requestOsPersistentStorage,
} from '@/lib/durableStorage';

/**
 * Where the records live on this device.
 *
 * localStorage is the main copy: a write there is finished before the page can close.
 * IndexedDB keeps a second copy and takes over as the main one when localStorage is full.
 *
 * Two windows on the same data used to overwrite each other, and a full disk used to lose
 * records after saying they were saved. So every write first looks for a stamp it does not
 * know (another window saved) and joins the two, and a write that fails moves house.
 */
const STAMP_KEY = 'leanpulse-vault-stamp';
const PLACE_KEY = 'leanpulse-vault-place';
const CHANNEL = 'leanpulse-vault';
const MIRROR_DELAY_MS = 600;
/** Long enough for the stamp of a normal write to arrive after its records */
const OLD_WINDOW_DELAY_MS = 400;

type Saved = StorageValue<HealthDataState>;

export interface VaultHost {
  /** Another window saved. These records already include ours */
  adopt: (state: HealthDataState) => void;
  /** True while the latest records could not be saved anywhere on this device */
  setProblem: (problem: boolean) => void;
}

const windowId = Math.random().toString(36).slice(2, 8);
let writes = 0;
let host: VaultHost | null = null;
let channel: BroadcastChannel | null = null;

/** The records as last read or written here. Unchanged references mean nothing to save. */
let known: HealthDataState | null = null;
let version: number | undefined;
let stamp: string | null = null;
let place: 'local' | 'idb' = 'local';
let bootRaw: string | null = null;

let mirrorTimer: ReturnType<typeof setTimeout> | undefined;
let waiting: { state: HealthDataState; join: boolean } | null = null;
let flushing: Promise<void> | null = null;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** The browser lets no page keep anything. Freeing space does not help with that */
export function storageBlocked(): boolean {
  try {
    return !window.localStorage;
  } catch {
    return true;
  }
}

function parse(raw: string | null | undefined): Saved | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Saved;
    return value?.state && typeof value.state === 'object' ? value : null;
  } catch {
    return null;
  }
}

const pack = (state: HealthDataState) => JSON.stringify({ state, version } satisfies Saved);
const nextStamp = () => `${Date.now().toString(36)}-${windowId}-${++writes}`;

function sameRecords(a: HealthDataState, b: HealthDataState): boolean {
  return (Object.keys(b) as (keyof HealthDataState)[]).every((k) => a[k] === b[k]);
}

/** Ours wins where both changed the same thing. The sample never mixes with real records. */
function join(ours: HealthDataState, theirs: HealthDataState): HealthDataState {
  const oursIsSample = Boolean(ours.preferences?.showDemoBanner);
  const theirsIsSample = Boolean(theirs.preferences?.showDemoBanner);
  if (oursIsSample !== theirsIsSample) return oursIsSample ? theirs : ours;
  if (oursIsSample) return ours;
  return { ...mergeHealthStates(ours, theirs, { preferProfile: 'local' }), preferences: ours.preferences };
}

function mirrorSoon(raw: string): void {
  clearTimeout(mirrorTimer);
  mirrorTimer = setTimeout(() => void mirrorSnapshotToIndexedDb(raw), MIRROR_DELAY_MS);
}

function writeLocal(state: HealthDataState): boolean {
  const raw = pack(state);
  const mark = nextStamp();
  try {
    window.localStorage.setItem(MAIN_SNAPSHOT_KEY, raw);
    window.localStorage.setItem(STAMP_KEY, mark);
  } catch {
    return false;
  }
  known = state;
  stamp = mark;
  mirrorSoon(raw);
  channel?.postMessage(mark);
  host?.setProblem(false);
  return true;
}

/** Saves to IndexedDB one at a time. Only the newest waiting state matters. */
function writeIdb(state: HealthDataState, joinFirst: boolean): void {
  known = state;
  waiting = { state, join: joinFirst || Boolean(waiting?.join) };
  flushing ??= (async () => {
    while (waiting) {
      const job: { state: HealthDataState; join: boolean } = waiting;
      waiting = null;
      let next = job.state;
      if (job.join) {
        const theirs = parse((await readSnapshotFromIndexedDb())?.rawJson);
        if (theirs) next = join(next, theirs.state);
      }
      const ok = await mirrorSnapshotToIndexedDb(pack(next));
      if (ok) {
        const mark = nextStamp();
        try {
          window.localStorage.removeItem(MAIN_SNAPSHOT_KEY);
          window.localStorage.setItem(PLACE_KEY, 'idb');
          window.localStorage.setItem(STAMP_KEY, mark);
        } catch {
          // Not even room for the marks. The copy in IndexedDB is still found on the next start
        }
        stamp = mark;
        channel?.postMessage(mark);
        if (next !== job.state && !waiting) {
          known = next;
          host?.adopt(next);
        }
      }
      host?.setProblem(!ok);
    }
    flushing = null;
  })();
}

export const vaultStorage: PersistStorage<HealthDataState> = {
  getItem: (name) => {
    const value = parse(bootRaw ?? read(name));
    if (!value) return null;
    known = value.state;
    version = value.version;
    stamp = read(STAMP_KEY);
    return value;
  },
  setItem: (_name, value) => {
    version = value.version;
    // Switching pages or showing a message also lands here. Rewriting everything for that
    // cost a fifth of a second per tap after two years of records.
    if (known && sameRecords(known, value.state)) return;
    const theirStamp = read(STAMP_KEY);
    const foreign = theirStamp !== null && theirStamp !== stamp;
    if (place === 'local' && read(PLACE_KEY) !== 'idb') {
      const theirs = foreign ? parse(read(MAIN_SNAPSHOT_KEY)) : null;
      const next = theirs ? join(value.state, theirs.state) : value.state;
      if (writeLocal(next)) {
        if (next !== value.state) queueMicrotask(() => host?.adopt(next));
        return;
      }
    }
    place = 'idb';
    writeIdb(value.state, foreign);
  },
  removeItem: (name) => {
    known = null;
    try {
      window.localStorage.removeItem(name);
    } catch {
      // Restricted storage has nothing to remove
    }
  },
};

/** Take over what another window saved. Safe to call at any time; cheap when nothing changed. */
async function pullLatest(): Promise<void> {
  const mark = read(STAMP_KEY);
  // A save of ours that is still on its way will join theirs by itself
  if (!mark || mark === stamp || flushing) return;
  const before = known;
  const moved = read(PLACE_KEY) === 'idb';
  const value = parse(moved ? (await readSnapshotFromIndexedDb())?.rawJson : read(MAIN_SNAPSHOT_KEY));
  if (!value || known !== before) return;
  place = moved ? 'idb' : 'local';
  stamp = mark;
  known = value.state;
  host?.adopt(value.state);
}

/** A window still running 3.0 writes the records without a stamp, and without ours in them. */
function onOldWindowWrite(raw: string): void {
  setTimeout(() => {
    if (read(STAMP_KEY) !== stamp) {
      void pullLatest();
      return;
    }
    const theirs = parse(raw);
    if (!theirs || !known || place !== 'local' || raw === pack(known)) return;
    const both = join(known, theirs.state);
    if (writeLocal(both)) host?.adopt(both);
  }, OLD_WINDOW_DELAY_MS);
}

/** Listen for other windows. Returns a function that stops listening, and stops the copy still to come. */
export function connectVault(next: VaultHost): () => void {
  host = next;
  const onStorage = (e: StorageEvent) => {
    if (e.key === STAMP_KEY) void pullLatest();
    else if (e.key === MAIN_SNAPSHOT_KEY && e.newValue) onOldWindowWrite(e.newValue);
  };
  // A window the system had frozen misses messages, so look again whenever it comes back
  const onReturn = () => {
    if (document.visibilityState !== 'hidden') void pullLatest();
  };
  if (typeof BroadcastChannel === 'function') {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => void pullLatest();
  }
  window.addEventListener('storage', onStorage);
  window.addEventListener('focus', onReturn);
  window.addEventListener('pageshow', onReturn);
  document.addEventListener('visibilitychange', onReturn);
  return () => {
    host = null;
    clearTimeout(mirrorTimer);
    channel?.close();
    channel = null;
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('focus', onReturn);
    window.removeEventListener('pageshow', onReturn);
    document.removeEventListener('visibilitychange', onReturn);
  };
}

/**
 * Runs before the first paint. Returns true when the records came from IndexedDB, because
 * localStorage was swept by the system, damaged, or too small, and the store must reload.
 */
export async function openVault(): Promise<boolean> {
  void requestOsPersistentStorage();
  const moved = read(PLACE_KEY) === 'idb';
  if (known && !moved) {
    mirrorSoon(read(MAIN_SNAPSHOT_KEY) ?? pack(known));
    return false;
  }
  const raw = (await readSnapshotFromIndexedDb())?.rawJson;
  if (!raw || !parse(raw)) return false;
  bootRaw = raw;
  try {
    // Back to the main place whenever it fits again
    window.localStorage.setItem(MAIN_SNAPSHOT_KEY, raw);
    window.localStorage.removeItem(PLACE_KEY);
    place = 'local';
  } catch {
    place = 'idb';
  }
  return true;
}

/** For tests: wait until everything handed to IndexedDB is written */
export async function vaultSettled(): Promise<void> {
  while (flushing) await flushing;
}
