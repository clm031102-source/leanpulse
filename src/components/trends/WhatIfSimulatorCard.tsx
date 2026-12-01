import { useMemo, useState } from 'react';
import { Footprints, RotateCcw, Sliders, Sparkles, UtensilsCrossed } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { simulateWhatIfTrajectory } from '@/lib/labelAndSimulator';
import { Badge, Button, Card } from '@/components/ui/Primitives';

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--tooltip-bg)',
  border: '1px solid var(--border-strong)',
  borderRadius: '12px',
  fontSize: '12px',
  color: 'var(--text-primary)',
};

export function WhatIfSimulatorCard({
  currentWeightKg,
  targetWeightKg,
  baselineWeeklyRateKg,
  startDateIso,
}: {
  currentWeightKg: number;
  targetWeightKg: number;
  baselineWeeklyRateKg: number;
  startDateIso: string;
}) {
  const [extraSteps, setExtraSteps] = useState(2000);
  const [calorieShift, setCalorieShift] = useState(0);
  const [refeedDays, setRefeedDays] = useState(2);

  const sim = useMemo(
    () =>
      simulateWhatIfTrajectory({
        currentWeightKg,
        targetWeightKg,
        baselineWeeklyRateKg,
        startDateIso,
        extraDailySteps: extraSteps,
        dailyCalorieShift: calorieShift,
        refeedDaysPerMonth: refeedDays,
      }),
    [currentWeightKg, targetWeightKg, baselineWeeklyRateKg, startDateIso, extraSteps, calorieShift, refeedDays],
  );

  const handleReset = () => {
    setExtraSteps(0);
    setCalorieShift(0);
    setRefeedDays(0);
  };

  return (
    <Card>
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Sliders className="h-4 w-4 text-emerald-500" />
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              What-If 减脂进度推演模拟器
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {sim.daysSaved > 0 ? (
              <Badge tone="emerald">预计提前 {sim.daysSaved} 天达标</Badge>
            ) : sim.daysSaved < 0 ? (
              <Badge tone="amber">更温和 · 仅延后 {Math.abs(sim.daysSaved)} 天</Badge>
            ) : (
              <Badge tone="cyan">与原计划同步</Badge>
            )}
            <Button size="sm" variant="ghost" onClick={handleReset}>
              <RotateCcw className="h-3.5 w-3.5" />
              重置
            </Button>
          </div>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          拖动下方滑块即时模拟：如果每天多走 2000 步、少喝一杯奶茶，或每月放纵聚餐 2 天，达标日期会怎么变？
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Controls Column */}
        <div className="space-y-3.5 lg:col-span-5">
          <div className="lp-surface-2 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <Footprints className="h-3.5 w-3.5 text-amber-500" />
                每日额外步数
              </span>
              <span className="font-bold tabular-nums text-amber-500">
                +{extraSteps.toLocaleString()} 步 (≈ +{sim.extraDailyBurnKcal} kcal)
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={6000}
              step={500}
              value={extraSteps}
              onChange={(e) => setExtraSteps(Number(e.target.value))}
              aria-label="每日额外步数"
              className="mt-2 w-full accent-amber-500"
            />
          </div>

          <div className="lp-surface-2 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <UtensilsCrossed className="h-3.5 w-3.5 text-cyan-500" />
                每日饮食微调
              </span>
              <span className="font-bold tabular-nums text-cyan-500">
                {calorieShift > 0 ? `+${calorieShift}` : calorieShift} kcal/日
              </span>
            </div>
            <input
              type="range"
              min={-250}
              max={250}
              step={25}
              value={calorieShift}
              onChange={(e) => setCalorieShift(Number(e.target.value))}
              aria-label="每日饮食微调"
              className="mt-2 w-full accent-cyan-500"
            />
            <div className="mt-1 flex justify-between text-[10px] text-[var(--text-muted)]">
              <span>少吃 250 kcal</span>
              <span>不变</span>
              <span>多吃 250 kcal</span>
            </div>
          </div>

          <div className="lp-surface-2 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                每月聚餐 / 高碳弹性日
              </span>
              <span className="font-bold tabular-nums text-violet-400">
                {refeedDays} 天 / 月
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={4}
              step={1}
              value={refeedDays}
              onChange={(e) => setRefeedDays(Number(e.target.value))}
              aria-label="每月聚餐弹性天数"
              className="mt-2 w-full accent-violet-500"
            />
          </div>

          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="lp-surface-2 rounded-xl p-3">
              <div className="text-[10px] text-[var(--text-muted)]">推演周均速率</div>
              <div className="mt-0.5 text-base font-extrabold tabular-nums text-emerald-500">
                {sim.simulatedWeeklyRateKg.toFixed(2)} kg/周
              </div>
              <div className="text-[10px] tabular-nums text-[var(--text-muted)]">
                原基准 {sim.baselineWeeklyRateKg.toFixed(2)} kg/周
              </div>
            </div>
            <div className="lp-surface-2 rounded-xl p-3">
              <div className="text-[10px] text-[var(--text-muted)]">推演达标日期</div>
              <div className="mt-0.5 text-base font-extrabold tabular-nums text-[var(--text-primary)]">
                {sim.simulatedEta ?? '--'}
              </div>
              <div className="text-[10px] tabular-nums text-[var(--text-muted)]">
                原预计 {sim.baselineEta ?? '--'}
              </div>
            </div>
          </div>

          {sim.safetyNoteZh && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3 py-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
              {sim.safetyNoteZh}
            </div>
          )}
        </div>

        {/* Dual-Curve Trajectory Chart */}
        <div className="flex flex-col justify-between lg:col-span-7">
          <div className="mb-2 flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-slate-400" />
              原基准轨迹
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-emerald-500" />
              What-If 推演轨迹
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t border-dashed border-cyan-400" />
              目标体重 {targetWeightKg} kg
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sim.points} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={[Math.floor(targetWeightKg - 0.5), Math.ceil(currentWeightKg + 0.5)]}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  unit="kg"
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <ReferenceLine y={targetWeightKg} stroke="#06b6d4" strokeDasharray="5 4" />
                <Line
                  type="monotone"
                  dataKey="baselineKg"
                  name="原基准轨迹 (kg)"
                  stroke="#94a3b8"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                  animationDuration={280}
                />
                <Line
                  type="monotone"
                  dataKey="simulatedKg"
                  name="推演轨迹 (kg)"
                  stroke="#10b981"
                  strokeWidth={3}
                  dot={false}
                  activeDot={{ r: 5, fill: '#10b981' }}
                  animationDuration={280}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </Card>
  );
}
