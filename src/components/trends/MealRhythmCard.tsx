import { useMemo } from 'react';
import { Clock, Sparkles, Utensils } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyzeMealRhythm } from '@/lib/mealRhythm';
import type { FoodLogEntry } from '@/types/health';
import { Badge, Button, Card } from '@/components/ui/Primitives';

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--tooltip-bg)',
  border: '1px solid var(--border-strong)',
  borderRadius: '12px',
  fontSize: '12px',
  color: 'var(--text-primary)',
};

export function MealRhythmCard({
  foodLogs,
  referenceDateIso,
  onStartLogging,
}: {
  foodLogs: FoodLogEntry[];
  referenceDateIso: string;
  onStartLogging: () => void;
}) {
  const rhythm = useMemo(
    () => analyzeMealRhythm(foodLogs, referenceDateIso, 14),
    [foodLogs, referenceDateIso],
  );

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Clock className="h-4 w-4 text-emerald-500" />
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              三餐热量节奏 &amp; 蛋白脉冲分布 (近 14 天)
            </h2>
            <Badge tone={rhythm.verdictTone}>{rhythm.verdictTitle}</Badge>
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            科学保肌建议每餐蛋白质 ≥25g（激发肌肉蛋白合成脉冲），且晚间热量占比控制在 50% 以内
          </p>
        </div>

        {rhythm.loggedDays > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
            <span className="lp-surface-2 rounded-lg px-2.5 py-1 text-[var(--text-secondary)]">
              日均 ≥25g 蛋白餐{' '}
              <strong className="text-cyan-500">{rhythm.avgProteinPulseMeals} 餐</strong>
            </span>
            <span className="lp-surface-2 rounded-lg px-2.5 py-1 text-[var(--text-secondary)]">
              晚间占比{' '}
              <strong
                className={rhythm.lateLoadPct > 52 ? 'text-amber-500' : 'text-emerald-500'}
              >
                {rhythm.lateLoadPct}%
              </strong>
            </span>
          </div>
        )}
      </div>

      {rhythm.loggedDays === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center">
          <Utensils className="h-7 w-7 text-emerald-500/70" />
          <p className="mt-2 text-xs font-medium text-[var(--text-primary)]">
            还没有近 14 天餐次分布记录
          </p>
          <p className="mt-1 max-w-md text-[11px] text-[var(--text-muted)]">
            记下今天的第一餐（或直接拍照丢给 AI 助手自动识别），这里就会呈现你的早/午/晚/加餐能量节奏与保肌蛋白脉冲分布。
          </p>
          <Button size="sm" className="mt-3" onClick={onStartLogging}>
            去记录第一餐
          </Button>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Proportional Calorie Rhythm Ribbon */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span>日均餐次热量分配（日均 {rhythm.avgDailyCalories} kcal）</span>
              <span>基于近 {rhythm.loggedDays} 个有效记录日</span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-500/15">
              {rhythm.slots.map((s) =>
                s.calorieSharePct > 0 ? (
                  <div
                    key={s.mealType}
                    style={{
                      width: `${s.calorieSharePct}%`,
                      backgroundColor: s.color,
                    }}
                    title={`${s.labelZh}: ${s.avgCalories} kcal (${s.calorieSharePct}%)`}
                    className="h-full transition-all"
                  />
                ) : null,
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-12">
            {/* Dual-Axis Bar (kcal) + Protein Pulse Line (g) */}
            <div className="h-56 w-full lg:col-span-7">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={rhythm.slots}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis
                    dataKey="labelZh"
                    tick={{ fill: 'var(--chart-axis)', fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    yAxisId="kcal"
                    tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    yAxisId="protein"
                    orientation="right"
                    tick={{ fill: '#06b6d4', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    unit="g"
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <ReferenceLine
                    yAxisId="protein"
                    y={25}
                    stroke="#06b6d4"
                    strokeDasharray="4 4"
                    label={{
                      value: '25g 保肌线',
                      fill: '#06b6d4',
                      fontSize: 10,
                      position: 'insideTopRight',
                    }}
                  />
                  <Bar
                    yAxisId="kcal"
                    dataKey="avgCalories"
                    name="平均热量 (kcal)"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={40}
                  >
                    {rhythm.slots.map((s) => (
                      <Cell key={s.mealType} fill={s.color} fillOpacity={0.85} />
                    ))}
                  </Bar>
                  <Line
                    yAxisId="protein"
                    type="monotone"
                    dataKey="avgProteinG"
                    name="平均蛋白 (g)"
                    stroke="#06b6d4"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#06b6d4', strokeWidth: 0 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* 4 Meal Slot Breakdown Cards */}
            <div className="grid grid-cols-2 gap-2.5 lg:col-span-5">
              {rhythm.slots.map((slot) => (
                <div
                  key={slot.mealType}
                  className="lp-surface-2 flex flex-col justify-between rounded-xl p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: slot.color }}
                      />
                      {slot.labelZh}
                    </span>
                    <span className="tabular-nums font-bold text-[var(--text-primary)]">
                      {slot.calorieSharePct}%
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 tabular-nums">
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>均热量</span>
                      <strong className="text-[var(--text-primary)]">{slot.avgCalories} kcal</strong>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>均蛋白</span>
                      <strong
                        className={
                          slot.avgProteinG >= 25 ? 'text-cyan-500' : 'text-[var(--text-primary)]'
                        }
                      >
                        {slot.avgProteinG}g
                      </strong>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                      <span>≥25g 达标</span>
                      <span>{slot.proteinPulseRatePct}%</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Coaching Verdict Strip */}
          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/6 px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
            <span>{rhythm.verdictAdvice}</span>
          </div>
        </div>
      )}
    </Card>
  );
}
