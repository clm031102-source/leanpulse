import type { HealthDataState } from '@/types/health';
import { createDemoHealthState, createFreshHealthState } from '@/data/demoSeed';
import { toLocalIsoDate } from '@/lib/date';
import { findDamagedField, looksLikeHealthData, sanitizeHealthData } from '@/lib/sanitize';
import { DATA_KEYS, pickData } from '../helpers';
import type { SliceTools, VaultSlice } from '../types';

export function createVaultSlice({ set, get, say, toast }: SliceTools): VaultSlice {
  /** Swapping the whole diary is the one change with no smaller undo, so it gets its own */
  const restore = (previous: HealthDataState) => () =>
    set({ ...previous, selectedDate: toLocalIsoDate(), updatedAt: Date.now(), toast: null });

  return {
    cloudSyncEnabled: false,
    cloudSyncStatus: 'off',
    cloudSyncRev: 0,
    cloudSyncAt: null,
    cloudSyncBy: null,
    cloudSyncError: null,
    cloudSyncTriggerTick: 0,
    cloudSyncApplyingRemote: false,

    loadDemoData: () => {
      const previous = pickData(get());
      const demo = createDemoHealthState(toLocalIsoDate());
      set((s) => ({
        ...demo,
        preferences: { ...demo.preferences, ...s.preferences, showDemoBanner: true },
        selectedDate: toLocalIsoDate(),
        demoNoticeHidden: false,
        toast: toast(say('示范数据来了', 'Sample loaded'), previous.preferences.showDemoBanner ? undefined : restore(previous)),
      }));
    },

    resetToFreshProfile: (overrides) => {
      const previous = pickData(get());
      const fresh = createFreshHealthState(overrides);
      const hadRecords = !previous.preferences.showDemoBanner && previous.foodLogs.length + previous.weightLogs.length > 0;
      set((s) => ({
        ...fresh,
        preferences: { ...fresh.preferences, ...s.preferences, showDemoBanner: false },
        selectedDate: toLocalIsoDate(),
        sheet: null,
        toast: toast(say('好了，从这顿开始记吧', 'All set. Log your next meal'), hadRecords ? restore(previous) : undefined),
      }));
    },

    importJsonBackup: (raw) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return { ok: false, error: say('文件读不出来，可能没下载完整', 'The file could not be read. It may be incomplete') };
      }
      if (!looksLikeHealthData(parsed)) {
        return { ok: false, error: say('这不是轻律的备份文件', 'This is not a LeanPulse backup') };
      }
      const damaged = findDamagedField(parsed);
      if (damaged) {
        return {
          ok: false,
          error: say(`备份里的 ${damaged} 坏了，没有导入`, `The backup's ${damaged} is damaged. Nothing was imported`),
        };
      }
      const previous = pickData(get());
      const file = parsed as Record<string, unknown>;
      const { state, report } = sanitizeHealthData(file, { ...createFreshHealthState(), preferences: previous.preferences });
      // Anything the file does not mention stays as it is on this device
      const kept: Partial<HealthDataState> = {};
      for (const key of DATA_KEYS) {
        if (file[key] === undefined || file[key] === null) Object.assign(kept, { [key]: previous[key] });
      }
      const fixed = report.repaired + report.dropped;
      set({
        ...state,
        ...kept,
        preferences: { ...state.preferences, showDemoBanner: false },
        updatedAt: Date.now(),
        toast: toast(
          fixed > 0
            ? say(`备份恢复好了，其中 ${fixed} 条有问题的记录已修正或略过`, `Backup restored. ${fixed} damaged records were fixed or skipped`)
            : say('备份恢复好了', 'Backup restored'),
          previous.preferences.showDemoBanner ? undefined : restore(previous),
        ),
      });
      return { ok: true };
    },

    getHealthDataSnapshot: () => pickData(get()),

    exportJsonBackup: () => JSON.stringify(pickData(get()), null, 2),

    setCloudSyncMeta: (patch) => set(patch),

    triggerCloudSyncNow: () => set((s) => ({ cloudSyncTriggerTick: s.cloudSyncTriggerTick + 1 })),

    applyCloudSyncedState: (nextState, meta) => {
      set((s) => {
        const { state } = sanitizeHealthData(nextState, pickData(s));
        return {
          ...state,
          // A copy from a device that never had these keeps what is here
          habits: Array.isArray(nextState.habits) ? state.habits : s.habits,
          favoriteFoodIds: Array.isArray(nextState.favoriteFoodIds) ? state.favoriteFoodIds : s.favoriteFoodIds,
          preferences: { ...s.preferences, showDemoBanner: false },
          commandPaletteConfig: state.commandPaletteConfig ?? s.commandPaletteConfig,
          updatedAt: state.updatedAt || Date.now(),
          cloudSyncRev: meta.rev,
          cloudSyncAt: meta.updatedAt,
          cloudSyncBy: meta.updatedBy,
          cloudSyncStatus: 'synced',
          cloudSyncError: null,
          cloudSyncApplyingRemote: true,
          toast: meta.silent || !meta.message ? s.toast : toast(meta.message),
        };
      });
      // Let the next edit count as local again once this one has settled
      queueMicrotask(() => set({ cloudSyncApplyingRemote: false }));
    },
  };
}
