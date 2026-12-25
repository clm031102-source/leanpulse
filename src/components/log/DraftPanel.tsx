import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Camera, ChevronDown, ListPlus, Scale, Sparkle, X } from 'lucide-react';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { minutesOfDay, toHhMm } from '@/lib/clock';
import { guessMealType } from '@/lib/dayClock';
import { isOwnEstimate, learnFoods, usualFoodsAt } from '@/lib/foodMemory';
import { tr } from '@/lib/i18n';
import { estimateExerciseBurn, scaleFoodMacros } from '@/lib/nutrition';
import { itemMinutes, macrosFor, parseQuickLog, portionOf, type QuickFood, type QuickItem, type QuickUnknown } from '@/lib/quickLog';
import { useDayData } from '@/lib/useDayData';
import { hasAiKey } from '@/lib/aiKey';
import { cn } from '@/lib/cn';
import { asksSomething } from '@/lib/question';
import { lastSets, liftById, liftLabel, liftUnit, setsText } from '@/lib/lifts';
import { formatWeight } from '@/lib/units';
import type { FoodItem, MealType } from '@/types/health';
import { useHealthStore, type NewFoodLog, type QuickLogBatch } from '@/store/useHealthStore';
import { ask, askForPhotos } from '@/store/useAsk';
import { useHealthContext } from '@/components/ai/useHealthContext';
import { Button, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { TimeField } from '@/components/ui/TimeField';
import { NearFoods } from '@/components/food/NearFoods';
import { exerciseLabel } from '@/lib/labels';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { foodLabel, shortFoodName } from '@/lib/foodNames';

const EXAMPLES = {
  zh: ['两个鸡蛋一杯豆浆', '黄焖鸡米饭，奶茶半糖', '体重76.2 睡了7小时', '快走40分钟 走了8000步', '卧推60kg 5组8个'],
  en: ['2 eggs and toast', 'chicken breast 6oz, a cup of rice', 'water 500', 'ran 5k', 'squat 100kg 5x5'],
};

/** Their own word for it when there is one, so the log reads the way they speak */
function nameFor(said: string, food: FoodItem): string {
  if (isOwnEstimate(food) || food.isCustom) return food.name;
  return /[一-龥]/.test(said) && said.length <= 14 ? said : shortFoodName(food.name);
}

export interface Leaving {
  food: NewFoodLog;
  /** Where its row was on screen */
  from: DOMRect | null;
}

export interface DraftHandle {
  save: () => void;
}

/**
 * What a sentence means, line by line, with everything that can be put right before it is saved.
 * The box to type in belongs to whoever shows this, so it is there before this has loaded.
 */
export function DraftPanel({ ref, text, onText, preset, quiet = false, onDone, onGhost, onLeave }: {
  ref?: React.Ref<DraftHandle>;
  text: string;
  onText: (next: string) => void;
  preset: { mealType?: MealType; minutes?: number };
  /** Leave the meal and the time out until there is something to put there */
  quiet?: boolean;
  onDone: () => void;
  /** What today would gain from this */
  onGhost?: (ghost: { kcal: number; protein: number } | null) => void;
  /** Called with the foods of this day right before they are put on record */
  onLeave?: (foods: Leaving[]) => void;
}) {
  const locale = useLocale();
  const commit = useHealthStore((s) => s.commitQuickLog);
  const showToast = useHealthStore((s) => s.showToast);
  const setQuickFoodMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const customFoods = useHealthStore((s) => s.customFoods);
  const weightUnit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const data = useDayData();

  const startMinutes = preset.minutes ?? (data.isToday ? minutesOfDay(data.now) : null);
  const [mealPick, setMealPick] = useState<MealType | null>(preset.mealType ?? null);
  const [mealTapped, setMealTapped] = useState(false);
  const [time, setTime] = useState<number | null>(preset.minutes ?? null);
  const [timeTapped, setTimeTapped] = useState(false);
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [grams, setGrams] = useState<Record<number, number>>({});
  const [manual, setManual] = useState<Record<number, { kcal?: string; protein?: string; carbs?: number; fat?: number; byAi?: boolean }>>({});
  const [estimating, setEstimating] = useState<number | null>(null);
  const [swapped, setSwapped] = useState<Record<number, FoodItem | null>>({});
  const [openRow, setOpenRow] = useState<number | null>(null);

  const question = asksSomething(text);
  const meal: MealType = mealPick ?? guessMealType(time ?? startMinutes ?? 720);
  const listed = useMemo(() => [...customFoods, ...BUILTIN_FOODS], [customFoods]);
  const learned = useMemo(() => learnFoods(foodLogs, listed, data.today), [foodLogs, listed, data.today]);
  const catalog = useMemo(() => [...learned.foods, ...listed], [learned, listed]);
  const items = useMemo(
    () =>
      text.trim()
        ? parseQuickLog(text, {
            catalog,
            date: data.date,
            nowMinutes: startMinutes ?? 720,
            weightUnit,
            mealType: meal,
            minutes: time ?? undefined,
            lastWeightKg: data.weightKg,
            words: learned.words,
            usual: learned.usual,
          })
        : [],
    [text, catalog, learned, data.date, data.weightKg, startMinutes, weightUnit, meal, time],
  );
  const usual = useMemo(
    () => usualFoodsAt(foodLogs, data.date, time ?? startMinutes ?? 720),
    [foodLogs, data.date, time, startMinutes],
  );

  // Whatever was adjusted belonged to the sentence as it was
  const [forText, setForText] = useState(text);
  if (forText !== text) {
    setForText(text);
    setRemoved(new Set());
    setGrams({});
    setManual({});
    setSwapped({});
    setOpenRow(null);
    setEstimating(null);
  }

  // "中午…" in the sentence moves the buttons, and a button tapped after that moves the meal. With several
  // meals in one sentence each keeps its own time, and the buttons are for what the sentence left open.
  const eaten = items.filter((x, i): x is QuickFood | QuickUnknown => (x.kind === 'food' || x.kind === 'unknown') && !removed.has(i));
  const open = eaten.filter((x) => !x.placed);
  const moments = new Set(eaten.map((x) => `${x.date} ${x.mealType} ${itemMinutes(x, data.now)}`));
  const oneMeal = eaten.length > 0 && open.length === 0 && moments.size === 1 ? eaten[0] : null;
  const severalMeals = eaten.length > 0 && open.length === 0 && !oneMeal;
  const shownMeal = oneMeal && !mealTapped ? oneMeal.mealType : meal;
  const shownTime = itemMinutes(
    { mealType: shownMeal, date: (oneMeal ?? open[0])?.date ?? data.date, minutes: oneMeal && !timeTapped ? oneMeal.minutes : time },
    data.now,
  );

  /** Choosing another food for a row, or none of them, changes what the row is */
  const resolve = (said: QuickItem, i: number): QuickItem => {
    if (said.kind === 'lift') {
      // "卧推两组" leaves out the weight and the reps: the same as last time
      const last = lastSets(exerciseLogs, said.lift.id, said.date)?.sets.at(-1);
      if (!last) return said;
      const sets = said.lift.sets.map((x) => ({ kg: said.missing.kg ? last.kg : x.kg, reps: said.missing.reps ? last.reps : x.reps }));
      return { ...said, lift: { ...said.lift, sets } };
    }
    if (said.kind !== 'food' && said.kind !== 'unknown') return said;
    const item = oneMeal && said.placed ? { ...said, mealType: mealTapped ? meal : said.mealType, minutes: timeTapped ? time : said.minutes } : said;
    const pick = swapped[i];
    if (pick === null) return { ...item, kind: 'unknown' };
    const food = pick ?? (item.kind === 'food' ? item.food : undefined);
    if (!food) return item;
    const p = pick || item.kind === 'unknown' ? portionOf(food, item.amounts, learned.usual.get(food.id)) : { grams: item.grams, label: item.servingLabel, from: item.portion };
    const g = grams[i] ?? p.grams;
    return {
      ...item, kind: 'food', food, grams: g, servingLabel: grams[i] === undefined ? p.label : `${g}g`,
      macros: macrosFor(food, g, item, p.grams), guess: !pick && item.kind === 'food' && item.guess, portion: grams[i] === undefined ? p.from : 'said',
    };
  };
  const shown = items.map((item, i) => ({ item: resolve(item, i), i })).filter(({ i }) => !removed.has(i));
  /** What goes in the two boxes of a dish that is not in the list: typed there, or said in the sentence */
  const boxes = (item: QuickUnknown, i: number) => ({
    kcal: manual[i]?.kcal ?? String(item.kcal ?? ''),
    protein: manual[i]?.protein ?? String(item.stated?.protein ?? ''),
  });
  /** The person's own AI fills in the two boxes, and the egg rises with them */
  const said = useRef(text);
  useEffect(() => { said.current = text; }, [text]);
  const context = useHealthContext();
  const estimate = async (dish: string, i: number) => {
    if (!hasAiKey()) return ask(tr(locale, `帮我估一下「${dish}」的热量和蛋白质，并填好记录。`, `Estimate the calories and protein in "${dish}" and fill in the entry.`));
    setEstimating(i);
    try {
      const { estimateFood } = await import('@/lib/estimateFood');
      const { calories, protein, carbs, fat } = await estimateFood(dish, context);
      if (said.current === text) setManual((m) => ({ ...m, [i]: { kcal: String(Math.round(calories)), protein: String(Math.round(protein)), carbs, fat, byAi: true } }));
    } catch (e) {
      if (e instanceof Error) showToast(e.message);
    }
    if (said.current === text) setEstimating(null);
  };
  const kcalOf = ({ item, i }: (typeof shown)[number]) =>
    item.kind === 'food' ? item.macros.calories : item.kind === 'unknown' ? Number(boxes(item, i).kcal) || 0 : 0;
  // Yesterday's dinner takes nothing from what is left today
  const kcalHere = shown.filter(({ item }) => item.date === data.date).reduce((s, row) => s + kcalOf(row), 0);
  const kcalElsewhere = shown.reduce((s, row) => s + kcalOf(row), 0) - kcalHere;
  const left = data.plan.targetCalories - data.macros.calories - kcalHere;
  const ready = shown.filter(({ item, i }) => item.kind !== 'unknown' || Number(boxes(item, i).kcal) > 0);
  const unresolved = shown.length - ready.length;
  /** Nothing in it to put on record, only something to ask */
  const onlyAsks = question && ready.length === 0;
  const send = () => {
    onDone();
    ask(text);
  };

  const eatenAt = (item: { minutes: number | null; date: string; mealType: MealType }): Partial<NewFoodLog> =>
    item.minutes !== null ? { eatenAt: toHhMm(item.minutes) } : {};

  const save = () => {
    const batch: Required<QuickLogBatch> = { foods: [], waterMl: [], exercises: [], lifts: [], weight: [], steps: [], sleep: [], measurement: [] };
    for (const { item, i } of ready) {
      switch (item.kind) {
        case 'food':
          if (item.grams <= 0) break;
          batch.foods.push({
            date: item.date, mealType: item.mealType, name: nameFor(item.said, item.food),
            foodId: isOwnEstimate(item.food) ? undefined : item.food.id,
            grams: item.grams,
            servingLabel: perUnit(item.food) > 1 ? tr(locale, '自己估的', 'own estimate') : item.servingLabel,
            ...item.macros, ...eatenAt(item),
          });
          break;
        case 'unknown': {
          // One of it counts as 100 g, so next time "两份" is twice this
          const many = item.amounts.find((a) => a.unit !== 'g' && a.unit !== 'ml' && !a.vague)?.n ?? 1;
          const weight = item.amounts.find((a) => a.unit === 'g' || a.unit === 'ml')?.n;
          const { kcal, protein } = boxes(item, i);
          batch.foods.push({
            date: item.date, mealType: item.mealType, name: item.said, grams: Math.round(weight ?? 100 * many),
            servingLabel: tr(locale, '自己估的', 'own estimate'),
            calories: Math.round(Number(kcal)), protein: Math.round(Number(protein) || 0),
            carbs: Math.round(manual[i]?.carbs ?? item.stated?.carbs ?? 0), fat: Math.round(manual[i]?.fat ?? item.stated?.fat ?? 0), fiber: 0, ...eatenAt(item),
          });
          break;
        }
        case 'water':
          batch.waterMl.push({ date: item.date, ml: item.ml });
          break;
        case 'exercise':
          batch.exercises.push({
            date: item.date, name: item.preset.name, category: item.preset.category, durationMin: item.minutes,
            met: item.preset.met, caloriesBurned: item.kcal ?? estimateExerciseBurn(item.preset.met, data.weightKg, item.minutes),
          });
          break;
        case 'lift':
          batch.lifts.push({ date: item.date, lifts: [item.lift] });
          break;
        case 'weight':
          batch.weight.push({ date: item.date, weightKg: item.kg, bodyFatPct: item.bodyFatPct, mood: 'calm' });
          break;
        case 'steps':
          batch.steps.push({ date: item.date, steps: item.steps });
          break;
        case 'sleep':
          batch.sleep.push({ date: item.date, hours: item.hours, quality: item.hours >= 7 ? 5 : item.hours >= 6 ? 4 : 2 });
          break;
        case 'measure':
          batch.measurement.push({ date: item.date, [item.field]: item.cm });
          break;
      }
    }
    // Rows on screen are where the food sets off from
    const from = (i: number) => list.current?.querySelector(`[data-row="${i}"]`)?.getBoundingClientRect() ?? null;
    const saved = ready.flatMap(({ item, i }, k) => {
      const food = item.kind === 'food' || item.kind === 'unknown' ? batch.foods[ready.slice(0, k).filter((r) => r.item.kind === 'food' || r.item.kind === 'unknown').length] : null;
      return food && food.date === data.date ? [{ food, from: from(i) }] : [];
    });
    onLeave?.(saved);
    if (commit(batch) === 0) return;
    // Anything still unanswered stays in the box instead of being lost
    const rest = shown.filter(({ i }) => !ready.some((r) => r.i === i)).map(({ item }) => item.raw);
    onText(rest.join('，'));
    if (!rest.length) onDone();
  };

  const describe = (item: Exclude<QuickItem, { kind: 'food' | 'unknown' }>): [string, string] => {
    switch (item.kind) {
      case 'water': return [tr(locale, '喝水', 'Water'), `${item.ml} ml`];
      case 'weight':
        return [tr(locale, '体重', 'Weight'), formatWeight(item.kg, weightUnit, 1) + (item.bodyFatPct ? tr(locale, `，体脂 ${item.bodyFatPct}%`, `, ${item.bodyFatPct}% fat`) : '')];
      case 'steps': return [tr(locale, '步数', 'Steps'), item.steps.toLocaleString()];
      case 'sleep': return [tr(locale, '睡眠', 'Sleep'), tr(locale, `${item.hours} 小时`, `${item.hours} h`)];
      case 'measure':
        return [
          tr(locale, { waistCm: '腰围', hipCm: '臀围', chestCm: '胸围', armCm: '臂围', thighCm: '大腿围' }[item.field], { waistCm: 'Waist', hipCm: 'Hips', chestCm: 'Chest', armCm: 'Arm', thighCm: 'Thigh' }[item.field]),
          `${item.cm} cm`,
        ];
      case 'lift':
        return [liftLabel(item.lift, locale), setsText(item.lift.sets, liftUnit(weightUnit), locale, liftById(item.lift.id)?.timed)];
      case 'exercise': {
        const burned = item.kcal ?? estimateExerciseBurn(item.preset.met, data.weightKg, item.minutes);
        return [
          exerciseLabel(item.preset.name, locale),
          item.guess
            ? tr(locale, `${item.minutes} 分钟，按一般活动估 ${burned} 千卡`, `${item.minutes} min, ${burned} kcal as light activity`)
            : item.kcal === undefined
              ? tr(locale, `${item.minutes} 分钟，约 ${burned} 千卡`, `${item.minutes} min, about ${burned} kcal`)
              : tr(locale, `${item.minutes} 分钟，${burned} 千卡`, `${item.minutes} min, ${burned} kcal`),
        ];
      }
    }
  };
  /** Which day a row goes to, when that is not the day on screen */
  const dayOf = (item: QuickItem) => (item.date === data.date ? '' : `${item.date.slice(5).replace('-', '/')} `);

  /** Where the number came from, and which meal it goes to when the buttons do not say so */
  const note = (item: Extract<QuickItem, { kind: 'food' }>): string => {
    const own = severalMeals || (!oneMeal && item.placed);
    const where = own || item.date !== data.date
      ? `${dayOf(item)}${tr(locale, MEAL_LABEL[item.mealType].zh, MEAL_LABEL[item.mealType].en)}${own ? ` ${toHhMm(itemMinutes(item, data.now))}` : ''}${tr(locale, '，', ', ')}`
      : '';
    if (item.kcal !== undefined) return where + tr(locale, '按你说的热量', 'Your own figure');
    if (item.guess) return where + tr(locale, `按「${shortFoodName(item.food.name)}」算的`, `Counted as ${item.food.enName ?? item.food.name}`);
    if (isOwnEstimate(item.food)) return where + tr(locale, '按你上次记的算', 'As you logged it last time');
    if (item.portion === 'usual') return where + tr(locale, '你平时的量', 'Your usual amount');
    if (item.portion === 'typical') return where + tr(locale, '常见份量，可以改', 'Typical portion, adjust it');
    return where + (locale === 'en' ? `${item.grams} g` : item.servingLabel);
  };

  /** A dish they estimated without weighing is counted in servings, since its grams mean nothing */
  const perUnit = (food: FoodItem) => (isOwnEstimate(food) && food.defaultServingName === '1份' ? food.defaultServingGrams : 1);

  const list = useRef<HTMLUListElement>(null);
  useImperativeHandle(ref, () => ({ save: () => { if (question) send(); else if (ready.length > 0) save(); } }));
  const proteinHere = shown.reduce((s, { item, i }) => s + (item.date !== data.date ? 0 : item.kind === 'food' ? item.macros.protein : item.kind === 'unknown' ? Number(boxes(item, i).protein) || 0 : 0), 0);
  const ghost = useRef(onGhost);
  useEffect(() => { ghost.current = onGhost; }, [onGhost]);
  useEffect(() => {
    ghost.current?.(kcalHere > 0 ? { kcal: kcalHere, protein: proteinHere } : null);
  }, [kcalHere, proteinHere]);
  useEffect(() => () => ghost.current?.(null), []);

  return (
    <>
      {!severalMeals && !onlyAsks && !(quiet && !text.trim() && preset.minutes === undefined && preset.mealType === undefined) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Segmented
            label={tr(locale, '记到哪一餐', 'Which meal')}
            value={shownMeal}
            onChange={(m) => {
              setMealPick(m);
              setMealTapped(true);
            }}
            options={(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((m) => ({
              id: m,
              label: tr(locale, MEAL_LABEL[m].zh, MEAL_LABEL[m].en),
            }))}
          />
          <label className="flex h-9 items-center gap-2 rounded-full bg-ink/8 px-3.5 text-xs text-ink-2">
            {tr(locale, '时间', 'Time')}
            <TimeField
              minutes={shownTime}
              label={tr(locale, '吃的时间', 'Time eaten')}
              onCommit={(m) => {
                setTime(m);
                setTimeTapped(true);
                if (preset.mealType === undefined && !mealTapped) setMealPick(guessMealType(m));
              }}
              className="w-11 text-xs font-semibold text-ink"
            />
          </label>
        </div>
      )}

      {question && (
        <button
          type="button"
          onClick={send}
          className="row-in press mt-4 flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-ink/8 px-4 py-3 text-left hover:bg-ink/14"
        >
          <Sparkle className="h-5 w-5 shrink-0 text-yolk-t" />
          <span className="min-w-0 flex-1 text-sm text-ink">{tr(locale, '像是在问问题，交给 AI 助手', 'Looks like a question. Ask the assistant')}</span>
          <span className="text-sm font-semibold text-ink">{tr(locale, '去问', 'Ask')}</span>
        </button>
      )}
      {onlyAsks ? null : shown.length > 0 ? (
        <>
          <ul ref={list} className="mt-4 divide-y divide-line border-y border-line-2">
            {shown.map(({ item, i }) => (
              <li key={i} data-row={i} className="row-in py-2.5">
                <div className="flex items-center gap-3">
                  {item.kind === 'food' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setOpenRow(openRow === i ? null : i)}
                        aria-expanded={openRow === i}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <span className="flex items-center gap-1 text-sm font-medium text-ink">
                          <span className="truncate">{foodLabel({ name: nameFor(item.said, item.food), foodId: item.food.id }, locale)}</span>
                          <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform', openRow === i && 'rotate-180')} />
                        </span>
                        <span className={cn('block text-xs', item.guess ? 'text-brine-t' : 'text-ink-3')}>{note(item)}</span>
                        <span className="sr-only">{tr(locale, '换成别的食物', 'Change food')}</span>
                      </button>
                      <label className="flex shrink-0 items-center rounded-full bg-ink/8 pr-3 text-xs text-ink-2 focus-within:bg-ink/16">
                        <input
                          type="number"
                          inputMode="numeric"
                          value={Math.round((item.grams / perUnit(item.food)) * 100) / 100}
                          onChange={(e) => setGrams((g) => ({ ...g, [i]: Math.max(0, Number(e.target.value)) * perUnit(item.food) }))}
                          aria-label={perUnit(item.food) > 1 ? tr(locale, `${item.said} 份数`, `Servings of ${item.said}`) : tr(locale, `${item.said} 克数`, `Grams of ${item.said}`)}
                          className="lp-inline no-spinner h-8 w-14 bg-transparent pr-1 text-right text-sm font-semibold tabular-nums text-ink outline-none"
                        />
                        {perUnit(item.food) > 1 ? tr(locale, '份', 'x') : tr(locale, '克', 'g')}
                      </label>
                      <span className="w-12 shrink-0 text-right text-sm font-semibold tabular-nums text-ink">{item.macros.calories}</span>
                    </>
                  ) : item.kind === 'unknown' ? (
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-ink">{dayOf(item)}{item.raw}</div>
                      <div className="text-xs text-brine-t">
                        {item.kcal !== undefined
                          ? tr(locale, '按你说的热量', 'Your own figure')
                          : manual[i]?.byAi
                            ? tr(locale, 'AI 估的，不对就改', 'Estimated by AI. Change it if it is off')
                            : tr(locale, '食物库里没有，填一次以后就认识了', 'Not in the list. Enter it once and it will be')}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1 text-sm font-medium text-ink">{dayOf(item) + describe(item)[0]}</div>
                      <span className="text-sm font-semibold tabular-nums text-ink">{describe(item)[1]}</span>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setRemoved((r) => new Set(r).add(i))}
                    aria-label={tr(locale, '去掉这条', 'Remove')}
                    className="-mr-1.5 cursor-pointer rounded-full p-1.5 text-ink-3 hover:bg-ink/8 hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {item.kind === 'unknown' && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {(['kcal', 'protein'] as const).map((key) => (
                      <label key={key} className="flex items-center rounded-full bg-ink/8 pr-3 text-xs text-ink-2 focus-within:bg-ink/16">
                        <input
                          type="number"
                          inputMode="numeric"
                          placeholder="0"
                          value={boxes(item, i)[key]}
                          onChange={(e) => setManual((m) => ({ ...m, [i]: { ...m[i], [key]: e.target.value } }))}
                          aria-label={key === 'kcal' ? tr(locale, `${item.raw} 的热量`, `Calories in ${item.raw}`) : tr(locale, `${item.raw} 的蛋白质`, `Protein in ${item.raw}`)}
                          className="lp-inline no-spinner h-8 w-14 bg-transparent pr-1 text-right text-sm font-semibold tabular-nums text-ink outline-none"
                        />
                        {key === 'kcal' ? tr(locale, '千卡', 'kcal') : tr(locale, '克蛋白质', 'g protein')}
                      </label>
                    ))}
                    {item.kcal === undefined && !manual[i]?.byAi && (
                      <Button size="sm" variant="subtle" disabled={estimating !== null} onClick={() => void estimate(item.raw, i)}>
                        {estimating === i ? <span className="thinking is-small" role="status" aria-label={tr(locale, '正在估', 'Working it out')}><i /><i /><i /></span> : tr(locale, '问 AI', 'Ask AI')}
                      </Button>
                    )}
                  </div>
                )}
                {((item.kind === 'unknown' && item.kcal === undefined && !manual[i]?.byAi) || (item.kind === 'food' && openRow === i)) && (
                  <NearFoods
                    said={item.said}
                    catalog={catalog}
                    current={item.kind === 'food' ? item.food : undefined}
                    kcalOf={(f) => scaleFoodMacros(f, portionOf(f, item.amounts, learned.usual.get(f.id)).grams).calories}
                    onPick={(f) => {
                      setSwapped((s) => ({ ...s, [i]: f }));
                      setGrams((g) => {
                        const next = { ...g };
                        delete next[i];
                        return next;
                      });
                      setOpenRow(null);
                    }}
                    onNone={item.kind === 'food' ? () => {
                      setSwapped((s) => ({ ...s, [i]: null }));
                      setOpenRow(null);
                    } : undefined}
                  />
                )}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-sm text-ink-2">
              {kcalHere + kcalElsewhere > 0 && (
                <>
                  <strong className="text-lg font-bold tabular-nums text-ink">{kcalHere || kcalElsewhere}</strong>{' '}
                  {kcalHere > 0
                    ? tr(
                        locale,
                        `千卡，记完${data.isToday ? (left >= 0 ? '还能吃' : '超出') : (left >= 0 ? '比目标少' : '比目标多')} ${Math.abs(left).toLocaleString()}`,
                        `kcal, ${Math.abs(left).toLocaleString()} ${data.isToday ? (left >= 0 ? 'left after this' : 'over after this') : (left >= 0 ? 'under target after this' : 'over target after this')}`,
                      )
                    : tr(locale, '千卡', 'kcal')}
                </>
              )}
            </p>
            <Button size="lg" disabled={ready.length === 0} onClick={save}>
              {unresolved > 0 && ready.length > 0
                ? tr(locale, `先记这 ${ready.length} 条`, `Save these ${ready.length}`)
                : tr(locale, '记下来', 'Save')}
            </Button>
          </div>
        </>
      ) : (
        <>
          {text.trim().length > 1 && items.length === 0 && (
            <p className="mt-4 text-sm text-ink-2">{tr(locale, '这句话里还没看到要记的', 'Nothing to log in this yet')}</p>
          )}
          {usual.length > 0 && !text.trim() && (
            <div className="mt-5">
              <h3 className="text-sm font-medium text-ink-2">{tr(locale, '你这个点常吃', 'You usually have')}</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {usual.map((u) => (
                  <button
                    key={u.key}
                    type="button"
                    onClick={() =>
                      commit({
                        foods: [{
                          date: data.date, mealType: meal, foodId: u.entry.foodId, name: u.entry.name, grams: u.entry.grams,
                          servingLabel: u.entry.servingLabel, calories: u.entry.calories, protein: u.entry.protein,
                          carbs: u.entry.carbs, fat: u.entry.fat, fiber: u.entry.fiber,
                          ...(time !== null ? { eatenAt: toHhMm(time) } : {}),
                        }],
                      })
                    }
                    className="cursor-pointer rounded-full bg-ink/8 py-2 pl-4 pr-3.5 text-sm text-ink transition hover:bg-yolk hover:text-on-yolk"
                  >
                    {foodLabel(u.entry, locale, true)}
                    <span className="ml-2 text-xs tabular-nums opacity-65">{u.entry.calories}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {!text.trim() && (
            <div className="mt-5">
              <h3 className="text-sm font-medium text-ink-2">{tr(locale, '也可以这样说', 'Or try')}</h3>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
                {EXAMPLES[locale === 'en' ? 'en' : 'zh'].map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => onText(ex)}
                    className="cursor-pointer text-sm text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="mt-6 grid grid-cols-3 gap-2">
            {[
              { icon: Camera, zh: '拍照识别', en: 'Photo', run: askForPhotos },
              { icon: ListPlus, zh: '翻食物库', en: 'Food list', run: () => { onDone(); setQuickFoodMeal(meal); } },
              { icon: Scale, zh: '记体重', en: 'Weight', run: () => { onDone(); setQuickWeighOpen(true); } },
            ].map(({ icon: Icon, zh, en, run }) => (
              <button
                key={zh}
                type="button"
                onClick={run}
                className="flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl bg-ink/6 py-3.5 text-sm text-ink transition hover:bg-ink/12"
              >
                <Icon className="h-5 w-5" strokeWidth={1.8} />
                {tr(locale, zh, en)}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
