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
  Plus,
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
} from 'lucide-react';
import { useHealthStore } from '@/store/useHealthStore';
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
  const setAiScreenshotOpen = useHealthStore((s) => s.setAiScreenshotOpen);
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
        id: 'ai-assistant-tab',
        defaultLabel: tr(
          locale,
          '打开 · AI 减脂智能助手（多图识图 + 私人问答）',
          'Open · AI Fat-Loss Coach (Multi-Photo + Chat)',
        ),
        defaultHint: tr(
          locale,
          '一次连发 1~9 张图自动标号，也支持随时问减脂与配餐',
          'Send 1–9 meal/label photos at once or ask nutrition questions',
        ),
        icon: Camera,
        run: () => setActiveTab('ai'),
      },
      {
        id: 'ai-screenshot',
        defaultLabel: tr(
          locale,
          '快速单图弹窗识图 (DeepSeek Vision)',
          'Quick Single-Photo Vision Modal (DeepSeek)',
        ),
        defaultHint: tr(locale, '单张截图快捷入账弹窗', 'Fast single-screenshot intake modal'),
        icon: Camera,
        run: () => setAiScreenshotOpen(true),
      },
      {
        id: 'iphone-install',
        defaultLabel: tr(
          locale,
          '多端安装包 (.exe / .apk / iPhone) & 端内更新',
          'Apps (.exe / .apk / iPhone) & In-App Updates',
        ),
        defaultHint: tr(
          locale,
          '下载 Windows 电脑版、安卓 APK、苹果手机安装与检查新版本',
          'Download Windows portable .exe, Android APK, iOS PWA & check updates',
        ),
        icon: Smartphone,
        run: () => setIphoneGuideOpen(true),
      },
      {
        id: 'log-food',
        defaultLabel: tr(locale, '快速记录一餐饮食', 'Quick Log a Meal'),
        defaultHint: tr(locale, '打开食物库并添加到今日', 'Open food library & log to today'),
        icon: Utensils,
        run: () => setQuickFoodMeal('lunch'),
      },
      {
        id: 'log-weight',
        defaultLabel: tr(locale, '记录晨起体重 / 体脂', 'Log Morning Weight / Body Fat'),
        defaultHint: tr(locale, '自动更新 EMA 平滑趋势', 'Updates smoothed EMA trend automatically'),
        icon: Scale,
        run: () => setQuickWeighOpen(true),
      },
      {
        id: 'add-water-350',
        defaultLabel: tr(locale, '快速饮水 +350 ml', 'Quick Water +350 ml'),
        defaultHint: tr(locale, '一杯温水立即入账', 'Log one glass of water instantly'),
        icon: Droplets,
        supportsWaterMl: true,
        run: (ml) => addWater(selectedDate, ml ?? 350),
      },
      {
        id: 'toggle-fast',
        defaultLabel: activeFast
          ? tr(locale, '结束当前轻断食计时', 'End Active Intermittent Fast')
          : tr(locale, '开启新一轮 16:8 轻断食', 'Start 16:8 Intermittent Fast'),
        defaultHint: tr(locale, '轻断食代谢阶段追踪', 'Track metabolic fasting phases'),
        icon: Timer,
        run: () => (activeFast ? stopFasting() : startFasting()),
      },
      {
        id: 'nav-dashboard',
        defaultLabel: tr(locale, '切换到 · 今日仪表盘', 'Switch to · Today Dashboard'),
        defaultHint: tr(
          locale,
          '核心热量环、宏量与今日节奏',
          'Calorie ring, macros & daily pacing',
        ),
        icon: LayoutDashboard,
        run: () => setActiveTab('dashboard'),
      },
      {
        id: 'nav-diary',
        defaultLabel: tr(locale, '切换到 · 饮食与运动日志', 'Switch to · Food & Exercise Diary'),
        defaultHint: tr(
          locale,
          '食物搜索、套餐模板、运动 MET 计算',
          'Food search, meal templates & MET exercises',
        ),
        icon: Activity,
        run: () => setActiveTab('diary'),
      },
      {
        id: 'nav-trends',
        defaultLabel: tr(
          locale,
          '切换到 · 数据可视化与自适应 TDEE',
          'Switch to · Trends & Adaptive TDEE',
        ),
        defaultHint: tr(
          locale,
          '体重平滑曲线、周度校准、围度与睡眠关联',
          'Weight EMA curve, TDEE calibration & sleep links',
        ),
        icon: BarChart3,
        run: () => setActiveTab('trends'),
      },
      {
        id: 'nav-habits',
        defaultLabel: tr(locale, '切换到 · 坚持打卡与热力图', 'Switch to · Habits & Heatmap'),
        defaultHint: tr(
          locale,
          '24周热力矩阵、豁免盾、成就徽章与周报',
          '24-week heatmap, streak shield & badges',
        ),
        icon: Flame,
        run: () => setActiveTab('habits'),
      },
      {
        id: 'nav-plan',
        defaultLabel: tr(locale, '切换到 · 科学方案与碳循环', 'Switch to · Plan & Calorie Cycling'),
        defaultHint: tr(
          locale,
          'BMR公式拆解、碳循环排班、加密备份导入导出',
          'BMR formulas, cycling & encrypted backup',
        ),
        icon: SlidersHorizontal,
        run: () => setActiveTab('plan'),
      },
      {
        id: 'toggle-theme',
        defaultLabel:
          theme === 'dark'
            ? tr(locale, '切换为浅色瓷白模式', 'Switch to Porcelain Light Mode')
            : tr(locale, '切换为深色曜石模式', 'Switch to Obsidian Dark Mode'),
        defaultHint: tr(locale, '护眼双主题实时切换', 'Instant dual-theme toggle'),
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
      setAiScreenshotOpen,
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
          servingLabel: `${grams}g · ${isEn ? 'Shortcut' : '快捷指令'}`,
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
          notes: isEn ? 'Logged via Ctrl+K shortcut' : '由 Ctrl+K 快捷指令记录',
        });
        return;
      }
      const target = cmd.target ?? 'dashboard';
      if (target === 'modal-food') setQuickFoodMeal('lunch');
      else if (target === 'modal-weigh') setQuickWeighOpen(true);
      else if (target === 'modal-ai-shot') setAiScreenshotOpen(true);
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
            ? `Quick Water +${waterMl} ml`
            : `快速饮水 +${waterMl} ml`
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
    setAiScreenshotOpen,
    setIphoneGuideOpen,
    setQuickFoodMeal,
    setQuickWeighOpen,
    setStepsForDate,
    showToast,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.hint.toLowerCase().includes(q) ||
        (a.tag && a.tag.toLowerCase().includes(q)),
    );
  }, [rows, query]);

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
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/65 px-3 pt-10 backdrop-blur-sm sm:px-4 sm:pt-16"
      onClick={() => setOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr(locale, '全局快捷命令面板', 'Global Command Palette')}
        className="lp-card flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {editor.type === 'none' ? (
          <>
            {/* Top Search + CRUD Toolbar */}
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-3.5 py-3 sm:px-4">
              <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder={tr(
                  locale,
                  '搜索快捷指令：记饮食、+饮水、自定义标签...',
                  'Search commands: log meal, water, custom shortcuts...',
                )}
                className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => openAddForm(query.trim())}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-500 transition hover:bg-emerald-500/25"
                title={tr(locale, '新增一条自定义快捷指令', 'Add custom shortcut command')}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr(locale, '新增', 'New')}</span>
              </button>
              <button
                type="button"
                onClick={() => setManageMode((v) => !v)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                  manageMode
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-500'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'
                }`}
                title={tr(locale, '排序 / 编辑 / 删除快捷指令', 'Manage, reorder or delete commands')}
              >
                {manageMode ? <Check className="h-3.5 w-3.5" /> : <SlidersHorizontal className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">
                  {manageMode ? tr(locale, '完成', 'Done') : tr(locale, '管理', 'Manage')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="shrink-0 cursor-pointer rounded-md border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
              >
                ESC
              </button>
            </div>

            {/* Command List */}
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-8 text-center">
                  <div className="text-xs text-[var(--text-muted)]">
                    {tr(locale, '没有匹配的快捷指令', 'No matching shortcuts found')}
                  </div>
                  <button
                    type="button"
                    onClick={() => openAddForm(query.trim())}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-600"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {query.trim()
                      ? tr(
                          locale,
                          `把「${query.trim().slice(0, 18)}」新增为快捷指令`,
                          `Create "${query.trim().slice(0, 18)}" as a command`,
                        )
                      : tr(locale, '新增自定义快捷指令', 'Create a Custom Command')}
                  </button>
                </div>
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
                        className={`group flex items-center gap-1.5 rounded-xl px-2 py-1.5 transition ${
                          isSelected
                            ? 'bg-emerald-500/12 ring-1 ring-emerald-500/25'
                            : 'hover:bg-emerald-500/8'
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
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                              item.source === 'custom'
                                ? 'bg-cyan-500/15 text-cyan-500'
                                : 'bg-emerald-500/12 text-emerald-500'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                                {item.label}
                              </span>
                              {item.source === 'custom' && (
                                <span className="shrink-0 rounded-md bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-500">
                                  {tr(locale, '自定义', 'Custom')}
                                </span>
                              )}
                              {item.customized && (
                                <span className="shrink-0 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-500">
                                  {tr(locale, '已改', 'Edited')}
                                </span>
                              )}
                              {item.tag && (
                                <span className="hidden shrink-0 rounded-md border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] sm:inline">
                                  {item.tag}
                                </span>
                              )}
                            </div>
                            <div className="truncate text-xs text-[var(--text-muted)]">
                              {item.hint}
                            </div>
                          </div>
                        </button>

                        {/* Row Edit / Delete / Reorder Actions */}
                        <div className="flex shrink-0 items-center gap-1">
                          {manageMode && item.source === 'custom' && (
                            <>
                              <button
                                type="button"
                                disabled={customIdx <= 0}
                                onClick={() => moveCustomCommand(item.id, 'up')}
                                aria-label={tr(locale, '上移指令', 'Move command up')}
                                title={tr(locale, '上移', 'Move up')}
                                className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={customIdx < 0 || customIdx >= customCount - 1}
                                onClick={() => moveCustomCommand(item.id, 'down')}
                                aria-label={tr(locale, '下移指令', 'Move command down')}
                                title={tr(locale, '下移', 'Move down')}
                                className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30"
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
                            className={`cursor-pointer rounded-lg p-1.5 transition hover:bg-emerald-500/15 hover:text-emerald-500 ${
                              manageMode
                                ? 'text-[var(--text-secondary)]'
                                : 'text-[var(--text-muted)] opacity-75 group-hover:opacity-100'
                            }`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(item)}
                            aria-label={tr(locale, `删除 ${item.label}`, `Delete ${item.label}`)}
                            title={tr(locale, '删除', 'Delete')}
                            className={`cursor-pointer rounded-lg p-1.5 transition hover:bg-rose-500/15 hover:text-rose-500 ${
                              manageMode
                                ? 'text-rose-400'
                                : 'text-[var(--text-muted)] opacity-75 group-hover:opacity-100'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer Status & Restore Defaults */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/60 px-3.5 py-2 text-[11px] text-[var(--text-muted)]">
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline">
                  {tr(locale, '↑↓ 选择 · Enter 执行 · 支持自定义增删改', '↑↓ Move · Enter Run · Full CRUD')}
                </span>
                <span className="sm:hidden">
                  {tr(
                    locale,
                    `共 ${rows.length} 条（自定义 ${customCount} 条）`,
                    `${rows.length} total (${customCount} custom)`,
                  )}
                </span>
              </div>
              {modifiedStats.totalAffected > 0 ? (
                <button
                  type="button"
                  onClick={resetAllBuiltinCommands}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 font-medium text-amber-500 transition hover:bg-amber-500/12"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>
                    {tr(
                      locale,
                      `恢复默认指令 (${modifiedStats.totalAffected})`,
                      `Restore Defaults (${modifiedStats.totalAffected})`,
                    )}
                  </span>
                </button>
              ) : (
                <span className="hidden text-[10px] sm:inline">
                  {tr(
                    locale,
                    `自定义 ${customCount} 条 · 随加密备份自动同步`,
                    `${customCount} custom · Synced in backups`,
                  )}
                </span>
              )}
            </div>
          </>
        ) : editor.type === 'edit-builtin' ? (
          /* Built-in Command Editor */
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditor({ type: 'none' })}
                  className="cursor-pointer rounded-lg p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  {tr(locale, '编辑默认快捷指令', 'Edit Built-In Command')}
                </span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">ESC</span>
            </div>

            <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4">
              <div className="rounded-xl bg-[var(--bg-surface-2)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
                {tr(locale, '原默认名称：', 'Original: ')}
                <span className="font-medium text-[var(--text-secondary)]">
                  {editor.builtin.defaultLabel}
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {tr(locale, '显示名称', 'Display Title')}
                </label>
                <input
                  autoFocus
                  value={builtinLabel}
                  onChange={(e) => {
                    setBuiltinLabel(e.target.value);
                    setFormError('');
                  }}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {tr(locale, '副标题说明', 'Description Hint')}
                </label>
                <input
                  value={builtinHint}
                  onChange={(e) => setBuiltinHint(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {editor.builtin.supportsWaterMl && (
                <div className="space-y-2">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {tr(locale, '单次快速饮水量 (ml)', 'Water Amount per Click (ml)')}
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
                              isEn ? `Quick Water +${ml} ml` : `快速饮水 +${ml} ml`,
                            );
                          }
                        }}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          builtinWaterMl === ml
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'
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
                      className="w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {formError && <p className="text-xs text-rose-500">{formError}</p>}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-4 py-3">
              <div>
                {paletteConfig.builtinOverrides[editor.builtin.id] && (
                  <button
                    type="button"
                    onClick={() => {
                      resetBuiltinCommand(editor.builtin.id);
                      setEditor({ type: 'none' });
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-amber-500 transition hover:bg-amber-500/12"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {tr(locale, '恢复此项默认', 'Reset Item')}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditor({ type: 'none' })}
                  className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-2)]"
                >
                  {tr(locale, '取消', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleSaveBuiltin}
                  className="cursor-pointer rounded-xl bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-600"
                >
                  {tr(locale, '保存修改', 'Save Changes')}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Add / Edit Custom Command Form */
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditor({ type: 'none' })}
                  className="cursor-pointer rounded-lg p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <Sparkles className="h-4 w-4 text-emerald-500" />
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  {editor.type === 'edit-custom'
                    ? tr(locale, '编辑自定义快捷指令', 'Edit Custom Command')
                    : tr(locale, '新增自定义快捷指令', 'New Custom Command')}
                </span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">ESC</span>
            </div>

            <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4">
              {/* Action Type Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {tr(locale, '指令动作类型', 'Action Type')}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { kind: 'log-food', label: tr(locale, '快捷记饮食', 'Log Food'), icon: Utensils },
                      { kind: 'add-water', label: tr(locale, '快捷补水', 'Add Water'), icon: Droplets },
                      { kind: 'add-steps', label: tr(locale, '快捷加步数', 'Add Steps'), icon: Footprints },
                      { kind: 'log-exercise', label: tr(locale, '快捷记运动', 'Log Exercise'), icon: Dumbbell },
                      { kind: 'navigate', label: tr(locale, '页面/弹窗跳转', 'Navigate'), icon: Navigation },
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
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'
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
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {tr(locale, '快捷指令名称 *', 'Command Title *')}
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
                        ? tr(locale, '如：午餐 · 一袋无淀粉鸡胸肉丸', 'e.g., Lunch · Chicken Meatballs')
                        : draft.kind === 'add-water'
                          ? tr(locale, '如：吨吨大水壶 +500ml', 'e.g., Big Bottle +500ml')
                          : draft.kind === 'add-steps'
                            ? tr(locale, '如：午休散步 +2000 步', 'e.g., Lunch Walk +2000 steps')
                            : draft.kind === 'log-exercise'
                              ? tr(locale, '如：晚间慢跑 30 分钟', 'e.g., Evening Run 30 min')
                              : tr(locale, '如：直达 AI 识图助手', 'e.g., Jump to AI Coach')
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {tr(locale, '搜索别名/标签', 'Search Tag')}
                  </label>
                  <input
                    value={draft.tag ?? ''}
                    onChange={(e) => setDraft((prev) => ({ ...prev, tag: e.target.value }))}
                    placeholder={tr(locale, '如：鸡丸 / 咖啡', 'e.g., coffee')}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Kind-specific payloads */}
              {draft.kind === 'log-food' && (
                <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/50 p-3">
                  {customFoods.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-muted)]">
                        {tr(locale, '从个人自定义食物库快速带入（可选）', 'Auto-fill from Custom Food Library (optional)')}
                      </label>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) handlePickCustomFood(e.target.value);
                        }}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="">
                          {tr(locale, '— 选择已有食物一键填入热量与营养 —', '— Pick a saved custom food —')}
                        </option>
                        {customFoods.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name} ({f.defaultServingGrams}g ·{' '}
                            {Math.round((f.caloriesPer100g * f.defaultServingGrams) / 100)} kcal)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-muted)]">
                        {tr(locale, '餐次', 'Meal')}
                      </label>
                      <select
                        value={draft.mealType ?? 'lunch'}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, mealType: e.target.value as MealType }))
                        }
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="breakfast">{tr(locale, '早餐', 'Breakfast')}</option>
                        <option value="lunch">{tr(locale, '午餐', 'Lunch')}</option>
                        <option value="dinner">{tr(locale, '晚餐', 'Dinner')}</option>
                        <option value="snack">{tr(locale, '加餐', 'Snack')}</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-muted)]">
                        {tr(locale, '入账食物名', 'Food Name')}
                      </label>
                      <input
                        value={draft.foodName ?? ''}
                        onChange={(e) => setDraft((prev) => ({ ...prev, foodName: e.target.value }))}
                        placeholder={tr(locale, '留空默认用指令名', 'Defaults to title')}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-muted)]">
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
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-muted)]">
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
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-muted)]">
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
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-muted)]">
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
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-muted)]">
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
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {draft.kind === 'add-water' && (
                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/50 p-3">
                  <label className="text-[11px] font-medium text-[var(--text-muted)]">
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
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]'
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
                      className="w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {draft.kind === 'add-steps' && (
                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/50 p-3">
                  <label className="text-[11px] font-medium text-[var(--text-muted)]">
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
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]'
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
                      className="w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {draft.kind === 'log-exercise' && (
                <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/50 p-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-muted)]">
                      {tr(locale, '运动名称', 'Activity Name')}
                    </label>
                    <input
                      value={draft.exerciseName ?? ''}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, exerciseName: e.target.value }))
                      }
                      placeholder={tr(locale, '留空默认用指令名', 'Defaults to title')}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-muted)]">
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
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                    >
                      <option value="cardio">{tr(locale, '有氧训练', 'Cardio')}</option>
                      <option value="strength">{tr(locale, '力量抗阻', 'Strength')}</option>
                      <option value="hiit">HIIT</option>
                      <option value="walking">{tr(locale, '日常快走', 'Walking')}</option>
                      <option value="sport">{tr(locale, '球类/其他', 'Sports')}</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-muted)]">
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
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-muted)]">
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
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {draft.kind === 'navigate' && (
                <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/50 p-3">
                  <label className="text-[11px] font-medium text-[var(--text-muted)]">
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
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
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
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {tr(locale, '副标题说明（留空自动生成）', 'Description (auto-generated if blank)')}
                </label>
                <input
                  value={draft.hint}
                  onChange={(e) => setDraft((prev) => ({ ...prev, hint: e.target.value }))}
                  placeholder={buildAutoHintForCustomCommand(draft, isEn)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {formError && <p className="text-xs text-rose-500">{formError}</p>}
            </div>

            {/* Form Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] px-4 py-3">
              <button
                type="button"
                onClick={() => setEditor({ type: 'none' })}
                className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-2)]"
              >
                {tr(locale, '返回列表', 'Back')}
              </button>
              <button
                type="button"
                onClick={handleSaveCustom}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-600"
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
