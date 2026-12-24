import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { DayData } from '@/lib/useDayData';
import { tr } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { PanelTitle } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';

/** Today's intake, laid out like the nutrition table on the back of a food packet */
export function NutritionLabel({ data }: { data: DayData }) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const { macros, plan, profile } = data;

  const rows = [
    { zh: '能量', en: 'Energy', has: macros.calories, goal: plan.targetCalories, unit: tr(locale, '千卡', 'kcal'), bar: null },
    { zh: '蛋白质', en: 'Protein', has: macros.protein, goal: plan.proteinG, unit: tr(locale, '克', 'g'), bar: 'var(--protein)' },
    { zh: '碳水化合物', en: 'Carbohydrate', has: macros.carbs, goal: plan.carbsG, unit: tr(locale, '克', 'g'), bar: 'var(--carb)' },
    { zh: '脂肪', en: 'Fat', has: macros.fat, goal: plan.fatG, unit: tr(locale, '克', 'g'), bar: 'var(--fat)' },
    { zh: '膳食纤维', en: 'Fibre', has: macros.fiber, goal: plan.fiberG, unit: tr(locale, '克', 'g'), bar: 'var(--ink-3)' },
  ];

  const math = [
    { zh: '基础代谢', en: 'Resting burn', v: plan.bmrCalc.bmr },
    {
      zh: plan.tdeeSource === 'adaptive' ? '每天消耗（按你的记录校准过）' : '每天消耗（公式估算）',
      en: plan.tdeeSource === 'adaptive' ? 'Daily burn (calibrated from your log)' : 'Daily burn (formula)',
      v: plan.activeTdee,
    },
    { zh: '计划的差额', en: 'Planned gap', v: plan.dailyDeficitOrSurplus, sign: true },
    ...(plan.cyclingOffset ? [{ zh: '这天的排班', en: 'Schedule for the day', v: plan.cyclingOffset, sign: true }] : []),
    ...(plan.exerciseBonus
      ? [{
          zh: `运动加回 ${Math.round(profile.exerciseEatBackRatio * 100)}%`,
          en: `Exercise added back (${Math.round(profile.exerciseEatBackRatio * 100)}%)`,
          v: plan.exerciseBonus,
          sign: true,
        }]
      : []),
  ];

  return (
    <section className="rounded-[6px] border-[2.5px] border-ink px-4 pb-3 pt-3.5 sm:px-5">
      <PanelTitle zh={data.isToday ? '今日成分表' : '当天成分表'} en="Nutrition facts" className="text-[28px]" />
      <div className="mt-2 h-[7px] bg-ink" />
      <table className="w-full border-collapse text-sm tabular-nums">
        <thead>
          <tr className="border-b border-ink text-left text-xs text-ink-2">
            <th className="py-1.5 font-medium">{tr(locale, '项目', 'Item')}</th>
            <th className="py-1.5 text-right font-medium">{tr(locale, '已吃', 'Eaten')}</th>
            <th className="py-1.5 pl-3 text-right font-medium">{tr(locale, '目标', 'Target')}</th>
            <th className="w-14 py-1.5 text-right font-medium">%</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const pct = r.goal > 0 ? Math.round((r.has / r.goal) * 100) : 0;
            return (
              <tr key={r.zh} className={cn('relative', i === 0 ? 'border-b-[3px] border-ink' : 'border-b border-line-2')}>
                <th
                  scope="row"
                  className={cn('py-2 text-left', i === 0 ? 'text-base font-bold text-ink' : 'font-medium text-ink')}
                >
                  <span className="inline-flex items-center gap-2">
                    {r.bar && <span className="h-3 w-3 rounded-[3px]" style={{ background: r.bar }} />}
                    {tr(locale, r.zh, r.en)}
                  </span>
                </th>
                <td className={cn('py-2 text-right text-ink', i === 0 ? 'text-base font-bold' : 'font-semibold')}>
                  {i === 0 ? r.has.toLocaleString() : Math.round(r.has)}
                  <span className="ml-1 text-xs font-normal text-ink-2">{r.unit}</span>
                </td>
                <td className="py-2 pl-3 text-right text-ink-2">{r.goal.toLocaleString()}</td>
                <td className={cn('py-2 text-right font-semibold', pct > 108 && i === 0 ? 'text-brine-t' : 'text-ink')}>
                  {pct}%
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="mt-2.5 flex w-full cursor-pointer items-center justify-between text-left text-xs text-ink-2 hover:text-ink"
      >
        {tr(locale, `${plan.targetCalories.toLocaleString()} 千卡是怎么算出来的`, `Where ${plan.targetCalories.toLocaleString()} kcal comes from`)}
        <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="fade-in mt-2 border-t border-line-2 pt-2 text-xs tabular-nums">
          {math.map((m) => (
            <div key={m.zh} className="flex justify-between gap-3 py-0.5 text-ink-2">
              <span>{tr(locale, m.zh, m.en)}</span>
              <span className="font-medium text-ink">
                {m.sign && m.v > 0 ? '+' : ''}
                {m.v.toLocaleString()}
              </span>
            </div>
          ))}
          <p className="mt-1.5 text-ink-3">{tr(locale, `${plan.bmrCalc.formulaLabel}：`, `${plan.bmrCalc.formulaLabelEn}: `)}{plan.bmrCalc.mathSteps}</p>
        </div>
      )}
    </section>
  );
}
