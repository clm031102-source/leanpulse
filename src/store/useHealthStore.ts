import { create } from 'zustand';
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
  WeightLogEntry,
} from '@/types/health';
import { createDemoHealthState, createFreshHealthState } from '@/data/demoSeed';
import { addDaysIso, toLocalIsoDate } from '@/lib/date';
import { getProtocolHours } from '@/lib/nutrition';

export interface ToastNotice {
  id: string;
  message: string;
  undo?: () => void;
}

interface HealthStore extends HealthDataState {
  // Ephemeral UI state (not persisted)
  activeTab: AppTab;
  selectedDate: string;
  toast: ToastNotice | null;
  commandPaletteOpen: boolean;
  quickWeighOpen: boolean;
  quickFoodMeal: MealType | null;
  onboardingOpen: boolean;
  aiScreenshotOpen: boolean;
  iphoneGuideOpen: boolean;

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
  setQuickFoodMeal: (meal: MealType | null) => void;
  setOnboardingOpen: (open: boolean) => void;
  setAiScreenshotOpen: (open: boolean) => void;
  setIphoneGuideOpen: (open: boolean) => void;
  showToast: (message: string, undo?: () => void) => void;
  clearToast: () => void;

  // Profile & calibration
  updateProfile: (patch: Partial<UserProfile>) => void;
  applyAdaptiveCalibration: (observedTdee: number, previousTarget: number, newTarget: number) => void;

  // Food & meal templates
  addFoodLog: (entry: Omit<FoodLogEntry, 'id' | 'timestamp'>) => void;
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

  // Data management
  loadDemoData: () => void;
  resetToFreshProfile: (overrides?: Partial<UserProfile>) => void;
  importJsonBackup: (raw: string) => { ok: boolean; error?: string };
  exportJsonBackup: () => string;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const initialSeed = createDemoHealthState();

export const useHealthStore = create<HealthStore>()(
  persist(
    (set, get) => ({
      ...initialSeed,
      activeTab: 'dashboard',
      selectedDate: toLocalIsoDate(),
      toast: null,
      commandPaletteOpen: false,
      quickWeighOpen: false,
      quickFoodMeal: null,
      onboardingOpen: false,
      aiScreenshotOpen: false,
      iphoneGuideOpen: false,

      setActiveTab: (activeTab) => set({ activeTab }),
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
            message: `已切换体重显示单位为：${weightUnit === 'jin' ? '斤 (500g)' : weightUnit === 'lbs' ? '磅 (lbs)' : '公斤 (kg)'}`,
          },
        })),
      dismissDemoBanner: () =>
        set((s) => ({ preferences: { ...s.preferences, showDemoBanner: false } })),

      setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
      setQuickWeighOpen: (quickWeighOpen) => set({ quickWeighOpen }),
      setQuickFoodMeal: (quickFoodMeal) => set({ quickFoodMeal }),
      setOnboardingOpen: (onboardingOpen) => set({ onboardingOpen }),
      setAiScreenshotOpen: (aiScreenshotOpen) => set({ aiScreenshotOpen }),
      setIphoneGuideOpen: (iphoneGuideOpen) => set({ iphoneGuideOpen }),

      showToast: (message, undo) =>
        set({ toast: { id: uid('toast'), message, undo } }),
      clearToast: () => set({ toast: null }),

      updateProfile: (patch) =>
        set((s) => ({ profile: { ...s.profile, ...patch } })),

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
            message: `已完成本周温和校准：每日基准目标更新为 ${newTarget} kcal`,
          },
        })),

      addFoodLog: (entry) => {
        const created: FoodLogEntry = {
          ...entry,
          id: uid('fl'),
          timestamp: Date.now(),
        };
        set((s) => ({
          foodLogs: [created, ...s.foodLogs],
          toast: {
            id: uid('toast'),
            message: `已记录「${created.name}」+${created.calories} kcal`,
            undo: () =>
              set((curr) => ({
                foodLogs: curr.foodLogs.filter((f) => f.id !== created.id),
                toast: null,
              })),
          },
        }));
      },

      deleteFoodLog: (id) => {
        const target = get().foodLogs.find((f) => f.id === id);
        if (!target) return;
        set((s) => ({
          foodLogs: s.foodLogs.filter((f) => f.id !== id),
          toast: {
            id: uid('toast'),
            message: `已删除「${target.name}」`,
            undo: () =>
              set((curr) => ({
                foodLogs: [target, ...curr.foodLogs],
                toast: null,
              })),
          },
        }));
      },

      copyMealFromYesterday: (targetDate, mealType) => {
        const yesterday = addDaysIso(targetDate, -1);
        const sourceItems = get().foodLogs.filter(
          (f) => f.date === yesterday && f.mealType === mealType,
        );
        if (sourceItems.length === 0) {
          get().showToast('昨天该餐次没有可复刻的记录');
          return 0;
        }
        const clones: FoodLogEntry[] = sourceItems.map((item) => ({
          ...item,
          id: uid('fl'),
          date: targetDate,
          timestamp: Date.now(),
        }));
        const cloneIds = new Set(clones.map((c) => c.id));
        set((s) => ({
          foodLogs: [...clones, ...s.foodLogs],
          toast: {
            id: uid('toast'),
            message: `已一键复刻昨日同餐（${clones.length} 项）`,
            undo: () =>
              set((curr) => ({
                foodLogs: curr.foodLogs.filter((f) => !cloneIds.has(f.id)),
                toast: null,
              })),
          },
        }));
        return clones.length;
      },

      applyMealTemplate: (templateId, targetDate, mealTypeOverride) => {
        const tpl = get().mealTemplates.find((t) => t.id === templateId);
        if (!tpl) return;
        const mType = mealTypeOverride ?? tpl.mealType;
        const created: FoodLogEntry[] = tpl.items.map((item) => ({
          ...item,
          id: uid('fl'),
          date: targetDate,
          mealType: mType,
          timestamp: Date.now(),
        }));
        const ids = new Set(created.map((c) => c.id));
        const totalKcal = created.reduce((sum, c) => sum + c.calories, 0);
        set((s) => ({
          foodLogs: [...created, ...s.foodLogs],
          toast: {
            id: uid('toast'),
            message: `已一键套用「${tpl.name}」+${totalKcal} kcal`,
            undo: () =>
              set((curr) => ({
                foodLogs: curr.foodLogs.filter((f) => !ids.has(f.id)),
                toast: null,
              })),
          },
        }));
      },

      addMealTemplate: (tpl) =>
        set((s) => ({
          mealTemplates: [{ ...tpl, id: uid('tpl') }, ...s.mealTemplates],
          toast: { id: uid('toast'), message: `已保存常吃套餐「${tpl.name}」` },
        })),

      deleteMealTemplate: (id) =>
        set((s) => ({
          mealTemplates: s.mealTemplates.filter((t) => t.id !== id),
        })),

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
          toast: { id: uid('toast'), message: `已添加自定义食物「${created.name}」` },
        }));
        return created;
      },

      updateCustomFood: (id, patch) =>
        set((s) => ({
          customFoods: s.customFoods.map((f) =>
            f.id === id ? { ...f, ...patch, id: f.id, isCustom: true } : f,
          ),
          toast: { id: uid('toast'), message: '已更新我的食物库条目' },
        })),

      deleteCustomFood: (id) => {
        const target = get().customFoods.find((f) => f.id === id);
        if (!target) return;
        set((s) => ({
          customFoods: s.customFoods.filter((f) => f.id !== id),
          favoriteFoodIds: s.favoriteFoodIds.filter((fid) => fid !== id),
          toast: {
            id: uid('toast'),
            message: `已移除「${target.name}」`,
            undo: () =>
              set((curr) => ({
                customFoods: [target, ...curr.customFoods],
                toast: null,
              })),
          },
        }));
      },

      addWeightLog: (entry) => {
        const created: WeightLogEntry = {
          ...entry,
          id: uid('wt'),
          createdAt: Date.now(),
        };
        set((s) => ({
          weightLogs: [...s.weightLogs, created],
          profile:
            entry.bodyFatPct && entry.bodyFatPct > 3
              ? { ...s.profile, bodyFatPct: entry.bodyFatPct }
              : s.profile,
          toast: {
            id: uid('toast'),
            message: `已记录体重 ${created.weightKg.toFixed(1)} kg`,
            undo: () =>
              set((curr) => ({
                weightLogs: curr.weightLogs.filter((w) => w.id !== created.id),
                toast: null,
              })),
          },
        }));
      },

      updateWeightMood: (id, mood) =>
        set((s) => ({
          weightLogs: s.weightLogs.map((w) => (w.id === id ? { ...w, mood } : w)),
        })),

      deleteWeightLog: (id) =>
        set((s) => ({
          weightLogs: s.weightLogs.filter((w) => w.id !== id),
        })),

      addBodyMeasurement: (entry) =>
        set((s) => ({
          bodyMeasurements: [
            ...s.bodyMeasurements.filter((b) => b.date !== entry.date),
            { ...entry, id: uid('bm') },
          ].sort((a, b) => (a.date < b.date ? -1 : 1)),
          toast: { id: uid('toast'), message: `已更新 ${entry.date} 围度记录` },
        })),

      addWater: (date, amountMl) => {
        const entry = { id: uid('wtr'), date, amountMl, timestamp: Date.now() };
        set((s) => ({
          waterLogs: [...s.waterLogs, entry],
          toast: {
            id: uid('toast'),
            message: `饮水 +${amountMl} ml`,
            undo: () =>
              set((curr) => ({
                waterLogs: curr.waterLogs.filter((w) => w.id !== entry.id),
                toast: null,
              })),
          },
        }));
      },

      undoLastWater: (date) =>
        set((s) => {
          const dayItems = s.waterLogs.filter((w) => w.date === date);
          if (dayItems.length === 0) return s;
          const last = dayItems[dayItems.length - 1];
          return { waterLogs: s.waterLogs.filter((w) => w.id !== last.id) };
        }),

      addExerciseLog: (entry) => {
        const created: ExerciseLogEntry = {
          ...entry,
          id: uid('ex'),
          timestamp: Date.now(),
        };
        set((s) => ({
          exerciseLogs: [created, ...s.exerciseLogs],
          toast: {
            id: uid('toast'),
            message: `已记录运动「${created.name}」消耗 ${created.caloriesBurned} kcal`,
            undo: () =>
              set((curr) => ({
                exerciseLogs: curr.exerciseLogs.filter((e) => e.id !== created.id),
                toast: null,
              })),
          },
        }));
      },

      deleteExerciseLog: (id) =>
        set((s) => ({
          exerciseLogs: s.exerciseLogs.filter((e) => e.id !== id),
        })),

      setStepsForDate: (date, steps) =>
        set((s) => ({
          dailySteps: { ...s.dailySteps, [date]: Math.max(0, Math.round(steps)) },
        })),

      upsertSleepLog: (entry) =>
        set((s) => ({
          sleepLogs: [
            ...s.sleepLogs.filter((x) => x.date !== entry.date),
            { ...entry, id: uid('slp') },
          ],
          toast: { id: uid('toast'), message: `已记录 ${entry.hours}h 睡眠恢复` },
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
          toast: { id: uid('toast'), message: `已新增习惯「${habit.name}」` },
        })),

      deleteHabit: (habitId) =>
        set((s) => ({
          habits: s.habits.filter((h) => h.id !== habitId),
        })),

      activateStreakFreeze: (date) =>
        set((s) => {
          if (s.streakFreezeDates.includes(date)) return s;
          return {
            streakFreezeDates: [...s.streakFreezeDates, date],
            toast: { id: uid('toast'), message: `已为 ${date} 启用弹性豁免盾，连胜不断档！` },
          };
        }),

      startFasting: (customHours) =>
        set((s) => {
          const targetHours =
            customHours ?? getProtocolHours(s.profile.fastingProtocol, s.profile.customFastingHours);
          const closed = s.fastingSessions.map((fs) =>
            fs.endAt === null ? { ...fs, endAt: Date.now() } : fs,
          );
          return {
            fastingSessions: [
              ...closed,
              { id: uid('fast'), startAt: Date.now(), targetHours, endAt: null },
            ],
            toast: { id: uid('toast'), message: `已开始 ${targetHours} 小时轻断食计时` },
          };
        }),

      stopFasting: () =>
        set((s) => ({
          fastingSessions: s.fastingSessions.map((fs) =>
            fs.endAt === null ? { ...fs, endAt: Date.now() } : fs,
          ),
          toast: { id: uid('toast'), message: '已结束本次轻断食，记得以优质蛋白温和开餐！' },
        })),

      adjustFastingStart: (hoursAgo) =>
        set((s) => ({
          fastingSessions: s.fastingSessions.map((fs) =>
            fs.endAt === null ? { ...fs, startAt: Date.now() - hoursAgo * 3_600_000 } : fs,
          ),
        })),

      logCompletedFast: (durationHours, targetHours, endAtMs) => {
        const clampedHours = Math.max(4, Math.min(48, Number(durationHours) || 16));
        const endAt = endAtMs ?? Date.now();
        const startAt = Math.round(endAt - clampedHours * 3_600_000);
        const s = get();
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
            message: `已补录 ${clampedHours.toFixed(1)} 小时轻断食记录`,
            undo: () =>
              set((prev) => ({
                fastingSessions: prev.fastingSessions.filter((f) => f.id !== created.id),
                toast: null,
              })),
          },
        }));
      },

      deleteFastingSession: (id) =>
        set((s) => ({
          fastingSessions: s.fastingSessions.filter((f) => f.id !== id),
        })),

      loadDemoData: () => {
        const freshDemo = createDemoHealthState(toLocalIsoDate());
        set((s) => ({
          ...freshDemo,
          preferences: { ...freshDemo.preferences, theme: s.preferences.theme },
          selectedDate: toLocalIsoDate(),
          toast: { id: uid('toast'), message: '已载入 84 天完整减脂示范数据' },
        }));
      },

      resetToFreshProfile: (overrides) => {
        const fresh = createFreshHealthState(overrides);
        set((s) => ({
          ...fresh,
          preferences: { ...fresh.preferences, theme: s.preferences.theme, showDemoBanner: false },
          selectedDate: toLocalIsoDate(),
          onboardingOpen: false,
          toast: { id: uid('toast'), message: '已开启你的专属减脂档案，祝稳步达成目标！' },
        }));
      },

      importJsonBackup: (raw) => {
        try {
          const parsed = JSON.parse(raw) as Partial<HealthDataState>;
          if (!parsed || !parsed.profile || !Array.isArray(parsed.foodLogs)) {
            return { ok: false, error: 'JSON 格式不符合 LeanPulse 备份规范' };
          }
          set((s) => ({
            ...s,
            ...parsed,
            preferences: {
              ...s.preferences,
              ...(parsed.preferences ?? {}),
              showDemoBanner: false,
            },
            toast: { id: uid('toast'), message: '数据备份已成功导入恢复！' },
          }));
          return { ok: true };
        } catch {
          return { ok: false, error: '无法解析 JSON 文件，请检查内容是否完整' };
        }
      },

      exportJsonBackup: () => {
        const s = get();
        const payload: HealthDataState = {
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
        };
        return JSON.stringify(payload, null, 2);
      },
    }),
    {
      name: 'leanpulse-health-os-v2',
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
      }),
    },
  ),
);
