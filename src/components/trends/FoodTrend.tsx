import { useMemo } from 'react';
import { addDaysIso, formatMonthDay } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { analyzeMealRhythm } from '@/lib/mealRhythm';
import { calculateBmr, sumMacros } from '@/lib/nutrition';
import { weightAsOf, withinTarget } from '@/lib/dayMarks';
import { useDayMarks, useWeightSeries } from '@/lib/useDayData';
import { useHealthStore } from '@/store/useHealthStore';
import { Chart } from '@/components/charts/Chart';
import { Card, PanelTitle } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { MEAL_LABEL } from '@/lib/mealLabels';

export function FoodTrend({ date, today }: { date: string; today: string }) {
  const locale = useLocale();
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const profile = useHealthStore((s) => s.profile);
  const series = useWeightSeries();
  const marks = useDayMarks(date, 14);
  // A day still being eaten would drag every average down
  const doneThrough = date >= today ? addDaysIso(today, -1) : date;

  const macros = useMemo(() => {
    const from = addDaysIso(doneThrough, -13);
    const m = sumMacros(foodLogs.filter((f) => f.date >= from && f.date <= doneThrough));
    const e = [m.protein * 4, m.carbs * 4, m.fat * 9];
    const total = e[0] + e[1] + e[2];
    return total > 0 ? e.map((v) => Math.round((v / total) * 100)) : null;
  }, [foodLogs, doneThrough]);
  const rhythm = useMemo(() => analyzeMealRhythm(foodLogs, doneThrough, 14), [foodLogs, doneThrough]);

  const finished = marks.filter((m) => m.date <= doneThrough && m.kcal > 0);
  const avg = finished.length ? Math.round(finished.reduce((s, m) => s + m.kcal, 0) / finished.length) : 0;
  const within = finished.filter(withinTarget).length;
  const proteinDays = finished.filter((m) => m.proteinG >= m.proteinTarget * 0.9).length;
  const firstDay = useMemo(() => foodLogs.reduce((min, f) => (f.date < min ? f.date : min), date), [foodLogs, date]);
  const twoWeeks = firstDay <= addDaysIso(date, -13);
  const resting = Math.round(calculateBmr(profile, weightAsOf(series, date, profile.startWeightKg)).bmr);
  // Either a good part was never logged, or they eat far too little. Neither is "照这样吃就行"
  const target = finished.length ? finished.reduce((s, m) => s + m.target, 0) / finished.length : 0;
  const tooLittle = finished.length >= 5 && avg < resting && avg < target * 0.8;
  const maxMeal = Math.max(1, ...rhythm.slots.map((s) => s.avgCalories));

  if (finished.length === 0) {
    return (
      <Card>
        <p className="font-display text-[28px] leading-tight text-ink">{tr(locale, '还没有完整的一天', 'No full day yet')}</p>
        <p className="mt-2 text-sm text-ink-2">{tr(locale, '记完一整天的饮食，明天就能在这里看到。', 'Log a whole day of food and it shows up here tomorrow.')}</p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <Card>
        <p className="font-display text-[28px] leading-tight text-ink">
          {twoWeeks
            ? tr(locale, `两周里平均每天吃 ${avg.toLocaleString()} 千卡`, `${avg.toLocaleString()} kcal a day over two weeks`)
            : tr(locale, `${finished.length} 天里平均每天吃 ${avg.toLocaleString()} 千卡`, `${avg.toLocaleString()} kcal a day over ${finished.length} ${finished.length === 1 ? 'day' : 'days'}`)}
        </p>
        <p className="mt-1.5 text-sm text-ink-2">
          {tr(
            locale,
            `记了 ${finished.length} 天，${within} 天在目标以内，${proteinDays} 天蛋白质吃够。`,
            `${finished.length} days logged, ${within} within target, ${proteinDays} with enough protein.`,
          )}
        </p>
        {tooLittle && (
          <p className="mt-3 rounded-2xl bg-brine/16 px-4 py-3 text-sm leading-relaxed text-brine-t">
            {tr(
              locale,
              `比你躺着不动一天要的 ${resting.toLocaleString()} 千卡还少。没记全的话补一补；真的只吃了这么多，就得多吃一点。`,
              `That is less than the ${resting.toLocaleString()} kcal you burn a day lying still. If some meals are missing, add them. If this really is all you ate, you need to eat more.`,
            )}
          </p>
        )}
        <div className="mt-4">
          <Chart
            label={tr(locale, '每天吃的热量和目标', 'Daily calories and target')}
            height={270}
            names={marks.map((m) => m.date)}
            ticks={marks.map((m) => formatMonthDay(m.date))}
            series={[
              {
                id: 'kcal', label: tr(locale, '吃了', 'Eaten'), color: 'var(--yolk)', kind: 'bars',
                values: marks.map((m) => m.kcal || null),
                colors: marks.map((m) => (withinTarget(m) ? undefined : 'var(--brine)')),
              },
              { id: 'target', label: tr(locale, '当天目标', 'Target'), color: 'var(--ink)', kind: 'step', values: marks.map((m) => m.target) },
            ]}
            format={(v) => tr(locale, `${Math.round(v).toLocaleString()} 千卡`, `${Math.round(v).toLocaleString()} kcal`)}
            axisFormat={(v) => v.toLocaleString()}
            fromZero
            note={(i) => {
              const m = marks[i];
              if (m.date > doneThrough) return tr(locale, '还没过完', 'Still in progress');
              if (!m.kcal) return tr(locale, '没有记录', 'Nothing logged');
              return tr(locale, `蛋白质 ${Math.round(m.proteinG)} 克`, `${Math.round(m.proteinG)} g protein`);
            }}
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <PanelTitle zh="热量落在哪几餐" en="Where the calories land" />
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{tooLittle
              ? tr(locale, '等记全了，再看热量落在哪几餐。', 'Once the days are complete, this shows which meals the calories land in.')
              : tr(locale, rhythm.verdictAdvice, rhythm.verdictAdviceEn)}</p>
          <div className="mt-4 space-y-4">
            {rhythm.slots.map((s) => {
              const e = [s.avgProteinG * 4, s.avgCarbsG * 4, s.avgFatG * 9];
              const total = Math.max(1, e[0] + e[1] + e[2]);
              return (
                <div key={s.mealType} className="grid grid-cols-[44px_1fr] items-center gap-3">
                  <span className="text-sm text-ink">{tr(locale, MEAL_LABEL[s.mealType].zh, MEAL_LABEL[s.mealType].en)}</span>
                  <div>
                    <div className="flex h-4 gap-[2px]" style={{ width: `${(s.avgCalories / maxMeal) * 100}%` }}>
                      {['var(--protein)', 'var(--carb)', 'var(--fat)'].map((c, i) => (
                        <span key={c} className="rounded-[3px]" style={{ background: c, width: `${(e[i] / total) * 100}%` }} />
                      ))}
                    </div>
                    <div className="mt-1 text-xs text-ink-3">
                      {tr(
                        locale,
                        `${s.avgCalories} 千卡，占 ${s.calorieSharePct}%。蛋白质 ${Math.round(s.avgProteinG)} 克`,
                        `${s.avgCalories} kcal, ${s.calorieSharePct}%. ${Math.round(s.avgProteinG)} g protein`,
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <PanelTitle zh="热量从哪来" en="Energy by macro" />
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
            {tr(locale, '蛋白质占 25% 到 35% 比较合适，吃得饱，也不容易掉肌肉。', 'While losing fat, 25 to 35% from protein keeps you full and protects muscle.')}
          </p>
          {macros && (
            <>
              <div className="mt-5 flex h-9 gap-[3px]">
                {['var(--protein)', 'var(--carb)', 'var(--fat)'].map((c, i) => (
                  <span key={c} className="rounded-md" style={{ background: c, width: `${macros[i]}%` }} />
                ))}
              </div>
              <div className="mt-4 divide-y divide-line text-sm">
                {[
                  ['var(--protein)', tr(locale, '蛋白质', 'Protein')],
                  ['var(--carb)', tr(locale, '碳水', 'Carbs')],
                  ['var(--fat)', tr(locale, '脂肪', 'Fat')],
                ].map(([c, name], i) => (
                  <div key={name} className="flex items-center justify-between py-2">
                    <span className="inline-flex items-center gap-2 text-ink-2">
                      <span className="h-3 w-3 rounded-[3px]" style={{ background: c }} />
                      {name}
                    </span>
                    <strong className="font-semibold text-ink">{macros[i]}%</strong>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
