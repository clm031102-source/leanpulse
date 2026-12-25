import { useEffect, useMemo, useState, type ComponentType } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Camera,
  Check,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  LayoutDashboard,
  Moon,
  Navigation,
  Pencil,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import { minutesOfDay } from '@/lib/clock';
import { guessMealType } from '@/lib/dayClock';
import { useHealthStore } from '@/store/useHealthStore';
import { askForPhotos } from '@/store/usePhotos';
import {
  buildAutoHintForCustomCommand,
  countModifiedBuiltins,
  getNavigateTargetLabel,
  normalizeCommandPaletteConfig,
  type CustomCommandKind,
  type CustomCommandTarget,
  type CustomPaletteCommand,
  type CustomPaletteCommandDraft,
} from '@/lib/commandShortcuts';
import { isEnglishLocale, tr } from '@/lib/i18n';
import { useLayer } from '@/lib/layers';
import type { ExerciseCategory, MealType } from '@/types/health';

interface BuiltinCommandDef {
  id: string;
  defaultLabel: string;
  defaultHint: string;
  icon: ComponentType<{ className?: string }>;
  supportsWaterMl?: boolean;
  run: (waterMlOverride?: number) => void;
}

interface ResolvedPaletteRow {
  id: string;
  source: 'custom' | 'builtin';
  label: string;
  hint: string;
  tag?: string;
  customized?: boolean;
  icon: ComponentType<{ className?: string }>;
  customData?: CustomPaletteCommand;
  builtinData?: BuiltinCommandDef;
  run: () => void;
}

type EditorMode =
  | { type: 'none' }
  | { type: 'add-custom'; initialLabel?: string }
  | { type: 'edit-custom'; command: CustomPaletteCommand }
  | { type: 'edit-builtin'; builtin: BuiltinCommandDef };

const WATER_PRESETS = [250, 350, 500, 750];
const STEP_PRESETS = [1000, 2000, 3000, 5000];

const NAV_TARGETS: CustomCommandTarget[] = [
  'ai',
  'dashboard',
  'diary',
  'trends',
  'habits',
  'plan',
  'modal-food',
  'modal-weigh',
  'modal-ai-shot',
  'modal-updater',
];

function getCustomCommandIcon(kind: CustomCommandKind): ComponentType<{ className?: string }> {
  switch (kind) {
    case 'log-food':
      return Utensils;
    case 'add-water':
      return Droplets;
    case 'add-steps':
      return Footprints;
    case 'log-exercise':
      return Dumbbell;
    case 'navigate':
      return Navigation;
  }
}

function createInitialCustomDraft(initialLabel = ''): CustomPaletteCommandDraft {
  return {
    kind: 'log-food',
    label: initialLabel,
    hint: '',
    tag: '',
    mealType: 'lunch',
    foodName: initialLabel,
    grams: 100,
    calories: 250,
    protein: 22,
    carbs: 20,
    fat: 6,
    waterMl: 500,
    deltaSteps: 2000,
    exerciseName: '',
    durationMin: 30,
    caloriesBurned: 220,
    exerciseCategory: 'cardio',
    target: 'ai',
  };
}

export function CommandPalette() {
  const open = useHealthStore((s) => s.commandPaletteOpen);
  const setOpen = useHealthStore((s) => s.setCommandPaletteOpen);
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const isEn = isEnglishLocale(locale);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const setQuickFoodMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const setIphoneGuideOpen = useHealthStore((s) => s.setIphoneGuideOpen);
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const addExerciseLog = useHealthStore((s) => s.addExerciseLog);
  const addWater = useHealthStore((s) => s.addWater);
  const setStepsForDate = useHealthStore((s) => s.setStepsForDate);
  const dailySteps = useHealthStore((s) => s.dailySteps);
  const customFoods = useHealthStore((s) => s.customFoods);
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const toggleTheme = useHealthStore((s) => s.toggleTheme);
  const theme = useHealthStore((s) => s.preferences.theme);
  const fastingSessions = useHealthStore((s) => s.fastingSessions);
  const startFasting = useHealthStore((s) => s.startFasting);
  const stopFasting = useHealthStore((s) => s.stopFasting);
  const showToast = useHealthStore((s) => s.showToast);
  const openQuickLog = useHealthStore((s) => s.openQuickLog);

  const rawPaletteConfig = useHealthStore((s) => s.commandPaletteConfig);
  const addCustomCommand = useHealthStore((s) => s.addCustomCommand);
  const updateCustomCommand = useHealthStore((s) => s.updateCustomCommand);
  const deleteCustomCommand = useHealthStore((s) => s.deleteCustomCommand);
  const moveCustomCommand = useHealthStore((s) => s.moveCustomCommand);
  const updateBuiltinCommand = useHealthStore((s) => s.updateBuiltinCommand);
  const resetBuiltinCommand = useHealthStore((s) => s.resetBuiltinCommand);
  const resetAllBuiltinCommands = useHealthStore((s) => s.resetAllBuiltinCommands);

  const paletteConfig = useMemo(
    () => normalizeCommandPaletteConfig(rawPaletteConfig),
    [rawPaletteConfig],
  );
  const modifiedStats = useMemo(() => countModifiedBuiltins(paletteConfig), [paletteConfig]);

  const [query, setQuery] = useState('');
  const [manageMode, setManageMode] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [editor, setEditor] = useState<EditorMode>({ type: 'none' });

  // Custom command editor form state
  const [draft, setDraft] = useState<CustomPaletteCommandDraft>(() => createInitialCustomDraft());
  const [formError, setFormError] = useState('');

  // Built-in command editor form state
  const [builtinLabel, setBuiltinLabel] = useState('');
  const [builtinHint, setBuiltinHint] = useState('');
  const [builtinWaterMl, setBuiltinWaterMl] = useState(350);

  const activeFast = fastingSessions.find((f) => f.endAt === null);

  const builtinDefs: BuiltinCommandDef[] = useMemo(
    () => [
      {
        id: 'log-food',
        defaultLabel: tr(locale, '翻食物库', 'Browse foods'),
        defaultHint: tr(locale, '按分类找，或照着包装抄', 'By category, or copy a label'),
        icon: Utensils,
        run: () => setQuickFoodMeal(guessMealType(minutesOfDay(new Date()))),
      },
      {
        id: 'log-weight',
        defaultLabel: tr(locale, '记体重', 'Weigh in'),
        defaultHint: tr(locale, '早上空腹最准', 'Best before breakfast'),
        icon: Scale,
        run: () => setQuickWeighOpen(true),
      },
      {
        id: 'add-water-350',
        defaultLabel: tr(locale, '喝水 +350 ml', 'Water +350 ml'),
        defaultHint: tr(locale, '点一下就记', 'Logs at once'),
        icon: Droplets,
        supportsWaterMl: true,
        run: (ml) => addWater(selectedDate, ml ?? 350),
      },
      {
        id: 'ai-assistant-tab',
        defaultLabel: tr(locale, '拍照或问 AI', 'Photo or question for AI'),
        defaultHint: tr(locale, '一次最多 9 张图', 'Up to 9 photos at once'),
        icon: Camera,
        run: () => setActiveTab('ai'),
      },
      {
        id: 'toggle-fast',
        defaultLabel: activeFast ? tr(locale, '结束断食计时', 'End the fast') : tr(locale, '开始断食计时', 'Start a fast'),
        defaultHint: tr(locale, '不计时也行，会按吃饭时间自动算', 'Optional: meal times already track it'),
        icon: Timer,
        run: () => (activeFast ? stopFasting() : startFasting()),
      },
      {
        id: 'nav-dashboard',
        defaultLabel: tr(locale, '今天', 'Today'),
        defaultHint: tr(locale, '还能吃多少', 'What is left to eat'),
        icon: LayoutDashboard,
        run: () => setActiveTab('dashboard'),
      },
      {
        id: 'nav-diary',
        defaultLabel: tr(locale, '饮食和运动', 'Food and exercise'),
        defaultHint: tr(locale, '这一天、我的食物、断食', 'The day, my foods, fasting'),
        icon: Activity,
        run: () => setActiveTab('diary'),
      },
      {
        id: 'nav-trends',
        defaultLabel: tr(locale, '趋势', 'Trends'),
        defaultHint: tr(locale, '体重、饮食、围度、如果换个吃法', 'Weight, food, body, what if'),
        icon: BarChart3,
        run: () => setActiveTab('trends'),
      },
      {
        id: 'nav-habits',
        defaultLabel: tr(locale, '坚持', 'Streaks'),
        defaultHint: tr(locale, '每天的样子、习惯、海报', 'Day wall, habits, poster'),
        icon: Flame,
        run: () => setActiveTab('habits'),
      },
      {
        id: 'nav-plan',
        defaultLabel: tr(locale, '方案和数据', 'Plan and data'),
        defaultHint: tr(locale, '目标、每周怎么分、同步和备份', 'Goal, weekly split, sync and backup'),
        icon: SlidersHorizontal,
        run: () => setActiveTab('plan'),
      },
      {
        id: 'iphone-install',
        defaultLabel: tr(locale, '手机和电脑版', 'Phone and desktop apps'),
        defaultHint: tr(locale, '下载，看有没有新版本', 'Download and check for updates'),
        icon: Smartphone,
        run: () => setIphoneGuideOpen(true),
      },
      {
        id: 'toggle-theme',
        defaultLabel: theme === 'dark' ? tr(locale, '换成浅色', 'Light theme') : tr(locale, '换成深色', 'Dark theme'),
        defaultHint: theme === 'dark' ? tr(locale, '葱白', 'Scallion') : tr(locale, '茄紫', 'Aubergine'),
        icon: theme === 'dark' ? Sun : Moon,
        run: () => toggleTheme(),
      },
    ],
    [
      activeFast,
      addWater,
      locale,
      selectedDate,
      setActiveTab,
      setIphoneGuideOpen,
      setQuickFoodMeal,
      setQuickWeighOpen,
      startFasting,
      stopFasting,
      theme,
      toggleTheme,
    ],
  );

  const rows: ResolvedPaletteRow[] = useMemo(() => {
    const executeCustom = (cmd: CustomPaletteCommand) => {
      if (cmd.kind === 'log-food') {
        const grams = cmd.grams ?? 100;
        addFoodLog({
          date: selectedDate,
          mealType: cmd.mealType ?? 'lunch',
          name: cmd.foodName || cmd.label,
          grams,
          servingLabel: `${grams}g`,
          calories: cmd.calories ?? 250,
          protein: cmd.protein ?? 20,
          carbs: cmd.carbs ?? 20,
          fat: cmd.fat ?? 5,
          fiber: 0,
        });
        return;
      }
      if (cmd.kind === 'add-water') {
        addWater(selectedDate, cmd.waterMl ?? 500);
        return;
      }
      if (cmd.kind === 'add-steps') {
        const prev = dailySteps[selectedDate] ?? 0;
        const delta = cmd.deltaSteps ?? 2000;
        setStepsForDate(selectedDate, prev + delta);
        showToast(
          isEn
            ? `Added +${delta} steps (today: ${prev + delta})`
            : `步数已 +${delta}（今日累计 ${prev + delta} 步）`,
          () => setStepsForDate(selectedDate, prev),
        );
        return;
      }
      if (cmd.kind === 'log-exercise') {
        const durationMin = cmd.durationMin ?? 30;
        const caloriesBurned = cmd.caloriesBurned ?? 220;
        const estMet = Math.max(1.5, Math.round((caloriesBurned / Math.max(1, durationMin)) * 10) / 10);
        addExerciseLog({
          date: selectedDate,
          name: cmd.exerciseName || cmd.label,
          category: cmd.exerciseCategory ?? 'cardio',
          durationMin,
          met: estMet,
          caloriesBurned,
                  });
        return;
      }
      const target = cmd.target ?? 'dashboard';
      if (target === 'modal-food') setQuickFoodMeal(guessMealType(minutesOfDay(new Date())));
      else if (target === 'modal-weigh') setQuickWeighOpen(true);
      else if (target === 'modal-ai-shot') askForPhotos();
      else if (target === 'modal-updater') setIphoneGuideOpen(true);
      else setActiveTab(target);
    };

    const customRows: ResolvedPaletteRow[] = paletteConfig.customCommands.map((cmd) => ({
      id: cmd.id,
      source: 'custom',
      label: cmd.label,
      hint: cmd.hint || buildAutoHintForCustomCommand(cmd, isEn),
      tag: cmd.tag,
      icon: getCustomCommandIcon(cmd.kind),
      customData: cmd,
      run: () => executeCustom(cmd),
    }));

    const builtinRows: ResolvedPaletteRow[] = [];
    for (const def of builtinDefs) {
      const ov = paletteConfig.builtinOverrides[def.id];
      if (ov?.hidden) continue;
      const waterMl = def.supportsWaterMl ? (ov?.waterMl ?? 350) : undefined;
      const defaultWaterLabel =
        def.supportsWaterMl && waterMl && waterMl !== 350
          ? isEn
            ? `Water +${waterMl} ml`
            : `喝水 +${waterMl} ml`
          : def.defaultLabel;

      builtinRows.push({
        id: def.id,
        source: 'builtin',
        label: ov?.label || defaultWaterLabel,
        hint: ov?.hint || def.defaultHint,
        customized: Boolean(ov && (ov.label || ov.hint || typeof ov.waterMl === 'number')),
        icon: def.icon,
        builtinData: def,
        run: () => def.run(waterMl),
      });
    }

    return [...customRows, ...builtinRows];
  }, [
    addExerciseLog,
    addFoodLog,
    addWater,
    builtinDefs,
    dailySteps,
    isEn,
    paletteConfig,
    selectedDate,
    setActiveTab,
    setIphoneGuideOpen,
    setQuickFoodMeal,
    setQuickWeighOpen,
    setStepsForDate,
    showToast,
  ]);

  const filtered = useMemo(() => {
    const raw = query.trim();
    const q = raw.toLowerCase();
    if (!q) return rows;
    const hits = rows.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.hint.toLowerCase().includes(q) ||
        (a.tag && a.tag.toLowerCase().includes(q)),
    );
    if (manageMode) return hits;
    // Anything typed here can also be a meal: hand the sentence to the log sheet
    const asLog: ResolvedPaletteRow = {
      id: 'log-text',
      source: 'builtin',
      label: isEn ? `Log “${raw}”` : `记下“${raw}”`,
      hint: isEn ? 'Food, water, exercise or weight' : '吃的、喝水、运动、体重都行',
      icon: Pencil,
      run: () => openQuickLog({ text: raw }),
    };
    return [...hits, asLog];
  }, [rows, query, manageMode, isEn, openQuickLog]);

  const safeActiveIndex = filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  const openAddForm = (initialLabel = '') => {
    setFormError('');
    setDraft(createInitialCustomDraft(initialLabel));
    setEditor({ type: 'add-custom', initialLabel });
  };

  const openEditCustomForm = (cmd: CustomPaletteCommand) => {
    setFormError('');
    const isAutoHint =
      cmd.hint === buildAutoHintForCustomCommand(cmd, false) ||
      cmd.hint === buildAutoHintForCustomCommand(cmd, true);
    setDraft({
      kind: cmd.kind,
      label: cmd.label,
      hint: isAutoHint ? '' : cmd.hint,
      tag: cmd.tag ?? '',
      mealType: cmd.mealType ?? 'lunch',
      foodName: cmd.foodName ?? cmd.label,
      grams: cmd.grams ?? 100,
      calories: cmd.calories ?? 250,
      protein: cmd.protein ?? 20,
      carbs: cmd.carbs ?? 20,
      fat: cmd.fat ?? 5,
      waterMl: cmd.waterMl ?? 500,
      deltaSteps: cmd.deltaSteps ?? 2000,
      exerciseName: cmd.exerciseName ?? cmd.label,
      durationMin: cmd.durationMin ?? 30,
      caloriesBurned: cmd.caloriesBurned ?? 220,
      exerciseCategory: cmd.exerciseCategory ?? 'cardio',
      target: cmd.target ?? 'ai',
    });
    setEditor({ type: 'edit-custom', command: cmd });
  };

  const openEditBuiltinForm = (def: BuiltinCommandDef) => {
    const ov = paletteConfig.builtinOverrides[def.id];
    setFormError('');
    setBuiltinLabel(ov?.label ?? def.defaultLabel);
    setBuiltinHint(ov?.hint ?? def.defaultHint);
    setBuiltinWaterMl(ov?.waterMl ?? 350);
    setEditor({ type: 'edit-builtin', builtin: def });
  };

  const handleSaveCustom = () => {
    if (!draft.label.trim()) {
      setFormError(isEn ? 'Please enter a command title' : '请先填写快捷指令名称');
      return;
    }
    if (editor.type === 'edit-custom') {
      updateCustomCommand(editor.command.id, draft);
    } else {
      addCustomCommand(draft);
    }
    setEditor({ type: 'none' });
    setQuery('');
    setActiveIndex(0);
  };

  const handleSaveBuiltin = () => {
    if (editor.type !== 'edit-builtin') return;
    const def = editor.builtin;
    const trimmedLabel = builtinLabel.trim();
    const trimmedHint = builtinHint.trim();
    if (!trimmedLabel) {
      setFormError(isEn ? 'Title cannot be empty' : '显示名称不能为空');
      return;
    }
    updateBuiltinCommand(
      def.id,
      {
        label: trimmedLabel === def.defaultLabel ? '' : trimmedLabel,
        hint: trimmedHint === def.defaultHint ? '' : trimmedHint,
        waterMl: def.supportsWaterMl ? builtinWaterMl : undefined,
      },
      def.defaultLabel,
    );
    setEditor({ type: 'none' });
  };

  const handleDeleteRow = (row: ResolvedPaletteRow) => {
    if (row.source === 'custom') {
      deleteCustomCommand(row.id);
    } else if (row.builtinData) {
      updateBuiltinCommand(row.id, { hidden: true }, row.label);
    }
  };

  const handlePickCustomFood = (foodId: string) => {
    const food = customFoods.find((f) => f.id === foodId);
    if (!food) return;
    const g = food.defaultServingGrams || 100;
    const factor = g / 100;
    setDraft((prev) => ({
      ...prev,
      label: prev.label.trim() ? prev.label : `${food.name} (${g}g)`,
      foodName: food.name,
      grams: g,
      calories: Math.round(food.caloriesPer100g * factor),
      protein: Math.round(food.proteinPer100g * factor * 10) / 10,
      carbs: Math.round(food.carbsPer100g * factor * 10) / 10,
      fat: Math.round(food.fatPer100g * factor * 10) / 10,
    }));
  };

  useLayer(open, () => (editor.type !== 'none' ? setEditor({ type: 'none' }) : setOpen(false)));

  // Keyboard navigation (Escape, ArrowUp, ArrowDown, Enter) — note Ctrl+K is handled globally in ShortcutsHandler
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (editor.type !== 'none') {
          setEditor({ type: 'none' });
        } else {
          setOpen(false);
        }
        return;
      }
      if (editor.type !== 'none') return;

      if (e.key === 'ArrowDown' && filtered.length > 0) {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      } else if (e.key === 'ArrowUp' && filtered.length > 0) {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      } else if (e.key === 'Enter' && filtered.length > 0) {
        const target = e.target as HTMLElement | null;
        if (target && target.tagName === 'BUTTON') return;
        e.preventDefault();
        const selected = filtered[safeActiveIndex];
        if (selected) {
          selected.run();
          setQuery('');
          setOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editor.type, filtered, open, safeActiveIndex, setOpen]);

  if (!open) return null;

  const customCount = paletteConfig.customCommands.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#170b16]/65 px-3 pt-10 sm:px-4 sm:pt-[12vh]"
      onClick={() => setOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr(locale, '找功能或直接记', 'Find or log')}
        className="sheet-up flex max-h-[76vh] w-full max-w-xl flex-col overflow-hidden rounded-[28px] bg-panel"
        onClick={(e) => e.stopPropagation()}
      >
        {editor.type === 'none' ? (
          <>
            {/* Top Search + CRUD Toolbar */}
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-ink-3" />
              <input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder={tr(
                  locale,
                  '找功能，或直接写吃了什么',
                  'Find something, or type what you ate',
                )}
                className="lp-inline min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-3"
              />
              {manageMode && (
                <Button size="sm" onClick={() => openAddForm(query.trim())}>
                  {tr(locale, '加一条', 'Add')}
                </Button>
              )}
              <Button size="sm" variant={manageMode ? 'subtle' : 'ghost'} onClick={() => setManageMode((v) => !v)}>
                {manageMode ? tr(locale, '好了', 'Done') : tr(locale, '整理', 'Edit')}
              </Button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={tr(locale, '关闭', 'Close')}
                className="-mr-1 shrink-0 cursor-pointer rounded-full p-2 text-ink-3 transition hover:bg-ink/8 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Command List */}
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-2">{tr(locale, '没有这个功能', 'Nothing by that name')}</p>
              ) : (
                <div className="space-y-1">
                  {filtered.map((item, idx) => {
                    const Icon = item.icon;
                    const isSelected = idx === safeActiveIndex;
                    const customIdx =
                      item.source === 'custom'
                        ? paletteConfig.customCommands.findIndex((c) => c.id === item.id)
                        : -1;

                    return (
                      <div
                        key={item.id}
                        onMouseEnter={() => setActiveIndex(idx)}
                        className={`group flex items-center gap-1.5 rounded-2xl px-2 py-1 ${
                          isSelected ? 'bg-ink/8' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            item.run();
                            setQuery('');
                            setOpen(false);
                          }}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg px-1 py-1 text-left"
                        >
<Icon className="ml-1 h-[18px] w-[18px] shrink-0 text-ink-2" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-medium text-ink">
                                {item.label}
                              </span>
                              {item.tag && (
                                <span className="hidden shrink-0 text-xs text-ink-3 sm:inline">
                                  {item.tag}
                                </span>
                              )}
                            </div>
                            <div className="truncate text-xs text-ink-3">
                              {item.hint}
                            </div>
                          </div>
                        </button>

                        {/* Row Edit / Delete / Reorder Actions */}
                        {manageMode && (
                        <div className="flex shrink-0 items-center gap-1">
                          {item.source === 'custom' && (
                            <>
                              <button
                                type="button"
                                disabled={customIdx <= 0}
                                onClick={() => moveCustomCommand(item.id, 'up')}
                                aria-label={tr(locale, '上移指令', 'Move command up')}
                                title={tr(locale, '上移', 'Move up')}
                                className="cursor-pointer rounded-lg p-1.5 text-ink-3 transition hover:bg-canvas hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={customIdx < 0 || customIdx >= customCount - 1}
                                onClick={() => moveCustomCommand(item.id, 'down')}
                                aria-label={tr(locale, '下移指令', 'Move command down')}
                                title={tr(locale, '下移', 'Move down')}
                                className="cursor-pointer rounded-lg p-1.5 text-ink-3 transition hover:bg-canvas hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (item.source === 'custom' && item.customData) {
                                openEditCustomForm(item.customData);
                              } else if (item.builtinData) {
                                openEditBuiltinForm(item.builtinData);
                              }
                            }}
                            aria-label={tr(locale, `编辑 ${item.label}`, `Edit ${item.label}`)}
                            title={tr(locale, '编辑', 'Edit')}
                            className={`cursor-pointer rounded-lg p-1.5 transition hover:bg-yolk/18 hover:text-yolk-t ${
                              manageMode
                                ? 'text-ink-2'
                                : 'text-ink-3 opacity-75 group-hover:opacity-100'
                            }`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(item)}
                            aria-label={tr(locale, `删除 ${item.label}`, `Delete ${item.label}`)}
                            title={tr(locale, '删除', 'Delete')}
                            className={`cursor-pointer rounded-lg p-1.5 transition hover:bg-chili/18 hover:text-chili-t ${
                              manageMode
                                ? 'text-chili-t'
                                : 'text-ink-3 opacity-75 group-hover:opacity-100'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {modifiedStats.totalAffected > 0 && manageMode && (
              <div className="border-t border-line px-4 py-2.5">
                <Button size="sm" variant="ghost" className="-ml-3.5" onClick={resetAllBuiltinCommands}>
                  {tr(locale, `把改过的 ${modifiedStats.totalAffected} 条恢复原样`, `Restore ${modifiedStats.totalAffected} changed`)}
                </Button>
              </div>
            )}
          </>
        ) : editor.type === 'edit-builtin' ? (
          /* Built-in Command Editor */
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditor({ type: 'none' })}
                  className="cursor-pointer rounded-lg p-1 text-ink-3 transition hover:bg-canvas hover:text-ink"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <span className="text-sm font-semibold text-ink">
                  {tr(locale, '改这一条', 'Edit')}
                </span>
              </div>
              
            </div>

            <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4">
              <div className="rounded-xl bg-canvas px-3 py-2 text-xs text-ink-3">
                {tr(locale, '原来叫：', 'Original: ')}
                <span className="font-medium text-ink-2">
                  {editor.builtin.defaultLabel}
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-ink-2">
                  {tr(locale, '名字', 'Name')}
                </label>
                <input
                  autoFocus
                  value={builtinLabel}
                  onChange={(e) => {
                    setBuiltinLabel(e.target.value);
                    setFormError('');
                  }}
                  className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-yolk outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-ink-2">
                  {tr(locale, '说明', 'Note')}
                </label>
                <input
                  value={builtinHint}
                  onChange={(e) => setBuiltinHint(e.target.value)}
                  className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-yolk outline-none"
                />
              </div>

              {editor.builtin.supportsWaterMl && (
                <div className="space-y-2">
                  <label className="text-xs font-medium text-ink-2">
                    {tr(locale, '每次记多少毫升', 'Amount per tap')}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {WATER_PRESETS.map((ml) => (
                      <button
                        key={ml}
                        type="button"
                        onClick={() => {
                          setBuiltinWaterMl(ml);
                          if (builtinLabel.includes('ml')) {
                            setBuiltinLabel(
                              isEn ? `Water +${ml} ml` : `喝水 +${ml} ml`,
                            );
                          }
                        }}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          builtinWaterMl === ml
                            ? 'border-yolk bg-yolk/18 text-yolk-t'
                            : 'border-line text-ink-2 hover:bg-canvas'
                        }`}
                      >
                        +{ml} ml
                      </button>
                    ))}
                    <input
                      type="number"
                      min={50}
                      max={3000}
                      step={50}
                      value={builtinWaterMl}
                      onChange={(e) => setBuiltinWaterMl(Number(e.target.value) || 350)}
                      className="w-24 rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs text-ink focus:border-yolk outline-none"
                    />
                  </div>
                </div>
              )}

              {formError && <p className="text-xs text-chili-t">{formError}</p>}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
              <div>
                {paletteConfig.builtinOverrides[editor.builtin.id] && (
                  <button
                    type="button"
                    onClick={() => {
                      resetBuiltinCommand(editor.builtin.id);
                      setEditor({ type: 'none' });
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-brine-t transition hover:bg-brine/15"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {tr(locale, '恢复原样', 'Restore')}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditor({ type: 'none' })}
                  className="cursor-pointer rounded-xl border border-line px-3.5 py-1.5 text-xs font-medium text-ink-2 transition hover:bg-canvas"
                >
                  {tr(locale, '取消', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleSaveBuiltin}
                  className="cursor-pointer rounded-xl bg-yolk px-4 py-1.5 text-xs font-semibold text-on-yolk transition hover:brightness-105"
                >
                  {tr(locale, '保存', 'Save')}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Add / Edit Custom Command Form */
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditor({ type: 'none' })}
                  className="cursor-pointer rounded-lg p-1 text-ink-3 transition hover:bg-canvas hover:text-ink"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <Sparkles className="h-4 w-4 text-ink-3" />
                <span className="text-sm font-semibold text-ink">
                  {editor.type === 'edit-custom'
                    ? tr(locale, '改这一条', 'Edit')
                    : tr(locale, '加一条自己的', 'New shortcut')}
                </span>
              </div>
              
            </div>

            <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4">
              {/* Action Type Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-ink-2">
                  {tr(locale, '点了以后做什么', 'What it does')}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { kind: 'log-food', label: tr(locale, '记吃的', 'Log food'), icon: Utensils },
                      { kind: 'add-water', label: tr(locale, '记喝水', 'Add water'), icon: Droplets },
                      { kind: 'add-steps', label: tr(locale, '加步数', 'Add steps'), icon: Footprints },
                      { kind: 'log-exercise', label: tr(locale, '记运动', 'Log exercise'), icon: Dumbbell },
                      { kind: 'navigate', label: tr(locale, '打开页面', 'Open a page'), icon: Navigation },
                    ] as const
                  ).map((opt) => {
                    const OptIcon = opt.icon;
                    const active = draft.kind === opt.kind;
                    return (
                      <button
                        key={opt.kind}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, kind: opt.kind }))}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                          active
                            ? 'border-yolk bg-yolk/18 text-yolk-t'
                            : 'border-line text-ink-2 hover:bg-canvas'
                        }`}
                      >
                        <OptIcon className="h-3.5 w-3.5" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title + Short Tag */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-medium text-ink-2">
                    {tr(locale, '名字', 'Name')}
                  </label>
                  <input
                    autoFocus
                    value={draft.label}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => ({ ...prev, label: val }));
                      setFormError('');
                    }}
                    placeholder={
                      draft.kind === 'log-food'
                        ? tr(locale, '午饭那袋鸡胸肉丸', 'Usual lunch')
                        : draft.kind === 'add-water'
                          ? tr(locale, '大水壶 +500ml', 'Big bottle +500ml')
                          : draft.kind === 'add-steps'
                            ? tr(locale, '午休散步 2000 步', 'Lunch walk')
                            : draft.kind === 'log-exercise'
                              ? tr(locale, '晚上慢跑 30 分钟', 'Evening run')
                              : tr(locale, '去 AI 助手', 'AI helper')
                    }
                    className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-3 focus:border-yolk outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-ink-2">
                    {tr(locale, '别名，好搜', 'Search word')}
                  </label>
                  <input
                    value={draft.tag ?? ''}
                    onChange={(e) => setDraft((prev) => ({ ...prev, tag: e.target.value }))}
                    placeholder={tr(locale, '鸡丸', 'coffee')}
                    className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-3 focus:border-yolk outline-none"
                  />
                </div>
              </div>

              {/* Kind-specific payloads */}
              {draft.kind === 'log-food' && (
                <div className="space-y-3 rounded-xl border border-line bg-canvas/50 p-3">
                  {customFoods.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-3">
                        {tr(locale, '从我加的食物里选', 'Pick from my foods')}
                      </label>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) handlePickCustomFood(e.target.value);
                        }}
                        className="w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-yolk outline-none"
                      >
                        <option value="">
                          {tr(locale, '不选', 'None')}
                        </option>
                        {customFoods.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name} ({f.defaultServingGrams}g,{' '}
                            {Math.round((f.caloriesPer100g * f.defaultServingGrams) / 100)} kcal)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-3">
                        {tr(locale, '餐次', 'Meal')}
                      </label>
                      <select
                        value={draft.mealType ?? 'lunch'}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, mealType: e.target.value as MealType }))
                        }
                        className="w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-yolk outline-none"
                      >
                        <option value="breakfast">{tr(locale, '早餐', 'Breakfast')}</option>
                        <option value="lunch">{tr(locale, '午餐', 'Lunch')}</option>
                        <option value="dinner">{tr(locale, '晚餐', 'Dinner')}</option>
                        <option value="snack">{tr(locale, '加餐', 'Snack')}</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-3">
                        {tr(locale, '食物名', 'Food name')}
                      </label>
                      <input
                        value={draft.foodName ?? ''}
                        onChange={(e) => setDraft((prev) => ({ ...prev, foodName: e.target.value }))}
                        placeholder={tr(locale, '不填就用上面的名字', 'Same as name')}
                        className="w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-yolk outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-3">
                        {tr(locale, '重量 (g)', 'Weight (g)')}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={3000}
                        value={draft.grams ?? 100}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, grams: Number(e.target.value) || 0 }))
                        }
                        className="w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-yolk outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-3">
                        {tr(locale, '热量 (kcal)', 'Calories')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={draft.calories ?? 250}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, calories: Number(e.target.value) || 0 }))
                        }
                        className="w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-yolk outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-3">
                        {tr(locale, '蛋白质 (g)', 'Protein (g)')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        step={0.5}
                        value={draft.protein ?? 20}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, protein: Number(e.target.value) || 0 }))
                        }
                        className="w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-yolk outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-3">
                        {tr(locale, '碳水 (g)', 'Carbs (g)')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        step={0.5}
                        value={draft.carbs ?? 20}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, carbs: Number(e.target.value) || 0 }))
                        }
                        className="w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-yolk outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-3">
                        {tr(locale, '脂肪 (g)', 'Fat (g)')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        step={0.5}
                        value={draft.fat ?? 5}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, fat: Number(e.target.value) || 0 }))
                        }
                        className="w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-yolk outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {draft.kind === 'add-water' && (
                <div className="space-y-2 rounded-xl border border-line bg-canvas/50 p-3">
                  <label className="text-xs font-medium text-ink-3">
                    {tr(locale, '单次补水量 (ml)', 'Water Volume (ml)')}
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {WATER_PRESETS.map((ml) => (
                      <button
                        key={ml}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, waterMl: ml }))}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          draft.waterMl === ml
                            ? 'border-yolk bg-yolk/18 text-yolk-t'
                            : 'border-line text-ink-2 hover:bg-panel'
                        }`}
                      >
                        +{ml} ml
                      </button>
                    ))}
                    <input
                      type="number"
                      min={50}
                      max={3000}
                      step={50}
                      value={draft.waterMl ?? 500}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, waterMl: Number(e.target.value) || 500 }))
                      }
                      className="w-24 rounded-lg border border-line bg-panel px-2.5 py-1 text-xs text-ink focus:border-yolk outline-none"
                    />
                  </div>
                </div>
              )}

              {draft.kind === 'add-steps' && (
                <div className="space-y-2 rounded-xl border border-line bg-canvas/50 p-3">
                  <label className="text-xs font-medium text-ink-3">
                    {tr(locale, '单次叠加步数', 'Steps to Add')}
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {STEP_PRESETS.map((steps) => (
                      <button
                        key={steps}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, deltaSteps: steps }))}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          draft.deltaSteps === steps
                            ? 'border-yolk bg-yolk/18 text-yolk-t'
                            : 'border-line text-ink-2 hover:bg-panel'
                        }`}
                      >
                        +{steps}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={100}
                      max={50000}
                      step={500}
                      value={draft.deltaSteps ?? 2000}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          deltaSteps: Number(e.target.value) || 2000,
                        }))
                      }
                      className="w-24 rounded-lg border border-line bg-panel px-2.5 py-1 text-xs text-ink focus:border-yolk outline-none"
                    />
                  </div>
                </div>
              )}

              {draft.kind === 'log-exercise' && (
                <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-line bg-canvas/50 p-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-ink-3">
                      {tr(locale, '运动名称', 'Activity Name')}
                    </label>
                    <input
                      value={draft.exerciseName ?? ''}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, exerciseName: e.target.value }))
                      }
                      placeholder={tr(locale, '留空默认用指令名', 'Defaults to title')}
                      className="w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-yolk outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-ink-3">
                      {tr(locale, '类型', 'Category')}
                    </label>
                    <select
                      value={draft.exerciseCategory ?? 'cardio'}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          exerciseCategory: e.target.value as ExerciseCategory,
                        }))
                      }
                      className="w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-yolk outline-none"
                    >
                      <option value="cardio">{tr(locale, '有氧训练', 'Cardio')}</option>
                      <option value="strength">{tr(locale, '力量抗阻', 'Strength')}</option>
                      <option value="hiit">HIIT</option>
                      <option value="walking">{tr(locale, '日常快走', 'Walking')}</option>
                      <option value="sport">{tr(locale, '球类/其他', 'Sports')}</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-ink-3">
                      {tr(locale, '时长 (分钟)', 'Duration (min)')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={360}
                      value={draft.durationMin ?? 30}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          durationMin: Number(e.target.value) || 30,
                        }))
                      }
                      className="w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-yolk outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-ink-3">
                      {tr(locale, '消耗热量 (kcal)', 'Calories Burned')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={3000}
                      value={draft.caloriesBurned ?? 220}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          caloriesBurned: Number(e.target.value) || 200,
                        }))
                      }
                      className="w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-yolk outline-none"
                    />
                  </div>
                </div>
              )}

              {draft.kind === 'navigate' && (
                <div className="space-y-1.5 rounded-xl border border-line bg-canvas/50 p-3">
                  <label className="text-xs font-medium text-ink-3">
                    {tr(locale, '跳转目标页面或功能弹窗', 'Destination Tab or Modal')}
                  </label>
                  <select
                    value={draft.target ?? 'ai'}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        target: e.target.value as CustomCommandTarget,
                      }))
                    }
                    className="w-full rounded-lg border border-line bg-panel px-2.5 py-2 text-xs text-ink focus:border-yolk outline-none"
                  >
                    {NAV_TARGETS.map((t) => (
                      <option key={t} value={t}>
                        {getNavigateTargetLabel(t, isEn)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Optional Hint */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink-2">
                  {tr(locale, '副标题说明（留空自动生成）', 'Description (auto-generated if blank)')}
                </label>
                <input
                  value={draft.hint}
                  onChange={(e) => setDraft((prev) => ({ ...prev, hint: e.target.value }))}
                  placeholder={buildAutoHintForCustomCommand(draft, isEn)}
                  className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-3 focus:border-yolk outline-none"
                />
              </div>

              {formError && <p className="text-xs text-chili-t">{formError}</p>}
            </div>

            {/* Form Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
              <button
                type="button"
                onClick={() => setEditor({ type: 'none' })}
                className="cursor-pointer rounded-xl border border-line px-3.5 py-1.5 text-xs font-medium text-ink-2 transition hover:bg-canvas"
              >
                {tr(locale, '返回列表', 'Back')}
              </button>
              <button
                type="button"
                onClick={handleSaveCustom}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-yolk px-4 py-1.5 text-xs font-semibold text-on-yolk transition hover:brightness-105"
              >
                <Check className="h-3.5 w-3.5" />
                {editor.type === 'edit-custom'
                  ? tr(locale, '保存修改', 'Save Changes')
                  : tr(locale, '确认新增', 'Add Command')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
