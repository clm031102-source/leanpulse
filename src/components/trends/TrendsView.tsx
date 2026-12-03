import { useMemo, useState } from 'react';
import {
  Activity,
  Brain,
  CheckCircle2,
  Compass,
  FileText,
  History,
  Moon,
  Plus,
  Ruler,
  Scale,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import { diagnoseFatLossPlateau } from '@/lib/plateauEngine';
import { analyzeMealRhythm } from '@/lib/mealRhythm';
import { analyzeBodyCompositionAndDeficit } from '@/lib/bodyComposition';
import { WhatIfSimulatorCard } from '@/components/trends/WhatIfSimulatorCard';
import { MealRhythmCard } from '@/components/trends/MealRhythmCard';
import { BodyCompositionCard } from '@/components/trends/BodyCompositionCard';
import { PrintableReportModal } from '@/components/trends/PrintableReportModal';
import {
  formatWeight,
  formatWeightDelta,
  formatWeightNumber,
  weightUnitLabel,
} from '@/lib/units';
import type { WeightLogEntry } from '@/types/health';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { useHealthStore } from '@/store/useHealthStore';
import { tr } from '@/lib/i18n';
import {
  calculateBmi,
  calculateDailyTargetPlan,
  computeAdaptiveTdee,
  computeSleepWeightCorrelation,
} from '@/lib/nutrition';
import { addDaysIso, formatMonthDay } from '@/lib/date';
import { Badge, Button, Card, ProgressBar } from '@/components/ui/Primitives';

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--tooltip-bg)',
  border: '1px solid var(--border-strong)',
  borderRadius: '12px',
  fontSize: '12px',
  color: 'var(--text-primary)',
};

export function TrendsView() {
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const weightUnit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const bodyMeasurements = useHealthStore((s) => s.bodyMeasurements);
  const sleepLogs = useHealthStore((s) => s.sleepLogs);

  const applyAdaptiveCalibration = useHealthStore((s) => s.applyAdaptiveCalibration);
  const addBodyMeasurement = useHealthStore((s) => s.addBodyMeasurement);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const deleteWeightLog = useHealthStore((s) => s.deleteWeightLog);
  const updateWeightMood = useHealthStore((s) => s.updateWeightMood);

  const [rangeDays, setRangeDays] = useState<14 | 30 | 90>(30);
  const [showMeasureForm, setShowMeasureForm] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const latestBm = bodyMeasurements[bodyMeasurements.length - 1];
  const [waist, setWaist] = useState(latestBm?.waistCm ? String(latestBm.waistCm) : '84.0');
  const [hip, setHip] = useState(latestBm?.hipCm ? String(latestBm.hipCm) : '96.0');
  const [chest, setChest] = useState(latestBm?.chestCm ? String(latestBm.chestCm) : '96.0');
  const [thigh, setThigh] = useState(latestBm?.thighCm ? String(latestBm.thighCm) : '56.0');

  const adaptive = useMemo(
    () => computeAdaptiveTdee(profile, foodLogs, weightLogs, selectedDate),
    [profile, foodLogs, weightLogs, selectedDate],
  );

  const plateau = useMemo(
    () =>
      diagnoseFatLossPlateau({
        profile,
        weightLogs,
        foodLogs,
        sleepLogs,
        referenceDateIso: selectedDate,
      }),
    [profile, weightLogs, foodLogs, sleepLogs, selectedDate],
  );

  const reportMealRhythm = useMemo(
    () => analyzeMealRhythm(foodLogs, selectedDate, 14),
    [foodLogs, selectedDate],
  );

  const reportBodyComp = useMemo(
    () =>
      analyzeBodyCompositionAndDeficit({
        profile,
        weightLogs,
        foodLogs,
        exerciseLogs,
        referenceDateIso: selectedDate,
        windowDays: 30,
        weightUnit,
      }),
    [profile, weightLogs, foodLogs, exerciseLogs, selectedDate, weightUnit],
  );

  const MOOD_CYCLE: NonNullable<WeightLogEntry['mood']>[] = ['great', 'calm', 'tired', 'bloated'];

  const currentWeight = adaptive.latestTrendKg ?? profile.startWeightKg;
  const bmi = calculateBmi(currentWeight, profile.heightCm);
  const totalLostKg = Number((profile.startWeightKg - currentWeight).toFixed(2));
  const totalGoalDelta = Math.max(0.1, profile.startWeightKg - profile.targetWeightKg);
  const goalProgressPct = Math.min(100, Math.max(0, Math.round((totalLostKg / totalGoalDelta) * 100)));

  // Weight chart filtered by range
  const weightChartData = useMemo(() => {
    const cutoff = addDaysIso(selectedDate, -(rangeDays - 1));
    return adaptive.weightSeries
      .filter((p) => p.date >= cutoff && p.date <= selectedDate)
      .map((p) => ({
        ...p,
        label: formatMonthDay(p.date),
      }));
  }, [adaptive.weightSeries, rangeDays, selectedDate]);

  // 14-day Calorie Intake vs Target + Protein Consistency
  const nutrition14d = useMemo(() => {
    const rows = [];
    for (let i = 13; i >= 0; i--) {
      const d = addDaysIso(selectedDate, -i);
      const dayItems = foodLogs.filter((f) => f.date === d);
      const calories = Math.round(dayItems.reduce((s, f) => s + f.calories, 0));
      const protein = Math.round(dayItems.reduce((s, f) => s + f.protein, 0));
      const carbs = Math.round(dayItems.reduce((s, f) => s + f.carbs, 0));
      const fat = Math.round(dayItems.reduce((s, f) => s + f.fat, 0));
      const exBurn = exerciseLogs
        .filter((e) => e.date === d)
        .reduce((s, e) => s + e.caloriesBurned, 0);
      const target = calculateDailyTargetPlan(profile, currentWeight, d, exBurn);
      rows.push({
        date: d,
        label: formatMonthDay(d),
        calories,
        targetCalories: target.targetCalories,
        protein,
        targetProtein: target.proteinG,
        carbs,
        fat,
        over: calories > target.targetCalories * 1.06,
      });
    }
    return rows;
  }, [selectedDate, foodLogs, exerciseLogs, profile, currentWeight]);

  // Macro energy split over last 14 logged days
  const macroDonutData = useMemo(() => {
    const activeDays = nutrition14d.filter((d) => d.calories > 0);
    if (activeDays.length === 0) return [];
    const sumP = activeDays.reduce((s, d) => s + d.protein, 0) * 4;
    const sumC = activeDays.reduce((s, d) => s + d.carbs, 0) * 4;
    const sumF = activeDays.reduce((s, d) => s + d.fat, 0) * 9;
    const total = Math.max(1, sumP + sumC + sumF);
    return [
      { name: '蛋白质', value: Math.round((sumP / total) * 100), color: '#06b6d4' },
      { name: '碳水', value: Math.round((sumC / total) * 100), color: '#f59e0b' },
      { name: '脂肪', value: Math.round((sumF / total) * 100), color: '#a855f7' },
    ];
  }, [nutrition14d]);

  const sleepCorrData = useMemo(
    () => computeSleepWeightCorrelation(sleepLogs, weightLogs),
    [sleepLogs, weightLogs],
  );

  const poorSleepAvgSpike = useMemo(() => {
    const poor = sleepCorrData.filter((p) => p.sleepHours < 6.5);
    if (poor.length === 0) return null;
    return Number((poor.reduce((s, p) => s + p.nextDayWeightDelta, 0) / poor.length).toFixed(2));
  }, [sleepCorrData]);

  const whr =
    latestBm?.waistCm && latestBm?.hipCm
      ? Number((latestBm.waistCm / latestBm.hipCm).toFixed(2))
      : null;

  const leanMassKg =
    profile.bodyFatPct && profile.bodyFatPct > 3
      ? Number((currentWeight * (1 - profile.bodyFatPct / 100)).toFixed(1))
      : null;

  const handleSaveMeasurement = () => {
    addBodyMeasurement({
      date: selectedDate,
      waistCm: Number(waist) || undefined,
      hipCm: Number(hip) || undefined,
      chestCm: Number(chest) || undefined,
      thighCm: Number(thigh) || undefined,
    });
    setShowMeasureForm(false);
  };

  const currentPlan = useMemo(
    () => calculateDailyTargetPlan(profile, currentWeight, selectedDate, 0),
    [profile, currentWeight, selectedDate],
  );

  const avgStats14d = useMemo(() => {
    const active = nutrition14d.filter((d) => d.calories > 0);
    const n = Math.max(1, active.length);
    return {
      avgKcal: Math.round(active.reduce((s, d) => s + d.calories, 0) / n),
      avgProtein: Math.round(active.reduce((s, d) => s + d.protein, 0) / n),
      proteinHitDays: nutrition14d.filter((d) => d.protein >= d.targetProtein * 0.85).length,
    };
  }, [nutrition14d]);

  return (
    <div className="space-y-5">
      {/* Row 0: Analytics Header + PDF Coach Report Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">
            {tr(locale, '数据可视化与自适应代谢中心', 'Analytics & Adaptive Metabolism Hub')}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {tr(
              locale,
              '以 21 天闭环算法过滤水分噪音，支持随时导出 30 日临床级 PDF 教练报告',
              '21-day closed-loop Adaptive TDEE & EMA weight smoothing with printable 30d PDF report',
            )}
          </p>
        </div>
        <Button size="sm" variant="subtle" onClick={() => setReportOpen(true)}>
          <FileText className="h-3.5 w-3.5 text-emerald-500" />
          {tr(locale, '30 日周期报告 (打印 / PDF)', '30d Coach Report (Print / PDF)')}
        </Button>
      </div>

      {/* Row 1: Top KPI Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>累计趋势减重</span>
            <TrendingDown className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold tabular-nums text-emerald-500">
              {totalLostKg >= 0
                ? `-${formatWeightNumber(totalLostKg, weightUnit, 1)}`
                : `+${formatWeightNumber(Math.abs(totalLostKg), weightUnit, 1)}`}
            </span>
            <span className="text-xs text-[var(--text-muted)]">{weightUnitLabel(weightUnit)}</span>
          </div>
          <div className="mt-2">
            <ProgressBar value={goalProgressPct} max={100} heightClass="h-1.5" />
          </div>
          <div className="mt-1.5 text-[11px] tabular-nums text-[var(--text-muted)]">
            完成度 {goalProgressPct}% · 距 {formatWeight(profile.targetWeightKg, weightUnit, 1)} 还差{' '}
            <span className="whitespace-nowrap">
              {formatWeight(Math.max(0, currentWeight - profile.targetWeightKg), weightUnit, 1)}
            </span>
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>实测动态 TDEE</span>
            <Brain className="h-4 w-4 text-cyan-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
              {adaptive.observedTdee ?? adaptive.formulaTdee}
            </span>
            <span className="text-xs text-[var(--text-muted)]">kcal/日</span>
          </div>
          <div className="mt-2 text-[11px] text-[var(--text-secondary)]">
            {adaptive.status === 'ready'
              ? `21日实测反推 · 公式估 ${adaptive.formulaTdee} kcal`
              : `校准中：已录饮食 ${adaptive.loggedFoodDays}/${adaptive.requiredFoodDays} 天`}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>当前周均减脂速率</span>
            <Target className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
              {adaptive.weeklyRateKg !== null
                ? `${adaptive.weeklyRateKg > 0 ? '+' : ''}${adaptive.weeklyRateKg.toFixed(2)}`
                : profile.weeklyRateKg.toFixed(2)}
            </span>
            <span className="text-xs text-[var(--text-muted)]">kg/周</span>
          </div>
          <div className="mt-2 text-[11px] text-[var(--text-secondary)]">
            {adaptive.projectedGoalDate
              ? `预计 ${adaptive.projectedGoalDate} 达标 (${adaptive.weeksToGoal}周)`
              : '持续记录体重后自动预测达标日期'}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>身体成分概览</span>
            <Scale className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-1.5 sm:gap-2">
            <span className="whitespace-nowrap text-xl font-extrabold tabular-nums text-[var(--text-primary)] sm:text-2xl">
              BMI {bmi.bmi}
            </span>
            <Badge tone={bmi.bmi < 24 ? 'emerald' : 'amber'}>{bmi.labelZh}</Badge>
          </div>
          <div className="mt-2 truncate text-[11px] tabular-nums text-[var(--text-secondary)]">
            {leanMassKg ? `瘦体重 ${leanMassKg}kg · 体脂 ${profile.bodyFatPct}%` : '录入体脂率可追踪瘦体重'}
            {whr ? ` · WHR ${whr}` : ''}
          </div>
        </Card>
      </div>

      {/* Row 2: MacroFactor-Style Adaptive Weekly Check-In Coach Banner */}
      <Card className="border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-cyan-500/6 to-transparent">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                自适应代谢教练 · 每周智能校准 (MacroFactor 闭环算法)
              </h2>
              <Badge tone={adaptive.status === 'ready' ? 'emerald' : 'cyan'}>
                {adaptive.status === 'ready' ? '已就绪' : '数据校准中'}
              </Badge>
            </div>
            {adaptive.weeklyCheckIn ? (
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {adaptive.weeklyCheckIn.reasonZh}
                <span className="ml-2 font-semibold tabular-nums text-[var(--text-primary)]">
                  当前基准 {adaptive.weeklyCheckIn.currentCalories} kcal → 建议{' '}
                  {adaptive.weeklyCheckIn.proposedCalories} kcal
                </span>
              </p>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                记录满 10 天完整饮食与 4 次称重（跨度 ≥10 天）后，算法将脱离固定公式，直接根据你的真实体重趋势动态校准代谢。
              </p>
            )}
          </div>

          {adaptive.weeklyCheckIn ? (
            <Button
              size="sm"
              disabled={!adaptive.weeklyCheckIn.eligible}
              onClick={() =>
                applyAdaptiveCalibration(
                  adaptive.weeklyCheckIn!.proposedCalibratedTdee,
                  adaptive.weeklyCheckIn!.currentCalories,
                  adaptive.weeklyCheckIn!.proposedCalories,
                )
              }
            >
              <CheckCircle2 className="h-4 w-4" />
              {adaptive.weeklyCheckIn.eligible
                ? `应用温和校准 (${adaptive.weeklyCheckIn.proposedCalories} kcal/日)`
                : '当前预算已达最优'}
            </Button>
          ) : (
            <Button size="sm" variant="subtle" onClick={() => setQuickWeighOpen(true)}>
              补充今日称重
            </Button>
          )}
        </div>
      </Card>

      {/* Row 2.5: 14-Day Plateau & Water-Mask Diagnostic Advisor */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Compass className="h-4 w-4 text-cyan-500" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              14 日平台期与减脂节奏诊断
            </h2>
            <Badge
              tone={
                plateau.status === 'optimal'
                  ? 'emerald'
                  : plateau.status === 'water-mask'
                    ? 'cyan'
                    : plateau.status === 'too-fast' || plateau.status === 'plateau'
                      ? 'amber'
                      : 'neutral'
              }
            >
              {plateau.badgeLabel}
            </Badge>
          </div>
          <div className="flex items-center gap-3 text-[11px] tabular-nums text-[var(--text-muted)]">
            <span>14日控卡率 {plateau.adherencePct14d}%</span>
            <span>·</span>
            <span>少睡天数 {plateau.poorSleepNights14d} 天</span>
          </div>
        </div>
        <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">{plateau.headline}</p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
          {plateau.explanation}
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
          {plateau.actionSteps.map((step, idx) => (
            <div
              key={idx}
              className="lp-surface-2 flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs text-[var(--text-secondary)]"
            >
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/18 text-[10px] font-bold text-emerald-500">
                {idx + 1}
              </span>
              <span className="leading-snug">{step}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* Row 3: Primary Chart — Weight Raw Scale vs Smooth EMA Trend */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              体重波动 vs EMA 平滑趋势曲线
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              实测点受水分、盐分与排便影响上下跳动；青色 EMA 平滑线才是真实的脂肪变化趋势
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {([14, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition ${
                  rangeDays === d
                    ? 'bg-emerald-500 text-slate-950'
                    : 'lp-surface-2 text-[var(--text-secondary)]'
                }`}
              >
                近 {d} 天
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 h-72 w-full">
          {weightChartData.length < 2 ? (
            <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
              <Scale className="mb-2 h-7 w-7 text-cyan-500/70" />
              <p className="font-medium text-[var(--text-primary)]">再记录 1 次晨重即可绘制 EMA 平滑曲线</p>
              <p className="mt-1">建议每周称重 3–4 次，也可直接用顶部「AI 识图」上传体脂秤截图</p>
              <Button size="sm" variant="subtle" className="mt-3" onClick={() => setQuickWeighOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                记录今日体重
              </Button>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weightChartData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={[
                    (dataMin: number) => Math.floor(dataMin - 1),
                    (dataMax: number) => Math.ceil(dataMax + 1),
                  ]}
                  width={54}
                  tickFormatter={(v: number) => `${Number(v).toFixed(1)}kg`}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <ReferenceLine
                  y={profile.targetWeightKg}
                  stroke="#10b981"
                  strokeDasharray="6 4"
                  label={{
                    value: `目标 ${profile.targetWeightKg}kg`,
                    fill: '#10b981',
                    fontSize: 11,
                    position: 'insideTopRight',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="scaleKg"
                  name="实测体重 (kg)"
                  stroke="#94a3b8"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                  dot={{ r: 3, fill: '#94a3b8' }}
                  activeDot={{ r: 5 }}
                  animationDuration={320}
                />
                <Line
                  type="monotone"
                  dataKey="trendKg"
                  name="EMA 平滑趋势 (kg)"
                  stroke="#06b6d4"
                  strokeWidth={3}
                  dot={false}
                  activeDot={{ r: 6, fill: '#06b6d4' }}
                  animationDuration={320}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {/* Row 4: Calorie Adherence + Macro Distribution & Protein Consistency */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                近 14 天热量摄入 vs 碳循环预算
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                绿色代表稳健控卡，暖橙代表弹性聚餐日，虚线为每日动态目标线
              </p>
            </div>
          </div>

          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={nutrition14d} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="calories" name="实际摄入 (kcal)" radius={[6, 6, 0, 0]} maxBarSize={26}>
                  {nutrition14d.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.over ? '#fb923c' : '#10b981'}
                      fillOpacity={0.85}
                    />
                  ))}
                </Bar>
                <Line
                  type="stepAfter"
                  dataKey="targetCalories"
                  name="当日预算线 (kcal)"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            三大营养素供能占比与蛋白达标
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            减脂期蛋白质供能占 25–35% 最利于保肌与维持饱腹感
          </p>

          <div className="mt-3 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
            {macroDonutData.length === 0 ? (
              <div className="col-span-full flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                <p>记下今天第一餐后，这里将自动呈现蛋白质 / 碳水 / 脂肪供能占比环</p>
              </div>
            ) : (
              <>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={macroDonutData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={44}
                        outerRadius={68}
                        paddingAngle={4}
                      >
                        {macroDonutData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => `${v}%`} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2.5">
                  {macroDonutData.map((m) => (
                    <div key={m.name} className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: m.color }}
                        />
                        {m.name}
                      </span>
                      <strong className="tabular-nums text-[var(--text-primary)]">{m.value}%</strong>
                    </div>
                  ))}
                  <div className="lp-surface-2 mt-2 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                    <span className="whitespace-nowrap">近14天蛋白达标</span>
                    <strong className="whitespace-nowrap tabular-nums text-cyan-500">
                      {nutrition14d.filter((d) => d.protein >= d.targetProtein * 0.85).length}/14 天
                    </strong>
                  </div>
                </div>
              </>
            )}
          </div>
        </Card>
      </div>

      {/* Row 4.5: Meal Energy & Protein Pulse Rhythm (14d) */}
      <MealRhythmCard
        foodLogs={foodLogs}
        referenceDateIso={selectedDate}
        onStartLogging={() => setActiveTab('ai')}
      />

      {/* Row 4.8: 30d Cumulative Deficit & Lean Mass vs Fat Mass Composition */}
      <BodyCompositionCard
        profile={profile}
        weightLogs={weightLogs}
        foodLogs={foodLogs}
        exerciseLogs={exerciseLogs}
        referenceDateIso={selectedDate}
        weightUnit={weightUnit}
        onWeighNow={() => setQuickWeighOpen(true)}
      />

      {/* Row 5: Body Measurements + Sleep × Weight Fluctuation Correlation */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Ruler className="h-4 w-4 text-emerald-500" />
                <h2 className="text-base font-bold text-[var(--text-primary)]">围度塑形趋势 (cm)</h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                体重平台但腰围已缩小 2cm，围度是击碎平台期焦虑的最佳证据
              </p>
            </div>
            <Button size="sm" variant="subtle" onClick={() => setShowMeasureForm((v) => !v)}>
              <Plus className="h-3.5 w-3.5" />
              记围度
            </Button>
          </div>

          {showMeasureForm && (
            <div className="lp-surface-2 mt-3 grid grid-cols-2 gap-2.5 rounded-2xl p-3 sm:grid-cols-5">
              {[
                { label: '腰围 cm', val: waist, set: setWaist },
                { label: '臀围 cm', val: hip, set: setHip },
                { label: '胸围 cm', val: chest, set: setChest },
                { label: '大腿 cm', val: thigh, set: setThigh },
              ].map((field) => (
                <div key={field.label}>
                  <label className="mb-1 block text-[10px] text-[var(--text-muted)]">
                    {field.label}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={field.val}
                    onChange={(e) => field.set(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs tabular-nums"
                  />
                </div>
              ))}
              <div className="flex items-end">
                <Button size="sm" className="w-full" onClick={handleSaveMeasurement}>
                  保存
                </Button>
              </div>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              腰围 {latestBm?.waistCm ? `${latestBm.waistCm} cm` : '--'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-cyan-500" />
              臀围 {latestBm?.hipCm ? `${latestBm.hipCm} cm` : '--'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              大腿围 {latestBm?.thighCm ? `${latestBm.thighCm} cm` : '--'}
            </span>
          </div>

          <div className="mt-2 h-52 w-full">
            {bodyMeasurements.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                <p>暂无围度记录 · 点击右上角「记围度」记录首次腰/臀/大腿围</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={bodyMeasurements.map((b) => ({ ...b, label: formatMonthDay(b.date) }))}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis dataKey="label" tick={{ fill: 'var(--chart-axis)', fontSize: 11 }} />
                  <YAxis domain={['dataMin - 2', 'dataMax + 2']} tick={{ fill: 'var(--chart-axis)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Line type="monotone" dataKey="waistCm" name="腰围 (cm)" stroke="#10b981" strokeWidth={2.5} animationDuration={300} />
                  <Line type="monotone" dataKey="hipCm" name="臀围 (cm)" stroke="#06b6d4" strokeWidth={2} animationDuration={300} />
                  <Line type="monotone" dataKey="thighCm" name="大腿围 (cm)" stroke="#f59e0b" strokeWidth={2} animationDuration={300} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Moon className="h-4 w-4 text-indigo-400" />
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  睡眠时长 × 次日体重噪音关联
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                用自己的数据看见规律：晚睡或高盐饮食次日涨秤大概率是水分滞留
              </p>
            </div>
            {poorSleepAvgSpike !== null && (
              <Badge tone="violet">
                少睡次日均值 {poorSleepAvgSpike > 0 ? `+${poorSleepAvgSpike}` : poorSleepAvgSpike}kg
              </Badge>
            )}
          </div>

          <div className="mt-4 h-56 w-full">
            {sleepCorrData.length < 2 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                <p>连续记录 2 天以上的睡眠与次日晨重后，自动生成睡眠×体重噪音散点图</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 12, right: 18, left: -8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis
                    type="number"
                    dataKey="sleepHours"
                    name="睡眠时长"
                    unit="h"
                    domain={[5, 9]}
                    tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  />
                  <YAxis
                    type="number"
                    dataKey="nextDayWeightDelta"
                    name="次日体重变化"
                    unit="kg"
                    domain={['dataMin - 0.25', 'dataMax + 0.25']}
                    tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  />
                  <ZAxis range={[55, 55]} />
                  <ReferenceLine y={0} stroke="var(--border-strong)" strokeDasharray="3 3" />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(value: number, name: string) =>
                      name === '睡眠时长' ? `${value} 小时` : `${value > 0 ? '+' : ''}${value} kg`
                    }
                  />
                  <Scatter name="睡眠与波动" data={sleepCorrData} fill="#818cf8" fillOpacity={0.85} />
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
            <Activity className="h-3.5 w-3.5 text-emerald-500" />
            <span>
              洞察：睡够 7.5h+ 时皮质醇更稳定，次日体重往往更贴近真实脂肪下降斜率。
            </span>
          </div>
        </Card>
      </div>

      {/* Row 5.5: Interactive What-If Fat-Loss Trajectory Simulator */}
      <WhatIfSimulatorCard
        currentWeightKg={currentWeight}
        targetWeightKg={profile.targetWeightKg}
        baselineWeeklyRateKg={adaptive.weeklyRateKg ?? profile.weeklyRateKg}
        startDateIso={selectedDate}
      />

      {/* Row 6: Weight & Water-Noise History Ledger */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-cyan-500" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                近期称重与水分波动明细 (最近 14 条)
              </h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              直观对比实测秤重与 EMA 趋势之差，辨别短期水肿与真实减脂
            </p>
          </div>
          <Button size="sm" variant="subtle" onClick={() => setQuickWeighOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            新增称重
          </Button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                <th className="py-2 pr-3 font-medium">日期</th>
                <th className="py-2 pr-3 font-medium">实测体重</th>
                <th className="py-2 pr-3 font-medium">EMA 趋势</th>
                <th className="py-2 pr-3 font-medium">水分噪音差值</th>
                <th className="py-2 pr-3 font-medium">体脂率</th>
                <th className="py-2 pr-3 font-medium">体感状态</th>
                <th className="py-2 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {adaptive.weightSeries.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-6 text-center text-xs text-[var(--text-muted)]"
                  >
                    暂无称重记录，点击右上角「新增称重」即可开启 EMA 平滑趋势追踪
                  </td>
                </tr>
              ) : (
                [...adaptive.weightSeries]
                  .reverse()
                  .slice(0, 14)
                  .map((row) => {
                    const noise = Number((row.scaleKg - row.trendKg).toFixed(2));
                    const moodLabel =
                      row.mood === 'great'
                        ? '✨ 轻盈'
                        : row.mood === 'bloated'
                          ? '💧 微水肿'
                          : row.mood === 'tired'
                            ? '😴 睡偏少'
                            : '😌 平稳';
                    return (
                      <tr key={row.entryId} className="hover:bg-slate-500/5">
                        <td className="py-2.5 pr-3 tabular-nums text-[var(--text-primary)]">
                          {row.date}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold tabular-nums text-[var(--text-primary)]">
                          {formatWeight(row.scaleKg, weightUnit, 1)}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold tabular-nums text-cyan-500">
                          {formatWeight(row.trendKg, weightUnit, 2)}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums">
                          <span
                            className={
                              noise > 0.35
                                ? 'text-orange-400'
                                : noise < -0.2
                                  ? 'text-emerald-500'
                                  : 'text-[var(--text-secondary)]'
                            }
                          >
                            {formatWeightDelta(noise, weightUnit, 2)}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums text-[var(--text-secondary)]">
                          {row.bodyFatPct ? `${row.bodyFatPct.toFixed(1)}%` : '--'}
                        </td>
                        <td className="py-2.5 pr-3">
                          <button
                            type="button"
                            title="点击切换当日体感状态"
                            onClick={() => {
                              const curr = row.mood ?? 'calm';
                              const next =
                                MOOD_CYCLE[(MOOD_CYCLE.indexOf(curr) + 1) % MOOD_CYCLE.length];
                              updateWeightMood(row.entryId, next);
                            }}
                            className="lp-surface-2 cursor-pointer whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)] transition hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
                          >
                            {moodLabel}
                          </button>
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => deleteWeightLog(row.entryId)}
                            aria-label={`删除 ${row.date} 体重记录`}
                            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-orange-500/15 hover:text-orange-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <PrintableReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        profile={profile}
        weightUnit={weightUnit}
        dateIso={selectedDate}
        currentWeightKg={currentWeight}
        totalLostKg={totalLostKg}
        bmi={bmi.bmi}
        bmiLabel={bmi.labelZh}
        adaptive={adaptive}
        plan={currentPlan}
        plateau={plateau}
        avgKcal14d={avgStats14d.avgKcal}
        avgProtein14d={avgStats14d.avgProtein}
        proteinHitDays14d={avgStats14d.proteinHitDays}
        waistStartCm={bodyMeasurements[0]?.waistCm}
        waistCurrentCm={latestBm?.waistCm}
        mealRhythm={reportMealRhythm}
        bodyComp={reportBodyComp}
      />
    </div>
  );
}
