import { useMemo } from 'react';
import { Flame, Scale, ShieldCheck, Sparkles } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyzeBodyCompositionAndDeficit } from '@/lib/bodyComposition';
import { formatWeight, formatWeightDelta, formatWeightNumber, weightUnitLabel } from '@/lib/units';
import type {
  AppPreferences,
  ExerciseLogEntry,
  FoodLogEntry,
  UserProfile,
  WeightLogEntry,
} from '@/types/health';
import { Badge, Button, Card } from '@/components/ui/Primitives';

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--tooltip-bg)',
  border: '1px solid var(--border-strong)',
  borderRadius: '12px',
  fontSize: '12px',
  color: 'var(--text-primary)',
};

export function BodyCompositionCard({
  profile,
  weightLogs,
  foodLogs,
  exerciseLogs,
  referenceDateIso,
  weightUnit,
  onWeighNow,
}: {
  profile: UserProfile;
  weightLogs: WeightLogEntry[];
  foodLogs: FoodLogEntry[];
  exerciseLogs: ExerciseLogEntry[];
  referenceDateIso: string;
  weightUnit: AppPreferences['weightUnit'];
  onWeighNow: () => void;
}) {
  const analysis = useMemo(
    () =>
      analyzeBodyCompositionAndDeficit({
        profile,
        weightLogs,
        foodLogs,
        exerciseLogs,
        referenceDateIso,
        windowDays: 30,
        weightUnit,
      }),
    [profile, weightLogs, foodLogs, exerciseLogs, referenceDateIso, weightUnit],
  );

  const unit = weightUnitLabel(weightUnit);
  const chartData = useMemo(
    () =>
      analysis.series.map((p) => ({
        ...p,
        fatDisplay: Number(formatWeightNumber(p.fatMassKg, weightUnit, 2)),
        leanDisplay: Number(formatWeightNumber(p.leanMassKg, weightUnit, 2)),
      })),
    [analysis.series, weightUnit],
  );

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Flame className="h-4 w-4 text-amber-500" />
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              30 日累计热缺口 &amp; 瘦体重/脂肪成分追踪
            </h2>
            <Badge tone={analysis.qualityTone}>{analysis.qualityBadgeZh}</Badge>
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            按 7,700 kcal ≈ 1 kg 纯脂肪换算累计能量缺口，并用瘦体重曲线验证“减的是纯脂而非肌肉”
          </p>
        </div>

        <Button size="sm" variant="subtle" onClick={onWeighNow}>
          <Scale className="h-3.5 w-3.5 text-cyan-500" />
          录体脂称重
        </Button>
      </div>

      {/* Top 4 KPI Tiles: Deficit Bank vs Real Fat/Lean Split */}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="lp-surface-2 rounded-xl p-3">
          <div className="text-[11px] text-[var(--text-muted)]">30 日累计热缺口</div>
          <div
            className={`mt-1 text-lg font-extrabold tabular-nums ${
              analysis.cumulativeDeficitKcal >= 0 ? 'text-emerald-500' : 'text-orange-400'
            }`}
          >
            {analysis.cumulativeDeficitKcal >= 0 ? '-' : '+'}
            {Math.abs(analysis.cumulativeDeficitKcal).toLocaleString()}
            <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">kcal</span>
          </div>
          <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
            基于近 {analysis.loggedFoodDays} 个饮食记录日
          </div>
        </div>

        <div className="lp-surface-2 rounded-xl p-3">
          <div className="text-[11px] text-[var(--text-muted)]">理论纯脂燃烧</div>
          <div className="mt-1 text-lg font-extrabold tabular-nums text-amber-500">
            {analysis.theoreticalFatLossKg >= 0
              ? `-${formatWeightNumber(analysis.theoreticalFatLossKg, weightUnit, 2)}`
              : `+${formatWeightNumber(Math.abs(analysis.theoreticalFatLossKg), weightUnit, 2)}`}
            <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">{unit}</span>
          </div>
          <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
            同期实测趋势 {formatWeightDelta(-analysis.actualTrendLossKg, weightUnit, 2)}
          </div>
        </div>

        <div className="lp-surface-2 rounded-xl p-3">
          <div className="text-[11px] text-[var(--text-muted)]">当前瘦体重 (肌肉骨骼)</div>
          <div className="mt-1 text-lg font-extrabold tabular-nums text-cyan-500">
            {analysis.latestLeanKg !== null
              ? formatWeight(analysis.latestLeanKg, weightUnit, 1)
              : '--'}
          </div>
          <div className="mt-0.5 text-[10px] tabular-nums text-[var(--text-muted)]">
            {analysis.leanDeltaKg !== null
              ? `30日变化 ${formatWeightDelta(analysis.leanDeltaKg, weightUnit, 2)}`
              : '填入体脂率后解锁'}
          </div>
        </div>

        <div className="lp-surface-2 rounded-xl p-3">
          <div className="text-[11px] text-[var(--text-muted)]">当前估算脂肪量</div>
          <div className="mt-1 text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
            {analysis.latestFatKg !== null
              ? formatWeight(analysis.latestFatKg, weightUnit, 1)
              : '--'}
          </div>
          <div className="mt-0.5 text-[10px] tabular-nums text-[var(--text-muted)]">
            {analysis.fatDeltaKg !== null
              ? `30日变化 ${formatWeightDelta(analysis.fatDeltaKg, weightUnit, 2)} · 体脂 ${analysis.latestBodyFatPct}%`
              : '支持体脂秤截图导入'}
          </div>
        </div>
      </div>

      {/* Dual-Area Body Composition Chart */}
      <div className="mt-4">
        {chartData.length < 2 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
            <ShieldCheck className="h-6 w-6 text-cyan-500/70" />
            <p className="mt-2 font-medium text-[var(--text-primary)]">
              再记录 2 次带体脂率的称重，即可绘制瘦体重 vs 脂肪量双曲线
            </p>
            <p className="mt-1 max-w-md text-[11px]">
              体脂秤截图可直接发给「AI 助手」自动填入体重与体脂率，系统会自动拆解纯脂减少与肌肉保留情况。
            </p>
          </div>
        ) : (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="leanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="fatGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  yAxisId="lean"
                  domain={['dataMin - 1', 'dataMax + 1']}
                  tick={{ fill: '#06b6d4', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  unit={unit}
                />
                <YAxis
                  yAxisId="fat"
                  orientation="right"
                  domain={['dataMin - 1', 'dataMax + 1']}
                  tick={{ fill: '#f59e0b', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  unit={unit}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area
                  yAxisId="lean"
                  type="monotone"
                  dataKey="leanDisplay"
                  name={`瘦体重 (${unit})`}
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  fill="url(#leanGrad)"
                  dot={false}
                />
                <Area
                  yAxisId="fat"
                  type="monotone"
                  dataKey="fatDisplay"
                  name={`脂肪量 (${unit})`}
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  fill="url(#fatGrad)"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Alignment & Muscle-Retention Coaching Strip */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/6 px-3 py-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
          <span>{analysis.alignmentNoteZh}</span>
        </div>
        <div className="flex items-start gap-2 rounded-xl border border-cyan-500/20 bg-cyan-500/6 px-3 py-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-500" />
          <span>{analysis.coachingInsightZh}</span>
        </div>
      </div>
    </Card>
  );
}
