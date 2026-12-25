import { exerciseLabel } from '@/lib/labels';
import { useMemo, useState } from 'react';
import { ChevronDown, Trash2 } from 'lucide-react';
import { MEAL_DEFAULT_MINUTES } from '@/lib/dayClock';
import { toHhMm } from '@/lib/clock';
import { addDaysIso } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { formatWeight } from '@/lib/units';
import type { DayData } from '@/lib/useDayData';
import type { FoodLogEntry, MealType } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { cn } from '@/lib/cn';
import { Button, PanelTitle } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { TimeField } from '@/components/ui/TimeField';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { foodLabel, servingText, shortFoodName } from '@/lib/foodNames';
import { liftById, liftLabel, liftUnit, setsText } from '@/lib/lifts';

export function FoodRow({ item }: { item: FoodLogEntry }) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [grams, setGrams] = useState(String(item.grams));
  const setFoodGrams = useHealthStore((s) => s.setFoodGrams);
  const deleteFoodLog = useHealthStore((s) => s.deleteFoodLog);
  const setEditing = useHealthStore((s) => s.setEditing);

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
        className="flex w-full cursor-pointer items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-ink/6"
      >
        <span className="min-w-0 truncate text-ink">
          {foodLabel(item, locale)}
          <span className="ml-2 text-xs text-ink-3">{servingText(item, locale)}</span>
        </span>
        <span className="shrink-0 tabular-nums text-ink-2">{item.calories}</span>
      </button>
      {open && (
        <div className="fade-in mb-1 flex flex-wrap items-center gap-2 px-2 pb-2 pt-1">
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
          <button
            type="button"
            onClick={() => deleteFoodLog(item.id)}
            aria-label={tr(locale, `删除 ${item.name}`, `Delete ${item.name}`)}
            className="ml-auto cursor-pointer rounded-full p-2 text-ink-3 hover:bg-chili/14 hover:text-chili-t"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <span className="flex w-full items-center justify-between gap-2 text-xs tabular-nums text-ink-3">
            {tr(locale, `蛋白质 ${item.protein}，碳水 ${item.carbs}，脂肪 ${item.fat}`, `P ${item.protein}, C ${item.carbs}, F ${item.fat}`)}
            <Button size="sm" variant="ghost" className="-mr-3.5" onClick={() => setEditing({ kind: 'food', id: item.id })}>{tr(locale, '改更多', 'Edit all')}</Button>
          </span>
        </div>
      )}
    </li>
  );
}

type Row =
  | { kind: 'meal'; at: number; key: string }
  | { kind: 'open'; at: number; mealType: MealType }
  | { kind: 'weigh'; at: number }
  | { kind: 'exercise'; at: number; id: string }
  | { kind: 'fast'; at: number; hours: number };

export function DayTimeline({
  data,
  activeKey,
  onActive,
  saveTemplates = false,
}: {
  data: DayData;
  activeKey: string | null;
  onActive: (key: string | null) => void;
  /** Offer to keep a meal as a reusable set */
  saveTemplates?: boolean;
}) {
  const locale = useLocale();
  const openQuickLog = useHealthStore((s) => s.openQuickLog);
  const copyMeal = useHealthStore((s) => s.copyMealFromYesterday);
  const setFoodTime = useHealthStore((s) => s.setFoodTime);
  const setEditing = useHealthStore((s) => s.setEditing);
  const addMealTemplate = useHealthStore((s) => s.addMealTemplate);
  const weightUnit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const { dial } = data;
  const [tools, setTools] = useState<string | null>(null);

  const rows = useMemo(() => {
    const out: Row[] = dial.meals.map((m) => ({ kind: 'meal', at: m.minutes, key: m.key }));
    for (const m of ['breakfast', 'lunch', 'dinner'] as const) {
      if (!dial.meals.some((x) => x.mealType === m)) out.push({ kind: 'open', at: MEAL_DEFAULT_MINUTES[m], mealType: m });
    }
    if (dial.weighInMinutes !== null) out.push({ kind: 'weigh', at: dial.weighInMinutes });
    for (const e of dial.exercise) out.push({ kind: 'exercise', at: e.startMinutes, id: e.id });
    return out.sort((a, b) => a.at - b.at);
  }, [dial]);

  const yesterday = useMemo(() => {
    const iso = addDaysIso(data.date, -1);
    return new Set(foodLogs.filter((f) => f.date === iso).map((f) => f.mealType));
  }, [data.date, foodLogs]);

  const point = data.series.find((p) => p.date === data.date);

  return (
    <section>
      <div className="flex items-baseline justify-between">
        <PanelTitle zh="这一天" en="The day" />
        <Button size="sm" variant="ghost" className="-mr-3.5" onClick={() => openQuickLog()}>
          {tr(locale, '记一笔', 'Log')}
        </Button>
      </div>
      <ol className="mt-3">
        {rows.map((row, i) => {
          const later = data.when === 'ahead' || (data.isToday && row.at > data.nowMinutes);
          const last = i === rows.length - 1;
          const meal = row.kind === 'meal' ? dial.meals.find((m) => m.key === row.key)! : null;
          return (
            <li
              key={row.kind === 'meal' ? row.key : row.kind === 'exercise' ? row.id : `${row.kind}-${row.at}`}
              className="grid grid-cols-[52px_20px_1fr]"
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
                    className={cn('-mr-1 w-12 cursor-pointer rounded px-1 text-right text-sm hover:bg-ink/8 hover:text-ink focus:bg-ink/8', meal.estimated && 'text-ink-3/70')}
                  />
                ) : row.kind === 'open' ? null : (
                  toHhMm(row.at)
                )}
              </div>
              <div className="relative flex justify-center" aria-hidden="true">
                {!last && <span className="absolute bottom-[-8px] top-2 w-px bg-line-2" />}
                <span
                  className={cn(
                    'relative mt-[7px] h-2.5 w-2.5 rounded-full',
                    row.kind === 'meal' && (activeKey === meal?.key ? 'bg-yolk ring-4 ring-yolk/30' : 'bg-yolk'),
                    row.kind === 'open' && 'border-[1.5px] border-dashed border-ink-3 bg-canvas',
                    row.kind === 'weigh' && 'rotate-45 rounded-none bg-ink',
                    row.kind === 'exercise' && 'bg-leaf',
                  )}
                />
              </div>
              <div className={cn('min-w-0 pl-1', last ? 'pb-1' : 'pb-5')}>
                {meal && (
                  <>
                    <button
                      type="button" aria-expanded={saveTemplates ? tools === meal.key : undefined} disabled={!saveTemplates}
                      onClick={() => setTools((k) => (k === meal.key ? null : meal.key))}
                      className="press flex w-full items-baseline justify-between gap-3 rounded-lg px-2 text-left enabled:cursor-pointer enabled:hover:bg-ink/6"
                    >
                      <span className="inline-flex items-center gap-1 text-[15px] font-semibold text-ink">
                        {tr(locale, MEAL_LABEL[meal.mealType].zh, MEAL_LABEL[meal.mealType].en)}
                        {saveTemplates && <ChevronDown className={cn('h-3.5 w-3.5 text-ink-3 transition-transform', tools === meal.key && 'rotate-180')} />}
                      </span>
                      <span className="shrink-0 text-sm tabular-nums text-ink">
                        <strong className="font-semibold">{Math.round(meal.calories)}</strong>{' '}
                        <span className="text-xs text-ink-3">
                          {tr(locale, `千卡，蛋白质 ${Math.round(meal.protein)} 克`, `kcal, ${Math.round(meal.protein)} g protein`)}
                        </span>
                      </span>
                    </button>
                    <ul className="mt-0.5">
                      {meal.items.map((item) => (
                        <FoodRow key={item.id} item={item} />
                      ))}
                    </ul>
                    {saveTemplates && tools === meal.key && (
                      <div className="row-in mt-1 flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-ink-3">
                        <span>
                          {tr(
                            locale,
                            `碳水 ${Math.round(meal.carbs)} 克，脂肪 ${Math.round(meal.fat)} 克`,
                            `${Math.round(meal.carbs)} g carbs, ${Math.round(meal.fat)} g fat`,
                          )}
                        </span>
                        <span className="flex max-sm:-ml-3.5 sm:-mr-3.5">
                          <Button size="sm" variant="ghost" onClick={() => openQuickLog({ mealType: meal.mealType, minutes: meal.minutes })}>
                            {tr(locale, '再加一样', 'Add to it')}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              addMealTemplate({
                                name: meal.items.map((i) => shortFoodName(i.name)).slice(0, 3).join(tr(locale, '、', ', ')),
                                description: meal.items.map((i) => i.name).join(' + '),
                                mealType: meal.mealType,
                                items: meal.items.map((i) => ({
                                  foodId: i.foodId, name: i.name, grams: i.grams, servingLabel: i.servingLabel,
                                  calories: i.calories, protein: i.protein, carbs: i.carbs, fat: i.fat, fiber: i.fiber,
                                })),
                              })
                            }
                          >
                            {tr(locale, '存成套餐', 'Save as set')}
                          </Button>
                        </span>
                      </div>
                    )}
                  </>
                )}
                {row.kind === 'open' && (
                  <div className="flex flex-wrap items-center gap-x-1 gap-y-1 px-2">
                    <span className="mr-2 text-[15px] text-ink-3">
                      {tr(
                        locale,
                        `${MEAL_LABEL[row.mealType].zh}${later ? '还没到' : '没记'}`,
                        `${MEAL_LABEL[row.mealType].en} ${later ? 'to come' : 'not logged'}`,
                      )}
                    </span>
                    <Button size="sm" variant="subtle" onClick={() => openQuickLog({ mealType: row.mealType })}>
                      {data.when === 'ahead' ? tr(locale, '先排上', 'Plan it') : tr(locale, '记上', 'Log it')}
                    </Button>
                    {yesterday.has(row.mealType) && (
                      <Button size="sm" variant="ghost" onClick={() => copyMeal(data.date, row.mealType)}>
                        {data.isToday ? tr(locale, '和昨天一样', 'Same as yesterday') : tr(locale, '和前一天一样', 'Same as the day before')}
                      </Button>
                    )}
                  </div>
                )}
                {row.kind === 'weigh' && point && (
                  <div className="px-2 text-sm text-ink-2">
                    {tr(locale, '称重', 'Weighed')}{' '}
                    <strong className="font-semibold tabular-nums text-ink">{formatWeight(point.scaleKg, weightUnit, 1)}</strong>
                  </div>
                )}
                {row.kind === 'exercise' &&
                  (() => {
                    const e = data.exercises.find((x) => x.id === row.id)!;
                    return (
                      <button
                        type="button"
                        onClick={() => setEditing({ kind: 'exercise', id: e.id })}
                        className="block w-full cursor-pointer rounded-lg px-2 py-0.5 text-left text-sm text-ink-2 hover:bg-ink/6"
                      >
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="text-[15px] font-semibold text-ink">{exerciseLabel(e.name, locale)}</span>
                          <span className="shrink-0 text-xs text-ink-3">
                            {tr(locale, `${e.durationMin} 分钟，约 ${e.caloriesBurned} 千卡`, `${e.durationMin} min, about ${e.caloriesBurned} kcal`)}
                          </span>
                        </span>
                        {e.lifts?.map((l) => (
                          <span key={l.id} className="flex items-baseline justify-between gap-3 py-1">
                            <span className="min-w-0 truncate text-ink">{liftLabel(l, locale)}</span>
                            <span className="shrink-0 text-xs tabular-nums text-ink-2">{setsText(l.sets, liftUnit(weightUnit), locale, liftById(l.id)?.timed)}</span>
                          </span>
                        ))}
                        {e.notes && <span className="block py-1 text-xs text-ink-3">{e.notes}</span>}
                      </button>
                    );
                  })()}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
