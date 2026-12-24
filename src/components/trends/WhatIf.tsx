import { useMemo, useState } from 'react';
import { goalDirection, goalReached } from '@/lib/goal';
import { tr } from '@/lib/i18n';
import { simulateWhatIfTrajectory } from '@/lib/labelAndSimulator';
import { LEAST_PACE_KG } from '@/lib/nutrition';
import { formatWeight, toDisplayWeight, weightUnitLabel, type WeightUnit } from '@/lib/units';
import { Chart } from '@/components/charts/Chart';
import { Button, Card } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { Slider } from '@/components/ui/Slider';

export function WhatIf({
  startKg, weightKg, targetKg, weeklyRateKg, planned = false, light = false, date, unit,
}: {
  startKg: number;
  weightKg: number;
  targetKg: number;
  weeklyRateKg: number;
  /** The scale cannot tell the pace yet, so this is the planned one */
  planned?: boolean;
  /** Underweight already, so nothing here should help them lose more */
  light?: boolean;
  date: string;
  unit: WeightUnit;
}) {
  const locale = useLocale();
  const [steps, setSteps] = useState(2000);
  const [kcal, setKcal] = useState(0);
  const [refeed, setRefeed] = useState(2);
  const sim = useMemo(
    () =>
      simulateWhatIfTrajectory({
        currentWeightKg: weightKg, targetWeightKg: targetKg, baselineWeeklyRateKg: weeklyRateKg,
        startDateIso: date, extraDailySteps: steps, dailyCalorieShift: kcal, refeedDaysPerMonth: refeed,
      }),
    [weightKg, targetKg, weeklyRateKg, date, steps, kcal, refeed],
  );
  const show = (kg: number) => Number(toDisplayWeight(kg, unit).toFixed(2));
  const u = weightUnitLabel(unit);

  const goal = { startWeightKg: startKg, targetWeightKg: targetKg };
  const reached = goalReached(goal, weightKg);
  if (light || (goalDirection(goal) > 0 && !reached)) {
    return (
      <Card>
        <p className="font-display text-[28px] leading-tight text-ink">{light ? tr(locale, '体重已经够轻了', 'You are light enough') : tr(locale, '你在增重', 'You are gaining')}</p>
        <p className="mt-2 text-sm text-ink-2">{tr(locale, '这一页算的是怎么减得更快，现在先用不上。', 'This page works out how to lose faster, so there is nothing for it to do now.')}</p>
      </Card>
    );
  }
  if (reached || weightKg <= targetKg + 0.1) {
    return (
      <Card>
        <p className="font-display text-[28px] leading-tight text-ink">{tr(locale, '已经到目标了', 'You are at your goal')}</p>
        <p className="mt-2 text-sm text-ink-2">{tr(locale, '想继续的话，去“方案和数据”改一下目标体重。', 'To keep going, set a new goal weight under Plan & data.')}</p>
      </Card>
    );
  }

  const controls = [
    {
      zh: '每天多走', en: 'Extra steps a day', v: steps, set: setSteps, min: 0, max: 6000, step: 500,
      shown: tr(locale, `${steps.toLocaleString()} 步，约 ${sim.extraDailyBurnKcal} 千卡`, `${steps.toLocaleString()}, about ${sim.extraDailyBurnKcal} kcal`),
    },
    {
      zh: '每天吃的量', en: 'Daily food', v: kcal, set: setKcal, min: -250, max: 250, step: 25,
      shown: kcal === 0 ? tr(locale, '不变', 'No change') : tr(locale, `${kcal > 0 ? '多' : '少'} ${Math.abs(kcal)} 千卡`, `${kcal > 0 ? '+' : '−'}${Math.abs(kcal)} kcal`),
    },
    {
      zh: '每月放松吃', en: 'Easy days a month', v: refeed, set: setRefeed, min: 0, max: 4, step: 1,
      shown: tr(locale, `${refeed} 天`, `${refeed}`),
    },
  ];

  return (
    <Card>
      <p className="font-display text-[28px] leading-tight text-ink">
        {!sim.simulatedEta
          ? tr(locale, '这样到不了目标', 'This would not get there')
          : !sim.baselineEta
            ? tr(locale, '这样走，能到目标', 'This would get you there')
            : sim.daysSaved > 0
              ? tr(locale, `这样能早 ${sim.daysSaved} 天到目标`, `${sim.daysSaved} days sooner`)
              : sim.daysSaved < 0
                ? tr(locale, `这样会晚 ${-sim.daysSaved} 天，但更轻松`, `${-sim.daysSaved} days later, and easier`)
                : tr(locale, '和现在一样快', 'Same pace as now')}
      </p>
      <p className="mt-1.5 text-sm text-ink-2">
        {sim.simulatedEta && tr(
          locale,
          `${sim.simulatedEta} 到 ${formatWeight(targetKg, unit, 1)}，每周约 ${formatWeight(Math.abs(sim.simulatedWeeklyRateKg), unit, 2)}。`,
          `${formatWeight(targetKg, unit, 1)} by ${sim.simulatedEta}, about ${formatWeight(Math.abs(sim.simulatedWeeklyRateKg), unit, 2)} a week. `,
        )}
        {sim.baselineEta
          ? planned
            ? tr(locale, `照计划是 ${sim.baselineEta}。`, `To plan: ${sim.baselineEta}.`)
            : tr(locale, `照现在是 ${sim.baselineEta}。`, `As things stand: ${sim.baselineEta}.`)
          : weeklyRateKg > -LEAST_PACE_KG
            ? tr(locale, '照现在的样子，体重基本不往下走。', 'As things stand, the weight is hardly coming down.')
            : tr(locale, '照现在的速度，要两年以上。', 'At the present pace it takes more than two years.')}
      </p>
      <div className="mt-6 grid gap-x-10 gap-y-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-4">
          {controls.map((c) => (
            <label key={c.zh} className="block">
              <span className="flex items-baseline justify-between text-sm">
                <span className="text-ink-2">{tr(locale, c.zh, c.en)}</span>
                <span className="font-semibold text-ink">{c.shown}</span>
              </span>
              <Slider min={c.min} max={c.max} step={c.step} value={c.v} onChange={(e) => c.set(Number(e.target.value))} className="mt-2.5 w-full" />
            </label>
          ))}
          <Button size="sm" variant="ghost" className="-ml-3.5" onClick={() => { setSteps(0); setKcal(0); setRefeed(0); }}>
            {tr(locale, '全部归零', 'Reset')}
          </Button>
        </div>
        <div className="lg:col-span-8">
          <Chart
            label={tr(locale, '两种走法的体重预测', 'Projected weight for both paths')}
            height={280}
            names={sim.points.map((p) => (p.week === 0 ? tr(locale, '今天', 'Today') : tr(locale, `第 ${p.week} 周`, `Week ${p.week}`)))}
            ticks={sim.points.map((p) => (p.week === 0 ? tr(locale, '今天', 'Today') : tr(locale, `${p.week} 周`, `${p.week} wk`)))}
            series={[
              { id: 'base', label: planned ? tr(locale, '照计划', 'To plan') : tr(locale, '照现在', 'As now'), color: 'var(--ink-3)', kind: 'line', values: sim.points.map((p) => show(p.baselineKg)), dash: '2 7' },
              { id: 'sim', label: tr(locale, '调整后', 'Adjusted'), color: 'var(--brine)', kind: 'line', values: sim.points.map((p) => show(p.simulatedKg)) },
            ]}
            format={(v) => `${v.toFixed(1)} ${u}`}
            axisFormat={(v) => v.toFixed(Number.isInteger(v) ? 0 : 1)}
          />
          {sim.safetyNoteZh && <p className="mt-3 text-sm text-ink-2">{tr(locale, sim.safetyNoteZh, sim.safetyNoteEn ?? '')}</p>}
        </div>
      </div>
      <p className="mt-5 border-t border-line pt-3 text-xs text-ink-3">
        {tr(locale, '按匀速推算，越接近目标实际会越慢，当个参考。', 'Assumes a steady pace. Real progress slows near the goal, so treat this as a guide.')}
      </p>
    </Card>
  );
}
