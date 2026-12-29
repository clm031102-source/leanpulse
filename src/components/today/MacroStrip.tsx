import type { DayData } from '@/lib/useDayData';
import type { WeeklyCaloriePool } from '@/lib/nutrition';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { useLocale } from '@/lib/useLocale';
import { Fold, Num, ProgressBar } from '@/components/ui';

/**
 * The three numbers people steer by, always visible. The full table, the arithmetic behind
 * the target and the week's balance are one tap away for whoever wants them.
 */
export function MacroStrip({ data, pool }: { data: DayData; pool: WeeklyCaloriePool }) {
  const locale = useLocale();
  const { macros, plan, profile } = data;
  const g = tr(locale, '克', 'g');
  const main = [
    { zh: '蛋白质', en: 'Protein', has: macros.protein, goal: plan.proteinG, color: 'bg-protein' },
    { zh: '碳水', en: 'Carbs', has: macros.carbs, goal: plan.carbsG, color: 'bg-carb' },
    { zh: '脂肪', en: 'Fat', has: macros.fat, goal: plan.fatG, color: 'bg-fat' },
  ];
  const rows = [
    { zh: '能量', en: 'Energy', has: macros.calories, goal: plan.targetCalories, unit: tr(locale, '千卡', 'kcal'), dot: null },
    { zh: '蛋白质', en: 'Protein', has: macros.protein, goal: plan.proteinG, unit: g, dot: 'var(--protein)' },
    { zh: '碳水化合物', en: 'Carbohydrate', has: macros.carbs, goal: plan.carbsG, unit: g, dot: 'var(--carb)' },
    { zh: '脂肪', en: 'Fat', has: macros.fat, goal: plan.fatG, unit: g, dot: 'var(--fat)' },
    { zh: '膳食纤维', en: 'Fibre', has: macros.fiber, goal: plan.fiberG, unit: g, dot: 'var(--ink-3)' },
  ];
  const math = [
    { zh: '基础代谢', en: 'Resting burn', v: plan.bmrCalc.bmr },
    {
      zh: plan.tdeeSource === 'adaptive' ? '每天消耗（按你的记录校准过）' : '每天消耗（公式估算）',
      en: plan.tdeeSource === 'adaptive' ? 'Daily burn (calibrated from your log)' : 'Daily burn (formula)',
      v: plan.activeTdee,
    },
    { zh: '计划的差额', en: 'Planned gap', v: plan.dailyDeficitOrSurplus, sign: true },
    ...(plan.cyclingOffset ? [{ zh: '今天的排班', en: "Today's schedule", v: plan.cyclingOffset, sign: true }] : []),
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
    <section aria-label={tr(locale, '今天的营养', "Today's nutrition")}>
      <div className="grid grid-cols-3 gap-4 sm:gap-6">
        {main.map((m) => (
          <div key={m.zh} className="min-w-0">
            <div className="text-xs text-ink-2">{tr(locale, m.zh, m.en)}</div>
            <div className="mt-1 flex items-baseline gap-1 text-ink">
              <Num value={m.has} className="text-[26px] font-bold leading-none" />
              <span className="truncate text-xs text-ink-3">/ {m.goal} {g}</span>
            </div>
            <ProgressBar value={m.has} max={m.goal} colorClass={m.color} heightClass="h-1.5" className="mt-2.5" />
          </div>
        ))}
      </div>

      <Fold
        className="mt-4"
        summaryClassName="text-xs"
        summary={tr(
          locale,
          `成分表，以及 ${plan.targetCalories.toLocaleString()} 千卡是怎么算的`,
          `Full table, and where ${plan.targetCalories.toLocaleString()} kcal comes from`,
        )}
      >
        <div className="mt-3 rounded-[6px] border-[2.5px] border-ink px-4 pb-3 pt-3">
          <h3 className="font-display text-[24px] leading-tight text-ink">{tr(locale, '今日成分表', 'Nutrition facts')}</h3>
          <div className="mt-2 h-[6px] bg-ink" />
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
                  <tr key={r.zh} className={i === 0 ? 'border-b-[3px] border-ink' : 'border-b border-line-2 last:border-0'}>
                    <th scope="row" className={cn('py-2 text-left text-ink', i === 0 ? 'text-base font-bold' : 'font-medium')}>
                      <span className="inline-flex items-center gap-2">
                        {r.dot && <span className="h-3 w-3 rounded-[3px]" style={{ background: r.dot }} />}
                        {tr(locale, r.zh, r.en)}
                      </span>
                    </th>
                    <td className={cn('py-2 text-right text-ink', i === 0 ? 'text-base font-bold' : 'font-semibold')}>
                      {i === 0 ? r.has.toLocaleString() : Math.round(r.has)}
                      <span className="ml-1 text-xs font-normal text-ink-2">{r.unit}</span>
                    </td>
                    <td className="py-2 pl-3 text-right text-ink-2">{r.goal.toLocaleString()}</td>
                    <td className={cn('py-2 text-right font-semibold', pct > 108 && i === 0 ? 'text-brine-t' : 'text-ink')}>{pct}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <dl className="mt-4 text-xs tabular-nums">
          {math.map((m) => (
            <div key={m.zh} className="flex justify-between gap-3 py-0.5 text-ink-2">
              <dt>{tr(locale, m.zh, m.en)}</dt>
              <dd className="font-medium text-ink">
                {m.sign && m.v > 0 ? '+' : ''}
                {m.v.toLocaleString()}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-1.5 text-xs text-ink-3">{plan.bmrCalc.formulaLabel}：{plan.bmrCalc.mathSteps}</p>

        <p className="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-ink-2">
          <strong className="font-semibold text-ink">
            {tr(locale, '这周的余量 ', 'This week ')}
            {pool.bankedKcal > 0 ? '+' : ''}
            {pool.bankedKcal.toLocaleString()} {tr(locale, '千卡', 'kcal')}
          </strong>
          {tr(locale, '。', '. ')}
          {tr(locale, pool.messageZh, pool.messageEn)}
        </p>
      </Fold>
    </section>
  );
}
