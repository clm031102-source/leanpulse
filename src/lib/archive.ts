import type { HealthDataState } from '@/types/health';
import { addDaysIso, getWeekStartIso, toLocalIsoDate } from '@/lib/date';
import { IDB_STORE, openVaultDb } from '@/lib/durableStorage';
import { canGzip, gunzip, gzip } from '@/lib/gzip';

/**
 * Copies of the records to go back to: one for each day the app was used, and one before
 * anything that replaces the records. They stay on this device, next to the main copy.
 */
export type ArchiveReason = 'daily' | 'import' | 'clear' | 'restore' | 'sync';

export interface ArchiveEntry {
  key: string;
  at: number;
  /** Calendar day the copy was made */
  day: string;
  reason: ArchiveReason;
  records: number;
  /** Newest day with food in it, so a copy can be told apart from the next one */
  lastDay: string | null;
  updatedAt: number;
  bytes: number;
}

type Body = { gz: Uint8Array } | { raw: string };

const INDEX_KEY = 'archive-index';
const bodyKey = (key: string) => `archive:${key}`;

const KEEP_DAYS = 10;
const KEEP_WEEKS = 12;
const KEEP_OTHERS = 6;

const LISTS = [
  'foodLogs', 'weightLogs', 'bodyMeasurements', 'waterLogs', 'exerciseLogs', 'sleepLogs',
  'customFoods', 'fastingSessions',
] as const satisfies readonly (keyof HealthDataState)[];

export function countRecords(state: HealthDataState): number {
  return LISTS.reduce((n, k) => n + (state[k]?.length ?? 0), 0);
}

/** Newest first. Daily copies thin out to one a week, then stop. */
export function pruneArchive(entries: ArchiveEntry[]): ArchiveEntry[] {
  const sorted = [...entries].sort((a, b) => b.at - a.at);
  const daily = sorted.filter((e) => e.reason === 'daily');
  const keep = new Set(daily.slice(0, KEEP_DAYS));
  const weeks = new Set<string>();
  for (const e of daily.slice(KEEP_DAYS)) {
    const week = getWeekStartIso(e.day);
    if (weeks.has(week) || weeks.size >= KEEP_WEEKS) continue;
    weeks.add(week);
    keep.add(e);
  }
  for (const e of sorted.filter((x) => x.reason !== 'daily').slice(0, KEEP_OTHERS)) keep.add(e);
  return sorted.filter((e) => keep.has(e));
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function finished(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function listArchive(): Promise<ArchiveEntry[]> {
  const db = await openVaultDb();
  if (!db) return [];
  try {
    const list = await request(db.transaction(IDB_STORE).objectStore(IDB_STORE).get(INDEX_KEY));
    return Array.isArray(list) ? (list as ArchiveEntry[]) : [];
  } catch {
    return [];
  } finally {
    db.close();
  }
}

/** Keeps a copy. A daily one is skipped when that day has one, or nothing changed since the last. */
export async function keepCopy(state: HealthDataState, reason: ArchiveReason, now = Date.now()): Promise<boolean> {
  if (state.preferences?.showDemoBanner || (state.foodLogs.length === 0 && state.weightLogs.length <= 1)) return false;
  const day = toLocalIsoDate(new Date(now));
  if (reason === 'daily') {
    const dailies = (await listArchive()).filter((e) => e.reason === 'daily');
    if (dailies.some((e) => e.day === day || e.updatedAt === (state.updatedAt ?? 0))) return false;
  }
  const raw = JSON.stringify(state);
  const text = new TextEncoder().encode(raw);
  const body: Body = canGzip() ? { gz: await gzip(text) } : { raw };
  const entry: ArchiveEntry = {
    key: `${day}-${reason}-${now.toString(36)}`,
    at: now,
    day,
    reason,
    records: countRecords(state),
    lastDay: state.foodLogs.reduce<string | null>((d, f) => (!d || f.date > d ? f.date : d), null),
    updatedAt: state.updatedAt ?? 0,
    bytes: 'gz' in body ? body.gz.length : text.length,
  };
  const db = await openVaultDb();
  if (!db) return false;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const done = finished(tx);
    const store = tx.objectStore(IDB_STORE);
    const old = (await request(store.get(INDEX_KEY))) as ArchiveEntry[] | undefined;
    const kept = pruneArchive([entry, ...(Array.isArray(old) ? old : [])]);
    const keys = new Set(kept.map((e) => e.key));
    store.put(body, bodyKey(entry.key));
    for (const e of old ?? []) if (!keys.has(e.key)) store.delete(bodyKey(e.key));
    store.put(kept, INDEX_KEY);
    await done;
    return true;
  } catch {
    return false;
  } finally {
    db.close();
  }
}

export async function readCopy(key: string): Promise<HealthDataState | null> {
  const db = await openVaultDb();
  if (!db) return null;
  try {
    const body = (await request(db.transaction(IDB_STORE).objectStore(IDB_STORE).get(bodyKey(key)))) as Body | undefined;
    if (!body) return null;
    const raw = 'raw' in body ? body.raw : new TextDecoder().decode(await gunzip(body.gz));
    return JSON.parse(raw) as HealthDataState;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

type Row = { id: string; updatedAt?: number };
const ROW_KEYS = [
  ...LISTS, 'mealTemplates', 'habits', 'checkInHistory',
] as const satisfies readonly (keyof HealthDataState)[];

/**
 * Makes `next` stand in for `current` on every synced device. Without this a restore only
 * lasted until the next merge: records added since then flowed back in, records deleted
 * since then were deleted again, and records changed since then changed back.
 */
export function replaceRecords(current: HealthDataState, next: HealthDataState, now = Date.now()): HealthDataState {
  const gone = current.deletedIds ?? {};
  const kept = new Set<string>();
  const lists: Record<string, Row[]> = {};
  for (const key of ROW_KEYS) {
    const latest = new Map(((current[key] ?? []) as Row[]).map((row) => [row.id, row]));
    lists[key] = ((next[key] ?? []) as Row[]).map((row) => {
      kept.add(row.id);
      const other = latest.get(row.id);
      const changed = other !== undefined && other !== row && JSON.stringify(other) !== JSON.stringify(row);
      return row.id in gone || changed ? { ...row, updatedAt: now } : row;
    });
  }
  const deletedIds: Record<string, number> = {};
  for (const [id, at] of Object.entries({ ...next.deletedIds, ...gone })) if (!kept.has(id)) deletedIds[id] = at;
  for (const key of ROW_KEYS) {
    for (const row of (current[key] ?? []) as Row[]) if (!kept.has(row.id)) deletedIds[row.id] = now;
  }
  return { ...next, ...(lists as unknown as Partial<HealthDataState>), deletedIds, updatedAt: now };
}

/** A sync result that drops this much is worth a copy first */
export function losesRecords(before: HealthDataState, after: HealthDataState): boolean {
  const had = countRecords(before);
  return had >= 20 && countRecords(after) < had * 0.8;
}

/** "Yesterday", or the date, for a list of copies */
export function copyDayOffset(entry: ArchiveEntry, todayIso: string): 'today' | 'yesterday' | 'earlier' {
  return entry.day === todayIso ? 'today' : entry.day === addDaysIso(todayIso, -1) ? 'yesterday' : 'earlier';
}
