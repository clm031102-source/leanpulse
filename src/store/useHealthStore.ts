import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { HealthDataState } from '@/types/health';
import { createDemoHealthState } from '@/data/demoSeed';
import { diaryStorage, STORAGE_KEY } from '@/lib/persistStorage';
import { sanitizeHealthData } from '@/lib/sanitize';
import { DATA_KEYS, pickData, pruneTombstones, uid } from './helpers';
import { createFastingSlice } from './slices/fasting';
import { createHabitSlice } from './slices/habits';
import { createLogSlice } from './slices/log';
import { createProfileSlice } from './slices/profile';
import { createUiSlice } from './slices/ui';
import { createVaultSlice } from './slices/vault';
import type { HealthStore, SliceTools } from './types';

export type { CloudSyncMetaPatch, HealthStore, LogMode, NewFoodLog, QuickLogBatch, Sheet, ToastNotice } from './types';

/** A first visit opens on a sample diary, clearly marked, so the dial is never empty */
const sample = createDemoHealthState();

export const useHealthStore = create<HealthStore>()(
  persist(
    (rawSet, get) => {
      /**
       * Every change to diary data stamps `updatedAt`, which is how sync tells the newer
       * device from the older one.
       */
      const set: SliceTools['set'] = (partial) =>
        rawSet((s) => {
          const patch = typeof partial === 'function' ? partial(s) : partial;
          if (patch === s || patch.updatedAt !== undefined) return patch;
          const touched = DATA_KEYS.some((k) => k in patch && patch[k] !== s[k]);
          return touched ? { ...patch, updatedAt: Date.now() } : patch;
        });
      const tools: SliceTools = {
        set,
        get,
        say: (zh, en) => (get().preferences.locale === 'en' ? en : zh),
        toast: (message, undo) => ({ id: uid('toast'), message, undo }),
      };

      return {
        ...sample,
        deletedIds: {},
        updatedAt: 0,
        ...createUiSlice(tools),
        ...createLogSlice(tools),
        ...createFastingSlice(tools),
        ...createHabitSlice(tools),
        ...createProfileSlice(tools),
        ...createVaultSlice(tools),
      };
    },
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => diaryStorage),
      partialize: (s): HealthDataState => pickData(s),
      // What was saved is checked before the app relies on it
      merge: (persisted, current) => {
        if (!persisted || typeof persisted !== 'object') return current;
        const saved = persisted as Partial<HealthDataState>;
        const { state } = sanitizeHealthData(saved, pickData(current));
        return {
          ...current,
          ...state,
          // Diaries from before habits and saved meals existed start with the defaults
          habits: Array.isArray(saved.habits) ? state.habits : current.habits,
          mealTemplates: Array.isArray(saved.mealTemplates) ? state.mealTemplates : current.mealTemplates,
          deletedIds: pruneTombstones(state.deletedIds),
        };
      },
    },
  ),
);
