import { MOOD_LABEL } from '@/lib/labels';
import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { addDaysIso, dayTicks, diffDaysIso } from '@/lib/date';
import { holdingKcal } from '@/lib/goal';
import { tr } from '@/lib/i18n';
import type { AdaptiveTdeeReport, DailyWeightPoint } from '@/lib/nutrition';
import { recentChange } from '@/lib/nutrition';
import type { Pace } from '@/lib/pace';
import { formatWeight, formatWeightDelta, toDisplayWeight, weightUnitLabel, type WeightUnit } from '@/lib/units';
import type { UserProfile, WeightLogEntry } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { Chart } from '@/components/charts/Chart';
import { Button, Card, PanelTitle, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';

/** Longer than anyone has been here */
const ALL = 36_500;
const MOODS: NonNullable<WeightLogEntry['mood']>[] = ['great', 'calm', 'tired', 'bloated'];

export function WeightTrend({
  adaptive, pace, profile, date, unit,
}: {
  adaptive: AdaptiveTdeeReport;
  pace: Pace;
  profile: UserProfile;
  date: string;
  unit: WeightUnit;
}) {
  const locale = useLocale();
  const [range, setRange] = useState<14 | 30 | 90 | typeof ALL>(30);
  const [rows, setRows] = useState(7);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const deleteWeightLog = useHealthStore((s) => s.deleteWeightLog);
  const updateWeightMood = useHealthStore((s) => s.updateWeightMood);
  const applyCalibration = useHealthStore((s) => s.applyAdaptiveCalibration);
  const holdWeight = useHealthStore((s) => s.holdWeight);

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
      return {
        date: d,
        scale: p ? p.scaleKg : null,
        trend: prev.trendKg + (nextPoint.trendKg - prev.trendKg) * t,
        sd: prev.trendSdKg,
      };
    });
  }, [upTo, range, date]);

  const show = (kg: number) => Number(toDisplayWeight(kg, unit).toFixed(2));
  const change = recentChange(upTo, date, range);
  const lastWeighed = upTo.at(-1)?.date;
  const idle = lastWeighed ? diffDaysIso(lastWeighed, date) : 0;
  const u = weightUnitLabel(unit);
  const checkIn = adaptive.weeklyCheckIn;

  const goalKg = formatWeight(Math.abs(profile.weeklyRateKg), unit, unit === 'kg' ? 2 : 1);
  const goalZh = profile.weeklyRateKg === 0 ? '要稳住体重' : `要每周${profile.weeklyRateKg < 0 ? '减' : '增'} ${goalKg}`;
  const goalEn = profile.weeklyRateKg === 0 ? 'To hold your weight' : `To ${profile.weeklyRateKg < 0 ? 'lose' : 'gain'} ${goalKg} a week`;
  const arrived = pace.status === 'arrived' || pace.status === 'light';
  const propose = checkIn?.eligible && !pace.holdTarget && !arrived;

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="font-display text-[28px] leading-tight text-ink">
            {idle > 7
              ? tr(locale, `上次称是 ${idle} 天前`, `Last weighed ${idle} days ago`)
              : !change || upTo.length < 4
                ? tr(locale, '再称几次，趋势就出来了', 'A few more weigh-ins to see a trend')
                : Math.abs(change.deltaKg) < 0.15
                  ? range === ALL
                    ? tr(locale, '从开始到现在体重没怎么动', 'Flat since the start')
                    : tr(locale, `近 ${change.span} 天体重没怎么动`, `Flat over the last ${change.span} days`)
                  : tr(
                      locale,
                      `${range === ALL ? '一共' : `近 ${change.span} 天`}${change.deltaKg < 0 ? '轻了' : '重了'} ${formatWeight(Math.abs(change.deltaKg), unit, 1)}`,
                      `${change.deltaKg < 0 ? 'Down' : 'Up'} ${formatWeight(Math.abs(change.deltaKg), unit, 1)} ${range === ALL ? 'in all' : `in ${change.span} days`}`,
                    )}
          </p>
          <Segmented
            label={tr(locale, '时间范围', 'Range')}
            value={range}
            onChange={setRange}
            options={[
              { id: 14, label: tr(locale, '14 天', '14 d') },
              { id: 30, label: tr(locale, '30 天', '30 d') },
              { id: 90, label: tr(locale, '90 天', '90 d') },
              { id: ALL, label: tr(locale, '全部', 'All') },
            ]}
          />
        </div>
        <div className="mt-4">
          {shown.length < 2 ? (
            <div className="flex flex-col items-start gap-3 py-8 text-sm text-ink-2">
              {tr(locale, '这段时间称重不到两次。早上空腹称一下，线就画出来了。', 'Fewer than two readings here. Weigh in before breakfast to start the line.')}
              <Button onClick={() => setQuickWeighOpen(true)}>{tr(locale, '记体重', 'Log weight')}</Button>
            </div>
          ) : (
            <Chart
              label={tr(locale, '体重读数和趋势', 'Weight readings and trend')}
              height={300}
              names={shown.map((p) => p.date)}
              ticks={dayTicks(shown.map((p) => p.date))}
              series={[
                { id: 'scale', label: tr(locale, '称出来的', 'Scale'), color: 'var(--ink-3)', kind: 'dots', values: shown.map((p) => (p.scale === null ? null : show(p.scale))), quiet: true },
                { id: 'trend', label: tr(locale, '趋势', 'Trend'), color: 'var(--ink)', kind: 'line', values: shown.map((p) => show(p.trend)) },
              ]}
              band={{ lo: shown.map((p) => show(p.trend - p.sd)), hi: shown.map((p) => show(p.trend + p.sd)), color: 'var(--ink)' }}
              refLine={{ y: show(profile.targetWeightKg), label: tr(locale, `目标 ${show(profile.targetWeightKg)}`, `Goal ${show(profile.targetWeightKg)}`) }}
              format={(v) => `${v.toFixed(1)} ${u}`}
              axisFormat={(v) => v.toFixed(Number.isInteger(v) ? 0 : 1)}
              pad={0.2}
              minSpan={show(2)}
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

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <PanelTitle zh="每天实际消耗" en="What you actually burn" />
          {checkIn ? (
            <>
              <p className="mt-3 flex items-baseline gap-2">
                <strong className="text-5xl font-bold leading-none text-ink">{checkIn.observedTdee.toLocaleString()}</strong>
                <span className="text-sm text-ink-2">{tr(locale, '千卡', 'kcal')}</span>
              </p>
              <p className="mt-3 text-sm leading-relaxed text-ink-2">
                {tr(
                  locale,
                  `用近 21 天吃的量和体重变化倒推的，比公式估的 ${adaptive.formulaTdee.toLocaleString()} 更准。`,
                  `Worked back from 21 days of food and weight. The formula alone would say ${adaptive.formulaTdee.toLocaleString()}.`,
                )}
                {locale === 'en' && ' '}
                {arrived
                  ? tr(
                      locale,
                      `想停在这里，每天可以吃到 ${holdingKcal(adaptive.observedTdee, checkIn.observedTdee).toLocaleString()} 千卡。`,
                      `To stay here you can eat ${holdingKcal(adaptive.observedTdee, checkIn.observedTdee).toLocaleString()} kcal a day.`,
                    )
                  : pace.holdTarget
                  ? tr(locale, '这两周体重里多半有水分，算出来会偏低，先不急着改目标。', 'Water is probably hiding part of the loss, which makes this read low. Leave the target for now.')
                  : checkIn.eligible
                    ? tr(
                        locale,
                        `${goalZh}，每天的目标可以从 ${checkIn.currentCalories.toLocaleString()} 调到 ${checkIn.proposedCalories.toLocaleString()}。`,
                        `${goalEn}, the daily target could move from ${checkIn.currentCalories.toLocaleString()} to ${checkIn.proposedCalories.toLocaleString()}.`,
                      )
                    : tr(locale, '现在的目标正合适，不用改。', 'Your current target already fits.')}
              </p>
              {arrived && (
                <Button className="mt-4" onClick={() => holdWeight(adaptive.observedTdee)}>{tr(locale, '改成保持体重', 'Switch to holding')}</Button>
              )}
              {propose && (
                <Button className="mt-4" onClick={() => applyCalibration(checkIn.proposedCalibratedTdee, checkIn.currentCalories, checkIn.proposedCalories)}>
                  {tr(locale, `改成 ${checkIn.proposedCalories.toLocaleString()} 千卡`, `Use ${checkIn.proposedCalories.toLocaleString()} kcal`)}
                </Button>
              )}
            </>
          ) : adaptive.tooLow ? (
            <p className="mt-3 text-sm leading-relaxed text-ink-2">
              {pace.holdTarget
                ? tr(locale, '这两周体重里多半有水分，现在算不准。过四五天，等水退了再看。', 'Water is probably hiding part of the loss, so this cannot be worked out right now. Look again in four or five days.')
                : tr(
                    locale,
                    `按记录算，你一天只消耗 ${adaptive.tooLow.observed.toLocaleString()} 千卡。可光是躺着不动就要 ${adaptive.tooLow.resting.toLocaleString()}，走路干活还没算，所以多半有东西没记上。先记全几天，这里会重新算。`,
                    `Going by the log you burn only ${adaptive.tooLow.observed.toLocaleString()} kcal a day. Lying still alone takes ${adaptive.tooLow.resting.toLocaleString()}, before any walking or work, so some food is probably missing. Log everything for a few days and this works itself out again.`,
                  )}
            </p>
          ) : (
            <div className="mt-3 space-y-2 text-sm text-ink-2">
              <p>{tr(locale, '记录够了，这里会算出你每天真正消耗多少，不再靠公式猜。还需要：', 'With enough records this shows your real daily burn instead of a formula. Still needed:')}</p>
              {[
                [tr(locale, '完整记录饮食的天数', 'Days with food logged'), adaptive.loggedFoodDays, adaptive.requiredFoodDays],
                [tr(locale, '称重次数', 'Weigh-ins'), adaptive.weighInDays, adaptive.requiredWeighInDays],
                [tr(locale, '首尾相隔天数', 'Days between first and last'), adaptive.spanDays, adaptive.requiredSpanDays],
              ].map(([name, has, need]) => (
                <div key={String(name)} className="flex justify-between border-b border-line py-1.5">
                  <span>{name}</span>
                  <span className={Number(has) >= Number(need) ? 'text-leaf-t' : 'text-ink'}>{has} / {need}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5">
          <PanelTitle zh="现在的状态" en="Where you are" />
          <p className="mt-3 text-base font-semibold leading-snug text-ink">{pace.headline[locale]}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{pace.explanation[locale]}</p>
          <ul className="mt-3 space-y-1.5 text-sm text-ink-2">
            {pace.steps.map((s) => (
              <li key={s.en} className="flex gap-2.5">
                <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-yolk" />
                {s[locale]}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between">
          <PanelTitle zh="每次称重" en="Weigh-ins" />
          <Button size="sm" variant="subtle" onClick={() => setQuickWeighOpen(true)}>{tr(locale, '记体重', 'Log weight')}</Button>
        </div>
        {upTo.length === 0 ? (
          <p className="py-6 text-sm text-ink-2">{tr(locale, '还没有称重记录。', 'No weigh-ins yet.')}</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-line-2 text-xs text-ink-3">
                  {[
                    tr(locale, '日期', 'Date'), tr(locale, '称出来', 'Scale'), tr(locale, '趋势', 'Trend'),
                    tr(locale, '差多少', 'Gap'), tr(locale, '体脂', 'Fat'), tr(locale, '当天感觉', 'Felt'), '',
                  ].map((h, i) => (h ? <th key={i} className="py-2 pr-3 font-medium">{h}</th> : <td key={i} />))}
                </tr>
              </thead>
              <tbody>
                {[...upTo].reverse().slice(0, rows).map((r) => {
                  const gap = r.scaleKg - r.trendKg;
                  const mood = r.mood ?? 'calm';
                  return (
                    <tr key={r.entryId} className="border-b border-line last:border-0">
                      <td className="py-2.5 pr-3 text-ink-2">{r.date}</td>
                      <td className="py-2.5 pr-3 font-semibold text-ink">{formatWeight(r.scaleKg, unit, 1)}</td>
                      <td className="py-2.5 pr-3 text-ink-2">{formatWeight(r.trendKg, unit, 1)}</td>
                      <td className={`py-2.5 pr-3 ${Math.abs(gap) > 0.4 ? 'text-water-t' : 'text-ink-3'}`}>
                        {formatWeightDelta(gap, unit, 1)}
                        {Math.abs(gap) > 0.4 && tr(locale, '，多半是水分', ', likely water')}
                      </td>
                      <td className="py-2.5 pr-3 text-ink-2">{r.bodyFatPct ? `${r.bodyFatPct.toFixed(1)}%` : ''}</td>
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => updateWeightMood(r.entryId, MOODS[(MOODS.indexOf(mood) + 1) % MOODS.length])}
                          title={tr(locale, '点一下换一个', 'Click to change')}
                          className="cursor-pointer rounded-full bg-ink/8 px-3 py-1 text-xs text-ink-2 hover:bg-ink/14 hover:text-ink"
                        >
                          {MOOD_LABEL[mood][locale]}
                        </button>
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => deleteWeightLog(r.entryId)}
                          aria-label={tr(locale, `删除 ${r.date} 的体重`, `Delete weight on ${r.date}`)}
                          className="cursor-pointer rounded-full p-2 text-ink-3 hover:bg-chili/14 hover:text-chili-t"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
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
        )}
      </Card>
    </div>
  );
}
