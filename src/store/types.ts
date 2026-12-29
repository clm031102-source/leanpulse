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
  WeightLogEntry,
} from '@/types/health';
import type { CloudSyncRuntimeStatus } from '@/lib/cloudSync';

export interface ToastNotice {
  id: string;
  message: string;
  undo?: () => void;
  /** Shown in the chat as a receipt instead of a toast */
  mealReceipt?: boolean;
}

export type NewFoodLog = Omit<FoodLogEntry, 'id' | 'timestamp'>;

export interface QuickLogBatch {
  foods?: NewFoodLog[];
  waterMl?: { date: string; ml: number }[];
  exercises?: Omit<ExerciseLogEntry, 'id' | 'timestamp'>[];
  weight?: Omit<WeightLogEntry, 'id' | 'createdAt'>;
  steps?: { date: string; steps: number };
  sleep?: Omit<SleepLogEntry, 'id'>;
  measurement?: Omit<BodyMeasurementEntry, 'id'>;
}

export type LogMode = 'say' | 'foods' | 'move' | 'weight';
export type MeSection = 'body' | 'week' | 'fasting' | 'targets' | 'sync' | 'backup' | 'look' | 'app';

/** The one sheet that can be open over the page */
export type Sheet =
  | { kind: 'log'; mode: LogMode; mealType?: MealType; minutes?: number; text?: string }
  | { kind: 'fasting' }
  | { kind: 'setup' }
  | { kind: 'apps' }
  | { kind: 'shortcuts' };

export interface CloudSyncMetaPatch {
  cloudSyncEnabled?: boolean;
  cloudSyncStatus?: CloudSyncRuntimeStatus;
  cloudSyncRev?: number;
  cloudSyncAt?: string | null;
  cloudSyncBy?: string | null;
  cloudSyncError?: string | null;
}

export interface UiSlice {
  activeTab: AppTab;
  selectedDate: string;
  toast: ToastNotice | null;
  sheet: Sheet | null;
  demoNoticeHidden: boolean;
  /** Which settings group the Me page should show opened */
  meSection: MeSection | null;
  /** Text handed to the AI tab from elsewhere in the app */
  aiDraft: string | null;

  setActiveTab: (tab: AppTab) => void;
  setSelectedDate: (dateIso: string) => void;
  shiftSelectedDate: (deltaDays: number) => void;
  /** Follow midnight: a view left on 'today' moves to the new day */
  rollToToday: (previousToday: string, today: string) => void;
  openSheet: (sheet: Sheet) => void;
  closeSheet: () => void;
  openLog: (preset?: Partial<Omit<Extract<Sheet, { kind: 'log' }>, 'kind'>>) => void;
  openMe: (section: MeSection | null) => void;
  askAi: (text: string) => void;
  setAiDraft: (text: string | null) => void;
  dismissDemoBanner: () => void;
  showToast: (message: string, undo?: () => void) => void;
  clearToast: () => void;
  setTheme: (theme: AppPreferences['theme']) => void;
  toggleTheme: () => void;
  setLocale: (locale: AppPreferences['locale']) => void;
  setWeightUnit: (weightUnit: AppPreferences['weightUnit']) => void;
}

export interface LogSlice {
  /** Save several records at once, with a single undo. Returns how many were saved. */
  commitQuickLog: (batch: QuickLogBatch, source?: 'chat') => number;
  addFoodLog: (entry: NewFoodLog) => void;
  /** Chat logging: returns the new IDs so the receipt can show and undo them */
  addFoodBatch: (foods: NewFoodLog[]) => string[];
  undoFoodBatch: (ids: string[]) => void;
  setFoodTime: (ids: string[], minutes: number) => void;
  setFoodGrams: (id: string, grams: number) => void;
  deleteFoodLog: (id: string) => void;
  copyMealFromYesterday: (targetDate: string, mealType: MealType) => number;

  applyMealTemplate: (templateId: string, targetDate: string, mealType?: MealType) => void;
  addMealTemplate: (tpl: Omit<MealTemplate, 'id'>) => void;
  deleteMealTemplate: (id: string) => void;
  toggleFavoriteFood: (foodId: string) => void;
  addCustomFood: (food: Omit<FoodItem, 'id' | 'isCustom'>) => FoodItem;
  updateCustomFood: (id: string, patch: Partial<Omit<FoodItem, 'id' | 'isCustom'>>) => void;
  deleteCustomFood: (id: string) => void;

  addWeightLog: (entry: Omit<WeightLogEntry, 'id' | 'createdAt'>) => void;
  deleteWeightLog: (id: string) => void;
  addBodyMeasurement: (entry: Omit<BodyMeasurementEntry, 'id'>) => void;
  addWater: (date: string, amountMl: number) => void;
  undoLastWater: (date: string) => void;
  addExerciseLog: (entry: Omit<ExerciseLogEntry, 'id' | 'timestamp'>) => void;
  deleteExerciseLog: (id: string) => void;
  setStepsForDate: (date: string, steps: number) => void;
  upsertSleepLog: (entry: Omit<SleepLogEntry, 'id'>) => void;
}

export interface FastingSlice {
  startFasting: (customHours?: number) => void;
  stopFasting: () => void;
  adjustFastingStart: (hoursAgo: number) => void;
  logCompletedFast: (durationHours: number, targetHours?: number, endAtMs?: number) => void;
  deleteFastingSession: (id: string) => void;
}

export interface HabitSlice {
  toggleHabitCheckIn: (date: string, habitId: string) => boolean;
  addHabit: (habit: Omit<HabitDefinition, 'id'>) => void;
  deleteHabit: (habitId: string) => void;
}

export interface ProfileSlice {
  updateProfile: (patch: Partial<UserProfile>) => void;
  applyAdaptiveCalibration: (observedTdee: number, previousTarget: number, newTarget: number) => void;
}

export interface VaultSlice {
  cloudSyncEnabled: boolean;
  cloudSyncStatus: CloudSyncRuntimeStatus;
  cloudSyncRev: number;
  cloudSyncAt: string | null;
  cloudSyncBy: string | null;
  cloudSyncError: string | null;
  cloudSyncTriggerTick: number;
  cloudSyncApplyingRemote: boolean;

  loadDemoData: () => void;
  resetToFreshProfile: (overrides?: Partial<UserProfile>) => void;
  importJsonBackup: (raw: string) => { ok: boolean; error?: string };
  exportJsonBackup: () => string;
  getHealthDataSnapshot: () => HealthDataState;
  setCloudSyncMeta: (patch: CloudSyncMetaPatch) => void;
  triggerCloudSyncNow: () => void;
  applyCloudSyncedState: (
    nextState: HealthDataState,
    meta: { rev: number; updatedAt: string | null; updatedBy: string | null; silent?: boolean; message?: string },
  ) => void;
}

export type HealthStore = HealthDataState & UiSlice & LogSlice & FastingSlice & HabitSlice & ProfileSlice & VaultSlice;

type Patch = Partial<HealthStore>;

/** What every slice is built with. `set` stamps `updatedAt` whenever diary data changes. */
export interface SliceTools {
  set: (partial: Patch | ((s: HealthStore) => Patch)) => void;
  get: () => HealthStore;
  /** Picks the wording for the current language */
  say: (zh: string, en: string) => string;
  toast: (message: string, undo?: () => void) => ToastNotice;
}
