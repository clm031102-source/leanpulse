import type { HealthDataState } from '@/types/health';
import type { HealthStore, SliceTools } from './types';

/** Everything that belongs to the diary itself, as opposed to what the screen is showing */
export const DATA_KEYS = [
  'profile',
  'favoriteFoodIds',
  'customFoods',
  'mealTemplates',
  'foodLogs',
  'weightLogs',
  'bodyMeasurements',
  'waterLogs',
  'exerciseLogs',
  'sleepLogs',
  'dailySteps',
  'habits',
  'habitCheckIns',
  'streakFreezeDates',
  'fastingSessions',
  'checkInHistory',
  'commandPaletteConfig',
] as const satisfies readonly (keyof HealthDataState)[];

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

type Tombstones = Record<string, number> | undefined;

/** Deleted IDs stay deleted on every device */
export function tombstones(prev: Tombstones, ids: Iterable<string>): Record<string, number> {
  const next = { ...(prev ?? {}) };
  const at = Date.now();
  for (const id of ids) next[id] = at;
  return next;
}

export function withoutTombstone(prev: Tombstones, id: string): Record<string, number> {
  if (!prev || !(id in prev)) return prev ?? {};
  const copy = { ...prev };
  delete copy[id];
  return copy;
}

/** A restored record comes back under a new ID, because its old one is tombstoned elsewhere */
export function revive<T extends { id: string }>(item: T, prefix: string): T {
  return { ...item, id: uid(prefix) };
}

const TOMBSTONE_DAYS = 90;

/** Tombstones only matter until every device has synced past them */
export function pruneTombstones(prev: Tombstones, now = Date.now()): Record<string, number> {
  const all = prev ?? {};
  const cutoff = now - TOMBSTONE_DAYS * 86_400_000;
  const stale = Object.keys(all).filter((id) => all[id] < cutoff);
  if (stale.length === 0) return all;
  const next = { ...all };
  for (const id of stale) delete next[id];
  return next;
}

export function pickData(s: HealthDataState): HealthDataState {
  return {
    version: s.version,
    profile: s.profile,
    preferences: s.preferences,
    favoriteFoodIds: s.favoriteFoodIds,
    customFoods: s.customFoods,
    mealTemplates: s.mealTemplates,
    foodLogs: s.foodLogs,
    weightLogs: s.weightLogs,
    bodyMeasurements: s.bodyMeasurements,
    waterLogs: s.waterLogs,
    exerciseLogs: s.exerciseLogs,
    sleepLogs: s.sleepLogs,
    dailySteps: s.dailySteps,
    habits: s.habits,
    habitCheckIns: s.habitCheckIns,
    streakFreezeDates: s.streakFreezeDates,
    fastingSessions: s.fastingSessions,
    checkInHistory: s.checkInHistory,
    ...(s.commandPaletteConfig ? { commandPaletteConfig: s.commandPaletteConfig } : {}),
    deletedIds: s.deletedIds ?? {},
    updatedAt: s.updatedAt ?? 0,
  };
}

type ListKey = 'weightLogs' | 'exerciseLogs' | 'habits' | 'mealTemplates' | 'fastingSessions';

/**
 * Removes one record from a list and offers a way back. `revivePrefix` gives the restored
 * record a fresh ID; pass null when other records refer to it by ID.
 */
export function removeWithUndo(
  { set, get, toast }: SliceTools,
  key: ListKey,
  id: string,
  revivePrefix: string | null,
  message: string,
): void {
  const list = get()[key] as { id: string }[];
  const at = list.findIndex((x) => x.id === id);
  if (at < 0) return;
  const target = list[at];
  const put = (next: { id: string }[]) => ({ [key]: next }) as unknown as Partial<HealthStore>;
  set((s) => ({
    ...put(list.filter((x) => x.id !== id)),
    deletedIds: tombstones(s.deletedIds, [id]),
    toast: toast(message, () =>
      set((curr) => {
        const now = [...(curr[key] as { id: string }[])];
        now.splice(Math.min(at, now.length), 0, revivePrefix ? revive(target, revivePrefix) : target);
        return {
          ...put(now),
          ...(revivePrefix ? {} : { deletedIds: withoutTombstone(curr.deletedIds, id) }),
          toast: null,
        };
      }),
    ),
  }));
}
