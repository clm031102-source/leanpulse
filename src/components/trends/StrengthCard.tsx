import { useMemo } from 'react';
import { diffDaysIso, formatMonthDay } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { liftLabel, liftUnit, shownWeight, strengthReport, type LiftTrend, type StrengthReport } from '@/lib/lifts';
import { formatWeight, type WeightUnit } from '@/lib/units';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Chart } from '@/components/charts/Chart';
import { Button, Card, PanelTitle } from '@/components/ui/Primitives';

/** Whether the lifts are holding while the weight comes down: a muscle gauge that needs no scale */
export function StrengthCard({ date, unit }: { date: string; unit: WeightUnit }) {
  const locale = useLocale();
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const goal = useHealthStore((s) => s.profile.weeklyRateKg);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const report = useMemo(() => strengthReport(exerciseLogs, weightLogs, date), [exerciseLogs, weightLogs, date]);
  const plates = liftUnit(unit);
  const plateName = plates === 'lbs' ? tr(locale, '磅', 'lb') : tr(locale, '公斤', 'kg');
  const drawn = report.lifts.filter((l) => l.points.length >= 2).slice(0, 4);
  // One scale for all of them, in proportion: at least a fifth of the lift from top to bottom
  const share = Math.max(0.2, ...drawn.map((l) => {
    const kg = l.points.map((p) => p.kg);
    return (Math.max(...kg) - Math.min(...kg)) / l.nowKg;
  }));

  return (
    <Card>
      <PanelTitle zh="力量守住了吗" en="Is strength holding" />
      <p className="mt-1.5 max-w-[70ch] text-sm leading-relaxed text-ink-2">{verdict(report, goal, unit, locale)}</p>
      {report.lifts.length === 0 && (
        <Button className="mt-4" variant="subtle" onClick={() => setActiveTab('diary')}>{tr(locale, '去记一次训练', 'Log a session')}</Button>
      )}
      {drawn.length > 0 && (
        <>
          <div className="mt-5 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
            {drawn.map((l) => {
              const shown = l.points.map((p) => Math.round(shownWeight(p.kg, plates)));
              return (
                <div key={l.id}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate text-sm text-ink-2">{liftLabel(l, locale)}</span>
                    <span className="shrink-0 text-ink">
                      <strong className="text-[22px] font-bold leading-none">{Math.round(shownWeight(l.nowKg, plates))}</strong>
                      <span className="ml-1 text-xs text-ink-3">{plateName}</span>
                    </span>
                  </div>
                  <Chart
                    label={tr(locale, `${liftLabel(l, 'zh')}的单次极限变化`, `${liftLabel(l, 'en')}, estimated one-rep max`)}
                    height={120}
                    names={l.points.map((p) => p.date)}
                    ticks={l.points.map((p) => formatMonthDay(p.date))}
                    series={[{ id: l.id, label: liftLabel(l, locale), color: 'var(--leaf)', kind: 'line', values: shown }]}
                    format={(v) => `${v} ${plateName}`}
                    axisFormat={(v) => String(v)}
                    minSpan={shownWeight(l.nowKg, plates) * share}
                  />
                  <p className="text-xs text-ink-3">{compared(l, locale)}</p>
                </div>
              );
            })}
          </div>
          <p className="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-ink-3">
            {tr(
              locale,
              '数字是按重量和次数推算的单次极限，超过 12 次的组不算。引体这类动作把体重也算进去。',
              'Numbers are the one-rep max estimated from weight and reps; sets over 12 reps are left out. Pull-ups and the like include body weight.',
            )}
          </p>
        </>
      )}
    </Card>
  );
}

/** What the figure is, and how it stands against the start of the chart */
function compared({ changePct, points }: LiftTrend, locale: 'zh' | 'en'): string {
  const since = formatMonthDay(points[0].date);
  if (changePct === null) return tr(locale, '隔满两周再比', 'Comparable after two weeks');
  if (changePct === 0) return tr(locale, `近两周最好，和 ${since} 前后一样`, `Two-week best, same as around ${since}`);
  const pct = `${Math.abs(changePct).toFixed(1)}%`;
  return changePct > 0
    ? tr(locale, `近两周最好，比 ${since} 前后高 ${pct}`, `Two-week best, ${pct} above ${since}`)
    : tr(locale, `近两周最好，比 ${since} 前后低 ${pct}`, `Two-week best, ${pct} below ${since}`);
}

const signed = (pct: number) => `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;

function verdict(r: StrengthReport, goal: number, unit: WeightUnit, locale: 'zh' | 'en'): string {
  if (r.lifts.length === 0) {
    const question = goal < 0
      ? tr(locale, '减脂时怎么知道掉的不是肌肉？', 'How do you know it is not muscle you are losing?')
      : goal > 0
        ? tr(locale, '怎么知道长的是肌肉？', 'How do you know it is muscle you are gaining?')
        : tr(locale, '体重不动，怎么知道练得有没有用？', 'With a steady weight, how do you know the training works?');
    return question + tr(
      locale,
      '看力量。练的时候在“记一笔”里说一句“卧推60公斤 5组8个”，同一个动作隔两周再练到，这里就有答案。',
      ' Watch your lifts. Log “bench 60kg 5x8” as you train, and once the same lift is two weeks apart the answer shows up here.',
    );
  }
  if (r.verdict === 'early') {
    return tr(locale, `记了 ${r.lifts.length} 个动作。同一个动作前后隔开两周，就能看出力量守没守住。`, `${r.lifts.length} ${r.lifts.length === 1 ? 'lift' : 'lifts'} logged. Two weeks between sessions of the same lift is enough to compare.`);
  }
  const dates = r.lifts.flatMap((l) => l.points.map((p) => p.date)).sort();
  const weeks = Math.max(2, Math.round(diffDaysIso(dates[0], dates[dates.length - 1]) / 7));
  const pct = r.changePct!;
  const lost = r.weightChangeKg !== null && r.weightChangeKg <= -0.5 ? formatWeight(-r.weightChangeKg, unit, 1) : null;
  const body = lost
    ? tr(locale, `这 ${weeks} 周体重掉了 ${lost}，`, `Over ${weeks} weeks you lost ${lost} and `)
    : r.weightChangeKg !== null && r.weightChangeKg >= 0.5
      ? tr(locale, `这 ${weeks} 周体重涨了 ${formatWeight(r.weightChangeKg, unit, 1)}，`, `Over ${weeks} weeks you gained ${formatWeight(r.weightChangeKg, unit, 1)} and `)
      : tr(locale, `这 ${weeks} 周体重变化不大，`, `Over ${weeks} weeks your weight barely moved and `);
  if (r.verdict === 'up') {
    return body + tr(
      locale,
      `力量还涨了 ${pct.toFixed(0)}%。${lost ? '减脂期里这是最好的情况，照这样继续。' : ''}`,
      `your lifts went up ${pct.toFixed(0)}%.${lost ? ' That is as good as a cut gets. Keep going.' : ''}`,
    );
  }
  if (r.verdict === 'down') {
    return body + tr(
      locale,
      `主要动作的力量平均掉了 ${Math.abs(pct).toFixed(0)}%。先看蛋白质够不够、睡得好不好；${goal < 0 ? '都没问题就少减一点热量，别再加有氧。' : '都没问题就歇几天，再从轻一点的重量练起。'}`,
      `your main lifts dropped ${Math.abs(pct).toFixed(0)}% on average. Check protein and sleep first; if both are fine, ${goal < 0 ? 'ease the deficit rather than adding cardio.' : 'rest a few days and start again a little lighter.'}`,
    );
  }
  return body + tr(
    locale,
    `主要动作的力量基本没变（${signed(pct)}）。${lost ? '力量还在，说明肌肉大体守住了。' : ''}`,
    `your main lifts held steady (${signed(pct)}).${lost ? ' Strength that stays usually means muscle that stays.' : ''}`,
  );
}
