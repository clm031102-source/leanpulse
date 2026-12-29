import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { addDaysIso, diffDaysIso, formatMonthDay, parseIsoDate } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { plateauText } from '@/lib/labels';
import { buildWeightMilestonePlan } from '@/lib/milestones';
import { useMounted } from '@/lib/motion';
import { trendDeltaOverDays, type AdaptiveTdeeReport, type DailyWeightPoint } from '@/lib/nutrition';
import type { PlateauDiagnosis } from '@/lib/plateauEngine';
import { formatWeight, formatWeightDelta, formatWeightNumber, toDisplayWeight, weightUnitLabel, type WeightUnit } from '@/lib/units';
import { useLocale } from '@/lib/useLocale';
import { weightTypeStyle } from '@/lib/weightType';
import { useHealthStore } from '@/store/useHealthStore';
import type { UserProfile } from '@/types/health';
import { Chart } from '@/components/charts/Chart';
import { Button, Card, Fold, IconButton, Num, PanelTitle, Segmented } from '@/components/ui';

const MOOD_TEXT = {
  great: { zh: '轻松', en: 'Light' },
  calm: { zh: '', en: '' },
  tired: { zh: '没睡够', en: 'Tired' },
  bloated: { zh: '有点肿', en: 'Bloated' },
} as const;

/**
 * The trend weight, set in a type weight that gets lighter as the goal gets nearer, and the
 * road from where it started to where it is going.
 */
function WeightHero({
  profile, weightKg, upTo, date, unit, adaptive,
}: {
  profile: UserProfile;
  weightKg: number;
  upTo: DailyWeightPoint[];
  date: string;
  unit: WeightUnit;
  adaptive: AdaptiveTdeeReport;
}) {
  const locale = useLocale();
  const ready = useMounted();
  const openLog = useHealthStore((s) => s.openLog);
  const plan = useMemo(
    () =>
      buildWeightMilestonePlan({
        startWeightKg: profile.startWeightKg, currentWeightKg: weightKg, targetWeightKg: profile.targetWeightKg,
        weeklyRateKg: adaptive.weeklyRateKg ?? profile.weeklyRateKg,
      }),
    [profile, weightKg, adaptive.weeklyRateKg],
  );
  const last = upTo[upTo.length - 1];
  const week = trendDeltaOverDays(upTo, date, 7);
  const progress = plan.applicable ? plan.overallPct / 100 : 0.5;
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
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="flex items-end gap-3">
          <Num
            value={toDisplayWeight(weightKg, unit)}
            format={(v) => v.toFixed(1)}
            className="block text-[96px] leading-[0.8] text-ink sm:text-[128px]"
            style={weightTypeStyle(progress)}
          />
          <span className="pb-1 text-lg text-ink-2">{weightUnitLabel(unit)}</span>
        </div>
        <div className="max-w-[44ch] flex-1 basis-72">
          <p className="text-sm leading-relaxed text-ink-2">
            {last
              ? tr(
                  locale,
                  `这是去掉水分波动后的趋势体重，最近一次称是 ${num(last.scaleKg)}。`,
                  `Trend weight with daily water swings removed. Your last reading was ${num(last.scaleKg)}.`,
                )
              : tr(locale, '称一次体重，这里就会开始画趋势。', 'Weigh in once and the trend starts here.')}{' '}
            {upTo.length >= 4 &&
              (Math.abs(week) < 0.05
                ? tr(locale, '近 7 天基本没变。', 'Flat over the last 7 days.')
                : tr(
                    locale,
                    `近 7 天${week < 0 ? '轻了' : '重了'} ${formatWeight(Math.abs(week), unit, 1)}。`,
                    `${week < 0 ? 'Down' : 'Up'} ${formatWeight(Math.abs(week), unit, 1)} in 7 days.`,
                  ))}
          </p>
          <Button className="mt-4" onClick={() => openLog({ mode: 'weight' })}>{tr(locale, '记体重', 'Weigh in')}</Button>
        </div>
      </div>

      {plan.applicable && (
        <div className="mt-9">
          <div className="flex items-end justify-between gap-4 text-ink">
            <span className="text-3xl leading-none sm:text-4xl" style={weightTypeStyle(0)}>{num(profile.startWeightKg)}</span>
            <p className="pb-0.5 text-center text-sm text-ink-2">
              {plan.goalReached
                ? tr(locale, '目标到了。接下来试试保持住。', 'You reached your goal. Next: hold it.')
                : tr(
                    locale,
                    `下一站 ${num(plan.nextMilestoneKg ?? profile.targetWeightKg)}，还有 ${formatWeight(plan.kgToNextMilestone, unit, 1)}${goalText ? `。照这个速度，${goalText}到目标` : ''}`,
                    `Next stop ${num(plan.nextMilestoneKg ?? profile.targetWeightKg)}, ${formatWeight(plan.kgToNextMilestone, unit, 1)} away${goalText ? `. Goal around ${goalText}` : ''}`,
                  )}
            </p>
            <span className="text-3xl leading-none sm:text-4xl" style={weightTypeStyle(1)}>{num(profile.targetWeightKg)}</span>
          </div>
          <div className="relative mt-4 h-5">
            <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-ink/14" />
            <div
              className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-ink transition-[width] duration-[900ms] ease-[var(--ease-out)]"
              style={{ width: `${ready ? progress * 100 : 0}%` }}
            />
            {plan.nodes.slice(0, -1).map((n) => (
              <span
                key={n.index}
                title={formatWeight(n.weightKg, unit, 1)}
                className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas ${n.reached ? 'bg-ink' : 'bg-ink-3'}`}
                style={{ left: `${((profile.startWeightKg - n.weightKg) / Math.max(0.1, plan.totalToLoseKg)) * 100}%` }}
              />
            ))}
            <span
              className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-canvas bg-yolk transition-[left] duration-[900ms] ease-[var(--ease-out)]"
              style={{ left: `${ready ? Math.min(99, Math.max(1, progress * 100)) : 1}%` }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

export function WeightTrend({
  adaptive, plateau, profile, date, unit, weightKg,
}: {
  adaptive: AdaptiveTdeeReport;
  plateau: PlateauDiagnosis;
  profile: UserProfile;
  date: string;
  unit: WeightUnit;
  weightKg: number;
}) {
  const locale = useLocale();
  const [range, setRange] = useState<14 | 30 | 90 | 999>(30);
  const [rows, setRows] = useState(7);
  const openLog = useHealthStore((s) => s.openLog);
  const deleteWeightLog = useHealthStore((s) => s.deleteWeightLog);
  const applyCalibration = useHealthStore((s) => s.applyAdaptiveCalibration);

  const upTo = useMemo(() => adaptive.weightSeries.filter((p) => p.date <= date), [adaptive.weightSeries, date]);
  const shown = useMemo(() => {
    const from = addDaysIso(date, -(range - 1));
    const inRange = upTo.filter((p) => p.date >= from);
    if (inRange.length < 2) return [];
    // One slot per calendar day, so gaps between weigh-ins keep their real width
    const byDate = new Map(inRange.map((p) => [p.date, p]));
    const first = inRange[0];
    const days = diffDaysIso(first.date, inRange[inRange.length - 1].date) + 1;
    let prev: DailyWeightPoint = first;
    return Array.from({ length: days }, (_, i) => {
      const d = addDaysIso(first.date, i);
      const p = byDate.get(d);
      if (p) prev = p;
      const nextPoint = inRange.find((q) => q.date >= d) ?? prev;
      const gap = diffDaysIso(prev.date, nextPoint.date);
      const t = gap > 0 ? diffDaysIso(prev.date, d) / gap : 0;
      return { date: d, scale: p ? p.scaleKg : null, trend: prev.trendKg + (nextPoint.trendKg - prev.trendKg) * t, sd: prev.trendSdKg };
    });
  }, [upTo, range, date]);

  const show = (kg: number) => Number(toDisplayWeight(kg, unit).toFixed(2));
  const u = weightUnitLabel(unit);
  const checkIn = adaptive.weeklyCheckIn;
  const advice = plateauText(plateau, locale);

  return (
    <div className="space-y-9">
      <WeightHero profile={profile} weightKg={weightKg} upTo={upTo} date={date} unit={unit} adaptive={adaptive} />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PanelTitle zh="体重曲线" en="Weight over time" />
          <Segmented
            label={tr(locale, '时间范围', 'Range')}
            value={range}
            onChange={setRange}
            options={[
              { id: 14, label: tr(locale, '14 天', '14 d') },
              { id: 30, label: tr(locale, '30 天', '30 d') },
              { id: 90, label: tr(locale, '90 天', '90 d') },
              { id: 999, label: tr(locale, '全部', 'All') },
            ]}
          />
        </div>
        <div className="mt-4">
          {shown.length < 2 ? (
            <div className="flex flex-col items-start gap-3 py-8 text-sm text-ink-2">
              {tr(locale, '这段时间称重不到两次。早上空腹称一下，线就画出来了。', 'Fewer than two readings here. Weigh in before breakfast to start the line.')}
              <Button onClick={() => openLog({ mode: 'weight' })}>{tr(locale, '记体重', 'Weigh in')}</Button>
            </div>
          ) : (
            <Chart
              key={range}
              label={tr(locale, '体重读数和趋势', 'Weight readings and trend')}
              height={300}
              names={shown.map((p) => p.date)}
              ticks={shown.map((p) => formatMonthDay(p.date))}
              series={[
                { id: 'scale', label: tr(locale, '称出来的', 'Scale'), color: 'var(--ink-3)', kind: 'dots', values: shown.map((p) => (p.scale === null ? null : show(p.scale))), quiet: true },
                { id: 'trend', label: tr(locale, '趋势', 'Trend'), color: 'var(--ink)', kind: 'line', values: shown.map((p) => show(p.trend)) },
              ]}
              band={{ lo: shown.map((p) => show(p.trend - p.sd)), hi: shown.map((p) => show(p.trend + p.sd)), color: 'var(--ink)' }}
              refLine={{ y: show(profile.targetWeightKg), label: tr(locale, `目标 ${show(profile.targetWeightKg)}`, `Goal ${show(profile.targetWeightKg)}`) }}
              format={(v) => `${v.toFixed(1)} ${u}`}
              axisFormat={(v) => v.toFixed(Number.isInteger(v) ? 0 : 1)}
              pad={0.2}
            />
          )}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-ink-3">
          {tr(
            locale,
            '点是每天称的数，线是去掉水分波动后的体重，浅色带是它的误差范围。点跳来跳去很正常，看线就好。',
            'Dots are daily readings. The line is weight with water swings removed, and the shaded band is its margin of error. Watch the line.',
          )}
        </p>
      </Card>

      <div className="grid gap-x-14 gap-y-9 lg:grid-cols-12">
        <section className="lg:col-span-6">
          <PanelTitle zh="现在的状态" en="Where you are" />
          <p className="mt-3 text-base font-semibold leading-snug text-ink">{advice.headline}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{advice.explanation}</p>
          <ul className="mt-3 space-y-1.5 text-sm text-ink-2">
            {advice.steps.map((s) => (
              <li key={s} className="flex gap-2.5">
                <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-yolk" />
                {s}
              </li>
            ))}
          </ul>
        </section>

        <section className="lg:col-span-6">
          <PanelTitle zh="每天实际消耗" en="What you actually burn" />
          {checkIn ? (
            <>
              <p className="mt-3 flex items-baseline gap-2">
                <Num value={checkIn.observedTdee} className="text-5xl font-bold leading-none text-ink" />
                <span className="text-sm text-ink-2">{tr(locale, '千卡', 'kcal')}</span>
              </p>
              <p className="mt-3 text-sm leading-relaxed text-ink-2">
                {tr(
                  locale,
                  `用近 21 天吃的量和体重变化倒推的，比公式估的 ${adaptive.formulaTdee.toLocaleString()} 更准。`,
                  `Worked back from 21 days of food and weight. The formula alone would say ${adaptive.formulaTdee.toLocaleString()}. `,
                )}
                {checkIn.eligible
                  ? tr(
                      locale,
                      `要${profile.weeklyRateKg < 0 ? '每周减' : '每周增'} ${formatWeight(Math.abs(profile.weeklyRateKg), unit, 2)}，每天的目标可以从 ${checkIn.currentCalories.toLocaleString()} 调到 ${checkIn.proposedCalories.toLocaleString()}。`,
                      `To ${profile.weeklyRateKg < 0 ? 'lose' : 'gain'} ${formatWeight(Math.abs(profile.weeklyRateKg), unit, 2)} a week, the daily target could move from ${checkIn.currentCalories.toLocaleString()} to ${checkIn.proposedCalories.toLocaleString()}.`,
                    )
                  : tr(locale, '现在的目标正合适，不用改。', 'Your current target already fits.')}
              </p>
              {checkIn.eligible && (
                <Button className="mt-4" onClick={() => applyCalibration(checkIn.proposedCalibratedTdee, checkIn.currentCalories, checkIn.proposedCalories)}>
                  {tr(locale, `改成 ${checkIn.proposedCalories.toLocaleString()} 千卡`, `Use ${checkIn.proposedCalories.toLocaleString()} kcal`)}
                </Button>
              )}
            </>
          ) : (
            <div className="mt-3 text-sm text-ink-2">
              <p className="leading-relaxed">{tr(locale, '记录够了，这里会算出你每天真正消耗多少，不再靠公式猜。还需要：', 'With enough records this shows your real daily burn instead of a formula. Still needed:')}</p>
              <dl className="mt-2">
                {[
                  [tr(locale, '完整记录饮食的天数', 'Days with food logged'), adaptive.loggedFoodDays, adaptive.requiredFoodDays],
                  [tr(locale, '称重次数', 'Weigh-ins'), adaptive.weighInDays, adaptive.requiredWeighInDays],
                  [tr(locale, '首尾相隔天数', 'Days between first and last'), adaptive.spanDays, adaptive.requiredSpanDays],
                ].map(([name, has, need]) => (
                  <div key={String(name)} className="flex justify-between border-b border-line py-1.5 last:border-0">
                    <dt>{name}</dt>
                    <dd className={`tabular-nums ${Number(has) >= Number(need) ? 'text-leaf-t' : 'text-ink'}`}>{has} / {need}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </section>
      </div>

      {upTo.length > 0 && (
        <Fold
          className="border-t border-line-2 pt-5"
          summaryClassName="text-base font-semibold text-ink"
          summary={tr(locale, `每次称重，共 ${upTo.length} 次`, `Every weigh-in, ${upTo.length} in all`)}
        >
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm tabular-nums">
              <thead>
                <tr className="border-b border-line-2 text-xs text-ink-3">
                  {[tr(locale, '日期', 'Date'), tr(locale, '称出来', 'Scale'), tr(locale, '趋势', 'Trend'), tr(locale, '差多少', 'Gap'), tr(locale, '体脂', 'Fat'), ''].map((h, i) => (
                    <th key={i} className="py-2 pr-3 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...upTo].reverse().slice(0, rows).map((r) => {
                  const gap = r.scaleKg - r.trendKg;
                  const mood = MOOD_TEXT[r.mood ?? 'calm'];
                  return (
                    <tr key={r.entryId} className="border-b border-line last:border-0">
                      <td className="py-2.5 pr-3 text-ink-2">{r.date}</td>
                      <td className="py-2.5 pr-3 font-semibold text-ink">{formatWeight(r.scaleKg, unit, 1)}</td>
                      <td className="py-2.5 pr-3 text-ink-2">{formatWeight(r.trendKg, unit, 1)}</td>
                      <td className={`py-2.5 pr-3 ${Math.abs(gap) > 0.4 ? 'text-water-t' : 'text-ink-3'}`}>
                        {formatWeightDelta(gap, unit, 1)}
                        {Math.abs(gap) > 0.4 && tr(locale, '，多半是水分', ', likely water')}
                        {mood.zh && <span className="ml-2 text-ink-3">{tr(locale, mood.zh, mood.en)}</span>}
                      </td>
                      <td className="py-2.5 pr-3 text-ink-2">{r.bodyFatPct ? `${r.bodyFatPct.toFixed(1)}%` : ''}</td>
                      <td className="py-2.5 text-right">
                        <IconButton
                          label={tr(locale, `删除 ${r.date} 的体重`, `Delete weight on ${r.date}`)}
                          onClick={() => deleteWeightLog(r.entryId)}
                          className="text-ink-3 hover:bg-chili/14 hover:text-chili-t"
                        >
                          <Trash2 className="h-4 w-4" />
                        </IconButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {upTo.length > rows && (
              <Button size="sm" variant="ghost" className="-ml-3.5 mt-2" onClick={() => setRows((n) => n + 14)}>
                {tr(locale, '再看两周', 'Show two more weeks')}
              </Button>
            )}
          </div>
        </Fold>
      )}
    </div>
  );
}
