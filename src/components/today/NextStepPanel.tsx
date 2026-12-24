import { useState } from 'react';
import { tr } from '@/lib/i18n';
import { MEAL_LABEL } from '@/lib/mealLabels';
import type { NextStep } from '@/lib/nextStep';
import { estimateExerciseBurn } from '@/lib/nutrition';
import type { DayData } from '@/lib/useDayData';
import type { NextSteps } from '@/lib/useNextSteps';
import { EXERCISE_PRESETS } from '@/data/exercisePresets';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';
import { Button } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { MealIdeas } from './MealIdeas';

export function NextStepPanel({
  data,
  next,
  ideasFor,
  setIdeasFor,
  mealBudget,
}: {
  data: DayData;
  next: NextSteps;
  ideasFor: MealType | null;
  setIdeasFor: (m: MealType | null) => void;
  mealBudget: number;
}) {
  const locale = useLocale();
  const [showMore, setShowMore] = useState(false);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const openQuickLog = useHealthStore((s) => s.openQuickLog);
  const addWater = useHealthStore((s) => s.addWater);
  const addExerciseLog = useHealthStore((s) => s.addExerciseLog);
  const applyCalibration = useHealthStore((s) => s.applyAdaptiveCalibration);
  const holdWeight = useHealthStore((s) => s.holdWeight);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);

  const button = (step: NextStep, main: boolean) => {
    const a = step.action;
    const size = main ? 'md' : 'sm';
    const variant = main ? 'primary' : 'subtle';
    switch (a.type) {
      case 'weigh':
        return <Button size={size} variant={variant} onClick={() => setQuickWeighOpen(true)}>{tr(locale, '记体重', 'Log weight')}</Button>;
      case 'log-meal':
        return <Button size={size} variant={variant} onClick={() => openQuickLog({ mealType: a.mealType })}>{tr(locale, '记一餐', 'Log a meal')}</Button>;
      case 'meal-ideas':
        return (
          <>
            <Button size={size} variant={variant} onClick={() => setIdeasFor(ideasFor === a.mealType ? null : a.mealType)} aria-expanded={ideasFor === a.mealType}>
              {ideasFor === a.mealType ? tr(locale, '收起', 'Hide') : tr(locale, '看看吃什么', 'See what fits')}
            </Button>
            {main && a.missed && (
              <Button variant="subtle" onClick={() => openQuickLog({ mealType: a.missed })}>
                {tr(locale, `补记${MEAL_LABEL[a.missed].zh}`, `Add ${MEAL_LABEL[a.missed].en.toLowerCase()}`)}
              </Button>
            )}
          </>
        );
      case 'water':
        return <Button size={size} variant={variant} onClick={() => addWater(data.date, a.ml)}>{tr(locale, `喝了 ${a.ml} 毫升`, `Drank ${a.ml} ml`)}</Button>;
      case 'calibrate':
        return (
          <Button
            size={size}
            variant={variant}
            onClick={() => {
              const c = next.adaptive.weeklyCheckIn;
              if (c) applyCalibration(c.proposedCalibratedTdee, c.currentCalories, c.proposedCalories);
            }}
          >
            {tr(locale, '改成这个目标', 'Use this target')}
          </Button>
        );
      case 'hold':
        return (
          <>
            <Button size={size} variant={variant} onClick={() => holdWeight(next.adaptive.observedTdee)}>{tr(locale, '改成保持体重', 'Switch to holding')}</Button>
            {main && a.canGoOn && <Button variant="subtle" onClick={() => setActiveTab('plan')}>{tr(locale, '换个目标', 'Pick another goal')}</Button>}
          </>
        );
      case 'walk':
        return (
          <Button
            size={size}
            variant={variant}
            onClick={() => {
              const walk = EXERCISE_PRESETS[0];
              addExerciseLog({
                date: data.date,
                name: walk.name,
                category: walk.category,
                durationMin: 20,
                met: walk.met,
                caloriesBurned: estimateExerciseBurn(walk.met, data.weightKg, 20),
              });
            }}
          >
            {tr(locale, '走了 20 分钟', 'Walked 20 min')}
          </Button>
        );
      default:
        return null;
    }
  };

  if (data.when === 'ahead') {
    const planned = data.macros.calories;
    const left = data.plan.targetCalories - planned;
    const gap = Math.abs(left).toLocaleString();
    return (
      <section>
        <p className="text-balance font-display text-[30px] leading-[1.2] text-ink">
          {data.foods.length === 0
            ? tr(locale, '这天还没到', 'This day is still ahead')
            : tr(locale, `这天先排了 ${planned.toLocaleString()} 千卡`, `${planned.toLocaleString()} kcal planned`)}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">
          {data.foods.length === 0
            ? tr(locale, '想提前排好吃什么，可以先记上，到那天再改。', 'Plan a meal now if you like, and change it on the day.')
            : tr(
                locale,
                `${left >= 0 ? `离目标还有 ${gap}` : `比目标多 ${gap}`} 千卡，到那天随时能改。`,
                `${gap} kcal ${left >= 0 ? 'below' : 'above'} target. You can still change it on the day.`,
              )}
        </p>
        <Button className="mt-4" onClick={() => openQuickLog()}>{tr(locale, '先排一餐', 'Plan a meal')}</Button>
      </section>
    );
  }

  if (!data.isToday) {
    const diff = data.macros.calories - data.plan.targetCalories;
    return (
      <section>
        <p className="text-balance font-display text-[30px] leading-[1.2] text-ink">
          {data.foods.length === 0
            ? tr(locale, '这天没有记录', 'Nothing logged on this day')
            : tr(locale, `这天吃了 ${data.macros.calories.toLocaleString()} 千卡`, `${data.macros.calories.toLocaleString()} kcal eaten`)}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">
          {data.foods.length === 0
            ? tr(locale, '想起来吃了什么，可以现在补上，不记也不影响周预算。', 'Add it now if you remember. An empty day does not count against your week.')
            : diff > 0
              ? tr(locale, `比目标多 ${diff} 千卡。`, `${diff} kcal above target.`)
              : tr(locale, `比目标少 ${-diff} 千卡。`, `${-diff} kcal below target.`)}
        </p>
        <Button className="mt-4" onClick={() => openQuickLog()}>
          {tr(locale, '补记这一天', 'Add to this day')}
        </Button>
      </section>
    );
  }

  const [first, ...rest] = next.list;
  return (
    <section aria-label={tr(locale, '现在做什么', 'What to do now')}>
      <p className="text-balance font-display text-[30px] leading-[1.2] text-ink sm:text-[34px]">{tr(locale, first.titleZh, first.titleEn)}</p>
      <p className="mt-2 max-w-[46ch] text-sm leading-relaxed text-ink-2">{tr(locale, first.whyZh, first.whyEn)}</p>
      {(first.action.type !== 'none' || rest.length > 0) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {button(first, true)}
          {rest.length > 0 && (
            <Button variant="ghost" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore}>
              {showMore
                ? tr(locale, '收起', 'Hide')
                : tr(locale, `还有 ${rest.length} 件小事`, `${rest.length} more`)}
            </Button>
          )}
        </div>
      )}
      {ideasFor && (
        <div className="fade-in mt-4 border-t border-line-2">
          <MealIdeas data={data} mealType={ideasFor} budgetKcal={mealBudget} onDone={() => setIdeasFor(null)} />
        </div>
      )}
      {showMore && (
        <ul className="fade-in mt-4 divide-y divide-line border-t border-line-2">
          {rest.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-3">
              <div>
                <div className="text-sm font-medium text-ink">{tr(locale, s.titleZh, s.titleEn)}</div>
                <div className="mt-0.5 text-xs text-ink-2">{tr(locale, s.whyZh, s.whyEn)}</div>
              </div>
              {button(s, false)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
