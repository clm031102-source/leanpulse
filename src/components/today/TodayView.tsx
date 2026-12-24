import { useMemo, useState } from 'react';
import { toHhMm } from '@/lib/clock';
import { MEAL_DEFAULT_MINUTES } from '@/lib/dayClock';
import { tr } from '@/lib/i18n';
import { kcalForMeal, missedMeals } from '@/lib/nextStep';
import { computeDailyVitalityScore } from '@/lib/nutrition';
import { useDayData, type DayData } from '@/lib/useDayData';
import type { MealType } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { useLocale } from '@/lib/useLocale';
import { FirstLog } from './FirstLog';
import { DayDial, type DialSuggestion } from './DayDial';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { DayTimeline } from './DayTimeline';
import { NextStepPanel } from './NextStepPanel';
import { useNextSteps } from '@/lib/useNextSteps';
import { useCheckIns } from '@/lib/useCheckIns';
import { NutritionLabel } from './NutritionLabel';
import { HabitChecks, SideNotes } from './SideNotes';
import { WeekStrip } from './WeekStrip';
import { WeightJourney } from './WeightJourney';

export function TodayView() {
  const locale = useLocale();
  const data = useDayData();
  const next = useNextSteps(data);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [ideasFor, setIdeasFor] = useState<MealType | null>(null);
  const openQuickLog = useHealthStore((s) => s.openQuickLog);
  const setFoodTime = useHealthStore((s) => s.setFoodTime);
  const { dial, plan, macros, isToday, nowMinutes } = data;

  const logged = useMemo(() => new Set(data.foods.map((f) => f.mealType)), [data.foods]);
  const left = plan.targetCalories - macros.calories;

  const suggestion = useMemo<DialSuggestion | null>(() => {
    if (!isToday || left < 100) return null;
    const upcoming = (['breakfast', 'lunch', 'dinner'] as const).find(
      (m) => !logged.has(m) && MEAL_DEFAULT_MINUTES[m] > nowMinutes - 60,
    );
    if (!upcoming) return null;
    return {
      mealType: upcoming,
      minutes: Math.max(MEAL_DEFAULT_MINUTES[upcoming], nowMinutes),
      kcal: kcalForMeal(left, upcoming, logged, missedMeals(upcoming, logged, next.usual)),
    };
  }, [isToday, left, logged, nowMinutes, next.usual]);

  const budgetFor = (m: MealType) =>
    m === 'snack' ? Math.min(Math.max(0, left), 250) : kcalForMeal(Math.max(0, left), m, logged, missedMeals(m, logged, next.usual));

  const active = dial.meals.find((m) => m.key === activeKey) ?? null;

  return (
    <div className="space-y-10 lg:space-y-14">
      <FirstLog />
      <WeekStrip today={data.today} />

      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-7">
          <div className="mx-auto max-w-[620px]">
            <DayDial
              model={dial}
              when={data.when}
              nowMinutes={isToday ? nowMinutes : null}
              eatenKcal={macros.calories}
              targetKcal={plan.targetCalories}
              proteinRatio={plan.proteinG > 0 ? macros.protein / plan.proteinG : 0}
              suggestion={suggestion}
              locale={locale}
              activeKey={activeKey}
              onActive={setActiveKey}
              onAddAt={(minutes, mealType) => openQuickLog({ minutes, mealType })}
              onMoveMeal={(meal, minutes) => setFoodTime(meal.items.map((i) => i.id), minutes)}
            />
          </div>
          <div className="mt-1 flex min-h-6 flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-ink-2">
            {active ? (
              <span className="tabular-nums">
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
              [
                { c: 'var(--protein)', zh: '蛋白质', en: 'Protein' },
                { c: 'var(--carb)', zh: '碳水', en: 'Carbs' },
                { c: 'var(--fat)', zh: '脂肪', en: 'Fat' },
                { c: 'var(--water)', zh: '喝水', en: 'Water', round: true },
                { c: 'var(--leaf)', zh: '运动', en: 'Exercise', bar: true },
              ].map((k) => (
                <span key={k.zh} className="inline-flex items-center gap-1.5">
                  <span
                    className={k.bar ? 'h-1.5 w-4 rounded-full' : k.round ? 'h-2.5 w-2.5 rounded-full' : 'h-3 w-3 rounded-[3px]'}
                    style={{ background: k.c }}
                  />
                  {tr(locale, k.zh, k.en)}
                </span>
              ))
            )}
          </div>
        </div>

        <div className="space-y-8 lg:col-span-5">
          <NextStepPanel
            data={data}
            next={next}
            ideasFor={ideasFor}
            setIdeasFor={setIdeasFor}
            mealBudget={ideasFor ? budgetFor(ideasFor) : 0}
          />
          <NutritionLabel data={data} />
        </div>
      </div>

      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-7">
          <DayTimeline
            data={data}
            activeKey={activeKey}
            onActive={setActiveKey}
            onIdeas={(m) => {
              setIdeasFor(m);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
          {data.when !== 'ahead' && <HabitChecks date={data.date} />}
        </div>
        {data.when !== 'ahead' && (
          <div className="lg:col-span-5">
            <SideNotes data={data} next={next} />
            <WeekNote data={data} pool={next.pool} />
            <RhythmScore data={data} />
          </div>
        )}
      </div>

      {data.when !== 'ahead' && (
        <div className="border-t border-line-2 pt-8">
          <WeightJourney data={data} adaptive={next.adaptive} />
        </div>
      )}
    </div>
  );
}

function WeekNote({ data, pool }: { data: DayData; pool: ReturnType<typeof useNextSteps>['pool'] }) {
  const locale = useLocale();
  const thisWeek = pool.weekDates.includes(data.today);
  return (
    <div className="border-t border-line-2 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-ink-2">{data.isToday
            ? tr(locale, '这周到现在', 'This week so far')
            : tr(locale, `${thisWeek ? '这' : '那'}周到这天`, `${thisWeek ? 'This' : 'That'} week up to this day`)}</span>
        <span className="tabular-nums text-ink">
          <strong className="text-[22px] font-bold leading-none">
            {pool.loggedDays === 0 ? '–' : pool.bankedKcal === 0 ? tr(locale, '正好', 'even') : (
              <>
                <span className="mr-1.5 text-sm font-medium text-ink-2">
                  {pool.bankedKcal > 0 ? tr(locale, '省下', 'saved') : tr(locale, '多吃', 'over by')}
                </span>
                {Math.abs(pool.bankedKcal).toLocaleString()}
              </>
            )}
          </strong>
          {pool.loggedDays > 0 && pool.bankedKcal !== 0 && <span className="ml-1.5 text-xs text-ink-3">{tr(locale, '千卡', 'kcal')}</span>}
        </span>
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-ink-2">{/* What to eat for the rest of a week is news for today only */}
        {data.isToday
          ? tr(locale, pool.messageZh, pool.messageEn)
          : tr(locale, `到这天记了 ${pool.loggedDays} 天。`, `${pool.loggedDays} ${pool.loggedDays === 1 ? 'day' : 'days'} logged up to this day.`)}</p>
    </div>
  );
}

function RhythmScore({ data }: { data: DayData }) {
  const locale = useLocale();
  const steps = useHealthStore((s) => s.dailySteps[data.date] ?? 0);
  const habits = useHealthStore((s) => s.habits);
  const done = useCheckIns().all[data.date];
  const activeHabits = habits.filter((h) => !h.archived);
  const v = computeDailyVitalityScore({
    consumedCalories: data.macros.calories,
    targetCalories: data.plan.targetCalories,
    consumedProtein: data.macros.protein,
    targetProtein: data.plan.proteinG,
    waterMl: data.waterMl,
    waterTargetMl: data.profile.waterTargetMl,
    steps,
    stepTarget: data.profile.stepTarget,
    exerciseMinutes: data.exercises.reduce((s, e) => s + e.durationMin, 0),
    completedHabits: activeHabits.filter((h) => done?.includes(h.id)).length,
    totalActiveHabits: activeHabits.length,
  });
  const parts = [
    { zh: '热量', en: 'Energy', v: v.calorieScore, max: 30 },
    { zh: '蛋白质', en: 'Protein', v: v.proteinScore, max: 25 },
    { zh: '喝水', en: 'Water', v: v.hydrationScore, max: 15 },
    { zh: '活动', en: 'Move', v: v.movementScore, max: 15 },
    { zh: '习惯', en: 'Habits', v: v.habitScore, max: 15 },
  ];
  return (
    <div className="border-t border-line-2 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-ink-2">{tr(locale, data.isToday ? '到现在的节律分' : '节律分', data.isToday ? 'Score so far' : 'Score')}</span>
        <span className="text-ink">
          <strong className="text-[22px] font-bold leading-none">{v.total}</strong>
          <span className="ml-1.5 text-xs text-ink-3">/ 100</span>
        </span>
      </div>
      <div className="mt-3 flex gap-1.5">
        {parts.map((p) => (
          <div key={p.zh} style={{ flex: p.max }} title={`${p.v} / ${p.max}`}>
            <div className="h-2 overflow-hidden rounded-full bg-ink/10">
              <div className="h-full rounded-full bg-ink-2" style={{ width: `${(p.v / p.max) * 100}%` }} />
            </div>
            <div className="mt-1.5 truncate text-xs text-ink-3">{tr(locale, p.zh, p.en)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
