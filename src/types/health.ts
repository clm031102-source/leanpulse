import type { CommandPaletteConfig } from '@/lib/commandShortcuts';

export type Gender = 'male' | 'female';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete';

export type BmrAlgorithm = 'mifflin' | 'katch' | 'cunningham' | 'harris';

export type GoalMode = 'lose' | 'maintain' | 'gain';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type FastingProtocol = '14:10' | '16:8' | '18:6' | '20:4' | 'custom';

export type FoodCategory =
  | 'protein'
  | 'staple'
  | 'veggie'
  | 'fruit'
  | 'dairy'
  | 'drink'
  | 'takeout'
  | 'snack'
  | 'supplement'
  | 'custom';

export type ExerciseCategory = 'cardio' | 'strength' | 'hiit' | 'walking' | 'sport';

export type HabitCategory = 'nutrition' | 'hydration' | 'movement' | 'recovery' | 'mindfulness';

export type AppTab = 'dashboard' | 'diary' | 'ai' | 'trends' | 'habits' | 'plan';

export interface MacroValues {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export interface UserProfile {
  name: string;
  gender: Gender;
  age: number;
  heightCm: number;
  startWeightKg: number;
  targetWeightKg: number;
  bodyFatPct: number | null;
  activityLevel: ActivityLevel;
  bmrAlgorithm: BmrAlgorithm;
  goalMode: GoalMode;
  /** Negative for fat loss (e.g. -0.5 kg/week), 0 maintain, positive gain */
  weeklyRateKg: number;
  /** Optional override from Adaptive TDEE check-in */
  calibratedTdee: number | null;
  /** How much exercise burn to add back into daily budget (0 to 1, default 0.3) */
  exerciseEatBackRatio: number;
  proteinPerKg: number;
  fatCalorieShare: number;
  waterTargetMl: number;
  stepTarget: number;
  sleepTargetHours: number;
  calorieCyclingEnabled: boolean;
  calorieCyclingOffsets: Record<WeekdayKey, number>;
  fastingProtocol: FastingProtocol;
  customFastingHours: number;
  onboardingCompleted: boolean;
  startDate: string;
  /** Whose midnight ends the day: Beijing's unless this says to follow the device */
  clock?: 'device';
}

export interface FoodItem {
  id: string;
  name: string;
  enName?: string;
  brand?: string;
  category: FoodCategory;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  defaultServingName: string;
  defaultServingGrams: number;
  tags: string[];
  /** Other names people use for it, for reading a typed sentence */
  aka?: string[];
  /** Grams in one 个, 盘, 串 and so on, where that is not the default serving */
  units?: Record<string, number>;
  isCustom?: boolean;
  updatedAt?: number;
}

export interface MealTemplateItem {
  foodId?: string;
  name: string;
  grams: number;
  servingLabel: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export interface MealTemplate {
  id: string;
  name: string;
  description?: string;
  mealType: MealType;
  items: MealTemplateItem[];
  updatedAt?: number;
}

export interface FoodLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  mealType: MealType;
  foodId?: string;
  name: string;
  grams: number;
  servingLabel: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  timestamp: number;
  /** Local time the food was eaten, 'HH:mm'. Absent on records from before v3. */
  eatenAt?: string;
  /** Set when the record is changed after it was made, so the later edit wins between devices */
  updatedAt?: number;
}

export interface WeightLogEntry {
  id: string;
  date: string;
  weightKg: number;
  bodyFatPct?: number;
  mood?: 'great' | 'calm' | 'tired' | 'bloated';
  note?: string;
  createdAt: number;
  updatedAt?: number;
}

export interface BodyMeasurementEntry {
  id: string;
  date: string;
  waistCm?: number;
  hipCm?: number;
  chestCm?: number;
  armCm?: number;
  thighCm?: number;
  updatedAt?: number;
}

export interface WaterLogEntry {
  id: string;
  date: string;
  amountMl: number;
  timestamp: number;
  /** Set when a backup brought it back */
  updatedAt?: number;
}

export interface ExercisePreset {
  id: string;
  name: string;
  enName: string;
  category: ExerciseCategory;
  met: number;
  defaultMinutes: number;
  tip: string;
}

export interface LiftSet {
  /** Weight on the bar or in one hand; 0 for body weight alone */
  kg: number;
  /** Reps, or seconds for a hold */
  reps: number;
}

export interface LiftEntry {
  /** An id from data/lifts, or "own:名字" */
  id: string;
  /** Only for exercises the app has no name for */
  name?: string;
  sets: LiftSet[];
}

export interface ExerciseLogEntry {
  id: string;
  date: string;
  name: string;
  category: ExerciseCategory;
  durationMin: number;
  met: number;
  caloriesBurned: number;
  notes?: string;
  /** What was lifted, for a strength session */
  lifts?: LiftEntry[];
  /** Minutes were worked out from the number of sets, so more sets add to them */
  autoMinutes?: boolean;
  timestamp: number;
  updatedAt?: number;
}

export interface SleepLogEntry {
  id: string;
  date: string;
  hours: number;
  quality: 1 | 2 | 3 | 4 | 5;
  highSodium?: boolean;
  note?: string;
  updatedAt?: number;
}

export interface HabitDefinition {
  id: string;
  name: string;
  description: string;
  category: HabitCategory;
  color: string;
  targetPerWeek: number;
  archived?: boolean;
  updatedAt?: number;
}

export interface FastingSession {
  id: string;
  startAt: number;
  targetHours: number;
  endAt: number | null;
  /** Only auto-closed sessions can be reopened by undoing a meal. */
  endedByFoodId?: string;
  updatedAt?: number;
}

export interface CheckInRecord {
  id: string;
  date: string;
  observedTdee: number;
  previousTarget: number;
  newTarget: number;
  accepted: boolean;
  /** Set when a backup brought it back */
  updatedAt?: number;
}

export interface AppPreferences {
  theme: 'dark' | 'light';
  locale: 'zh' | 'en';
  weightUnit: 'kg' | 'jin' | 'lbs';
  showDemoBanner: boolean;
}

export interface HealthDataState {
  version: number;
  profile: UserProfile;
  preferences: AppPreferences;
  favoriteFoodIds: string[];
  customFoods: FoodItem[];
  mealTemplates: MealTemplate[];
  foodLogs: FoodLogEntry[];
  weightLogs: WeightLogEntry[];
  bodyMeasurements: BodyMeasurementEntry[];
  waterLogs: WaterLogEntry[];
  exerciseLogs: ExerciseLogEntry[];
  sleepLogs: SleepLogEntry[];
  dailySteps: Record<string, number>;
  habits: HabitDefinition[];
  habitCheckIns: Record<string, string[]>;
  streakFreezeDates: string[];
  fastingSessions: FastingSession[];
  checkInHistory: CheckInRecord[];
  commandPaletteConfig?: CommandPaletteConfig;
  /** Tombstones for deleted record IDs (id -> deletedAt ms) so cross-device sync propagates deletions cleanly */
  deletedIds?: Record<string, number>;
  /** Epoch ms of last local data mutation for cross-device merge resolution */
  updatedAt?: number;
}
