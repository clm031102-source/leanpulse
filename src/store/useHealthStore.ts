import { liftById, liftLabel, liftUnit, setsText } from '@/lib/lifts';
import { planTraining, type LiftedOn, type NewExercise } from '@/lib/workout';
import { exerciseLabel } from '@/lib/labels';
import { create } from 'zustand';
import { foodLabel } from '@/lib/foodNames';
import { persist } from 'zustand/middleware';
import type {
  AppPreferences,
  AppTab,
  BodyMeasurementEntry,
  ExerciseLogEntry,
  FoodItem,
  FoodLogEntry,
  HabitDefinition,
  HealthDataState,
  MealTemplate,
  MealType,
  SleepLogEntry,
  UserProfile,
  WaterLogEntry,
  WeightLogEntry,
} from '@/types/health';
import { createDemoHealthState, createFreshHealthState, sampleForToday } from '@/data/demoSeed';
import {
  EMPTY_COMMAND_PALETTE_CONFIG,
  normalizeCommandPaletteConfig,
  sanitizeCustomCommandDraft,
  type BuiltinCommandOverride,
  type CustomPaletteCommand,
  type CustomPaletteCommandDraft,
} from '@/lib/commandShortcuts';
import { addDaysIso, setClock, toLocalIsoDate } from '@/lib/date';
import { getNow, toHhMm } from '@/lib/clock';
import { defaultEatenAt, normalizeMealTimes } from '@/lib/dayClock';
import { checkFastWindow, closeFastOnMeal, nextFastUpdate, reconcileRemovedMeals } from '@/lib/mealFasting';
import { scaleEntryToGrams } from '@/lib/foodEntry';
import { formatWeight } from '@/lib/units';
import { getProtocolHours } from '@/lib/nutrition';
import type { CloudSyncRuntimeStatus } from '@/lib/cloudSync';
import { keepCopy, losesRecords, replaceRecords } from '@/lib/archive';
import { vaultStorage } from '@/lib/vaultStorage';

export interface ToastNotice {
  id: string;
  message: string;
  undo?: () => void;
  mealReceipt?: boolean;
}

export interface CloudSyncMetaPatch {
  cloudSyncEnabled?: boolean;
  cloudSyncStatus?: CloudSyncRuntimeStatus;
  cloudSyncRev?: number;
  cloudSyncAt?: string | null;
  cloudSyncBy?: string | null;
  cloudSyncError?: string | null;
}

export type NewFoodLog = Omit<FoodLogEntry, 'id' | 'timestamp'>;

export interface QuickLogBatch {
  foods?: NewFoodLog[];
  waterMl?: { date: string; ml: number }[];
  exercises?: NewExercise[];
  /** Sets done on a day; they join that day's strength session */
  lifts?: LiftedOn[];
  weight?: Omit<WeightLogEntry, 'id' | 'createdAt'>[];
  /** One figure a day for these three. "昨天8000步，今天12000步" is two */
  steps?: { date: string; steps: number }[];
  sleep?: Omit<SleepLogEntry, 'id'>[];
  measurement?: Omit<BodyMeasurementEntry, 'id'>[];
}

interface HealthStore extends HealthDataState {
  // Ephemeral UI state (not persisted)
  activeTab: AppTab;
  selectedDate: string;
  toast: ToastNotice | null;
  commandPaletteOpen: boolean;
  quickWeighOpen: boolean;
  /** The entry open in the editor */
  editing: { kind: 'food' | 'exercise'; id: string } | null;
  quickFoodMeal: MealType | null;
  onboardingOpen: boolean;
  iphoneGuideOpen: boolean;
  newsOpen: boolean;
  /** Something the first page is asked to show from elsewhere: the day once more, or the road of their weight */
  cue: 'replay' | 'road' | null;
  /** Universal log sheet; `minutes` pre-fills the time when opened from the dial */
  demoNoticeHidden: boolean;
  quickLog: { open: boolean; mealType?: MealType; minutes?: number; text?: string };
  /** Text handed to the AI tab from elsewhere in the app */
  aiDraft: string | null;
  cloudSyncEnabled: boolean;
  cloudSyncStatus: CloudSyncRuntimeStatus;
  cloudSyncRev: number;
  cloudSyncAt: string | null;
  cloudSyncBy: string | null;
  cloudSyncError: string | null;
  cloudSyncTriggerTick: number;
  cloudSyncApplyingRemote: boolean;
  /** Goes up each time records saved by another window of this app are taken over */
  adoptedTick: number;
  /** The latest records could not be saved on this device */
  storageProblem: boolean;

  // Navigation & UI actions
  setActiveTab: (tab: AppTab) => void;
  setSelectedDate: (dateIso: string) => void;
  shiftSelectedDate: (deltaDays: number) => void;
  setTheme: (theme: AppPreferences['theme']) => void;
  toggleTheme: () => void;
  setLocale: (locale: AppPreferences['locale']) => void;
  setWeightUnit: (weightUnit: AppPreferences['weightUnit']) => void;
  dismissDemoBanner: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setQuickWeighOpen: (open: boolean) => void;
  setEditing: (editing: HealthStore['editing']) => void;
  setQuickFoodMeal: (meal: MealType | null) => void;
  setOnboardingOpen: (open: boolean) => void;
  setIphoneGuideOpen: (open: boolean) => void;
  setNewsOpen: (open: boolean) => void;
  cueHome: (cue: 'replay' | 'road') => void;
  cueTaken: () => void;
  openQuickLog: (preset?: { mealType?: MealType; minutes?: number; text?: string }) => void;
  closeQuickLog: () => void;
  askAi: (text: string) => void;
  setAiDraft: (text: string | null) => void;
  /** Follow midnight: a view left on 'today' moves to the new day */
  rollToToday: (previousToday: string, today: string) => void;
  showToast: (message: string, undo?: () => void) => void;
  clearToast: () => void;

  // Profile & calibration
  updateProfile: (patch: Partial<UserProfile>) => void;
  applyAdaptiveCalibration: (observedTdee: number, previousTarget: number, newTarget: number) => void;
  /** At the goal: eat what the body burns from here on. Null keeps the burn worked out before */
  holdWeight: (observedTdee: number | null) => void;

  // Food & meal templates
  addFoodLog: (entry: NewFoodLog) => void;
  addFoodBatch: (foods: NewFoodLog[]) => string[];
  undoFoodBatch: (ids: string[]) => void;
  /** Save several records from one sentence, with a single undo */
  commitQuickLog: (batch: QuickLogBatch, source?: 'chat') => number;
  setFoodTime: (ids: string[], minutes: number) => void;
  setFoodGrams: (id: string, grams: number) => void;
  updateFoodLog: (id: string, patch: Partial<NewFoodLog>) => void;
  deleteFoodLog: (id: string) => void;
  copyMealFromYesterday: (targetDate: string, mealType: MealType) => number;
  applyMealTemplate: (templateId: string, targetDate: string, mealType?: MealType) => void;
  addMealTemplate: (tpl: Omit<MealTemplate, 'id'>) => void;
  deleteMealTemplate: (id: string) => void;
  toggleFavoriteFood: (foodId: string) => void;
  addCustomFood: (food: Omit<FoodItem, 'id' | 'isCustom'>) => FoodItem;
  updateCustomFood: (id: string, patch: Partial<Omit<FoodItem, 'id' | 'isCustom'>>) => void;
  deleteCustomFood: (id: string) => void;

  // Weight & measurements
  addWeightLog: (entry: Omit<WeightLogEntry, 'id' | 'createdAt'>) => void;
  updateWeightMood: (id: string, mood: NonNullable<WeightLogEntry['mood']>) => void;
  deleteWeightLog: (id: string) => void;
  addBodyMeasurement: (entry: Omit<BodyMeasurementEntry, 'id'>) => void;

  // Water, exercise, steps, sleep
  addWater: (date: string, amountMl: number) => void;
  undoLastWater: (date: string) => void;
  addExerciseLog: (entry: Omit<ExerciseLogEntry, 'id' | 'timestamp'>) => void;
  deleteExerciseLog: (id: string) => void;
  updateExerciseLog: (id: string, patch: Partial<NewExercise>) => void;
  setStepsForDate: (date: string, steps: number) => void;
  upsertSleepLog: (entry: Omit<SleepLogEntry, 'id'>) => void;

  // Habits & shields
  toggleHabitCheckIn: (date: string, habitId: string) => boolean;
  addHabit: (habit: Omit<HabitDefinition, 'id'>) => void;
  deleteHabit: (habitId: string) => void;
  activateStreakFreeze: (date: string) => void;

  // Intermittent fasting
  startFasting: (customHours?: number) => void;
  stopFasting: () => void;
  adjustFastingStart: (hoursAgo: number) => void;
  logCompletedFast: (durationHours: number, targetHours?: number, endAtMs?: number) => void;
  deleteFastingSession: (id: string) => void;

  // Command palette custom shortcuts & overrides
  addCustomCommand: (draft: CustomPaletteCommandDraft) => CustomPaletteCommand;
  updateCustomCommand: (id: string, draft: CustomPaletteCommandDraft) => void;
  deleteCustomCommand: (id: string) => void;
  moveCustomCommand: (id: string, direction: 'up' | 'down') => void;
  updateBuiltinCommand: (
    id: string,
    override: BuiltinCommandOverride,
    defaultLabel?: string,
  ) => void;
  resetBuiltinCommand: (id: string) => void;
  resetAllBuiltinCommands: () => void;

  // Data management & cloud sync
  loadDemoData: () => void;
  resetToFreshProfile: (overrides?: Partial<UserProfile>) => void;
  importJsonBackup: (raw: string) => { ok: boolean; error?: string };
  /** Go back to a kept copy of the records */
  restoreCopy: (copy: HealthDataState, message: string) => void;
  /** Take over records saved by another window */
  adoptLocalState: (state: HealthDataState) => void;
  setStorageProblem: (storageProblem: boolean) => void;
  exportJsonBackup: () => string;
  getHealthDataSnapshot: () => HealthDataState;
  setCloudSyncMeta: (patch: CloudSyncMetaPatch) => void;
  triggerCloudSyncNow: () => void;
  applyCloudSyncedState: (
    nextState: HealthDataState,
    meta: { rev: number; updatedAt: string | null; updatedBy: string | null; silent?: boolean; message?: string },
  ) => void;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function withTombstone(prev: Record<string, number> | undefined, id: string): Record<string, number> {
  return { ...(prev ?? {}), [id]: Date.now() };
}

function withoutTombstone(prev: Record<string, number> | undefined, id: string): Record<string, number> {
  if (!prev || !(id in prev)) return prev ?? {};
  const copy = { ...prev };
  delete copy[id];
  return copy;
}

const DATA_KEYS = [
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

/** Deleted IDs stay deleted on every device, so a restored record comes back under a new ID. */
function revive<T extends { id: string }>(item: T, prefix: string): T {
  return { ...item, id: uid(prefix) };
}

function tombstones(prev: Record<string, number> | undefined, ids: Iterable<string>): Record<string, number> {
  const next = { ...(prev ?? {}) };
  const at = Date.now();
  for (const id of ids) next[id] = at;
  return next;
}

function withoutFoods(state: HealthDataState, ids: Set<string>) {
  const foodLogs = state.foodLogs.filter((f) => !ids.has(f.id));
  return {
    foodLogs,
    fastingSessions: reconcileRemovedMeals(state.fastingSessions, foodLogs, ids),
    deletedIds: tombstones(state.deletedIds, ids),
  };
}

/** Records in the shape the app expects, whatever version wrote them */
function readRecords(state: HealthDataState): Partial<HealthDataState> {
  const out: Partial<HealthDataState> = { version: state.version, preferences: state.preferences };
  for (const key of DATA_KEYS) if (state[key] !== undefined) (out as Record<string, unknown>)[key] = state[key];
  return {
    ...out,
    foodLogs: normalizeMealTimes(state.foodLogs ?? []),
    deletedIds: state.deletedIds ?? {},
    updatedAt: state.updatedAt ?? 0,
  };
}

const initialSeed = createDemoHealthState();

export const useHealthStore = create<HealthStore>()(
  persist(
    (rawSet, get) => {
      /**
       * Every change to health data stamps `updatedAt`. Sync uses it to decide which
       * device is newer; most actions used to forget it, so a fresh check-in could lose
       * to an older copy.
       */
      const set = (partial: Partial<HealthStore> | ((s: HealthStore) => Partial<HealthStore>)) =>
        rawSet((s) => {
          const patch = typeof partial === 'function' ? partial(s) : partial;
          if (patch === s || patch.updatedAt !== undefined) return patch;
          const touched = DATA_KEYS.some((k) => k in patch && patch[k] !== s[k]);
          return touched ? { ...patch, updatedAt: Date.now() } : patch;
        });

      const say = (zh: string, en: string) => (get().preferences.locale === 'en' ? en : zh);

      type ListKey = 'weightLogs' | 'exerciseLogs' | 'habits' | 'mealTemplates' | 'fastingSessions';
      /** Remove one record from a list, with a way back */
      const removeFrom = (key: ListKey, id: string, prefix: string, message: string) => {
        const list = get()[key] as { id: string }[];
        const at = list.findIndex((x) => x.id === id);
        if (at < 0) return;
        const target = list[at];
        const put = (next: { id: string }[]) => ({ [key]: next }) as unknown as Partial<HealthStore>;
        set((s) => ({
          ...put(list.filter((x) => x.id !== id)),
          deletedIds: withTombstone(s.deletedIds, id),
          updatedAt: Date.now(),
          toast: {
            id: uid('toast'),
            message,
            undo: () =>
              set((curr) => {
                const now = [...(curr[key] as { id: string }[])];
                // Habits are referenced by id from check-ins, so they come back as themselves.
                // The new edit time outlives the deletion on devices that already heard of it.
                const back = key === 'habits' ? { ...target, updatedAt: Date.now() } : revive(target, prefix);
                now.splice(Math.min(at, now.length), 0, back);
                return {
                  ...put(now),
                  ...(key === 'habits' ? { deletedIds: withoutTombstone(curr.deletedIds, id) } : {}),
                  updatedAt: Date.now(),
                  toast: null,
                };
              }),
          },
        }));
      };

      return {
      ...initialSeed,
      activeTab: 'dashboard',
      selectedDate: toLocalIsoDate(),
      toast: null,
      commandPaletteOpen: false,
      quickWeighOpen: false,
      editing: null,
      quickFoodMeal: null,
      onboardingOpen: false,
      iphoneGuideOpen: false,
      newsOpen: false,
      cue: null,
      demoNoticeHidden: false,
      quickLog: { open: false },
      aiDraft: null,
      cloudSyncEnabled: false,
      cloudSyncStatus: 'off',
      cloudSyncRev: 0,
      cloudSyncAt: null,
      cloudSyncBy: null,
      cloudSyncError: null,
      cloudSyncTriggerTick: 0,
      cloudSyncApplyingRemote: false,
      adoptedTick: 0,
      storageProblem: false,
      deletedIds: {},
      updatedAt: 0,

      // What was being written on one page does not follow to the next
      setActiveTab: (activeTab) => set((s) => (s.activeTab === activeTab ? {} : { activeTab, quickLog: { open: false }, quickWeighOpen: false })),
      setSelectedDate: (selectedDate) => set({ selectedDate }),
      shiftSelectedDate: (deltaDays) =>
        set((s) => ({ selectedDate: addDaysIso(s.selectedDate, deltaDays) })),

      setTheme: (theme) =>
        set((s) => ({ preferences: { ...s.preferences, theme } })),
      toggleTheme: () =>
        set((s) => ({
          preferences: {
            ...s.preferences,
            theme: s.preferences.theme === 'dark' ? 'light' : 'dark',
          },
        })),
      setLocale: (locale) =>
        set((s) => ({ preferences: { ...s.preferences, locale } })),
      setWeightUnit: (weightUnit) =>
        set((s) => ({
          preferences: { ...s.preferences, weightUnit },
          toast: {
            id: uid('toast'),
            message: say(
              `体重改用${weightUnit === 'jin' ? '斤' : weightUnit === 'lbs' ? '磅' : '公斤'}显示`,
              `Weights now in ${weightUnit}`,
            ),
          },
        })),
      // Hides the notice only. The data stays marked as a sample, so it can never sync over real records
      dismissDemoBanner: () => set({ demoNoticeHidden: true }),

      setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
      setQuickWeighOpen: (quickWeighOpen) => set({ quickWeighOpen }),
      setEditing: (editing) => set({ editing }),
      setQuickFoodMeal: (quickFoodMeal) => set({ quickFoodMeal }),
      // It happens on the first page, on the egg itself
      setOnboardingOpen: (onboardingOpen) =>
        set(onboardingOpen ? { onboardingOpen, activeTab: 'dashboard', selectedDate: toLocalIsoDate(), quickLog: { open: false }, quickWeighOpen: false } : { onboardingOpen }),
      setIphoneGuideOpen: (iphoneGuideOpen) => set({ iphoneGuideOpen }),
      setNewsOpen: (newsOpen) => set({ newsOpen }),
      cueHome: (cue) =>
        set({ cue, activeTab: 'dashboard', newsOpen: false, quickLog: { open: false }, quickWeighOpen: false, ...(cue === 'road' ? { selectedDate: toLocalIsoDate() } : {}) }),
      cueTaken: () => set({ cue: null }),
      openQuickLog: (preset) => set({ quickLog: { open: true, ...preset } }),
      closeQuickLog: () => set({ quickLog: { open: false } }),
      askAi: (text) => set({ aiDraft: text, activeTab: 'ai', quickLog: { open: false } }),
      setAiDraft: (aiDraft) => set({ aiDraft }),
      rollToToday: (previousToday, today) =>
        set((s) => ({
          ...sampleForToday(s, today),
          ...(s.selectedDate === previousToday ? { selectedDate: today } : {}),
        })),

      showToast: (message, undo) =>
        set({ toast: { id: uid('toast'), message, undo } }),
      clearToast: () => set({ toast: null }),

      updateProfile: (patch) =>
        set((s) => ({
          profile: { ...s.profile, ...patch },
          updatedAt: Date.now(),
        })),

      applyAdaptiveCalibration: (calibratedTdee, previousTarget, newTarget) =>
        set((s) => ({
          profile: { ...s.profile, calibratedTdee: Math.round(calibratedTdee) },
          checkInHistory: [
            {
              id: uid('chk'),
              date: toLocalIsoDate(),
              observedTdee: Math.round(calibratedTdee),
              previousTarget,
              newTarget,
              accepted: true,
            },
            ...s.checkInHistory,
          ],
          toast: {
            id: uid('toast'),
            message: say(`每天的目标改成 ${newTarget} 千卡了`, `Daily target is now ${newTarget} kcal`),
          },
        })),

      holdWeight: (observedTdee) => {
        const { weeklyRateKg, goalMode, calibratedTdee } = get().profile;
        set((s) => ({
          profile: { ...s.profile, weeklyRateKg: 0, goalMode: 'maintain', calibratedTdee: observedTdee === null ? s.profile.calibratedTdee : Math.round(observedTdee) },
          toast: {
            id: uid('toast'),
            message: say('改成保持体重了', 'Switched to holding your weight'),
            undo: () => set((s) => ({ profile: { ...s.profile, weeklyRateKg, goalMode, calibratedTdee }, toast: null })),
          },
        }));
      },

      addFoodLog: (entry) => {
        get().commitQuickLog({ foods: [entry] });
      },

      addFoodBatch: (foods) => {
        const count = get().commitQuickLog({ foods }, 'chat');
        return get().foodLogs.slice(0, count).map((food) => food.id);
      },

      undoFoodBatch: (ids) => set((s) => {
        const wanted = new Set(ids);
        const existing = new Set(s.foodLogs.filter((food) => wanted.has(food.id)).map((food) => food.id));
        if (existing.size === 0) return s;
        return { ...withoutFoods(s, existing), toast: null };
      }),

      commitQuickLog: (batch, source) => {
        const before = get();
        const isEn = before.preferences.locale === 'en';
        const now = getNow(before.preferences.showDemoBanner);
        const stamp = Date.now();

        const foods: FoodLogEntry[] = (batch.foods ?? []).map((entry) => {
          const guess = entry.eatenAt ? null : defaultEatenAt(entry.mealType, entry.date, now);
          return {
            ...entry,
            ...(guess !== null ? { eatenAt: toHhMm(guess) } : {}),
            id: uid('fl'),
            timestamp: stamp,
          };
        });
        const waters: WaterLogEntry[] = (batch.waterMl ?? []).map((w) => ({
          id: uid('wtr'),
          date: w.date,
          amountMl: w.ml,
          timestamp: now.getTime(),
        }));
        const lifted = batch.lifts ?? [];
        const training = planTraining(before, batch.exercises ?? [], lifted);
        const exercises: ExerciseLogEntry[] = [
          ...training.plain,
          ...training.sessions.filter((x) => !x.prev).map((x) => x.next),
        ].map((e) => ({ ...e, id: uid('ex'), timestamp: now.getTime() }));
        const resumed = training.sessions.flatMap(({ prev, next }) => (prev ? [{ prev, next: { ...prev, ...next, updatedAt: stamp } }] : []));
        const lifts = lifted.flatMap((l) => l.lifts);
        const weights: WeightLogEntry[] = (batch.weight ?? []).map((w, i) => ({ ...w, id: uid('wt'), createdAt: now.getTime() + i }));
        const byDay = <T extends { date: string }>(list: T[] = []) =>
          [...list.reduce((days, x) => days.set(x.date, { ...days.get(x.date), ...x }), new Map<string, T>()).values()];
        const sleeps: SleepLogEntry[] = byDay(batch.sleep).map((x) => ({ ...x, id: uid('slp'), updatedAt: stamp }));
        const steps = byDay(batch.steps);
        const measurements: BodyMeasurementEntry[] = byDay(batch.measurement).map((m) => ({
          ...before.bodyMeasurements.find((x) => x.date === m.date), ...m, id: uid('bm'), updatedAt: stamp,
        }));
        const count =
          foods.length + waters.length + (batch.exercises?.length ?? 0) + lifts.length + weights.length +
          (batch.sleep?.length ?? 0) + (batch.steps?.length ?? 0) + (batch.measurement?.length ?? 0);
        if (count === 0) return 0;

        const fast = closeFastOnMeal(before.fastingSessions, foods);
        const kcal = foods.reduce((sum, f) => sum + f.calories, 0);

        let message: string;
        if (count === 1 && foods.length === 1) {
          message = isEn ? `Logged ${foodLabel(foods[0], 'en')}, ${kcal} kcal` : `记下了：${foodLabel(foods[0], 'zh', true)}，${kcal} 千卡`;
        } else if (count === 1 && waters.length === 1) {
          message = isEn ? `Water +${waters[0].amountMl} ml` : `喝水 +${waters[0].amountMl} 毫升`;
        } else if (count === 1 && weights.length === 1) {
          const shown = formatWeight(weights[0].weightKg, before.preferences.weightUnit ?? 'kg', 1);
          message = isEn ? `Weight logged: ${shown}` : `体重记下了：${shown}`;
        } else if (count === 1 && lifts.length === 1) {
          const { locale, weightUnit } = before.preferences;
          const said = `${liftLabel(lifts[0], locale ?? 'zh')} ${setsText(lifts[0].sets, liftUnit(weightUnit ?? 'kg'), locale ?? 'zh', liftById(lifts[0].id)?.timed)}`;
          message = isEn ? `Logged ${said}` : `记下了：${said}`;
        } else if (count === 1 && resumed.length === 1) {
          message = isEn ? `Session set to ${resumed[0].next.durationMin} min` : `这次训练记成 ${resumed[0].next.durationMin} 分钟`;
        } else if (count === 1 && exercises.length === 1) {
          message = isEn
            ? `Logged ${exerciseLabel(exercises[0].name, 'en')}, ${exercises[0].caloriesBurned} kcal burned`
            : `记下了：${exerciseLabel(exercises[0].name, 'zh')}，消耗约 ${exercises[0].caloriesBurned} 千卡`;
        } else if (count === 1 && sleeps.length === 1) {
          message = isEn ? `Sleep logged: ${sleeps[0].hours} h` : `睡眠记下了：${sleeps[0].hours} 小时`;
        } else {
          message = isEn
            ? `Logged ${count} records${kcal > 0 ? `, ${kcal} kcal eaten` : ''}`
            : `一次记下 ${count} 条${kcal > 0 ? `，共 ${kcal} 千卡` : ''}`;
        }
        if (fast.closedHours !== null) {
          message += isEn
            ? `. Fast ended at ${fast.closedHours.toFixed(1)} h`
            : `。断食到此结束，共 ${fast.closedHours.toFixed(1)} 小时`;
        }

        const slept = new Set(sleeps.map((x) => x.date));
        const measuredOn = new Set(measurements.map((x) => x.date));
        const prevSleep = before.sleepLogs.filter((x) => slept.has(x.date));
        const prevMeasure = before.bodyMeasurements.filter((x) => measuredOn.has(x.date));
        const inOrder = (a: { date: string }, b: { date: string }) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
        const bodyFat = [...weights].sort(inOrder).filter((w) => w.bodyFatPct && w.bodyFatPct > 3).at(-1)?.bodyFatPct;
        const prevBodyFat = before.profile.bodyFatPct;

        const undo = () =>
          set((curr) => {
            const ids = new Set([
              ...foods.map((f) => f.id),
              ...waters.map((w) => w.id),
              ...exercises.map((e) => e.id),
              ...[...weights, ...sleeps, ...measurements].map((x) => x.id),
            ]);
            const dailySteps = { ...curr.dailySteps };
            for (const { date } of steps) {
              if (before.dailySteps[date] === undefined) delete dailySteps[date];
              else dailySteps[date] = before.dailySteps[date];
            }
            return {
              ...withoutFoods(curr, ids),
              waterLogs: curr.waterLogs.filter((w) => !ids.has(w.id)),
              exerciseLogs: curr.exerciseLogs
                .filter((e) => !ids.has(e.id))
                .map((e) => {
                  const was = resumed.find((r) => r.prev.id === e.id)?.prev;
                  return was ? { ...was, updatedAt: Date.now() } : e;
                }),
              weightLogs: curr.weightLogs.filter((w) => !ids.has(w.id)),
              ...(bodyFat !== undefined ? { profile: { ...curr.profile, bodyFatPct: prevBodyFat } } : {}),
              ...(sleeps.length
                ? { sleepLogs: [...curr.sleepLogs.filter((x) => !ids.has(x.id)), ...prevSleep.map((x) => revive(x, 'slp'))] }
                : {}),
              ...(measurements.length
                ? {
                    bodyMeasurements: [
                      ...curr.bodyMeasurements.filter((x) => !ids.has(x.id)),
                      ...prevMeasure.map((x) => revive(x, 'bm')),
                    ].sort(inOrder),
                  }
                : {}),
              ...(steps.length ? { dailySteps } : {}),
              toast: null,
            };
          });

        set((s) => ({
          ...(foods.length ? { foodLogs: [...foods, ...s.foodLogs] } : {}),
          ...(waters.length ? { waterLogs: [...s.waterLogs, ...waters] } : {}),
          ...(exercises.length || resumed.length
            ? { exerciseLogs: [...exercises, ...s.exerciseLogs.map((e) => resumed.find((r) => r.prev.id === e.id)?.next ?? e)] }
            : {}),
          ...(weights.length ? { weightLogs: [...s.weightLogs, ...weights] } : {}),
          ...(bodyFat !== undefined ? { profile: { ...s.profile, bodyFatPct: bodyFat } } : {}),
          ...(sleeps.length ? { sleepLogs: [...s.sleepLogs.filter((x) => !slept.has(x.date)), ...sleeps] } : {}),
          ...(measurements.length
            ? { bodyMeasurements: [...s.bodyMeasurements.filter((x) => !measuredOn.has(x.date)), ...measurements].sort(inOrder) }
            : {}),
          ...(steps.length
            ? { dailySteps: { ...s.dailySteps, ...Object.fromEntries(steps.map((x) => [x.date, Math.max(0, Math.round(x.steps))])) } }
            : {}),
          ...(fast.closedHours !== null ? { fastingSessions: fast.sessions } : {}),
          toast: { id: uid('toast'), message, undo, mealReceipt: source === 'chat' },
        }));
        return count;
      },

      setFoodTime: (ids, minutes) =>
        set((s) => {
          const wanted = new Set(ids);
          return {
            foodLogs: s.foodLogs.map((f) => (wanted.has(f.id) ? { ...f, eatenAt: toHhMm(minutes), updatedAt: Date.now() } : f)),
          };
        }),

      setFoodGrams: (id, grams) =>
        set((s) => ({
          foodLogs: s.foodLogs.map((f) => (f.id === id ? { ...scaleEntryToGrams(f, grams), updatedAt: Date.now() } : f)),
        })),

      updateFoodLog: (id, patch) => {
        const prev = get().foodLogs.find((f) => f.id === id);
        if (!prev) return;
        const put = (s: HealthStore, entry: FoodLogEntry) => ({
          foodLogs: s.foodLogs.map((f) => (f.id === id ? { ...entry, updatedAt: Date.now() } : f)),
        });
        set((s) => ({
          ...put(s, { ...prev, ...patch }),
          toast: { id: uid('toast'), message: say('改好了', 'Changed'), undo: () => set((c) => ({ ...put(c, prev), toast: null })) },
        }));
      },

      deleteFoodLog: (id) => {
        const before = get();
        const target = before.foodLogs.find((f) => f.id === id);
        if (!target) return;
        const removed = withoutFoods(before, new Set([id]));
        const affected = before.fastingSessions.find((s) => s.endedByFoodId === id);
        const after = removed.fastingSessions.find((s) => s.id === affected?.id);
        set({
          ...removed,
          updatedAt: Date.now(),
          toast: {
            id: uid('toast'),
            message: say(`删掉了${foodLabel(target, 'zh', true)}`, `Removed ${foodLabel(target, 'en')}`),
            undo: () =>
              set((curr) => {
                const restored = revive(target, 'fl');
                return {
                  foodLogs: [restored, ...curr.foodLogs],
                  fastingSessions: curr.fastingSessions.map((s) =>
                    affected && s.id === affected.id && s.updatedAt === after?.updatedAt && s.endAt === after?.endAt
                      ? { ...affected, endedByFoodId: restored.id, updatedAt: nextFastUpdate(s, Date.now()) }
                      : s),
                  toast: null,
                };
              }),
          },
        });
      },

      copyMealFromYesterday: (targetDate, mealType) => {
        const yesterday = addDaysIso(targetDate, -1);
        const sourceItems = get().foodLogs.filter(
          (f) => f.date === yesterday && f.mealType === mealType,
        );
        if (sourceItems.length === 0) {
          get().showToast(say('昨天这一餐没记', 'Nothing logged for this meal yesterday'));
          return 0;
        }
        // No eatenAt: the new meal gets a time of its own
        return get().commitQuickLog({
          foods: sourceItems.map((f) => ({
            date: targetDate, mealType: f.mealType, foodId: f.foodId, name: f.name, grams: f.grams, servingLabel: f.servingLabel,
            calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat, fiber: f.fiber,
          })),
        });
      },

      applyMealTemplate: (templateId, targetDate, mealTypeOverride) => {
        const tpl = get().mealTemplates.find((t) => t.id === templateId);
        if (!tpl) return;
        const mealType = mealTypeOverride ?? tpl.mealType;
        get().commitQuickLog({ foods: tpl.items.map((item) => ({ ...item, date: targetDate, mealType })) });
      },

      addMealTemplate: (tpl) =>
        set((s) => ({
          mealTemplates: [{ ...tpl, id: uid('tpl') }, ...s.mealTemplates],
          toast: { id: uid('toast'), message: say('存成套餐了，在“我的食物”里', 'Saved under My foods') },
        })),

      deleteMealTemplate: (id) => removeFrom('mealTemplates', id, 'tpl', say('套餐删掉了', 'Saved meal removed')),

      toggleFavoriteFood: (foodId) =>
        set((s) => ({
          favoriteFoodIds: s.favoriteFoodIds.includes(foodId)
            ? s.favoriteFoodIds.filter((id) => id !== foodId)
            : [foodId, ...s.favoriteFoodIds],
        })),

      addCustomFood: (food) => {
        const created: FoodItem = { ...food, id: uid('food'), isCustom: true };
        set((s) => ({
          customFoods: [created, ...s.customFoods],
          favoriteFoodIds: [created.id, ...s.favoriteFoodIds],
          toast: { id: uid('toast'), message: say(`存下了${created.name}`, `Saved ${created.name}`) },
        }));
        return created;
      },

      updateCustomFood: (id, patch) =>
        set((s) => ({
          customFoods: s.customFoods.map((f) =>
            f.id === id ? { ...f, ...patch, id: f.id, isCustom: true, updatedAt: Date.now() } : f,
          ),
        })),

      deleteCustomFood: (id) => {
        const target = get().customFoods.find((f) => f.id === id);
        if (!target) return;
        set((s) => ({
          customFoods: s.customFoods.filter((f) => f.id !== id),
          favoriteFoodIds: s.favoriteFoodIds.filter((fid) => fid !== id),
          deletedIds: withTombstone(s.deletedIds, id),
          updatedAt: Date.now(),
          toast: {
            id: uid('toast'),
            message: say(`删掉了${target.name}`, `Removed ${target.name}`),
            undo: () =>
              set((curr) => ({
                customFoods: [{ ...target, updatedAt: Date.now() }, ...curr.customFoods],
                deletedIds: withoutTombstone(curr.deletedIds, id),
                updatedAt: Date.now(),
                toast: null,
              })),
          },
        }));
      },

      addWeightLog: (entry) => {
        get().commitQuickLog({ weight: [entry] });
      },

      updateWeightMood: (id, mood) =>
        set((s) => ({
          weightLogs: s.weightLogs.map((w) => (w.id === id ? { ...w, mood, updatedAt: Date.now() } : w)),
        })),

      deleteWeightLog: (id) => removeFrom('weightLogs', id, 'wt', say('这次称重删掉了', 'Weigh-in removed')),

      addBodyMeasurement: (entry) =>
        set((s) => ({
          bodyMeasurements: [
            ...s.bodyMeasurements.filter((b) => b.date !== entry.date),
            { ...entry, id: uid('bm'), updatedAt: Date.now() },
          ].sort((a, b) => (a.date < b.date ? -1 : 1)),
          toast: { id: uid('toast'), message: say('围度记下了', 'Measurements saved') },
        })),

      addWater: (date, amountMl) => {
        get().commitQuickLog({ waterMl: [{ date, ml: amountMl }] });
      },

      undoLastWater: (date) =>
        set((s) => {
          const dayItems = s.waterLogs.filter((w) => w.date === date);
          if (dayItems.length === 0) return s;
          const last = dayItems[dayItems.length - 1];
          return {
            waterLogs: s.waterLogs.filter((w) => w.id !== last.id),
            deletedIds: withTombstone(s.deletedIds, last.id),
            updatedAt: Date.now(),
          };
        }),

      addExerciseLog: (entry) => {
        get().commitQuickLog({ exercises: [entry] });
      },

      updateExerciseLog: (id, patch) => {
        const prev = get().exerciseLogs.find((e) => e.id === id);
        if (!prev) return;
        const put = (entry: ExerciseLogEntry) => (s: HealthStore) => ({
          exerciseLogs: s.exerciseLogs.map((e) => (e.id === id ? { ...entry, updatedAt: Date.now() } : e)),
        });
        set((s) => ({
          ...put({ ...prev, ...patch })(s),
          toast: { id: uid('toast'), message: say('训练改好了', 'Workout updated'), undo: () => set((c) => ({ ...put(prev)(c), toast: null })) },
        }));
      },

      deleteExerciseLog: (id) => removeFrom('exerciseLogs', id, 'ex', say('这次运动删掉了', 'Workout removed')),

      setStepsForDate: (date, steps) =>
        set((s) => ({
          dailySteps: { ...s.dailySteps, [date]: Math.max(0, Math.round(steps)) },
        })),

      upsertSleepLog: (entry) =>
        set((s) => ({
          sleepLogs: [
            ...s.sleepLogs.filter((x) => x.date !== entry.date),
            { ...entry, id: uid('slp'), updatedAt: Date.now() },
          ],
          toast: { id: uid('toast'), message: say(`睡眠记下了：${entry.hours} 小时`, `Sleep logged: ${entry.hours} h`) },
        })),

      toggleHabitCheckIn: (date, habitId) => {
        const existing = get().habitCheckIns[date] ?? [];
        const willCheck = !existing.includes(habitId);
        const next = willCheck
          ? [...existing, habitId]
          : existing.filter((id) => id !== habitId);
        set((s) => ({
          habitCheckIns: { ...s.habitCheckIns, [date]: next },
        }));
        return willCheck;
      },

      addHabit: (habit) =>
        set((s) => ({
          habits: [...s.habits, { ...habit, id: uid('hab') }],
          toast: { id: uid('toast'), message: say(`加上了“${habit.name}”`, `Added “${habit.name}”`) },
        })),

      deleteHabit: (habitId) => removeFrom('habits', habitId, 'hab', say('习惯删掉了，打过的卡还在', 'Habit removed. Past check-ins are kept')),

      activateStreakFreeze: (date) =>
        set((s) => {
          if (s.streakFreezeDates.includes(date)) return s;
          return {
            streakFreezeDates: [...s.streakFreezeDates, date],
            toast: { id: uid('toast'), message: say('用了一张休息券，连续天数没断', 'Rest pass used. Your streak holds') },
          };
        }),

      startFasting: (customHours) =>
        set((s) => {
          const targetHours =
            customHours ?? getProtocolHours(s.profile.fastingProtocol, s.profile.customFastingHours);
          const closed = s.fastingSessions.map((fs) =>
            fs.endAt === null ? { ...fs, endAt: Date.now(), updatedAt: nextFastUpdate(fs, Date.now()) } : fs,
          );
          return {
            fastingSessions: [
              ...closed,
              { id: uid('fast'), startAt: Date.now(), targetHours, endAt: null },
            ],
            toast: { id: uid('toast'), message: say(`开始计时，目标 ${targetHours} 小时`, `Fast started, ${targetHours} h goal`) },
          };
        }),

      stopFasting: () =>
        set((s) => ({
          fastingSessions: s.fastingSessions.map((fs) =>
            fs.endAt === null ? { ...fs, endAt: Date.now(), updatedAt: nextFastUpdate(fs, Date.now()) } : fs,
          ),
          toast: { id: uid('toast'), message: say('断食结束了', 'Fast ended') },
        })),

      adjustFastingStart: (hoursAgo) =>
        set((s) => ({
          fastingSessions: s.fastingSessions.map((fs) =>
            fs.endAt === null ? { ...fs, startAt: Date.now() - hoursAgo * 3_600_000, updatedAt: nextFastUpdate(fs, Date.now()) } : fs,
          ),
        })),

      logCompletedFast: (durationHours, targetHours, endAtMs) => {
        const endAt = endAtMs ?? Date.now();
        const s = get();
        const error = checkFastWindow(s.fastingSessions, durationHours, endAt, Date.now());
        if (error) {
          const message = {
            duration: say('请输入 4 至 48 小时', 'Enter 4 to 48 hours'),
            time: say('请选择已过去的结束时间', 'Use a past end time'),
            overlap: say('与已有断食计时重叠', 'Overlaps another fast'),
          };
          s.showToast(message[error]);
          return;
        }
        const startAt = Math.round(endAt - durationHours * 3_600_000);
        const resolvedTarget =
          targetHours ?? getProtocolHours(s.profile.fastingProtocol, s.profile.customFastingHours);
        const created = {
          id: uid('fast'),
          startAt,
          endAt,
          targetHours: resolvedTarget,
        };
        set((curr) => ({
          fastingSessions: [...curr.fastingSessions, created],
          toast: {
            id: uid('toast'),
            message: say(`补上了 ${durationHours.toFixed(1)} 小时`, `Added ${durationHours.toFixed(1)} h`),
            undo: () =>
              set((prev) => ({
                fastingSessions: prev.fastingSessions.filter((f) => f.id !== created.id),
                deletedIds: tombstones(prev.deletedIds, [created.id]),
                toast: null,
              })),
          },
        }));
      },

      deleteFastingSession: (id) => removeFrom('fastingSessions', id, 'fast', say('这次断食删掉了', 'Fast removed')),

      addCustomCommand: (draft) => {
        const isEn = get().preferences.locale === 'en';
        const clean = sanitizeCustomCommandDraft(draft, isEn);
        const created: CustomPaletteCommand = {
          ...clean,
          id: uid('cmd'),
          createdAt: Date.now(),
        };
        set((s) => {
          const prevCfg = normalizeCommandPaletteConfig(s.commandPaletteConfig);
          return {
            commandPaletteConfig: {
              ...prevCfg,
              customCommands: [created, ...prevCfg.customCommands],
            },
            toast: {
              id: uid('toast'),
              message: isEn
                ? `Added quick command "${created.label}"`
                : `加上了“${created.label}”`,
            },
          };
        });
        return created;
      },

      updateCustomCommand: (id, draft) => {
        const isEn = get().preferences.locale === 'en';
        const clean = sanitizeCustomCommandDraft(draft, isEn);
        set((s) => {
          const prevCfg = normalizeCommandPaletteConfig(s.commandPaletteConfig);
          return {
            commandPaletteConfig: {
              ...prevCfg,
              customCommands: prevCfg.customCommands.map((cmd) =>
                cmd.id === id ? { ...cmd, ...clean } : cmd,
              ),
            },
            toast: {
              id: uid('toast'),
              message: isEn
                ? `Updated quick command "${clean.label}"`
                : `改好了`,
            },
          };
        });
      },

      deleteCustomCommand: (id) => {
        const isEn = get().preferences.locale === 'en';
        const prevCfg = normalizeCommandPaletteConfig(get().commandPaletteConfig);
        const idx = prevCfg.customCommands.findIndex((cmd) => cmd.id === id);
        if (idx < 0) return;
        const removed = prevCfg.customCommands[idx];
        set((s) => {
          const currCfg = normalizeCommandPaletteConfig(s.commandPaletteConfig);
          return {
            commandPaletteConfig: {
              ...currCfg,
              customCommands: currCfg.customCommands.filter((cmd) => cmd.id !== id),
            },
            toast: {
              id: uid('toast'),
              message: isEn
                ? `Deleted command "${removed.label}"`
                : `删掉了“${removed.label}”`,
              undo: () =>
                set((curr) => {
                  const cfg = normalizeCommandPaletteConfig(curr.commandPaletteConfig);
                  if (cfg.customCommands.some((c) => c.id === removed.id)) {
                    return { toast: null };
                  }
                  const restored = [...cfg.customCommands];
                  restored.splice(Math.min(idx, restored.length), 0, removed);
                  return {
                    commandPaletteConfig: { ...cfg, customCommands: restored },
                    toast: null,
                  };
                }),
            },
          };
        });
      },

      moveCustomCommand: (id, direction) =>
        set((s) => {
          const cfg = normalizeCommandPaletteConfig(s.commandPaletteConfig);
          const list = [...cfg.customCommands];
          const idx = list.findIndex((c) => c.id === id);
          if (idx < 0) return s;
          const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (targetIdx < 0 || targetIdx >= list.length) return s;
          const [item] = list.splice(idx, 1);
          list.splice(targetIdx, 0, item);
          return {
            commandPaletteConfig: { ...cfg, customCommands: list },
          };
        }),

      updateBuiltinCommand: (id, override, defaultLabel) => {
        const isEn = get().preferences.locale === 'en';
        const prevCfg = normalizeCommandPaletteConfig(get().commandPaletteConfig);
        const prevOverride = prevCfg.builtinOverrides[id];
        const merged: BuiltinCommandOverride = {
          ...(prevOverride ?? {}),
          ...override,
        };
        if (typeof merged.label === 'string' && !merged.label.trim()) {
          delete merged.label;
        }
        if (typeof merged.hint === 'string' && !merged.hint.trim()) {
          delete merged.hint;
        }
        if (merged.hidden === false) {
          delete merged.hidden;
        }
        set((s) => {
          const currCfg = normalizeCommandPaletteConfig(s.commandPaletteConfig);
          const nextOverrides = { ...currCfg.builtinOverrides };
          if (Object.keys(merged).length === 0) {
            delete nextOverrides[id];
          } else {
            nextOverrides[id] = merged;
          }
          const displayName = merged.label || defaultLabel || id;
          return {
            commandPaletteConfig: normalizeCommandPaletteConfig({
              ...currCfg,
              builtinOverrides: nextOverrides,
            }),
            toast: override.hidden
              ? {
                  id: uid('toast'),
                  message: isEn
                    ? `Removed built-in command "${displayName}"`
                    : `藏起来了：${displayName}`,
                  undo: () =>
                    set((curr) => {
                      const cfg = normalizeCommandPaletteConfig(curr.commandPaletteConfig);
                      const restored = { ...cfg.builtinOverrides };
                      if (prevOverride) {
                        restored[id] = prevOverride;
                      } else {
                        delete restored[id];
                      }
                      return {
                        commandPaletteConfig: { ...cfg, builtinOverrides: restored },
                        toast: null,
                      };
                    }),
                }
              : {
                  id: uid('toast'),
                  message: isEn
                    ? `Saved changes to "${displayName}"`
                    : `改好了：${displayName}`,
                },
          };
        });
      },

      resetBuiltinCommand: (id) =>
        set((s) => {
          const isEn = s.preferences.locale === 'en';
          const currCfg = normalizeCommandPaletteConfig(s.commandPaletteConfig);
          const nextOverrides = { ...currCfg.builtinOverrides };
          delete nextOverrides[id];
          return {
            commandPaletteConfig: { ...currCfg, builtinOverrides: nextOverrides },
            toast: {
              id: uid('toast'),
              message: isEn ? 'Restored command to default' : '恢复原样了',
            },
          };
        }),

      resetAllBuiltinCommands: () => {
        const isEn = get().preferences.locale === 'en';
        const prevCfg = normalizeCommandPaletteConfig(get().commandPaletteConfig);
        const prevOverrides = { ...prevCfg.builtinOverrides };
        set((s) => {
          const currCfg = normalizeCommandPaletteConfig(s.commandPaletteConfig);
          return {
            commandPaletteConfig: {
              ...currCfg,
              builtinOverrides: {},
            },
            toast: {
              id: uid('toast'),
              message: isEn ? 'Restored all built-in commands' : '都恢复原样了',
              undo: () =>
                set((curr) => {
                  const cfg = normalizeCommandPaletteConfig(curr.commandPaletteConfig);
                  return {
                    commandPaletteConfig: { ...cfg, builtinOverrides: prevOverrides },
                    toast: null,
                  };
                }),
            },
          };
        });
      },

      loadDemoData: () => {
        const before = get().getHealthDataSnapshot();
        void keepCopy(before, 'clear');
        const freshDemo = createDemoHealthState(toLocalIsoDate());
        set((s) => ({
          ...freshDemo,
          profile: { ...freshDemo.profile, clock: s.profile.clock },
          preferences: { ...freshDemo.preferences, ...s.preferences, showDemoBanner: true },
          commandPaletteConfig: normalizeCommandPaletteConfig(s.commandPaletteConfig),
          // Nothing in it is theirs yet
          updatedAt: 0,
          selectedDate: toLocalIsoDate(),
          toast: {
            id: uid('toast'),
            message: say('示范数据来了', 'Sample loaded'),
            ...(before.preferences.showDemoBanner ? {} : { undo: () => set({ ...readRecords(before), toast: null }) }),
          },
        }));
      },

      resetToFreshProfile: (overrides) => {
        const before = get().getHealthDataSnapshot();
        void keepCopy(before, 'clear');
        // The first entry is dated today, so the chosen clock has to be running already
        setClock(overrides?.clock);
        const fresh = createFreshHealthState(overrides);
        set((s) => ({
          ...fresh,
          deletedIds: {},
          updatedAt: Date.now(),
          preferences: { ...fresh.preferences, ...s.preferences, showDemoBanner: false },
          commandPaletteConfig: normalizeCommandPaletteConfig(s.commandPaletteConfig),
          selectedDate: toLocalIsoDate(),
          onboardingOpen: false,
          // The page itself says what comes next. A word is only due about records that were theirs
          toast: before.preferences.showDemoBanner
            ? null
            : { id: uid('toast'), message: say('重新开始了', 'Started over'), undo: () => set({ ...readRecords(before), toast: null }) },
        }));
      },

      importJsonBackup: (raw) => {
        try {
          const file = JSON.parse(raw) as Partial<HealthDataState> & { state?: Partial<HealthDataState> };
          // The error page used to save the storage as it is, with the records one level down
          const parsed = file?.state?.profile ? file.state : file;
          if (!parsed || !parsed.profile || !Array.isArray(parsed.foodLogs)) {
            return { ok: false, error: say('这不是轻律的备份文件', 'This is not a LeanPulse backup') };
          }
          // Only known fields come in, and lists must be lists, so a damaged file cannot break the app
          const seed = createFreshHealthState();
          const clean: Partial<HealthDataState> = {};
          for (const key of DATA_KEYS) {
            const value = parsed[key as keyof HealthDataState];
            const model = seed[key as keyof HealthDataState];
            if (value === undefined || value === null) continue;
            if (Array.isArray(model) ? !Array.isArray(value) : typeof model === 'object' && typeof value !== 'object') {
              return { ok: false, error: say(`备份里的 ${key} 坏了，没有导入`, `The backup's ${key} is damaged. Nothing was imported`) };
            }
            (clean as Record<string, unknown>)[key] = value;
          }
          const before = get().getHealthDataSnapshot();
          const wasSample = before.preferences.showDemoBanner;
          const next: HealthDataState = {
            ...before,
            ...clean,
            profile: { ...seed.profile, ...parsed.profile },
            foodLogs: normalizeMealTimes(parsed.foodLogs),
            deletedIds: parsed.deletedIds && typeof parsed.deletedIds === 'object' ? parsed.deletedIds : {},
            commandPaletteConfig: normalizeCommandPaletteConfig(parsed.commandPaletteConfig ?? before.commandPaletteConfig),
            preferences: { ...before.preferences, ...(parsed.preferences ?? {}), showDemoBanner: false },
          };
          void keepCopy(before, 'import');
          set({
            ...readRecords(wasSample ? { ...next, updatedAt: Date.now() } : replaceRecords(before, next)),
            toast: {
              id: uid('toast'),
              message: say('备份恢复好了', 'Backup restored'),
              ...(wasSample ? {} : { undo: () => get().restoreCopy(before, say('换回来了', 'Put back')) }),
            },
          });
          return { ok: true };
        } catch {
          return { ok: false, error: say('文件读不出来，可能没下载完整', 'The file could not be read. It may be incomplete') };
        }
      },

      restoreCopy: (copy, message) => {
        const before = get().getHealthDataSnapshot();
        void keepCopy(before, 'restore');
        const next = { ...copy, preferences: { ...before.preferences, showDemoBanner: false } };
        set({
          ...readRecords(before.preferences.showDemoBanner ? { ...next, updatedAt: Date.now() } : replaceRecords(before, next)),
          toast: {
            id: uid('toast'),
            message,
            ...(before.preferences.showDemoBanner ? {} : { undo: () => get().restoreCopy(before, say('换回来了', 'Put back')) }),
          },
        });
      },

      adoptLocalState: (state) => set((s) => ({ ...readRecords(state), adoptedTick: s.adoptedTick + 1 })),

      setStorageProblem: (storageProblem) => {
        if (get().storageProblem !== storageProblem) set({ storageProblem });
      },

      getHealthDataSnapshot: () => {
        const s = get();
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
          commandPaletteConfig: normalizeCommandPaletteConfig(s.commandPaletteConfig),
          deletedIds: s.deletedIds ?? {},
          updatedAt: s.updatedAt ?? 0,
        };
      },

      exportJsonBackup: () => {
        return JSON.stringify(get().getHealthDataSnapshot(), null, 2);
      },

      setCloudSyncMeta: (patch) => set((s) => ({ ...s, ...patch })),

      triggerCloudSyncNow: () =>
        set((s) => ({ cloudSyncTriggerTick: s.cloudSyncTriggerTick + 1 })),

      applyCloudSyncedState: (nextState, meta) => {
        const before = get().getHealthDataSnapshot();
        if (losesRecords(before, nextState)) void keepCopy(before, 'sync');
        set((s) => ({
          ...s,
          version: nextState.version ?? s.version,
          profile: nextState.profile,
          preferences: {
            ...s.preferences,
            ...(nextState.preferences ?? {}),
            theme: s.preferences.theme,
            locale: s.preferences.locale,
            weightUnit: s.preferences.weightUnit,
            showDemoBanner: false,
          },
          favoriteFoodIds: nextState.favoriteFoodIds ?? s.favoriteFoodIds,
          customFoods: nextState.customFoods ?? [],
          mealTemplates: nextState.mealTemplates ?? [],
          foodLogs: normalizeMealTimes(nextState.foodLogs ?? []),
          weightLogs: nextState.weightLogs ?? [],
          bodyMeasurements: nextState.bodyMeasurements ?? [],
          waterLogs: nextState.waterLogs ?? [],
          exerciseLogs: nextState.exerciseLogs ?? [],
          sleepLogs: nextState.sleepLogs ?? [],
          dailySteps: nextState.dailySteps ?? {},
          habits: nextState.habits ?? s.habits,
          habitCheckIns: nextState.habitCheckIns ?? {},
          streakFreezeDates: nextState.streakFreezeDates ?? [],
          fastingSessions: nextState.fastingSessions ?? [],
          checkInHistory: nextState.checkInHistory ?? [],
          commandPaletteConfig: nextState.commandPaletteConfig
            ? normalizeCommandPaletteConfig(nextState.commandPaletteConfig)
            : normalizeCommandPaletteConfig(s.commandPaletteConfig),
          deletedIds: nextState.deletedIds ?? {},
          updatedAt: nextState.updatedAt ?? Date.now(),
          cloudSyncRev: meta.rev,
          cloudSyncAt: meta.updatedAt,
          cloudSyncBy: meta.updatedBy,
          cloudSyncStatus: 'synced',
          cloudSyncError: null,
          cloudSyncApplyingRemote: true,
          toast:
            meta.silent || !meta.message
              ? s.toast
              : { id: uid('toast'), message: meta.message },
        }));
        // Release remote-apply guard on next microtask so subsequent user edits trigger push
        queueMicrotask(() => {
          set({ cloudSyncApplyingRemote: false });
        });
      },
      };
    },
    {
      name: 'leanpulse-health-os-v2',
      storage: vaultStorage,
      merge: (persisted, current) => {
        const saved = persisted as HealthDataState | undefined;
        setClock(saved?.profile?.clock);
        const today = toLocalIsoDate();
        const records = saved && (sampleForToday(saved, today) ?? saved);
        return {
          ...current,
          ...records,
          foodLogs: normalizeMealTimes(records?.foodLogs ?? current.foodLogs),
          selectedDate: today,
        };
      },
      partialize: (s) => ({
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
        commandPaletteConfig: s.commandPaletteConfig ?? EMPTY_COMMAND_PALETTE_CONFIG,
        deletedIds: s.deletedIds ?? {},
        updatedAt: s.updatedAt ?? 0,
      }),
    },
  ),
);

// Before any component hears of a change, so that none of them works out a date on the old clock
useHealthStore.subscribe((s) => setClock(s.profile.clock));
