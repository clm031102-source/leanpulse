import { useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { toHhMm } from '@/lib/clock';
import { addDaysIso } from '@/lib/date';
import { MEAL_DEFAULT_MINUTES } from '@/lib/dayClock';
import { shortFoodName, foodLabel } from '@/lib/foodNames';
import { tr } from '@/lib/i18n';
import { exerciseLabel } from '@/lib/labels';
import { liftLabel } from '@/lib/lifts';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { getFastingStage, getProtocolHours } from '@/lib/nutrition';
import { formatWeight } from '@/lib/units';
import type { DayData } from '@/lib/useDayData';
import { useFlip } from '@/lib/useFlip';
import { useLocale } from '@/lib/useLocale';
import type { NextSteps } from '@/lib/useNextSteps';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';
import { FoodRow } from '@/components/today/DayTimeline';
import { HabitChecks } from '@/components/habits/HabitChecks';
import { Button, PanelTitle } from '@/components/ui/Primitives';
import { TimeField } from '@/components/ui/TimeField';
import { MiniStack } from './bits';

type Row =
  | { kind: 'meal'; at: number; key: string }
  | { kind: 'open'; at: number; key: string; mealType: MealType }
  | { kind: 'weigh'; at: number; key: string }
  | { kind: 'exercise'; at: number; key: string };

/** How long since the last bite, read from the log. A timer can be started by hand, few people need to */
function FastRow({ data, next }: { data: DayData; next: NextSteps }) {
  const locale = useLocale();
  const startFasting = useHealthStore((s) => s.startFasting);
  const stopFasting = useHealthStore((s) => s.stopFasting);
  const adjust = useHealthStore((s) => s.adjustFastingStart);
  const [open, setOpen] = useState(false);
  const { activeFast, gap } = next;
  const goal = activeFast?.targetHours ?? getProtocolHours(data.profile.fastingProtocol, data.profile.customFastingHours);
  const hours = activeFast ? (data.now.getTime() - activeFast.startAt) / 3_600_000 : (gap?.hours ?? null);
  if (hours === null) return null;
  const hh = Math.floor(hours);
  const mm = String(Math.floor((hours - hh) * 60)).padStart(2, '0');
  const stage = getFastingStage(hours);
  return (
    <li className="day-row">
      <span className="day-time">{tr(locale, '现在', 'Now')}</span>
      <div className="min-w-0 flex-1">
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="day-main press">
          <span className="day-fast" style={{ '--p': Math.min(1, hours / goal) } as React.CSSProperties} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">
            <span className="font-semibold text-ink">{activeFast ? tr(locale, '断食计时中', 'Fasting') : tr(locale, '距离上一口', 'Since last bite')}</span>
          </span>
          <span className="shrink-0 tabular-nums text-ink"><strong className="font-semibold">{hh}:{mm}</strong><span className="ml-1 text-xs text-ink-3">{tr(locale, `/ ${goal} 小时`, `/ ${goal} h`)}</span></span>
        </button>
        {open && (
          <div className="row-in flex items-center justify-between gap-3 px-2 pb-1">
            <p className="text-xs leading-relaxed text-ink-3">
              {activeFast || hours >= 4 ? tr(locale, stage?.descZh ?? '', `Hour ${hh} without food`) : tr(locale, '按饮食记录自动算，不用专门计时。', 'Read from your food log. No timer needed.')}
            </p>
            <span className="flex shrink-0">
              {activeFast && <Button size="sm" variant="ghost" onClick={() => adjust(hours + 1)}>{tr(locale, '早 1 小时', '1 h earlier')}</Button>}
              <Button size="sm" variant="subtle" onClick={() => (activeFast ? stopFasting() : startFasting())}>{activeFast ? tr(locale, '结束', 'End') : tr(locale, '手动计时', 'Start timer')}</Button>
            </span>
          </div>
        )}
      </div>
    </li>
  );
}

/** The day as a short list: one line for each thing, more on request */
export function DayList({ data, next, activeKey, onActive }: {
  data: DayData;
  next: NextSteps;
  activeKey: string | null;
  onActive: (key: string | null) => void;
}) {
  const locale = useLocale();
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const openQuickLog = useHealthStore((s) => s.openQuickLog);
  const copyMeal = useHealthStore((s) => s.copyMealFromYesterday);
  const setFoodTime = useHealthStore((s) => s.setFoodTime);
  const setEditing = useHealthStore((s) => s.setEditing);
  const weightUnit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const [open, setOpen] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const { dial } = data;

  const rows = useMemo(() => {
    const out: Row[] = dial.meals.map((m) => ({ kind: 'meal', at: m.minutes, key: m.key }));
    for (const m of ['breakfast', 'lunch', 'dinner'] as const) {
      if (!dial.meals.some((x) => x.mealType === m)) out.push({ kind: 'open', at: MEAL_DEFAULT_MINUTES[m], key: `open-${m}`, mealType: m });
    }
    if (dial.weighInMinutes !== null) out.push({ kind: 'weigh', at: dial.weighInMinutes, key: 'weigh' });
    for (const e of dial.exercise) out.push({ kind: 'exercise', at: e.startMinutes, key: e.id });
    return out.sort((a, b) => a.at - b.at);
  }, [dial]);
  useFlip(list, rows.map((r) => r.key).join());

  const yesterday = useMemo(() => {
    const iso = addDaysIso(data.date, -1);
    return new Set(foodLogs.filter((f) => f.date === iso).map((f) => f.mealType));
  }, [data.date, foodLogs]);
  const point = data.series.find((p) => p.date === data.date);

  return (
    <section className="scene home-day">
      <div className="min-w-0">
        <PanelTitle zh="这一天" en="The day" />
        <ol ref={list} className="mt-3">
          {rows.map((row) => {
            if (row.kind === 'meal') {
              const meal = dial.meals.find((m) => m.key === row.key)!;
              const shown = open === row.key;
              const name = tr(locale, MEAL_LABEL[meal.mealType].zh, MEAL_LABEL[meal.mealType].en);
              return (
                <li key={row.key} data-flip={row.key} className={cn('day-row', activeKey === row.key && 'is-active')} onMouseEnter={() => onActive(row.key)} onMouseLeave={() => onActive(null)}>
                  <TimeField
                    minutes={meal.minutes}
                    onCommit={(m) => setFoodTime(meal.items.map((x) => x.id), m)}
                    label={tr(locale, `${MEAL_LABEL[meal.mealType].zh}的时间`, `Time of ${MEAL_LABEL[meal.mealType].en}`)}
                    title={meal.estimated ? tr(locale, '时间是估的，点这里改', 'Estimated time. Click to change') : tr(locale, '点一下改时间', 'Click to change')}
                    className={cn('day-time cursor-pointer rounded hover:bg-ink/8 hover:text-ink focus:bg-ink/8', meal.estimated && 'opacity-70')}
                  />
                  <div className="min-w-0 flex-1">
                    <button type="button" aria-expanded={shown} onClick={() => setOpen(shown ? null : row.key)} className="day-main press">
                      <MiniStack food={meal} className="h-6 w-2.5" />
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-semibold text-ink">{name}</span>
                        {!shown && <span className="ml-2.5 text-ink-2">{meal.items.map((i) => (locale === 'en' ? foodLabel(i, locale, true) : shortFoodName(i.name))).join(tr(locale, '、', ', '))}</span>}
                      </span>
                      <strong className="shrink-0 font-semibold tabular-nums text-ink">{Math.round(meal.calories)}</strong>
                      <ChevronDown className={cn('h-4 w-4 shrink-0 text-ink-3 transition-transform', shown && 'rotate-180')} />
                    </button>
                    {shown && <ul className="row-in pb-1">{meal.items.map((i) => <FoodRow key={i.id} item={i} />)}</ul>}
                  </div>
                </li>
              );
            }
            if (row.kind === 'open') {
              const later = data.when === 'ahead' || (data.isToday && row.at > data.nowMinutes);
              return (
                <li key={row.key} data-flip={row.key} className="day-row">
                  <span className="day-time" />
                  <div className="day-main">
                    <span className="mini-stack is-empty h-6 w-2.5" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-ink-3">
                      {locale === 'en'
                        ? <>{MEAL_LABEL[row.mealType].en}<span className="max-sm:sr-only"> {later ? 'to come' : 'not logged'}</span></>
                        : `${MEAL_LABEL[row.mealType].zh}${later ? '还没到' : '没记'}`}
                    </span>
                    <span className="-my-1 flex shrink-0">
                      {yesterday.has(row.mealType) && (
                        <Button size="sm" variant="ghost" onClick={() => copyMeal(data.date, row.mealType)}>
                          {data.isToday ? tr(locale, '和昨天一样', 'Same as yesterday') : tr(locale, '和前一天一样', 'Same as the day before')}
                        </Button>
                      )}
                      <Button size="sm" variant="subtle" onClick={() => openQuickLog({ mealType: row.mealType })}>
                        {data.when === 'ahead' ? tr(locale, '先排上', 'Plan it') : tr(locale, '记上', 'Log it')}
                      </Button>
                    </span>
                  </div>
                </li>
              );
            }
            if (row.kind === 'weigh') {
              return point ? (
                <li key={row.key} data-flip={row.key} className="day-row">
                  <span className="day-time">{toHhMm(row.at)}</span>
                  <div className="day-main">
                    <span className="day-diamond" aria-hidden="true" />
                    <span className="flex-1 font-semibold text-ink">{tr(locale, '称重', 'Weighed')}</span>
                    <strong className="font-semibold tabular-nums text-ink">{formatWeight(point.scaleKg, weightUnit, 1)}</strong>
                    <span className="w-4" />
                  </div>
                </li>
              ) : null;
            }
            const e = data.exercises.find((x) => x.id === row.key)!;
            return (
              <li key={row.key} data-flip={row.key} className="day-row">
                <span className="day-time">{toHhMm(row.at)}</span>
                <button type="button" onClick={() => setEditing({ kind: 'exercise', id: e.id })} className="day-main press">
                  <span className="day-bar" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-semibold text-ink">{exerciseLabel(e.name, locale)}</span>
                    <span className="ml-2.5 text-ink-2">{e.lifts?.length ? e.lifts.map((l) => liftLabel(l, locale)).join(tr(locale, '、', ', ')) : tr(locale, `${e.durationMin} 分钟`, `${e.durationMin} min`)}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-ink-2">{tr(locale, `约 ${e.caloriesBurned}`, `about ${e.caloriesBurned}`)}</span>
                  <span className="w-4" />
                </button>
              </li>
            );
          })}
          {data.isToday && <FastRow data={data} next={next} />}
        </ol>
      </div>
      {data.when !== 'ahead' && <HabitChecks date={data.date} brief />}
    </section>
  );
}
