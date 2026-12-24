import type { ExerciseCategory, MealType } from '@/types/health';

export type CustomCommandKind =
  | 'log-food'
  | 'add-water'
  | 'add-steps'
  | 'log-exercise'
  | 'navigate';

export type CustomCommandTarget =
  | 'dashboard'
  | 'diary'
  | 'ai'
  | 'trends'
  | 'habits'
  | 'plan'
  | 'modal-food'
  | 'modal-weigh'
  | 'modal-ai-shot'
  | 'modal-updater';

export interface CustomPaletteCommand {
  id: string;
  label: string;
  hint: string;
  kind: CustomCommandKind;
  tag?: string;
  // log-food
  mealType?: MealType;
  foodName?: string;
  grams?: number;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  // add-water
  waterMl?: number;
  // add-steps
  deltaSteps?: number;
  // log-exercise
  exerciseName?: string;
  durationMin?: number;
  caloriesBurned?: number;
  exerciseCategory?: ExerciseCategory;
  // navigate
  target?: CustomCommandTarget;
  createdAt: number;
}

export interface BuiltinCommandOverride {
  label?: string;
  hint?: string;
  hidden?: boolean;
  waterMl?: number;
}

export interface CommandPaletteConfig {
  customCommands: CustomPaletteCommand[];
  builtinOverrides: Record<string, BuiltinCommandOverride>;
}

export type CustomPaletteCommandDraft = Omit<CustomPaletteCommand, 'id' | 'createdAt'>;

export const EMPTY_COMMAND_PALETTE_CONFIG: CommandPaletteConfig = {
  customCommands: [],
  builtinOverrides: {},
};

const VALID_KINDS: ReadonlySet<CustomCommandKind> = new Set([
  'log-food',
  'add-water',
  'add-steps',
  'log-exercise',
  'navigate',
]);

const VALID_MEALS: ReadonlySet<MealType> = new Set(['breakfast', 'lunch', 'dinner', 'snack']);

const VALID_EX_CATEGORIES: ReadonlySet<ExerciseCategory> = new Set([
  'cardio',
  'strength',
  'hiit',
  'walking',
  'sport',
]);

const VALID_TARGETS: ReadonlySet<CustomCommandTarget> = new Set([
  'dashboard',
  'diary',
  'ai',
  'trends',
  'habits',
  'plan',
  'modal-food',
  'modal-weigh',
  'modal-ai-shot',
  'modal-updater',
]);

function clampNum(value: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value * 10) / 10));
}

function clampInt(value: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function getMealLabel(meal: MealType, isEn = false): string {
  const mapZh: Record<MealType, string> = {
    breakfast: '早餐',
    lunch: '午餐',
    dinner: '晚餐',
    snack: '加餐',
  };
  const mapEn: Record<MealType, string> = {
    breakfast: 'Breakfast',
    lunch: 'Lunch',
    dinner: 'Dinner',
    snack: 'Snack',
  };
  return isEn ? mapEn[meal] : mapZh[meal];
}

export function getNavigateTargetLabel(target: CustomCommandTarget, isEn = false): string {
  const zh: Record<CustomCommandTarget, string> = {
    dashboard: '今天',
    diary: '饮食和运动',
    ai: 'AI 助手',
    trends: '趋势',
    habits: '坚持',
    plan: '方案和数据',
    'modal-food': '食物库',
    'modal-weigh': '记体重',
    'modal-ai-shot': '识别一张图',
    'modal-updater': '手机和电脑版',
  };
  const en: Record<CustomCommandTarget, string> = {
    dashboard: 'Today',
    diary: 'Food and exercise',
    ai: 'AI helper',
    trends: 'Trends',
    habits: 'Streaks',
    plan: 'Plan and data',
    'modal-food': 'Food list',
    'modal-weigh': 'Weigh-in',
    'modal-ai-shot': 'Read one photo',
    'modal-updater': 'Apps and Updater',
  };
  return isEn ? en[target] : zh[target];
}

export function buildAutoHintForCustomCommand(
  draft: Partial<CustomPaletteCommandDraft>,
  isEn = false,
): string {
  const kind = draft.kind && VALID_KINDS.has(draft.kind) ? draft.kind : 'log-food';
  if (kind === 'log-food') {
    const meal = draft.mealType && VALID_MEALS.has(draft.mealType) ? draft.mealType : 'lunch';
    const kcal = clampInt(draft.calories, 0, 5000, 250);
    const protein = clampNum(draft.protein, 0, 500, 20);
    const grams = clampInt(draft.grams, 1, 3000, 100);
    return isEn
      ? `${getMealLabel(meal, true)}, ${grams}g, ${kcal} kcal, ${protein}g protein`
      : `${getMealLabel(meal, false)}，${grams}g，${kcal} kcal，蛋白质 ${protein}g`;
  }
  if (kind === 'add-water') {
    const ml = clampInt(draft.waterMl, 50, 3000, 500);
    return isEn ? `Water +${ml} ml` : `喝水 +${ml} ml`;
  }
  if (kind === 'add-steps') {
    const steps = clampInt(draft.deltaSteps, 100, 50000, 2000);
    return isEn ? `Add +${steps} steps` : `步数 +${steps} 步`;
  }
  if (kind === 'log-exercise') {
    const mins = clampInt(draft.durationMin, 1, 360, 30);
    const kcal = clampInt(draft.caloriesBurned, 1, 3000, 220);
    return isEn ? `${mins} min, ${kcal} kcal` : `${mins} 分钟，消耗 ${kcal} kcal`;
  }
  const target =
    draft.target && VALID_TARGETS.has(draft.target) ? draft.target : 'dashboard';
  return isEn
    ? `Go to ${getNavigateTargetLabel(target, true)}`
    : `去${getNavigateTargetLabel(target, false)}`;
}

export function sanitizeCustomCommandDraft(
  raw: CustomPaletteCommandDraft,
  isEn = false,
): CustomPaletteCommandDraft {
  const kind: CustomCommandKind = VALID_KINDS.has(raw.kind) ? raw.kind : 'log-food';
  const trimmedTag = raw.tag?.trim().slice(0, 16) || undefined;

  const base: CustomPaletteCommandDraft = {
    kind,
    label: raw.label.trim().slice(0, 64),
    hint: raw.hint.trim().slice(0, 120),
    tag: trimmedTag,
  };

  if (kind === 'log-food') {
    base.mealType = raw.mealType && VALID_MEALS.has(raw.mealType) ? raw.mealType : 'lunch';
    base.foodName = (raw.foodName?.trim() || base.label || (isEn ? 'Custom Food' : '自定义食物')).slice(
      0,
      48,
    );
    base.grams = clampInt(raw.grams, 1, 3000, 100);
    base.calories = clampInt(raw.calories, 0, 5000, 250);
    base.protein = clampNum(raw.protein, 0, 500, 20);
    base.carbs = clampNum(raw.carbs, 0, 500, 20);
    base.fat = clampNum(raw.fat, 0, 500, 5);
  } else if (kind === 'add-water') {
    base.waterMl = clampInt(raw.waterMl, 50, 3000, 500);
  } else if (kind === 'add-steps') {
    base.deltaSteps = clampInt(raw.deltaSteps, 100, 50000, 2000);
  } else if (kind === 'log-exercise') {
    base.exerciseName = (
      raw.exerciseName?.trim() ||
      base.label ||
      (isEn ? 'Workout' : '自定义运动')
    ).slice(0, 48);
    base.durationMin = clampInt(raw.durationMin, 1, 360, 30);
    base.caloriesBurned = clampInt(raw.caloriesBurned, 1, 3000, 220);
    base.exerciseCategory =
      raw.exerciseCategory && VALID_EX_CATEGORIES.has(raw.exerciseCategory)
        ? raw.exerciseCategory
        : 'cardio';
  } else {
    base.target = raw.target && VALID_TARGETS.has(raw.target) ? raw.target : 'dashboard';
  }

  if (!base.label) {
    base.label =
      kind === 'log-food'
        ? base.foodName || (isEn ? 'Quick Meal' : '快捷记饮食')
        : kind === 'add-water'
          ? isEn
            ? `Drink +${base.waterMl} ml`
            : `快捷饮水 +${base.waterMl} ml`
          : kind === 'add-steps'
            ? isEn
              ? `Add +${base.deltaSteps} steps`
              : `快捷加步数 +${base.deltaSteps}`
            : kind === 'log-exercise'
              ? base.exerciseName || (isEn ? 'Quick Workout' : '快捷记运动')
              : getNavigateTargetLabel(base.target ?? 'dashboard', isEn);
  }

  if (!base.hint) {
    base.hint = buildAutoHintForCustomCommand(base, isEn);
  }

  return base;
}

export function normalizeCommandPaletteConfig(
  raw?: Partial<CommandPaletteConfig> | null,
): CommandPaletteConfig {
  if (!raw || typeof raw !== 'object') {
    return { customCommands: [], builtinOverrides: {} };
  }

  const customCommands: CustomPaletteCommand[] = Array.isArray(raw.customCommands)
    ? raw.customCommands
        .filter((item): item is CustomPaletteCommand => Boolean(item && typeof item.id === 'string'))
        .map((item) => {
          const clean = sanitizeCustomCommandDraft(item);
          return {
            ...clean,
            id: item.id,
            createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          };
        })
    : [];

  const builtinOverrides: Record<string, BuiltinCommandOverride> = {};
  if (raw.builtinOverrides && typeof raw.builtinOverrides === 'object') {
    for (const [id, ov] of Object.entries(raw.builtinOverrides)) {
      if (!ov || typeof ov !== 'object') continue;
      const entry: BuiltinCommandOverride = {};
      if (typeof ov.label === 'string' && ov.label.trim()) {
        entry.label = ov.label.trim().slice(0, 64);
      }
      if (typeof ov.hint === 'string' && ov.hint.trim()) {
        entry.hint = ov.hint.trim().slice(0, 120);
      }
      if (ov.hidden === true) {
        entry.hidden = true;
      }
      if (typeof ov.waterMl === 'number' && Number.isFinite(ov.waterMl)) {
        entry.waterMl = clampInt(ov.waterMl, 50, 3000, 350);
      }
      if (Object.keys(entry).length > 0) {
        builtinOverrides[id] = entry;
      }
    }
  }

  return { customCommands, builtinOverrides };
}

export function countModifiedBuiltins(config?: CommandPaletteConfig | null): {
  hiddenCount: number;
  customizedCount: number;
  totalAffected: number;
} {
  const overrides = config?.builtinOverrides ?? {};
  let hiddenCount = 0;
  let customizedCount = 0;
  let totalAffected = 0;
  for (const ov of Object.values(overrides)) {
    if (!ov) continue;
    const isHidden = Boolean(ov.hidden);
    const isCustomized = Boolean(ov.label || ov.hint || typeof ov.waterMl === 'number');
    if (isHidden) hiddenCount += 1;
    if (isCustomized && !isHidden) customizedCount += 1;
    if (isHidden || isCustomized) totalAffected += 1;
  }
  return { hiddenCount, customizedCount, totalAffected };
}
