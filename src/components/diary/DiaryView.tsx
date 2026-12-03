import { useMemo, useState } from 'react';
import {
  Activity,
  BookmarkPlus,
  BookOpenCheck,
  Copy,
  Dumbbell,
  Flame,
  Footprints,
  Layers,
  Plus,
  ShoppingBasket,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { GroceryPlannerModal } from '@/components/diary/GroceryPlannerModal';
import { DiningOutGuideModal } from '@/components/diary/DiningOutGuideModal';
import { CustomFoodLibraryCard } from '@/components/diary/CustomFoodLibraryCard';
import { FastingHistoryCard } from '@/components/diary/FastingHistoryCard';
import { WeekAdherenceRibbon } from '@/components/shell/WeekAdherenceRibbon';
import { useHealthStore } from '@/store/useHealthStore';
import { tr } from '@/lib/i18n';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { EXERCISE_PRESETS } from '@/data/exercisePresets';
import {
  calculateDailyTargetPlan,
  computeWeightTrendSeries,
  estimateExerciseBurn,
  scaleFoodMacros,
  sumMacros,
} from '@/lib/nutrition';
import type { ExercisePreset, MealType } from '@/types/health';
import { Badge, Button, Card } from '@/components/ui/Primitives';

const MEALS: { id: MealType; label: string; tip: string }[] = [
  { id: 'breakfast', label: '早餐 Breakfast', tip: '建议蛋白质 ≥ 20g，稳住全天食欲' },
  { id: 'lunch', label: '午餐 Lunch', tip: '全天主要碳水与蛋白窗口，吃饱不犯困' },
  { id: 'dinner', label: '晚餐 Dinner', tip: '优先瘦蛋白 + 大量蔬菜，减少睡前钠摄入' },
  { id: 'snack', label: '加餐 Snack', tip: '下午茶或练后补给，避免晚间过度饥饿' },
];

export function DiaryView() {
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const customFoods = useHealthStore((s) => s.customFoods);
  const favoriteFoodIds = useHealthStore((s) => s.favoriteFoodIds);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const dailySteps = useHealthStore((s) => s.dailySteps);

  const setQuickFoodMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const deleteFoodLog = useHealthStore((s) => s.deleteFoodLog);
  const copyMealFromYesterday = useHealthStore((s) => s.copyMealFromYesterday);
  const addMealTemplate = useHealthStore((s) => s.addMealTemplate);
  const mealTemplates = useHealthStore((s) => s.mealTemplates);
  const applyMealTemplate = useHealthStore((s) => s.applyMealTemplate);
  const deleteMealTemplate = useHealthStore((s) => s.deleteMealTemplate);
  const addExerciseLog = useHealthStore((s) => s.addExerciseLog);
  const deleteExerciseLog = useHealthStore((s) => s.deleteExerciseLog);
  const setStepsForDate = useHealthStore((s) => s.setStepsForDate);

  const [selectedPreset, setSelectedPreset] = useState<ExercisePreset>(EXERCISE_PRESETS[0]);
  const [durationMin, setDurationMin] = useState<number>(EXERCISE_PRESETS[0].defaultMinutes);
  const [customExNotes, setCustomExNotes] = useState('');
  const [quickAddTargetMeal, setQuickAddTargetMeal] = useState<MealType>('lunch');
  const [groceryOpen, setGroceryOpen] = useState(false);
  const [diningGuideOpen, setDiningGuideOpen] = useState(false);

  const weightSeries = useMemo(() => computeWeightTrendSeries(weightLogs), [weightLogs]);
  const currentWeightKg =
    weightSeries[weightSeries.length - 1]?.trendKg ?? profile.startWeightKg;

  const dayFoods = useMemo(
    () => foodLogs.filter((f) => f.date === selectedDate),
    [foodLogs, selectedDate],
  );
  const dayMacros = useMemo(() => sumMacros(dayFoods), [dayFoods]);

  const dayExercises = useMemo(
    () => exerciseLogs.filter((e) => e.date === selectedDate),
    [exerciseLogs, selectedDate],
  );
  const dayExerciseBurn = useMemo(
    () => dayExercises.reduce((s, e) => s + e.caloriesBurned, 0),
    [dayExercises],
  );

  const plan = useMemo(
    () => calculateDailyTargetPlan(profile, currentWeightKg, selectedDate, dayExerciseBurn),
    [profile, currentWeightKg, selectedDate, dayExerciseBurn],
  );

  const allFoods = useMemo(() => [...customFoods, ...BUILTIN_FOODS], [customFoods]);
  const favoriteFoods = useMemo(
    () => allFoods.filter((f) => favoriteFoodIds.includes(f.id)).slice(0, 8),
    [allFoods, favoriteFoodIds],
  );

  const estimatedBurn = estimateExerciseBurn(selectedPreset.met, currentWeightKg, durationMin);
  const daySteps = dailySteps[selectedDate] ?? 0;

  const handleSaveMealAsTemplate = (mealType: MealType) => {
    const items = dayFoods.filter((f) => f.mealType === mealType);
    if (items.length === 0) return;
    const mealNameMap: Record<MealType, string> = {
      breakfast: '常吃早餐组合',
      lunch: '常吃午餐组合',
      dinner: '常吃晚餐组合',
      snack: '常吃加餐组合',
    };
    addMealTemplate({
      name: `${mealNameMap[mealType]} (${selectedDate.slice(5)})`,
      description: items.map((i) => i.name).join(' + '),
      mealType,
      items: items.map((i) => ({
        foodId: i.foodId,
        name: i.name,
        grams: i.grams,
        servingLabel: i.servingLabel,
        calories: i.calories,
        protein: i.protein,
        carbs: i.carbs,
        fat: i.fat,
        fiber: i.fiber,
      })),
    });
  };

  const handleAddExercise = () => {
    addExerciseLog({
      date: selectedDate,
      name: selectedPreset.name,
      category: selectedPreset.category,
      durationMin,
      met: selectedPreset.met,
      caloriesBurned: estimatedBurn,
      notes: customExNotes.trim() || undefined,
    });
    setCustomExNotes('');
  };

  return (
    <div className="space-y-5">
      {/* Interactive 7-Day Adherence & Quick-Jump Calendar Ribbon */}
      <WeekAdherenceRibbon />

      {/* Top Daily Summary Strip */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-[var(--text-primary)]">
              {tr(locale, '饮食与运动日志', 'Food & Exercise Diary')}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {tr(
                locale,
                '收藏常吃食物实现 1 秒打卡 · 科学 MET 算法避免运动消耗虚高陷阱',
                '1-tap favorite meals · Science-based MET workout estimator',
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="subtle" onClick={() => setGroceryOpen(true)}>
              <ShoppingBasket className="h-3.5 w-3.5 text-emerald-500" />
              {tr(locale, '周采买备餐单', 'Grocery Planner')}
            </Button>
            <Button size="sm" variant="subtle" onClick={() => setDiningGuideOpen(true)}>
              <BookOpenCheck className="h-3.5 w-3.5 text-amber-500" />
              {tr(locale, '外食避坑指南', 'Dining-Out Guide')}
            </Button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs tabular-nums">
          <div className="lp-surface-2 rounded-xl px-3.5 py-2">
            <span className="text-[var(--text-muted)]">摄入 </span>
            <strong className="text-sm text-[var(--text-primary)]">{dayMacros.calories}</strong>
            <span className="text-[var(--text-muted)]"> / {plan.targetCalories} kcal</span>
          </div>
          <div className="lp-surface-2 rounded-xl px-3.5 py-2">
            <span className="text-cyan-500">蛋白 </span>
            <strong className="text-sm text-[var(--text-primary)]">{dayMacros.protein}g</strong>
            <span className="text-[var(--text-muted)]"> / {plan.proteinG}g</span>
          </div>
          <div className="lp-surface-2 rounded-xl px-3.5 py-2">
            <span className="text-amber-500">运动 </span>
            <strong className="text-sm text-[var(--text-primary)]">{dayExerciseBurn}</strong>
            <span className="text-[var(--text-muted)]"> kcal</span>
          </div>
        </div>

        {/* One-Tap Favorites Strip */}
        {favoriteFoods.length > 0 && (
          <div className="mt-4 border-t border-[var(--border-subtle)] pt-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                常吃收藏一键速记
              </span>
              <div className="flex items-center gap-1.5 text-xs" role="group" aria-label="快捷速记目标餐次">
                <span className="text-[var(--text-muted)]">记入餐次：</span>
                {(
                  [
                    { id: 'breakfast', label: '早餐' },
                    { id: 'lunch', label: '午餐' },
                    { id: 'dinner', label: '晚餐' },
                    { id: 'snack', label: '加餐' },
                  ] as { id: MealType; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={quickAddTargetMeal === m.id}
                    onClick={() => setQuickAddTargetMeal(m.id)}
                    className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      quickAddTargetMeal === m.id
                        ? 'bg-emerald-500 text-slate-950 shadow-xs'
                        : 'bg-slate-500/12 text-[var(--text-secondary)] hover:bg-slate-500/20 hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {favoriteFoods.map((food) => {
                const m = scaleFoodMacros(food, food.defaultServingGrams);
                return (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() =>
                      addFoodLog({
                        date: selectedDate,
                        mealType: quickAddTargetMeal,
                        foodId: food.id,
                        name: food.name,
                        grams: food.defaultServingGrams,
                        servingLabel: food.defaultServingName,
                        ...m,
                      })
                    }
                    className="lp-surface-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition hover:border-emerald-500/50 hover:bg-emerald-500/10"
                  >
                    <Plus className="h-3 w-3 text-emerald-500" />
                    <span className="font-medium text-[var(--text-primary)]">{food.name}</span>
                    <span className="tabular-nums text-[var(--text-muted)]">{m.calories}kcal</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Detailed 4-Meal Diary */}
        <div className="space-y-4 lg:col-span-7">
          {MEALS.map((meal) => {
            const items = dayFoods.filter((f) => f.mealType === meal.id);
            const sub = sumMacros(items);

            return (
              <Card key={meal.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-[var(--text-primary)]">{meal.label}</h2>
                      <Badge tone="emerald">{sub.calories} kcal</Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{meal.tip}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {items.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSaveMealAsTemplate(meal.id)}
                        title="保存本餐为常吃套餐"
                        className="lp-surface-2 inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:border-cyan-500/40 hover:text-[var(--text-primary)]"
                      >
                        <BookmarkPlus className="h-3.5 w-3.5 text-cyan-500" />
                        存为套餐
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => copyMealFromYesterday(selectedDate, meal.id)}
                      className="lp-surface-2 inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
                    >
                      <Copy className="h-3 w-3" />
                      复刻昨日
                    </button>
                    <Button size="sm" onClick={() => setQuickFoodMeal(meal.id)}>
                      <Plus className="h-3.5 w-3.5" />
                      添加食物
                    </Button>
                  </div>
                </div>

                {items.length === 0 ? (
                  <div className="mt-3 rounded-xl border border-dashed border-[var(--border-subtle)] py-5 text-center text-xs text-[var(--text-muted)]">
                    本餐暂未记录 · 点击「添加食物」或「复刻昨日」快速入账
                  </div>
                ) : (
                  <>
                    <div className="mt-3 divide-y divide-[var(--border-subtle)]">
                      {items.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {item.name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] tabular-nums text-[var(--text-muted)]">
                              <span>{item.servingLabel}</span>
                              <span className="text-cyan-500">蛋 {item.protein}g</span>
                              <span className="text-amber-500">碳 {item.carbs}g</span>
                              <span className="text-violet-400">脂 {item.fat}g</span>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                              {item.calories} <span className="text-[11px] font-normal text-[var(--text-muted)]">kcal</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => deleteFoodLog(item.id)}
                              aria-label={`删除 ${item.name}`}
                              className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-orange-500/15 hover:text-orange-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center justify-between rounded-xl bg-slate-500/8 px-3 py-1.5 text-[11px] tabular-nums text-[var(--text-secondary)]">
                      <span>本餐宏量小计</span>
                      <div className="flex gap-3">
                        <span className="text-cyan-500">蛋白 {sub.protein}g</span>
                        <span className="text-amber-500">碳水 {sub.carbs}g</span>
                        <span className="text-violet-400">脂肪 {sub.fat}g</span>
                        <span className="text-emerald-500">纤维 {sub.fiber}g</span>
                      </div>
                    </div>
                  </>
                )}
              </Card>
            );
          })}
        </div>

        {/* Right: Exercise & NEAT Studio */}
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Dumbbell className="h-4 w-4 text-emerald-500" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  运动燃脂记录 (MET 精确估算)
                </h2>
              </div>
              <Badge tone="amber">
                回补比例 {Math.round(profile.exerciseEatBackRatio * 100)}%
              </Badge>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              科学提示：穿戴设备常高估运动消耗，系统默认仅将 30% 运动消耗回补到饮食预算，防止“练完吃更多”。
            </p>

            {/* Preset grid */}
            <div className="mt-3.5 grid grid-cols-2 gap-2">
              {EXERCISE_PRESETS.slice(0, 8).map((preset) => {
                const active = selectedPreset.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(preset);
                      setDurationMin(preset.defaultMinutes);
                    }}
                    className={`cursor-pointer rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/12'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {preset.name}
                    </div>
                    <div className="mt-0.5 text-[10px] tabular-nums text-[var(--text-muted)]">
                      MET {preset.met} · 推荐 {preset.defaultMinutes}分
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lp-surface-2 mt-4 rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-primary)]">
                  运动时长：<strong className="tabular-nums text-emerald-500">{durationMin} 分钟</strong>
                </span>
                <span className="inline-flex items-center gap-1 font-bold tabular-nums text-amber-500">
                  <Flame className="h-3.5 w-3.5" />
                  预计消耗 {estimatedBurn} kcal
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={120}
                step={5}
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="mt-2.5 w-full accent-emerald-500"
              />
              <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                <Sparkles className="mr-1 inline h-3 w-3 text-emerald-500" />
                {selectedPreset.tip}
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  value={customExNotes}
                  onChange={(e) => setCustomExNotes(e.target.value)}
                  placeholder="训练备注（如：深蹲卧推、平均心率135）"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                />
                <Button size="sm" onClick={handleAddExercise}>
                  记录
                </Button>
              </div>
            </div>

            {/* Today's logged workouts */}
            <div className="mt-4">
              <div className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                今日已记录训练 ({dayExercises.length})
              </div>
              {dayExercises.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] py-4 text-center text-xs text-[var(--text-muted)]">
                  今日尚未记录专项训练，饭后散步也算有效消耗哦
                </div>
              ) : (
                <div className="space-y-2">
                  {dayExercises.map((ex) => (
                    <div
                      key={ex.id}
                      className="lp-surface-2 flex items-center justify-between rounded-xl px-3 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Activity className="h-4 w-4 text-emerald-500" />
                        <div>
                          <div className="font-medium text-[var(--text-primary)]">{ex.name}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {ex.durationMin} 分钟 · MET {ex.met}
                            {ex.notes ? ` · ${ex.notes}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="whitespace-nowrap font-bold tabular-nums text-amber-500">
                          -{ex.caloriesBurned} kcal
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteExerciseLog(ex.id)}
                          aria-label={`删除运动 ${ex.name}`}
                          className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-orange-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {/* Daily NEAT Steps Card */}
          <Card>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Footprints className="h-4 w-4 text-amber-500" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">今日步数 (NEAT 非运动消耗)</h2>
              </div>
              <span className="text-sm font-bold tabular-nums text-amber-500">
                {daySteps.toLocaleString()} 步
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={20000}
              step={250}
              value={daySteps}
              onChange={(e) => setStepsForDate(selectedDate, Number(e.target.value))}
              className="mt-3 w-full accent-amber-500"
            />
            <div className="mt-2 flex justify-between text-[11px] text-[var(--text-muted)]">
              <span>0 步</span>
              <span>目标 {profile.stepTarget.toLocaleString()} 步</span>
              <span>20,000 步</span>
            </div>
          </Card>

          {/* Saved Meal Templates Quick-Apply Card */}
          <Card>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-cyan-500" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  我的常吃套餐 ({mealTemplates.length})
                </h2>
              </div>
              <Badge tone="cyan">一键入账</Badge>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              左侧任意餐次点「存为套餐」即可沉淀在这里，下次 1 秒复用
            </p>
            <div className="mt-3 space-y-2">
              {mealTemplates.map((tpl) => {
                const kcal = tpl.items.reduce((s, i) => s + i.calories, 0);
                const prot = tpl.items.reduce((s, i) => s + i.protein, 0);
                return (
                  <div
                    key={tpl.id}
                    className="lp-surface-2 flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-[var(--text-primary)]">
                        {tpl.name}
                      </div>
                      <div className="mt-0.5 tabular-nums text-[11px] text-[var(--text-muted)]">
                        {kcal} kcal · 蛋白 {prot.toFixed(0)}g · {tpl.items.length} 项
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="subtle"
                        onClick={() => applyMealTemplate(tpl.id, selectedDate, quickAddTargetMeal)}
                      >
                        记入
                      </Button>
                      <button
                        type="button"
                        onClick={() => deleteMealTemplate(tpl.id)}
                        aria-label={`删除套餐 ${tpl.name}`}
                        className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-orange-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Personal Custom Food Library Manager (AI Vision & Manual Foods) */}
          <CustomFoodLibraryCard
            selectedDate={selectedDate}
            targetMeal={quickAddTargetMeal}
          />

          {/* Fasting Window History & Retroactive Overnight Fast Logger */}
          <FastingHistoryCard />
        </div>
      </div>

      <GroceryPlannerModal open={groceryOpen} onClose={() => setGroceryOpen(false)} />
      <DiningOutGuideModal open={diningGuideOpen} onClose={() => setDiningGuideOpen(false)} />
    </div>
  );
}
