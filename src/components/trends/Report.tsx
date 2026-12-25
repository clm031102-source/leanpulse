import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { Chart } from '@/components/charts/Chart';
import { MiniDial } from '@/components/today/MiniDial';
import { analyzeBodyCompositionAndDeficit } from '@/lib/bodyComposition';
import { addDaysIso, formatMonthDay, toLocalIsoDate } from '@/lib/date';
import { goalDirection, goalReached } from '@/lib/goal';
import { tr } from '@/lib/i18n';
import { useLayer } from '@/lib/layers';
import { analyzeMealRhythm } from '@/lib/mealRhythm';
import { calculateBmi, calculateDailyTargetPlan, recentChange, type AdaptiveTdeeReport } from '@/lib/nutrition';
import type { Pace } from '@/lib/pace';
import { formatWeight, formatWeightDelta, toDisplayWeight, weightUnitLabel } from '@/lib/units';
import { useDayMarks, useWeightSeries } from '@/lib/useDayData';
import { inPhoneApp } from '@/lib/saveFile';
import { useHealthStore } from '@/store/useHealthStore';

/** One sheet of paper for a coach, a doctor or a drawer. Always light, whatever the app theme. */
export function Report({
  date, weightKg, adaptive, pace, onClose,
}: {
  date: string;
  weightKg: number;
  adaptive: AdaptiveTdeeReport;
  pace: Pace;
  onClose: () => void;
}) {
  const locale = useLocale();
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const measurements = useHealthStore((s) => s.bodyMeasurements);
  const ref = useRef<HTMLDivElement>(null);

  // Today is still being eaten, so averages stop at the last finished day
  const lastFull = date >= toLocalIsoDate() ? addDaysIso(toLocalIsoDate(), -1) : date;
  const marks = useDayMarks(lastFull, 30);
  const logged = marks.filter((m) => m.kcal > 0);
  const n = Math.max(1, logged.length);
  const series = useWeightSeries();
  const from = addDaysIso(date, -29);
  const points = useMemo(() => series.filter((p) => p.date >= from && p.date <= date), [series, from, date]);
  const month = recentChange(series, date, 30);
  const plan = calculateDailyTargetPlan(profile, weightKg, date, 0);
  const rhythm = useMemo(() => analyzeMealRhythm(foodLogs, lastFull, 30), [foodLogs, lastFull]);
  const body = useMemo(
    () => analyzeBodyCompositionAndDeficit({ profile, weightLogs, foodLogs, exerciseLogs, referenceDateIso: date, windowDays: 30, weightUnit: unit }),
    [profile, weightLogs, foodLogs, exerciseLogs, date, unit],
  );
  const waists = measurements.filter((m) => m.waistCm && m.date <= date).sort((a, b) => (a.date < b.date ? -1 : 1));
  const waist = waists.at(-1);
  const waistBefore = waists.find((m) => m.date >= from) ?? waists[0];
  const bmi = calculateBmi(weightKg, profile.heightCm);
  const workouts = exerciseLogs.filter((e) => e.date >= from && e.date <= date);
  const show = (kg: number) => Number(toDisplayWeight(kg, unit).toFixed(1));
  const kcal = tr(locale, '千卡', 'kcal');

  useLayer(true, onClose);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  const goalDate: [string, string][] = goalDirection(profile) === 0
    ? []
    : goalReached(profile, weightKg)
      ? [[tr(locale, '到目标的日子', 'Goal date'), tr(locale, '已经到了', 'Reached')]]
      : [[
          adaptive.goalDateByPlan ? tr(locale, '照计划到目标的日子', 'Goal date to plan') : tr(locale, '大概到目标的日子', 'Likely goal date'),
          adaptive.projectedGoalDate ?? tr(locale, '还看不出来', 'Unclear yet'),
        ]];
  const facts: { title: string; rows: [string, string][] }[] = [
    {
      title: tr(locale, '体重', 'Weight'),
      rows: [
        [tr(locale, '现在', 'Now'), formatWeight(weightKg, unit, 1)],
        [month && month.span < 30 ? tr(locale, `${month.span} 天变化`, `${month.span}-day change`) : tr(locale, '30 天变化', '30-day change'), month ? formatWeightDelta(month.deltaKg, unit, 1) : tr(locale, '数据不够', 'Not enough data')],
        [tr(locale, '从开始到现在', 'Since the start'), formatWeightDelta(weightKg - profile.startWeightKg, unit, 1)],
        [tr(locale, '目标', 'Goal'), formatWeight(profile.targetWeightKg, unit, 1)],
        ...goalDate,
      ],
    },
    {
      title: tr(locale, `饮食，记录了 ${logged.length} 天`, `Food, ${logged.length} days logged`),
      rows: [
        [tr(locale, '平均每天吃', 'Daily average'), `${Math.round(logged.reduce((s, d) => s + d.kcal, 0) / n).toLocaleString()} ${kcal}`],
        [tr(locale, '每天的目标', 'Daily target'), `${plan.targetCalories.toLocaleString()} ${kcal}`],
        [tr(locale, '平均蛋白质', 'Average protein'), tr(locale, `${Math.round(logged.reduce((s, d) => s + d.proteinG, 0) / n)} 克`, `${Math.round(logged.reduce((s, d) => s + d.proteinG, 0) / n)} g`)],
        [tr(locale, '蛋白质吃够的天数', 'Days with enough protein'), `${logged.filter((d) => d.proteinG >= d.proteinTarget * 0.9).length} / ${logged.length}`],
        [tr(locale, '晚餐和加餐占比', 'Dinner and snacks'), `${rhythm.lateLoadPct}%`],
      ],
    },
    {
      title: tr(locale, '身体和活动', 'Body and activity'),
      rows: [
        ['BMI', `${bmi.bmi}${tr(locale, `，${bmi.labelZh}`, '')}`],
        [tr(locale, '腰围', 'Waist'), waist?.waistCm ? `${waist.waistCm} cm${waistBefore && waistBefore !== waist ? tr(locale, `，30 天 ${(waist.waistCm - waistBefore.waistCm!).toFixed(1)}`, `, ${(waist.waistCm - waistBefore.waistCm!).toFixed(1)} in 30 d`) : ''}` : tr(locale, '没量', 'Not measured')],
        [tr(locale, '脂肪', 'Fat mass'), body.latestFatKg !== null ? `${formatWeight(body.latestFatKg, unit, 1)}${body.fatDeltaKg !== null ? tr(locale, `，${body.days} 天 ${formatWeightDelta(body.fatDeltaKg, unit, 1)}`, `, ${formatWeightDelta(body.fatDeltaKg, unit, 1)}`) : ''}` : tr(locale, '没量', 'Not measured')],
        [tr(locale, '瘦体重', 'Lean mass'), body.latestLeanKg !== null ? `${formatWeight(body.latestLeanKg, unit, 1)}${body.leanDeltaKg !== null ? tr(locale, `，${body.days} 天 ${formatWeightDelta(body.leanDeltaKg, unit, 1)}`, `, ${formatWeightDelta(body.leanDeltaKg, unit, 1)}`) : ''}` : tr(locale, '没量', 'Not measured')],
        [tr(locale, '运动', 'Exercise'), tr(locale, `${workouts.length} 次，共 ${workouts.reduce((s, e) => s + e.durationMin, 0)} 分钟`, `${workouts.length} times, ${workouts.reduce((s, e) => s + e.durationMin, 0)} min`)],
      ],
    },
  ];

  return createPortal(
    <div ref={ref} role="dialog" aria-modal="true" aria-label={tr(locale, '30 天报告', '30-day report')} tabIndex={-1} className="report-page fade-in fixed inset-0 z-50 overflow-y-auto bg-[#170b16]/85 outline-none">
      <div className="report-tools sticky top-0 z-10 mx-auto flex max-w-[820px] justify-end gap-2 px-4 py-3">
        {!inPhoneApp() && <Button onClick={() => window.print()}>{tr(locale, '打印或存成 PDF', 'Print or save as PDF')}</Button>}
        <Button variant="ghost" className="bg-[#fff]/12 text-[#fff] hover:bg-[#fff]/20 hover:text-[#fff]" onClick={onClose}>{tr(locale, '关闭', 'Close')}</Button>
      </div>
      <article className="paper mx-auto mb-10 max-w-[820px] bg-panel px-6 py-8 text-ink sm:px-12 sm:py-11">
        <header className="flex items-end justify-between gap-4 border-b-[7px] border-ink pb-4">
          <div>
            <h1 className="font-display text-[40px] leading-none">{tr(locale, '30 天报告', '30-day report')}</h1>
            <p className="mt-2 text-sm text-ink-2">
              {tr(
                locale,
                `${profile.name}，${profile.gender === 'male' ? '男' : '女'}，${profile.age} 岁，${profile.heightCm} cm。${from} 到 ${date}`,
                `${profile.name}, ${profile.gender}, ${profile.age}, ${profile.heightCm} cm. ${from} to ${date}`,
              )}
            </p>
          </div>
          <span className="shrink-0 whitespace-nowrap font-display text-2xl">{tr(locale, '轻律', 'LeanPulse')}</span>
        </header>

        <p className="mt-6 text-lg leading-relaxed">
          <strong className="font-semibold">{pace.headline[locale]}{tr(locale, '。', '. ')}</strong>
          {pace.explanation[locale]}
        </p>

        {points.length > 1 && (
          <div className="mt-6">
            <Chart
              label={tr(locale, '30 天体重', '30 days of weight')}
              height={210}
              names={points.map((p) => p.date)}
              ticks={points.map((p) => formatMonthDay(p.date))}
              series={[
                { id: 'scale', label: tr(locale, '称出来的', 'Scale'), color: 'var(--ink-3)', kind: 'dots', values: points.map((p) => show(p.scaleKg)), quiet: true },
                { id: 'trend', label: tr(locale, '趋势', 'Trend'), color: 'var(--ink)', kind: 'line', values: points.map((p) => Number(toDisplayWeight(p.trendKg, unit).toFixed(2))) },
              ]}
              format={(v) => `${v.toFixed(1)} ${weightUnitLabel(unit)}`}
              axisFormat={(v) => v.toFixed(Number.isInteger(v) ? 0 : 1)}
              pad={0.2}
              minSpan={show(2)}
            />
          </div>
        )}

        <div className="mt-6 grid grid-cols-6 gap-y-1 min-[560px]:grid-cols-10">
          {marks.map((m) => (
            <div key={m.date} className="flex flex-col items-center">
              <MiniDial meals={m.meals} fill={m.target ? m.kcal / m.target : 0} over={m.kcal > m.target * 1.1} className="h-12 w-12" />
              <span className="text-[11px] text-ink-3">{formatMonthDay(m.date)}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-2">{tr(locale, '每天一颗蛋黄：填满是吃到目标，橙色是吃多了，每根光芒是一餐。', 'One yolk a day: full means on target, orange means over, each ray is a meal.')}</p>

        <div className="report-facts mt-7 grid gap-x-10 gap-y-7 min-[620px]:grid-cols-2">
          {facts.map((f) => (
            <section key={f.title} className="break-inside-avoid">
              <h2 className="border-b-2 border-ink pb-1.5 text-sm font-semibold">{f.title}</h2>
              <dl className="divide-y divide-line text-sm">
                {f.rows.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2">
                    <dt className="shrink-0 text-ink-2">{k}</dt>
                    <dd className="text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <section className="break-inside-avoid text-xs leading-relaxed text-ink-2">
            <h2 className="border-b-2 border-ink pb-1.5 text-sm font-semibold text-ink">{tr(locale, '怎么算的', 'How this is worked out')}</h2>
            <p className="mt-2">
              {tr(
                locale,
                `每天消耗约 ${plan.activeTdee.toLocaleString()} 千卡${profile.calibratedTdee ? '，是用吃的量和体重变化倒推的' : '，是按公式估的'}。基础代谢 ${Math.round(plan.bmrCalc.bmr).toLocaleString()} 千卡。`,
                `Daily burn about ${plan.activeTdee.toLocaleString()} kcal${profile.calibratedTdee ? ', worked back from food and weight' : ', from a formula'}. Resting burn ${Math.round(plan.bmrCalc.bmr).toLocaleString()} kcal.`,
              )}
            </p>
            <p className="mt-1.5">
              {tr(locale, '体重是去掉水分波动后的数。饮食靠自己记，会有偏差；家用体脂秤的绝对值也不准，看变化就好。', 'Weight has water swings removed. Food is self-reported and home body-fat scales are rough, so read the changes, not the exact values.')}
            </p>
          </section>
        </div>
      </article>
    </div>,
    document.body,
  );
}
