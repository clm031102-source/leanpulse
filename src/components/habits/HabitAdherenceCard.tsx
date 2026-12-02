import { useMemo } from 'react';
import { Sparkles, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyzeHabitAdherence } from '@/lib/habitAnalytics';
import type { HabitDefinition } from '@/types/health';
import { Badge, Card, ProgressBar } from '@/components/ui/Primitives';

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--tooltip-bg)',
  border: '1px solid var(--border-strong)',
  borderRadius: '12px',
  fontSize: '12px',
  color: 'var(--text-primary)',
};

export function HabitAdherenceCard({
  habits,
  habitCheckIns,
  referenceDateIso,
}: {
  habits: HabitDefinition[];
  habitCheckIns: Record<string, string[]>;
  referenceDateIso: string;
}) {
  const analytics = useMemo(
    () => analyzeHabitAdherence(habits, habitCheckIns, referenceDateIso, 8),
    [habits, habitCheckIns, referenceDateIso],
  );

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-500" />
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              近 8 周习惯执行率走势 &amp; 单项稳固榜
            </h2>
            <Badge
              tone={
                analytics.avg8WeekPct >= 75
                  ? 'emerald'
                  : analytics.avg8WeekPct >= 45
                    ? 'cyan'
                    : 'neutral'
              }
            >
              8周均达成 {analytics.avg8WeekPct}%
            </Badge>
            {analytics.momentumDeltaPct !== 0 && (
              <Badge tone={analytics.momentumDeltaPct > 0 ? 'emerald' : 'amber'}>
                趋势 {analytics.momentumDeltaPct > 0 ? `+${analytics.momentumDeltaPct}%` : `${analytics.momentumDeltaPct}%`}
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            发现最稳固的“锚点习惯”与最容易中断的薄弱环节，用习惯叠加法降低坚持摩擦
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 items-center gap-5 lg:grid-cols-12">
        {/* 8-week Bar Chart */}
        <div className="h-52 w-full lg:col-span-6">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={analytics.weeklyTrend}
              margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis
                dataKey="weekLabel"
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                unit="%"
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(val) => [`${val}%`, '周达成率']}
              />
              <ReferenceLine
                y={80}
                stroke="#10b981"
                strokeDasharray="4 4"
                label={{
                  value: '80% 稳固线',
                  fill: '#10b981',
                  fontSize: 10,
                  position: 'insideTopRight',
                }}
              />
              <Bar dataKey="adherencePct" name="周达成率" radius={[6, 6, 0, 0]} maxBarSize={32}>
                {analytics.weeklyTrend.map((w, idx) => (
                  <Cell
                    key={idx}
                    fill={
                      w.adherencePct >= 80
                        ? '#10b981'
                        : w.adherencePct >= 55
                          ? '#06b6d4'
                          : '#f59e0b'
                    }
                    fillOpacity={0.85}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* 30-day Per-Habit Leaderboard */}
        <div className="space-y-2.5 lg:col-span-6">
          {analytics.rankings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-5 text-center text-xs text-[var(--text-muted)]">
              暂无启用中的微习惯，可在下方添加你的每日微习惯
            </div>
          ) : (
            analytics.rankings.map((item) => (
              <div key={item.habitId} className="lp-surface-2 rounded-xl px-3 py-2 text-xs">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 items-center gap-2 font-medium text-[var(--text-primary)]">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[11px] text-[var(--text-secondary)]">
                    30日 {item.done30d}/{item.expected30d} 次 ·{' '}
                    <strong
                      className={
                        item.status === 'strong'
                          ? 'text-emerald-500'
                          : item.status === 'steady'
                            ? 'text-cyan-500'
                            : 'text-amber-500'
                      }
                    >
                      {item.adherencePct}%
                    </strong>
                  </span>
                </div>
                <ProgressBar
                  value={item.adherencePct}
                  max={100}
                  heightClass="h-1.5"
                  colorClass={
                    item.status === 'strong'
                      ? 'bg-emerald-500'
                      : item.status === 'steady'
                        ? 'bg-cyan-500'
                        : 'bg-amber-500'
                  }
                />
              </div>
            ))
          )}
        </div>
      </div>

      {/* Habit-Stacking Coaching Strip */}
      <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/6 px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
        <span>{analytics.coachingTipZh}</span>
      </div>
    </Card>
  );
}
