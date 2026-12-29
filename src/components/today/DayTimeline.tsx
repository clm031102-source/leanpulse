import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Trash2 } from 'lucide-react';
import { toHhMm } from '@/lib/clock';
import { cn } from '@/lib/cn';
import { addDaysIso } from '@/lib/date';
import { MEAL_DEFAULT_MINUTES, type DialMeal } from '@/lib/dayClock';
import { foodLabel, servingText, shortFoodName } from '@/lib/foodNames';
import { tr } from '@/lib/i18n';
import { exerciseLabel } from '@/lib/labels';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { formatWeight } from '@/lib/units';
import type { DayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import type { FoodLogEntry, MealType } from '@/types/health';
import { Button, Collapse, IconButton, PanelTitle, TimeField } from '@/components/ui';

function FoodRow({ item }: { item: FoodLogEntry }) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [grams, setGrams] = useState(String(item.grams));
  const setFoodGrams = useHealthStore((s) => s.setFoodGrams);
  const deleteFoodLog = useHealthStore((s) => s.deleteFoodLog);

  const save = (g: number) => {
    if (!Number.isFinite(g) || g <= 0) return;
    setGrams(String(Math.round(g)));
    setFoodGrams(item.id, g);
  };

  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setGrams(String(item.grams));
          setOpen((v) => !v);
        }}
        className="flex w-full cursor-pointer items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-ink/6"
      >
        <span className="min-w-0 truncate text-ink">
          {foodLabel(item, locale)}
          <span className="ml-2 text-xs text-ink-3">{servingText(item, locale)}</span>
        </span>
        <span className="shrink-0 tabular-nums text-ink-2">{item.calories}</span>
      </button>
      <Collapse open={open}>
        <div className="flex flex-wrap items-center gap-2 px-2 pb-2.5 pt-1">
          <Button size="sm" variant="subtle" onClick={() => save(item.grams * 0.5)}>{tr(locale, '只吃一半', 'Half')}</Button>
          <label className="flex items-center gap-1 rounded-full bg-ink/8 px-3 text-xs text-ink-2">
            <input
              type="number"
              inputMode="numeric"
              value={grams}
              onChange={(e) => setGrams(e.target.value)}
              onBlur={() => Number(grams) !== item.grams && save(Number(grams))}
              onKeyDown={(e) => e.key === 'Enter' && save(Number(grams))}
              aria-label={tr(locale, `${item.name} 的克数`, `Grams of ${item.name}`)}
              className="no-spinner h-8 w-14 bg-transparent text-right text-sm font-semibold tabular-nums text-ink outline-none"
            />
            {tr(locale, '克', 'g')}
          </label>
          <Button size="sm" variant="subtle" onClick={() => save(item.grams * 2)}>{tr(locale, '双份', 'Double')}</Button>
          <span className="text-xs tabular-nums text-ink-3">
            {tr(locale, `蛋白质 ${item.protein}，碳水 ${item.carbs}，脂肪 ${item.fat}`, `P ${item.protein}, C ${item.carbs}, F ${item.fat}`)}
          </span>
          <IconButton
            label={tr(locale, `删除 ${item.name}`, `Delete ${item.name}`)}
            onClick={() => deleteFoodLog(item.id)}
            className="ml-auto text-ink-3 hover:bg-chili/14 hover:text-chili-t"
          >
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </div>
      </Collapse>
    </li>
  );
}

function MealBlock({ meal, active }: { meal: DialMeal; active: boolean }) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const openLog = useHealthStore((s) => s.openLog);
  const addMealTemplate = useHealthStore((s) => s.addMealTemplate);
  const name = MEAL_LABEL[meal.mealType];
  const sep = tr(locale, '、', ', ');

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn('-my-1 flex w-full cursor-pointer items-start gap-3 rounded-xl px-2 py-1 text-left transition-colors hover:bg-ink/6', active && 'bg-ink/6')}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-[15px] font-semibold text-ink">{tr(locale, name.zh, name.en)}</span>
            <span className="shrink-0 text-sm tabular-nums text-ink">
              <strong className="font-semibold">{Math.round(meal.calories)}</strong>{' '}
              <span className="text-xs text-ink-3">
                {tr(locale, `千卡，蛋白质 ${Math.round(meal.protein)} 克`, `kcal, ${Math.round(meal.protein)} g protein`)}
              </span>
            </span>
          </span>
          {!open && (
            <span className="mt-0.5 block truncate text-xs text-ink-3">
              {meal.items.map((i) => foodLabel(i, locale, true)).join(sep)}
            </span>
          )}
        </span>
        <ChevronDown className="lp-chevron mt-1 h-4 w-4 shrink-0 text-ink-3" data-open={open} />
      </button>
      <Collapse open={open}>
        <ul className="mt-2">
          {meal.items.map((item) => <FoodRow key={item.id} item={item} />)}
        </ul>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-ink-3">
          <span>{tr(locale, `碳水 ${Math.round(meal.carbs)} 克，脂肪 ${Math.round(meal.fat)} 克`, `${Math.round(meal.carbs)} g carbs, ${Math.round(meal.fat)} g fat`)}</span>
          <span className="flex max-sm:-ml-3.5 sm:-mr-3.5">
            <Button size="sm" variant="ghost" onClick={() => openLog({ mealType: meal.mealType, minutes: meal.minutes })}>
              {tr(locale, '再加一样', 'Add to it')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                addMealTemplate({
                  name: meal.items.map((i) => shortFoodName(i.name)).slice(0, 3).join(sep),
                  description: meal.items.map((i) => i.name).join(' + '),
                  mealType: meal.mealType,
                  items: meal.items.map((i) => ({
                    foodId: i.foodId, name: i.name, grams: i.grams, servingLabel: i.servingLabel,
                    calories: i.calories, protein: i.protein, carbs: i.carbs, fat: i.fat, fiber: i.fiber,
                  })),
                })
              }
            >
              {tr(locale, '存成套餐', 'Save as a set')}
            </Button>
          </span>
        </div>
      </Collapse>
    </>
  );
}

/** Sorts after every real minute of the day */
const UNTIMED = 1441;

type Row =
  | { kind: 'meal'; at: number; key: string }
  | { kind: 'open'; at: number; key: string; mealType: MealType }
  | { kind: 'weigh'; at: number; key: string }
  | { kind: 'exercise'; at: number; key: string };

/** Everything recorded on the day, in the order it happened. Meals open to show what was in them. */
export function DayTimeline({
  data,
  activeKey,
  onActive,
  onIdeas,
}: {
  data: DayData;
  activeKey: string | null;
  onActive: (key: string | null) => void;
  onIdeas?: (m: MealType) => void;
}) {
  const locale = useLocale();
  const openLog = useHealthStore((s) => s.openLog);
  const copyMeal = useHealthStore((s) => s.copyMealFromYesterday);
  const setFoodTime = useHealthStore((s) => s.setFoodTime);
  const deleteExerciseLog = useHealthStore((s) => s.deleteExerciseLog);
  const weightUnit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const { dial } = data;

  const rows = useMemo(() => {
    const out: Row[] = dial.meals.map((m) => ({ kind: 'meal', at: m.minutes, key: m.key }));
    for (const m of ['breakfast', 'lunch', 'dinner'] as const) {
      if (!dial.meals.some((x) => x.mealType === m)) out.push({ kind: 'open', at: MEAL_DEFAULT_MINUTES[m], key: `open-${m}`, mealType: m });
    }
    if (dial.weighInMinutes !== null) out.push({ kind: 'weigh', at: dial.weighInMinutes, key: 'weigh' });
    // Exercise added to a past day has no clock time, but it still belongs in the list
    for (const e of data.exercises) {
      out.push({ kind: 'exercise', at: dial.exercise.find((x) => x.id === e.id)?.startMinutes ?? UNTIMED, key: e.id });
    }
    return out.sort((a, b) => a.at - b.at);
  }, [dial, data.exercises]);

  // Only rows that arrive after the page is up announce themselves
  const known = useRef<Set<string> | null>(null);
  const fresh = known.current ? rows.filter((r) => !known.current!.has(r.key)).map((r) => r.key) : [];
  useEffect(() => {
    known.current = new Set(rows.map((r) => r.key));
  }, [rows]);

  const yesterday = useMemo(() => {
    const iso = addDaysIso(data.date, -1);
    return new Set(foodLogs.filter((f) => f.date === iso).map((f) => f.mealType));
  }, [data.date, foodLogs]);

  const point = data.series.find((p) => p.date === data.date);

  return (
    <section>
      <div className="flex items-baseline justify-between">
        <PanelTitle zh="这一天" en="The day" />
        <Button size="sm" variant="ghost" className="-mr-3.5" onClick={() => openLog()}>
          {tr(locale, '记一笔', 'Log')}
        </Button>
      </div>
      <ol className="mt-3">
        {rows.map((row, i) => {
          const later = data.isToday && row.at > data.nowMinutes;
          const last = i === rows.length - 1;
          const meal = row.kind === 'meal' ? dial.meals.find((m) => m.key === row.key)! : null;
          const exercise = row.kind === 'exercise' ? data.exercises.find((x) => x.id === row.key)! : null;
          return (
            <li
              key={row.key}
              className={cn('grid grid-cols-[52px_20px_1fr]', fresh.includes(row.key) && 'row-in')}
              onMouseEnter={() => meal && onActive(meal.key)}
              onMouseLeave={() => meal && onActive(null)}
            >
              <div className="pt-0.5 text-right text-sm tabular-nums text-ink-3">
                {meal ? (
                  <TimeField
                    minutes={meal.minutes}
                    onCommit={(m) => setFoodTime(meal.items.map((x) => x.id), m)}
                    label={tr(locale, `${MEAL_LABEL[meal.mealType].zh}的时间`, `Time of ${MEAL_LABEL[meal.mealType].en}`)}
                    title={meal.estimated ? tr(locale, '时间是估的，点这里改', 'Estimated time. Click to change') : tr(locale, '点一下改时间', 'Click to change')}
                    className={cn('-mr-1 w-12 cursor-pointer rounded px-1 text-right text-sm transition-colors hover:bg-ink/8 hover:text-ink focus:bg-ink/8', meal.estimated && 'text-ink-3/70')}
                  />
                ) : row.kind === 'open' || row.at === UNTIMED ? null : (
                  toHhMm(row.at)
                )}
              </div>
              <div className="relative flex justify-center" aria-hidden="true">
                {!last && <span className="absolute bottom-[-8px] top-2 w-px bg-line-2" />}
                <span
                  className={cn(
                    'relative mt-[7px] h-2.5 w-2.5 rounded-full transition-shadow duration-200',
                    row.kind === 'meal' && (activeKey === meal?.key ? 'bg-yolk shadow-[0_0_0_4px_color-mix(in_srgb,var(--yolk)_30%,transparent)]' : 'bg-yolk'),
                    row.kind === 'open' && 'border-[1.5px] border-dashed border-ink-3 bg-canvas',
                    row.kind === 'weigh' && 'rotate-45 rounded-none bg-ink',
                    row.kind === 'exercise' && 'bg-leaf',
                  )}
                />
              </div>
              <div className={cn('min-w-0 pl-1', last ? 'pb-1' : 'pb-5')}>
                {meal && <MealBlock meal={meal} active={activeKey === meal.key} />}
                {row.kind === 'open' && (
                  <div className="flex flex-wrap items-center gap-x-1 gap-y-1 px-2">
                    <span className="mr-2 text-[15px] text-ink-3">
                      {tr(
                        locale,
                        `${MEAL_LABEL[row.mealType].zh}${later ? '还没到' : '没记'}`,
                        `${MEAL_LABEL[row.mealType].en} ${later ? 'to come' : 'not logged'}`,
                      )}
                    </span>
                    <Button size="sm" variant="subtle" onClick={() => openLog({ mealType: row.mealType })}>{tr(locale, '记上', 'Log it')}</Button>
                    {yesterday.has(row.mealType) && (
                      <Button size="sm" variant="ghost" onClick={() => copyMeal(data.date, row.mealType)}>{tr(locale, '和昨天一样', 'Same as yesterday')}</Button>
                    )}
                    {data.isToday && onIdeas && (
                      <Button size="sm" variant="ghost" onClick={() => onIdeas(row.mealType)}>{tr(locale, '配一顿', 'Suggest one')}</Button>
                    )}
                  </div>
                )}
                {row.kind === 'weigh' && point && (
                  <div className="px-2 text-sm text-ink-2">
                    {tr(locale, '称重', 'Weighed')}{' '}
                    <strong className="font-semibold tabular-nums text-ink">{formatWeight(point.scaleKg, weightUnit, 1)}</strong>
                  </div>
                )}
                {exercise && (
                  <div className="flex items-center justify-between gap-2 px-2 text-sm text-ink-2">
                    <span>
                      <span className="font-medium text-ink">{exerciseLabel(exercise.name, locale)}</span>{' '}
                      {tr(locale, `${exercise.durationMin} 分钟，消耗约 ${exercise.caloriesBurned} 千卡`, `${exercise.durationMin} min, about ${exercise.caloriesBurned} kcal`)}
                    </span>
                    <IconButton
                      label={tr(locale, `删除 ${exercise.name}`, `Delete ${exerciseLabel(exercise.name, 'en')}`)}
                      onClick={() => deleteExerciseLog(exercise.id)}
                      className="p-1.5 text-ink-3 hover:bg-chili/14 hover:text-chili-t"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
