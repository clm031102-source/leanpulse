import { useMemo } from 'react';
import { Check, Flag, Sparkles, Trophy } from 'lucide-react';
import { buildWeightMilestonePlan } from '@/lib/milestones';
import { formatWeight, formatWeightNumber, weightUnitLabel, type WeightUnit } from '@/lib/units';
import { tr, type AppLocale } from '@/lib/i18n';
import { Badge, Card, ProgressBar } from '@/components/ui/Primitives';

export function MilestoneStepperCard({
  startWeightKg,
  currentWeightKg,
  targetWeightKg,
  weeklyRateKg,
  weightUnit,
  locale,
  onOpenTrends,
}: {
  startWeightKg: number;
  currentWeightKg: number;
  targetWeightKg: number;
  weeklyRateKg: number;
  weightUnit: WeightUnit;
  locale: AppLocale;
  onOpenTrends: () => void;
}) {
  const plan = useMemo(
    () =>
      buildWeightMilestonePlan({
        startWeightKg,
        currentWeightKg,
        targetWeightKg,
        weeklyRateKg,
      }),
    [startWeightKg, currentWeightKg, targetWeightKg, weeklyRateKg],
  );

  if (!plan.applicable) return null;

  const unit = weightUnitLabel(weightUnit);

  return (
    <Card className="border-emerald-500/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-500" />
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            {tr(locale, '阶梯减脂里程碑（拆解成小胜利更易坚持）', 'Stepping-Stone Fat-Loss Milestones')}
          </h2>
          <Badge tone={plan.goalReached ? 'emerald' : 'cyan'}>
            {plan.goalReached
              ? tr(locale, '🎉 已达成终极目标！', '🎉 Goal Achieved!')
              : tr(
                  locale,
                  `已攻克 ${plan.completedMilestones}/${plan.totalMilestones} 站 · 总进度 ${plan.overallPct}%`,
                  `${plan.completedMilestones}/${plan.totalMilestones} stages · ${plan.overallPct}%`,
                )}
          </Badge>
        </div>

        {!plan.goalReached && plan.nextMilestoneKg !== null && (
          <button
            type="button"
            onClick={onOpenTrends}
            className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-emerald-500 hover:underline"
          >
            <Sparkles className="h-3 w-3" />
            {tr(
              locale,
              `距下一小目标仅差 ${formatWeight(plan.kgToNextMilestone, weightUnit, 1)}${
                plan.daysToNextMilestone ? ` · 约 ${plan.daysToNextMilestone} 天解锁` : ''
              }`,
              `${formatWeight(plan.kgToNextMilestone, weightUnit, 1)} to next stage${
                plan.daysToNextMilestone ? ` · ~${plan.daysToNextMilestone}d ETA` : ''
              }`,
            )}
          </button>
        )}
      </div>

      <div className="mt-3">
        <ProgressBar
          value={plan.overallPct}
          max={100}
          heightClass="h-2"
          colorClass="bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400"
        />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {plan.nodes.map((node) => (
          <div
            key={node.index}
            className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs transition ${
              node.reached
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                : node.isCurrentNext
                  ? 'border-cyan-500/45 bg-cyan-500/10 text-[var(--text-primary)] ring-1 ring-cyan-500/20'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
            }`}
          >
            <div className="min-w-0">
              <div className="truncate text-[10px] font-medium opacity-80">
                {tr(locale, node.labelZh, node.labelEn)}
              </div>
              <div className="font-bold tabular-nums">
                {formatWeightNumber(node.weightKg, weightUnit, 1)}
                <span className="ml-0.5 text-[10px] font-normal">{unit}</span>
              </div>
            </div>
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] ${
                node.reached
                  ? 'bg-emerald-500 text-slate-950'
                  : node.isCurrentNext
                    ? 'bg-cyan-500/20 text-cyan-500'
                    : 'bg-slate-500/15 text-[var(--text-muted)]'
              }`}
            >
              {node.reached ? (
                <Check className="h-3 w-3 stroke-[3]" />
              ) : node.isFinalGoal ? (
                <Flag className="h-3 w-3" />
              ) : (
                node.index
              )}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
