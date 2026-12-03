import { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Activity,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Droplets,
  Flame,
  Footprints,
  Moon,
  Play,
  Plus,
  Scale,
  Sparkles,
  Square,
  Timer,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, YAxis } from 'recharts';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { buildRemainingBudgetSuggestions } from '@/lib/smartMealParser';
import { formatMonthDay } from '@/lib/date';
import { formatWeightDelta, formatWeightNumber, weightUnitLabel } from '@/lib/units';
import { tr } from '@/lib/i18n';
import { useHealthStore } from '@/store/useHealthStore';
import {
  calculateDailyTargetPlan,
  computeAdaptiveTdee,
  computeDailyVitalityScore,
  computeWeeklyCaloriePool,
  computeWeightTrendSeries,
  estimateExerciseBurn,
  getFastingStage,
  getProtocolHours,
  sumMacros,
} from '@/lib/nutrition';
import { EXERCISE_PRESETS } from '@/data/exercisePresets';
import type { MealType } from '@/types/health';
import { Badge, Button, Card, ConcentricRings, ProgressBar } from '@/components/ui/Primitives';
import { QuickStartChecklistCard } from '@/components/dashboard/QuickStartChecklistCard';
import { MilestoneStepperCard } from '@/components/dashboard/MilestoneStepperCard';
import { WeekAdherenceRibbon } from '@/components/shell/WeekAdherenceRibbon';

const MEAL_META: { id: MealType; title: string; subtitle: string; iconBg: string }[] = [
  { id: 'breakfast', title: '早餐', subtitle: '稳血糖开启代谢', iconBg: 'bg-amber-500/15 text-amber-500' },
  { id: 'lunch', title: '午餐', subtitle: '优质蛋白 + 复合碳水', iconBg: 'bg-emerald-500/15 text-emerald-500' },
  { id: 'dinner', title: '晚餐', subtitle: '轻负担高饱腹', iconBg: 'bg-cyan-500/15 text-cyan-500' },
  { id: 'snack', title: '加餐', subtitle: '蛋白补给 / 解馋控制', iconBg: 'bg-violet-500/15 text-violet-400' },
];

function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function DashboardView() {
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const weightUnit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const sleepLogs = useHealthStore((s) => s.sleepLogs);
  const dailySteps = useHealthStore((s) => s.dailySteps);
  const habits = useHealthStore((s) => s.habits);
  const habitCheckIns = useHealthStore((s) => s.habitCheckIns);
  const fastingSessions = useHealthStore((s) => s.fastingSessions);

  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const setQuickFoodMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const deleteFoodLog = useHealthStore((s) => s.deleteFoodLog);
  const copyMealFromYesterday = useHealthStore((s) => s.copyMealFromYesterday);
  const addWater = useHealthStore((s) => s.addWater);
  const undoLastWater = useHealthStore((s) => s.undoLastWater);
  const setStepsForDate = useHealthStore((s) => s.setStepsForDate);
  const addExerciseLog = useHealthStore((s) => s.addExerciseLog);
  const toggleHabitCheckIn = useHealthStore((s) => s.toggleHabitCheckIn);
  const upsertSleepLog = useHealthStore((s) => s.upsertSleepLog);
  const startFasting = useHealthStore((s) => s.startFasting);
  const stopFasting = useHealthStore((s) => s.stopFasting);
  const adjustFastingStart = useHealthStore((s) => s.adjustFastingStart);
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const customFoods = useHealthStore((s) => s.customFoods);

  const [showMathBreakdown, setShowMathBreakdown] = useState(false);
  const [recommenderMeal, setRecommenderMeal] = useState<MealType>('dinner');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeFast = useMemo(
    () => fastingSessions.find((f) => f.endAt === null) ?? null,
    [fastingSessions],
  );

  useEffect(() => {
    if (!activeFast) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeFast]);

  const weightSeries = useMemo(() => computeWeightTrendSeries(weightLogs), [weightLogs]);
  const latestWeight = weightSeries[weightSeries.length - 1] ?? null;
  const currentWeightKg = latestWeight?.trendKg ?? profile.startWeightKg;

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
  const dayExerciseMinutes = useMemo(
    () => dayExercises.reduce((s, e) => s + e.durationMin, 0),
    [dayExercises],
  );

  const dayWaterMl = useMemo(
    () => waterLogs.filter((w) => w.date === selectedDate).reduce((s, w) => s + w.amountMl, 0),
    [waterLogs, selectedDate],
  );

  const daySteps = dailySteps[selectedDate] ?? 0;
  const daySleep = sleepLogs.find((s) => s.date === selectedDate);

  const plan = useMemo(
    () => calculateDailyTargetPlan(profile, currentWeightKg, selectedDate, dayExerciseBurn),
    [profile, currentWeightKg, selectedDate, dayExerciseBurn],
  );

  const weeklyPool = useMemo(
    () => computeWeeklyCaloriePool(profile, currentWeightKg, foodLogs, exerciseLogs, selectedDate),
    [profile, currentWeightKg, foodLogs, exerciseLogs, selectedDate],
  );

  const adaptive = useMemo(
    () => computeAdaptiveTdee(profile, foodLogs, weightLogs, selectedDate),
    [profile, foodLogs, weightLogs, selectedDate],
  );

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const completedHabitIds = useMemo(
    () => habitCheckIns[selectedDate] ?? [],
    [habitCheckIns, selectedDate],
  );
  const completedHabitsCount = activeHabits.filter((h) => completedHabitIds.includes(h.id)).length;

  const vitality = useMemo(
    () =>
      computeDailyVitalityScore({
        consumedCalories: dayMacros.calories,
        targetCalories: plan.targetCalories,
        consumedProtein: dayMacros.protein,
        targetProtein: plan.proteinG,
        waterMl: dayWaterMl,
        waterTargetMl: profile.waterTargetMl,
        steps: daySteps,
        stepTarget: profile.stepTarget,
        exerciseMinutes: dayExerciseMinutes,
        completedHabits: completedHabitsCount,
        totalActiveHabits: activeHabits.length,
      }),
    [
      dayMacros.calories,
      dayMacros.protein,
      plan.targetCalories,
      plan.proteinG,
      dayWaterMl,
      profile.waterTargetMl,
      daySteps,
      profile.stepTarget,
      dayExerciseMinutes,
      completedHabitsCount,
      activeHabits.length,
    ],
  );

  const remainingKcal = plan.targetCalories - dayMacros.calories;
  const isSlightlyOver = remainingKcal < 0;
  const calorieProgress = plan.targetCalories > 0 ? dayMacros.calories / plan.targetCalories : 0;
  const proteinProgress = plan.proteinG > 0 ? dayMacros.protein / plan.proteinG : 0;

  const waterPct = Math.min(100, Math.round((dayWaterMl / Math.max(1, profile.waterTargetMl)) * 100));

  // Fasting elapsed
  const fastTargetHours =
    activeFast?.targetHours ?? getProtocolHours(profile.fastingProtocol, profile.customFastingHours);
  const fastElapsedMs = activeFast ? Math.max(0, nowMs - activeFast.startAt) : 0;
  const fastElapsedHours = fastElapsedMs / 3_600_000;
  const fastProgress = activeFast ? Math.min(1, fastElapsedHours / fastTargetHours) : 0;
  const fastStage = getFastingStage(fastElapsedHours);

  const sparklineData = weightSeries.slice(-14).map((p) => ({
    ...p,
    label: formatMonthDay(p.date),
  }));

  const smartMealSuggestions = useMemo(() => {
    const catalog = [...customFoods, ...BUILTIN_FOODS];
    const remKcal = Math.max(180, plan.targetCalories - dayMacros.calories);
    const remProtein = Math.max(0, plan.proteinG - dayMacros.protein);
    return buildRemainingBudgetSuggestions(remKcal, remProtein, catalog);
  }, [customFoods, plan.targetCalories, plan.proteinG, dayMacros.calories, dayMacros.protein]);
  const weightDelta7d =
    weightSeries.length >= 2
      ? Number(
          (
            weightSeries[weightSeries.length - 1].trendKg -
            weightSeries[Math.max(0, weightSeries.length - 7)].trendKg
          ).toFixed(2),
        )
      : 0;

  const handleToggleHabit = (habitId: string) => {
    const checked = toggleHabitCheckIn(selectedDate, habitId);
    if (checked && completedHabitsCount + 1 === activeHabits.length) {
      try {
        confetti({ particleCount: 55, spread: 62, origin: { y: 0.72 } });
      } catch {
        // Ignore in headless/test environments without canvas
      }
    }
  };

  return (
    <div className="space-y-5">
      {/* Day-1 New-User Quick-Start Checklist (personal profiles only) */}
      <QuickStartChecklistCard />

      {/* Interactive 7-Day Adherence & Quick-Jump Calendar Ribbon */}
      <WeekAdherenceRibbon />

      {/* Row 1: Hero Calorie & Macro Bento + Vitality & Weight Mini Stack */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Hero Nutrition Bento Card */}
        <Card className="lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                  {tr(locale, '今日能量预算与营养结构', "Today's Energy & Macro Budget")}
                </h1>
                {plan.tdeeSource === 'adaptive' ? (
                  <Badge tone="emerald">
                    {tr(locale, '自适应 TDEE 已校准', 'Adaptive TDEE Calibrated')}
                  </Badge>
                ) : (
                  <Badge tone="cyan">
                    {tr(locale, '公式估算 · 可在趋势页校准', 'Formula Est. · Calibrate in Analytics')}
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {tr(
                  locale,
                  '无羞耻弹性追踪 · 关注周度平均缺口与足量蛋白，拒绝单日焦虑',
                  'Guilt-free flexible tracking · Focus on weekly deficit & muscle-sparing protein',
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowMathBreakdown((v) => !v)}
              className="lp-surface-2 inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
            >
              <Calculator className="h-3.5 w-3.5 text-emerald-500" />
              {tr(locale, '预算怎么算的？', 'Show Math')}
              {showMathBreakdown ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>

          {/* Main ring + macro bars */}
          <div className="mt-5 grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
            {/* Concentric Ring */}
            <div className="flex flex-col items-center sm:col-span-5">
              <ConcentricRings
                size={196}
                layers={[
                  {
                    radius: 84,
                    strokeWidth: 13,
                    progress: calorieProgress,
                    color: isSlightlyOver ? '#fb923c' : '#10b981',
                  },
                  {
                    radius: 65,
                    strokeWidth: 10,
                    progress: proteinProgress,
                    color: '#06b6d4',
                  },
                ]}
                center={
                  <div className="px-4">
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">
                      {isSlightlyOver
                        ? tr(locale, '超出今日预算', 'Over Daily Budget')
                        : tr(locale, '今日还可摄入', 'Remaining Today')}
                    </div>
                    <div
                      className={`mt-0.5 text-3xl font-extrabold tracking-tight tabular-nums ${
                        isSlightlyOver ? 'text-orange-400' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {Math.abs(remainingKcal)}
                    </div>
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">kcal</div>
                  </div>
                }
              />
              <div className="mt-3 flex items-center gap-4 text-xs tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  {tr(locale, '已摄入', 'Eaten')}{' '}
                  <strong className="text-[var(--text-primary)]">{dayMacros.calories}</strong> / {plan.targetCalories}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <span className="h-2 w-2 rounded-full bg-cyan-500" />
                  {tr(locale, '蛋白', 'Protein')}{' '}
                  <strong className="text-[var(--text-primary)]">{Math.round(proteinProgress * 100)}%</strong>
                </span>
              </div>
            </div>

            {/* 4 Macro Bars + Weekly Elastic Pool */}
            <div className="space-y-4 sm:col-span-7">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                    <span className="whitespace-nowrap font-medium text-cyan-500">
                      {tr(locale, '蛋白质 · 保肌', 'Protein · Muscle')}
                    </span>
                    <span className="whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">{dayMacros.protein}g</strong> / {plan.proteinG}g
                    </span>
                  </div>
                  <ProgressBar value={dayMacros.protein} max={plan.proteinG} colorClass="bg-cyan-500" />
                </div>

                <div>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                    <span className="whitespace-nowrap font-medium text-amber-500">
                      {tr(locale, '碳水化合物', 'Carbs')}
                    </span>
                    <span className="whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">{dayMacros.carbs}g</strong> / {plan.carbsG}g
                    </span>
                  </div>
                  <ProgressBar value={dayMacros.carbs} max={plan.carbsG} colorClass="bg-amber-500" />
                </div>

                <div>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                    <span className="whitespace-nowrap font-medium text-violet-400">
                      {tr(locale, '脂肪', 'Fat')}
                    </span>
                    <span className="whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">{dayMacros.fat}g</strong> / {plan.fatG}g
                    </span>
                  </div>
                  <ProgressBar value={dayMacros.fat} max={plan.fatG} colorClass="bg-violet-500" />
                </div>

                <div>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                    <span className="whitespace-nowrap font-medium text-emerald-500">
                      {tr(locale, '膳食纤维', 'Fiber')}
                    </span>
                    <span className="whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">{dayMacros.fiber}g</strong> / {plan.fiberG}g
                    </span>
                  </div>
                  <ProgressBar value={dayMacros.fiber} max={plan.fiberG} colorClass="bg-emerald-500" />
                </div>
              </div>

              {/* Anti-Guilt Weekly Rolling Calorie Pool */}
              <div className="lp-surface-2 rounded-2xl p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                    {tr(locale, '本周弹性热量池', 'Weekly Elastic Calorie Pool')}
                  </div>
                  <Badge
                    tone={
                      weeklyPool.status === 'flex-buffer'
                        ? 'emerald'
                        : weeklyPool.status === 'gentle-rebalance'
                          ? 'amber'
                          : 'cyan'
                    }
                  >
                    {tr(locale, '本周余量', 'Weekly Left')} {weeklyPool.weeklyRemaining.toLocaleString()} kcal
                  </Badge>
                </div>
                <div className="mt-2">
                  <ProgressBar
                    value={weeklyPool.weeklyConsumedTotal}
                    max={weeklyPool.weeklyBudgetTotal}
                    colorClass={
                      weeklyPool.status === 'gentle-rebalance'
                        ? 'bg-orange-400'
                        : 'bg-gradient-to-r from-emerald-500 to-cyan-500'
                    }
                    heightClass="h-2.5"
                  />
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {weeklyPool.messageZh}
                </p>
              </div>
            </div>
          </div>

          {/* Transparent Math Breakdown Drawer (SparkyFitness-inspired) */}
          {showMathBreakdown && (
            <div className="mt-5 rounded-2xl border border-emerald-500/25 bg-emerald-500/6 p-4 text-xs">
              <div className="font-semibold text-[var(--text-primary)]">
                透明公式拆解 · {plan.bmrCalc.formulaLabel}
              </div>
              <div className="mt-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
                BMR: {plan.bmrCalc.mathSteps}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                <div className="lp-surface-2 rounded-xl p-2.5">
                  <div className="text-[10px] text-[var(--text-muted)]">基础代谢 BMR</div>
                  <div className="mt-0.5 font-bold tabular-nums">{plan.bmrCalc.bmr} kcal</div>
                </div>
                <div className="lp-surface-2 rounded-xl p-2.5">
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {plan.tdeeSource === 'adaptive' ? '实测 TDEE' : '估算 TDEE'}
                  </div>
                  <div className="mt-0.5 font-bold tabular-nums">{plan.activeTdee} kcal</div>
                </div>
                <div className="lp-surface-2 rounded-xl p-2.5">
                  <div className="text-[10px] text-[var(--text-muted)]">计划缺口</div>
                  <div className="mt-0.5 font-bold tabular-nums text-emerald-500">
                    {plan.dailyDeficitOrSurplus > 0 ? `+${plan.dailyDeficitOrSurplus}` : plan.dailyDeficitOrSurplus} kcal
                  </div>
                </div>
                <div className="lp-surface-2 rounded-xl p-2.5">
                  <div className="text-[10px] text-[var(--text-muted)]">碳循环偏移</div>
                  <div className="mt-0.5 font-bold tabular-nums text-cyan-500">
                    {plan.cyclingOffset >= 0 ? `+${plan.cyclingOffset}` : plan.cyclingOffset} kcal
                  </div>
                </div>
                <div className="lp-surface-2 rounded-xl p-2.5">
                  <div className="text-[10px] text-[var(--text-muted)]">
                    运动回补 ({Math.round(profile.exerciseEatBackRatio * 100)}%)
                  </div>
                  <div className="mt-0.5 font-bold tabular-nums text-amber-500">
                    +{plan.exerciseBonus} kcal
                  </div>
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* Right Stack: Vitality Score + Weight Trend Mini Card */}
        <div className="flex flex-col gap-5 lg:col-span-4">
          {/* Composite Vitality Score */}
          <Card className="flex-1">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-[var(--text-muted)]">今日减脂节律分</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold tabular-nums text-[var(--text-primary)]">
                    {vitality.total}
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">/ 100</span>
                  <Badge tone={vitality.grade === 'S' || vitality.grade === 'A' ? 'emerald' : 'amber'}>
                    {vitality.grade} 级
                  </Badge>
                </div>
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 text-emerald-500">
                <Flame className="h-6 w-6" />
              </div>
            </div>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">{vitality.summaryZh}</p>
            <div className="mt-3 grid grid-cols-5 gap-1.5 text-center text-[10px]">
              {[
                { label: '热量', val: vitality.calorieScore, max: 30 },
                { label: '蛋白', val: vitality.proteinScore, max: 25 },
                { label: '饮水', val: vitality.hydrationScore, max: 15 },
                { label: '活动', val: vitality.movementScore, max: 15 },
                { label: '习惯', val: vitality.habitScore, max: 15 },
              ].map((item) => (
                <div key={item.label} className="lp-surface-2 rounded-lg py-1.5">
                  <div className="font-bold tabular-nums text-[var(--text-primary)]">
                    {item.val}/{item.max}
                  </div>
                  <div className="text-[var(--text-muted)]">{item.label}</div>
                </div>
              ))}
            </div>
          </Card>

          {/* Weight & EMA Mini Card */}
          <Card className="flex-1">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                  <Scale className="h-3.5 w-3.5 text-cyan-500" />
                  平滑趋势体重 (EMA)
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                    {formatWeightNumber(currentWeightKg, weightUnit, 1)}
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">{weightUnitLabel(weightUnit)}</span>
                  {latestWeight && (
                    <span className="text-xs tabular-nums text-[var(--text-secondary)]">
                      实测 {formatWeightNumber(latestWeight.scaleKg, weightUnit, 1)}
                    </span>
                  )}
                </div>
              </div>
              <Button size="sm" variant="subtle" onClick={() => setQuickWeighOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                记体重
              </Button>
            </div>

            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1 font-medium text-emerald-500 tabular-nums">
                <TrendingDown className="h-3.5 w-3.5" />
                近7天趋势 {formatWeightDelta(weightDelta7d, weightUnit)}
              </span>
              {adaptive.projectedGoalDate && (
                <button
                  type="button"
                  onClick={() => setActiveTab('trends')}
                  className="cursor-pointer text-[11px] text-[var(--text-muted)] underline-offset-2 hover:text-emerald-500 hover:underline"
                >
                  预计 {adaptive.projectedGoalDate} 达标 →
                </button>
              )}
            </div>

            {sparklineData.length >= 2 && (
              <div className="mt-2.5 h-16 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={sparklineData} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
                    <defs>
                      <linearGradient id="miniWeightGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <YAxis hide domain={['dataMin - 0.35', 'dataMax + 0.35']} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--tooltip-bg)',
                        border: '1px solid var(--border-strong)',
                        borderRadius: '10px',
                        fontSize: '11px',
                        padding: '4px 8px',
                      }}
                      labelFormatter={(l) => `${l}`}
                      formatter={(val: number) => [`${val.toFixed(2)} kg`, 'EMA 趋势']}
                    />
                    <Area
                      type="monotone"
                      dataKey="trendKg"
                      stroke="#06b6d4"
                      strokeWidth={2.4}
                      fill="url(#miniWeightGrad)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Row 1.5: Stepping-Stone Fat-Loss Milestones */}
      <MilestoneStepperCard
        startWeightKg={profile.startWeightKg}
        currentWeightKg={currentWeightKg}
        targetWeightKg={profile.targetWeightKg}
        weeklyRateKg={adaptive.weeklyRateKg ?? profile.weeklyRateKg}
        weightUnit={weightUnit}
        locale={locale}
        onOpenTrends={() => setActiveTab('trends')}
      />

      {/* Row 2: Water Glass + Intermittent Fasting Timer + Steps & Quick Workout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Water Card with Liquid Fill Visual */}
        <Card className="relative overflow-hidden">
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-cyan-500/18 via-cyan-500/8 to-transparent transition-all duration-700"
            style={{ height: `${waterPct}%` }}
          />
          <div className="relative flex items-start justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-cyan-500">
                <Droplets className="h-4 w-4" />
                饮水追踪
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                  {dayWaterMl}
                </span>
                <span className="text-xs tabular-nums text-[var(--text-muted)]">
                  / {profile.waterTargetMl} ml ({waterPct}%)
                </span>
              </div>
            </div>
            {dayWaterMl > 0 && (
              <button
                type="button"
                onClick={() => undoLastWater(selectedDate)}
                className="cursor-pointer rounded-lg px-2 py-1 text-[11px] text-[var(--text-muted)] hover:bg-slate-500/10"
              >
                撤一杯
              </button>
            )}
          </div>
          <div className="relative mt-4 flex flex-wrap gap-2">
            {[200, 350, 500].map((ml) => (
              <button
                key={ml}
                type="button"
                onClick={() => addWater(selectedDate, ml)}
                className="flex-1 cursor-pointer rounded-xl border border-cyan-500/30 bg-cyan-500/10 py-2 text-xs font-semibold tabular-nums text-cyan-600 transition hover:bg-cyan-500 hover:text-slate-950 dark:text-cyan-300"
              >
                +{ml}ml
              </button>
            ))}
          </div>
        </Card>

        {/* Live Intermittent Fasting Card */}
        <Card>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-amber-500">
                <Timer className="h-4 w-4" />
                轻断食节律 · {profile.fastingProtocol}
              </div>
              <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {activeFast ? formatDurationMs(fastElapsedMs) : '进食窗口中'}
              </div>
            </div>
            <Button
              size="sm"
              variant={activeFast ? 'danger' : 'primary'}
              onClick={() => (activeFast ? stopFasting() : startFasting())}
            >
              {activeFast ? (
                <>
                  <Square className="h-3 w-3" /> 结束
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" /> 开始
                </>
              )}
            </Button>
          </div>

          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="font-medium" style={{ color: fastStage.color }}>
                {activeFast ? fastStage.labelZh : '建议晚餐后一键开启'}
              </span>
              <span className="tabular-nums text-[var(--text-muted)]">
                目标 {fastTargetHours}h ({Math.round(fastProgress * 100)}%)
              </span>
            </div>
            <ProgressBar
              value={fastElapsedHours}
              max={fastTargetHours}
              colorClass="bg-gradient-to-r from-cyan-500 via-emerald-500 to-amber-500"
            />
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
              <p className="truncate text-[var(--text-muted)]">
                {activeFast ? fastStage.descZh : '16:8 轻断食有助于减少夜宵摄入、稳定胰岛素'}
              </p>
              {activeFast && (
                <button
                  type="button"
                  onClick={() => adjustFastingStart(Math.min(23, fastElapsedHours + 1))}
                  title="忘记及时点开始？将开断时间前移 1 小时"
                  className="shrink-0 cursor-pointer whitespace-nowrap rounded-md border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)] hover:border-amber-500/40 hover:text-[var(--text-primary)]"
                >
                  提前1h
                </button>
              )}
            </div>
          </div>
        </Card>

        {/* Steps & Quick Exercise Card */}
        <Card>
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-500">
                <Footprints className="h-4 w-4" />
                日常 NEAT 步数与运动
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                  {daySteps.toLocaleString()}
                </span>
                <span className="text-xs tabular-nums text-[var(--text-muted)]">
                  / {profile.stepTarget.toLocaleString()} 步
                </span>
              </div>
            </div>
            <Badge tone="amber">消耗 {dayExerciseBurn} kcal</Badge>
          </div>
          <div className="mt-2.5">
            <ProgressBar value={daySteps} max={profile.stepTarget} colorClass="bg-amber-500" />
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStepsForDate(selectedDate, daySteps + 1500)}
              className="lp-surface-2 flex-1 cursor-pointer rounded-xl py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-amber-500/40"
            >
              +1,500 步
            </button>
            <button
              type="button"
              onClick={() => {
                const walk = EXERCISE_PRESETS[0];
                addExerciseLog({
                  date: selectedDate,
                  name: walk.name,
                  category: walk.category,
                  durationMin: 30,
                  met: walk.met,
                  caloriesBurned: estimateExerciseBurn(walk.met, currentWeightKg, 30),
                });
              }}
              className="lp-surface-2 flex-1 cursor-pointer rounded-xl py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-emerald-500/40"
            >
              <Activity className="mr-1 inline h-3.5 w-3.5 text-emerald-500" />
              +快走30分
            </button>
          </div>
        </Card>
      </div>

      {/* Row 3: Meal Cards (7 cols) + Micro-Habits & Sleep Check-In (5 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Meals Column */}
        <Card className="lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">今日四餐快捷记录</h2>
              <p className="text-xs text-[var(--text-muted)]">
                点「复刻昨日」1 秒记录重复早餐，告别繁琐输入
              </p>
            </div>
            <Button size="sm" variant="subtle" onClick={() => setActiveTab('diary')}>
              完整日志 →
            </Button>
          </div>

          <div className="mt-4 space-y-3">
            {MEAL_META.map((meal) => {
              const items = dayFoods.filter((f) => f.mealType === meal.id);
              const mealKcal = items.reduce((s, f) => s + f.calories, 0);
              const mealP = items.reduce((s, f) => s + f.protein, 0);

              return (
                <div key={meal.id} className="lp-surface-2 rounded-2xl p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold ${meal.iconBg}`}
                      >
                        {meal.title.slice(0, 1)}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {meal.title}
                          </span>
                          <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                            {mealKcal} kcal
                          </span>
                          {mealP > 0 && (
                            <span className="text-[11px] tabular-nums text-cyan-500">
                              蛋白 {mealP.toFixed(0)}g
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">{meal.subtitle}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyMealFromYesterday(selectedDate, meal.id)}
                        title="复刻昨天同一餐"
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
                      >
                        <Copy className="h-3 w-3" />
                        复刻昨日
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickFoodMeal(meal.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 transition hover:bg-emerald-500 hover:text-slate-950 dark:text-emerald-300"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        添加
                      </button>
                    </div>
                  </div>

                  {items.length > 0 && (
                    <div className="mt-2.5 space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="group flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex-1 truncate text-[var(--text-primary)]">
                            <span>{item.name}</span>
                            <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">
                              {item.servingLabel}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2.5 tabular-nums">
                            <span className="text-[11px] text-cyan-500">P {item.protein}g</span>
                            <span className="font-semibold text-[var(--text-primary)]">
                              {item.calories} kcal
                            </span>
                            <button
                              type="button"
                              onClick={() => deleteFoodLog(item.id)}
                              aria-label={`删除${item.name}`}
                              className="cursor-pointer rounded p-1 text-[var(--text-muted)] opacity-60 transition hover:bg-orange-500/15 hover:text-orange-400 group-hover:opacity-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        {/* Micro-Habits & Sleep Column */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <Card className="flex-1">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">今日微习惯打卡</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  已完成 {completedHabitsCount} / {activeHabits.length} · 全部完成触发庆祝
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('habits')}
                className="cursor-pointer text-xs font-medium text-emerald-500 hover:underline"
              >
                热力图 →
              </button>
            </div>

            <div className="mt-3.5 space-y-2">
              {activeHabits.map((h) => {
                const done = completedHabitIds.includes(h.id);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleToggleHabit(h.id)}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                      done
                        ? 'border-emerald-500/35 bg-emerald-500/10'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                        done
                          ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                          : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm font-medium ${
                          done
                            ? 'text-[var(--text-secondary)] line-through'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {h.name}
                      </div>
                      <div className="truncate text-[11px] text-[var(--text-muted)]">
                        {h.description}
                      </div>
                    </div>
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: h.color }}
                    />
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Sleep & Recovery Quick Card */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Moon className="h-4 w-4 text-indigo-400" />
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  {tr(locale, '睡眠与恢复记录', 'Sleep & Recovery')}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {daySleep?.highSodium && (
                  <Badge tone="amber">高钠水肿标记</Badge>
                )}
                <Badge tone="violet">
                  {daySleep ? `${daySleep.hours} ${tr(locale, '小时', 'hrs')}` : tr(locale, '未记录', 'Not logged')}
                </Badge>
              </div>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              睡眠不足 &lt;6.5h 或昨夜高钠饮食易导致次日储水，顺手打标可自动喂给平台期水肿诊断
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {[5.5, 6.5, 7.5, 8.0, 8.5].map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() =>
                    upsertSleepLog({
                      date: selectedDate,
                      hours: hrs,
                      quality: hrs >= 7.5 ? 5 : hrs >= 6.5 ? 4 : 2,
                      highSodium: daySleep?.highSodium,
                    })
                  }
                  className={`min-w-[46px] flex-1 cursor-pointer rounded-xl py-1.5 text-xs font-semibold tabular-nums transition ${
                    daySleep?.hours === hrs
                      ? 'bg-indigo-500 text-white'
                      : 'lp-surface-2 text-[var(--text-secondary)] hover:border-indigo-400/50'
                  }`}
                >
                  {hrs}h
                </button>
              ))}
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  upsertSleepLog({
                    date: selectedDate,
                    hours: daySleep?.hours ?? 7.5,
                    quality: daySleep?.quality ?? 4,
                    highSodium: !daySleep?.highSodium,
                  })
                }
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-medium transition ${
                  daySleep?.highSodium
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-500'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:border-amber-500/40'
                }`}
              >
                <span>🍜</span>
                <span>
                  {daySleep?.highSodium ? '已标记：昨夜高钠/聚餐（易暂存水分）' : '标记昨夜高钠 / 重口聚餐'}
                </span>
              </button>
            </div>
          </Card>
        </div>
      </div>
      {/* Row 4: Smart Remaining-Budget Meal Recommender */}
      {smartMealSuggestions.length > 0 && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-500" />
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  下一顿吃什么？按今日剩余预算智能推荐
                </h2>
                <Badge tone="emerald">
                  余 {Math.max(0, remainingKcal)} kcal · 需补 {Math.max(0, Math.round(plan.proteinG - dayMacros.protein))}g 蛋白
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                告别晚上 6 点决策疲劳，以下组合自动匹配你今日剩余热量与保肌蛋白缺口
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-slate-500/10 p-1 text-xs">
              <span className="px-1.5 text-[11px] text-[var(--text-muted)]">记入：</span>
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
                  onClick={() => setRecommenderMeal(m.id)}
                  className={`cursor-pointer whitespace-nowrap rounded-lg px-2 py-1 text-xs font-medium transition ${
                    recommenderMeal === m.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
            {smartMealSuggestions.map((sug) => (
              <div
                key={sug.id}
                className="lp-surface-2 flex flex-col justify-between rounded-2xl p-4 transition hover:border-emerald-500/40"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      {sug.title}
                    </span>
                    <Badge tone="cyan">{sug.totalCalories} kcal</Badge>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {sug.reason}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] text-[var(--text-muted)]">
                    {sug.items.map((it) => (
                      <span
                        key={it.food.id}
                        className="rounded-md bg-slate-500/10 px-2 py-0.5 text-[var(--text-primary)]"
                      >
                        {it.food.name.split(' ')[0]} {it.grams}g
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-3.5 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex gap-2.5 text-[11px] tabular-nums">
                    <span className="font-semibold text-cyan-500">蛋 {sug.totalProtein}g</span>
                    <span className="text-amber-500">碳 {sug.totalCarbs}g</span>
                    <span className="text-violet-400">脂 {sug.totalFat}g</span>
                  </div>
                  <Button
                    size="sm"
                    variant="subtle"
                    onClick={() => {
                      for (const it of sug.items) {
                        addFoodLog({
                          date: selectedDate,
                          mealType: recommenderMeal,
                          foodId: it.food.id,
                          name: it.food.name,
                          grams: it.grams,
                          servingLabel: it.servingLabel,
                          ...it.macros,
                        });
                      }
                    }}
                  >
                    一键采纳
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
