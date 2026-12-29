import { useMemo, useState } from 'react';
import { toHhMm } from '@/lib/clock';
import { MEAL_DEFAULT_MINUTES } from '@/lib/dayClock';
import { tr } from '@/lib/i18n';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { kcalForMeal } from '@/lib/nextStep';
import { useDayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useNextSteps } from '@/lib/useNextSteps';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';
import { DayDial, type DialSuggestion } from './DayDial';
import { DayTimeline } from './DayTimeline';
import { FirstLog } from './FirstLog';
import { MacroStrip } from './MacroStrip';
import { NextStep } from './NextStep';
import { Trackers } from './Trackers';
import { WeekStrip } from './WeekStrip';

const LEGEND = [
  { c: 'var(--protein)', zh: '蛋白质', en: 'Protein', shape: 'h-3 w-3 rounded-[3px]' },
  { c: 'var(--carb)', zh: '碳水', en: 'Carbs', shape: 'h-3 w-3 rounded-[3px]' },
  { c: 'var(--fat)', zh: '脂肪', en: 'Fat', shape: 'h-3 w-3 rounded-[3px]' },
  { c: 'var(--water)', zh: '喝水', en: 'Water', shape: 'h-2.5 w-2.5 rounded-full' },
  { c: 'var(--leaf)', zh: '运动', en: 'Exercise', shape: 'h-1.5 w-4 rounded-full' },
];

/**
 * One day. The dial says how the day stands, the sentence beside it says what to do next,
 * and everything recorded sits underneath in the order it happened.
 */
export function TodayView() {
  const locale = useLocale();
  const data = useDayData();
  const next = useNextSteps(data);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [ideasFor, setIdeasFor] = useState<MealType | null>(null);
  const openLog = useHealthStore((s) => s.openLog);
  const setFoodTime = useHealthStore((s) => s.setFoodTime);
  const { dial, plan, macros, isToday, nowMinutes } = data;

  const logged = useMemo(() => new Set(data.foods.map((f) => f.mealType)), [data.foods]);
  const left = plan.targetCalories - macros.calories;

  // The next meal, sketched on the dial where it would fall
  const suggestion = useMemo<DialSuggestion | null>(() => {
    if (!isToday || left < 100) return null;
    const upcoming = (['breakfast', 'lunch', 'dinner'] as const).find(
      (m) => !logged.has(m) && MEAL_DEFAULT_MINUTES[m] > nowMinutes - 60,
    );
    if (!upcoming) return null;
    return { mealType: upcoming, minutes: Math.max(MEAL_DEFAULT_MINUTES[upcoming], nowMinutes), kcal: kcalForMeal(left, upcoming, logged) };
  }, [isToday, left, logged, nowMinutes]);

  const budgetFor = (m: MealType) => (m === 'snack' ? Math.min(Math.max(0, left), 250) : kcalForMeal(Math.max(0, left), m, logged));
  const active = dial.meals.find((m) => m.key === activeKey) ?? null;

  return (
    <div className="space-y-9 lg:space-y-12">
      <FirstLog />
      <WeekStrip today={data.today} />

      <div className="grid gap-x-14 gap-y-7 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-7">
          <div className="mx-auto max-w-[600px]">
            <DayDial
              model={dial}
              nowMinutes={isToday ? nowMinutes : null}
              eatenKcal={macros.calories}
              targetKcal={plan.targetCalories}
              proteinRatio={plan.proteinG > 0 ? macros.protein / plan.proteinG : 0}
              suggestion={suggestion}
              locale={locale}
              activeKey={activeKey}
              onActive={setActiveKey}
              onAddAt={(minutes, mealType) => openLog({ minutes, mealType })}
              onMoveMeal={(meal, minutes) => setFoodTime(meal.items.map((i) => i.id), minutes)}
            />
          </div>
          <div className="mt-1 flex min-h-6 flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-ink-2">
            {active ? (
              <span key={active.key} className="fade-in tabular-nums">
                <strong className="font-semibold text-ink">
                  {toHhMm(active.minutes)} {tr(locale, MEAL_LABEL[active.mealType].zh, MEAL_LABEL[active.mealType].en)}
                </strong>{' '}
                {tr(
                  locale,
                  `${Math.round(active.calories)} 千卡，蛋白质 ${Math.round(active.protein)} 克。${active.estimated ? '时间是估的，拖动可以改' : '拖动可以改时间'}`,
                  `${Math.round(active.calories)} kcal, ${Math.round(active.protein)} g protein. ${active.estimated ? 'Estimated time, drag to fix' : 'Drag to change the time'}`,
                )}
              </span>
            ) : (
              LEGEND.map((k) => (
                <span key={k.zh} className="inline-flex items-center gap-1.5">
                  <span className={k.shape} style={{ background: k.c }} />
                  {tr(locale, k.zh, k.en)}
                </span>
              ))
            )}
          </div>
        </div>

        <div className="space-y-8 lg:col-span-5">
          <NextStep data={data} next={next} ideasFor={ideasFor} setIdeasFor={setIdeasFor} mealBudget={ideasFor ? budgetFor(ideasFor) : 0} />
          <MacroStrip data={data} pool={next.pool} />
        </div>
      </div>

      <div className="grid gap-x-14 gap-y-10 border-t border-line-2 pt-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DayTimeline
            data={data}
            activeKey={activeKey}
            onActive={setActiveKey}
            onIdeas={(m) => {
              setIdeasFor(m);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </div>
        <div className="lg:col-span-5">
          <Trackers data={data} next={next} />
        </div>
      </div>
    </div>
  );
}
