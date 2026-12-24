import { useMemo } from 'react';
import { diffDaysIso, formatPastDay, parseIsoDate } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { daysHeld } from '@/lib/goal';
import { buildWeightMilestonePlan } from '@/lib/milestones';
import { formatWeight, formatWeightNumber, weightUnitLabel } from '@/lib/units';
import { recentChange, type AdaptiveTdeeReport, type DailyWeightPoint } from '@/lib/nutrition';
import type { DayData } from '@/lib/useDayData';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, PanelTitle } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { lightness, weightTypeStyle } from '@/lib/weightType';

/** Readings as dots, the trend as a line. Drawn by hand so Today does not load a chart library. */
function TrendSketch({ points, label }: { points: DailyWeightPoint[]; label: string }) {
  if (points.length < 2) return null;
  const W = 640;
  const H = 150;
  const first = points[0].date;
  const span = Math.max(1, diffDaysIso(first, points[points.length - 1].date));
  const all = points.flatMap((p) => [p.scaleKg, p.trendKg]);
  const lo = Math.min(...all) - 0.25;
  const hi = Math.max(...all) + 0.25;
  const x = (d: string) => 6 + (diffDaysIso(first, d) / span) * (W - 12);
  const y = (kg: number) => 8 + (1 - (kg - lo) / (hi - lo)) * (H - 16);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.trendKg).toFixed(1)}`).join('');
  const band =
    points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.trendKg + p.trendSdKg).toFixed(1)}`).join('') +
    [...points].reverse().map((p) => `L${x(p.date).toFixed(1)} ${y(p.trendKg - p.trendSdKg).toFixed(1)}`).join('') +
    'Z';
  const end = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-auto w-full overflow-visible">
      <path d={band} fill="var(--ink)" fillOpacity={0.08} />
      {points.map((p) => (
        <circle key={p.date} cx={x(p.date)} cy={y(p.scaleKg)} r={3} fill="var(--ink-3)" fillOpacity={0.6}>
          <title>{`${p.date}  ${p.scaleKg.toFixed(1)} kg`}</title>
        </circle>
      ))}
      <path d={line} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(end.date)} cy={y(end.trendKg)} r={7} fill="var(--yolk)" stroke="var(--canvas)" strokeWidth={3} />
    </svg>
  );
}

export function WeightJourney({ data, adaptive }: { data: DayData; adaptive: AdaptiveTdeeReport }) {
  const locale = useLocale();
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const { profile, series, weightKg, date } = data;

  const plan = useMemo(
    () =>
      buildWeightMilestonePlan({
        startWeightKg: profile.startWeightKg,
        currentWeightKg: weightKg,
        targetWeightKg: profile.targetWeightKg,
        weeklyRateKg: adaptive.weeklyRateKg ?? profile.weeklyRateKg,
      }),
    [profile, weightKg, adaptive.weeklyRateKg],
  );
  const upTo = series.filter((p) => p.date <= date);
  const recent = upTo.slice(-42);
  const last = upTo[upTo.length - 1];
  const week = recentChange(series, date, 7);
  const weighedOn = last && last.date !== date ? formatPastDay(last.date, date) : null;
  const progress = plan.overallPct / 100;
  const weeksHeld = profile.weeklyRateKg === 0 ? Math.floor(daysHeld(profile, upTo) / 7) : 0;
  const held = weeksHeld >= 2 ? tr(locale, `在目标附近守住 ${weeksHeld} 周了。`, `Held near your goal for ${weeksHeld} weeks.`) : null;
  const u = weightUnitLabel(unit);
  const num = (kg: number) => formatWeightNumber(kg, unit, 1);
  const goalDate = adaptive.projectedGoalDate;
  const goalText = goalDate
    ? tr(
        locale,
        `${Number(goalDate.slice(0, 4))} 年 ${Number(goalDate.slice(5, 7))} 月${Number(goalDate.slice(8)) <= 10 ? '上旬' : Number(goalDate.slice(8)) <= 20 ? '中旬' : '下旬'}`,
        parseIsoDate(goalDate).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' }),
      )
    : null;

  return (
    <section>
      <div className="flex items-baseline justify-between">
        <PanelTitle zh="体重" en="Weight" />
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => setActiveTab('trends')}>
            {tr(locale, '看趋势', 'See trends')}
          </Button>
          <Button size="sm" variant="subtle" onClick={() => setQuickWeighOpen(true)}>
            {tr(locale, '记体重', 'Log weight')}
          </Button>
        </div>
      </div>

      <div className="mt-4 grid items-center gap-x-10 gap-y-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="flex items-end gap-3">
            <span className="text-[88px] leading-[0.82] text-ink sm:text-[108px]" style={weightTypeStyle(lightness(profile, weightKg))}>
              {num(weightKg)}
            </span>
            <span className="pb-1 text-base text-ink-2">{u}</span>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-ink-2">
            {last
              ? tr(
                  locale,
                  `这是去掉水分波动后的趋势体重，最近一次称是 ${weighedOn ? `${weighedOn} 的 ` : ''}${num(last.scaleKg)}。`,
                  `Trend weight with daily water swings removed. Your last reading was ${num(last.scaleKg)}${weighedOn ? ` on ${weighedOn}` : ''}.`,
                )
              : tr(locale, '称一次体重，这里就会开始画趋势。', 'Weigh in once and the trend starts here.')}{' '}
            {week && upTo.length >= 4 &&
              (Math.abs(week.deltaKg) < 0.05
                ? tr(locale, `近 ${week.span} 天基本没变。`, `Flat over the last ${week.span} days.`)
                : tr(
                    locale,
                    `近 ${week.span} 天${week.deltaKg < 0 ? '轻了' : '重了'} ${formatWeight(Math.abs(week.deltaKg), unit, 1)}。`,
                    `${week.deltaKg < 0 ? 'Down' : 'Up'} ${formatWeight(Math.abs(week.deltaKg), unit, 1)} in ${week.span} days.`,
                  ))}
            {held && !plan.applicable && ` ${held}`}
          </p>
        </div>
        <div className="lg:col-span-7">
          <TrendSketch
            points={recent}
            label={tr(locale, `近 ${recent.length} 次称重和趋势线`, `Last ${recent.length} readings with trend line`)}
          />
        </div>
      </div>

      {plan.applicable && (
        <div className="mt-8">
          <div className="flex items-end justify-between gap-4 text-ink">
            <span className="text-3xl leading-none sm:text-4xl" style={weightTypeStyle(lightness(profile, profile.startWeightKg))}>
              {num(profile.startWeightKg)}
            </span>
            <p className="pb-0.5 text-center text-sm text-ink-2">
              {held
                ? held
                : plan.goalReached
                ? tr(locale, '目标到了。接下来试试保持住。', 'You reached your goal. Next: hold it.')
                : tr(
                    locale,
                    `下一站 ${num(plan.nextMilestoneKg ?? profile.targetWeightKg)}，还有 ${formatWeight(plan.kgToNextMilestone, unit, 1)}${goalText ? `。${adaptive.goalDateByPlan ? '按计划的速度' : '照这个速度'}，${goalText}到目标` : ''}`,
                    `Next stop ${num(plan.nextMilestoneKg ?? profile.targetWeightKg)}, ${formatWeight(plan.kgToNextMilestone, unit, 1)} away${goalText ? `. Goal around ${goalText}${adaptive.goalDateByPlan ? ' if you keep to the plan' : ''}` : ''}`,
                  )}
            </p>
            <span className="text-3xl leading-none sm:text-4xl" style={weightTypeStyle(lightness(profile, profile.targetWeightKg))}>
              {num(profile.targetWeightKg)}
            </span>
          </div>
          <div className="relative mt-4 h-5">
            <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-ink/14" />
            <div
              className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-ink transition-[width] duration-700"
              style={{ width: `${progress * 100}%` }}
            />
            {plan.nodes.slice(0, -1).map((n) => {
              const at = (Math.abs(profile.startWeightKg - n.weightKg) / Math.max(0.1, plan.totalKg)) * 100;
              return (
                <span
                  key={n.index}
                  title={formatWeight(n.weightKg, unit, 1)}
                  className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas ${n.reached ? 'bg-ink' : 'bg-ink-3'}`}
                  style={{ left: `${at}%` }}
                />
              );
            })}
            <span
              className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-canvas bg-yolk"
              style={{ left: `${Math.min(99, Math.max(1, progress * 100))}%` }}
            />
          </div>
        </div>
      )}
    </section>
  );
}
