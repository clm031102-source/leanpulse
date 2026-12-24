import { useMemo, useRef, useState } from 'react';
import { Camera, ListPlus, Scale, X } from 'lucide-react';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { minutesOfDay, toHhMm } from '@/lib/clock';
import { guessMealType } from '@/lib/dayClock';
import { usualFoodsAt } from '@/lib/foodMemory';
import { formatDisplayDateLocalized, tr } from '@/lib/i18n';
import { estimateExerciseBurn, scaleFoodMacros } from '@/lib/nutrition';
import { parseQuickLog, type QuickItem } from '@/lib/quickLog';
import { useDayData } from '@/lib/useDayData';
import { formatWeight } from '@/lib/units';
import type { MealType } from '@/types/health';
import { useHealthStore, type NewFoodLog, type QuickLogBatch } from '@/store/useHealthStore';
import { Button, Modal, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { TimeField } from '@/components/ui/TimeField';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { foodLabel } from '@/lib/foodNames';

const EXAMPLES = {
  zh: ['两个鸡蛋一杯豆浆', '一碗牛肉面，喝水500', '体重76.2 睡了7小时', '快走40分钟 走了8000步'],
  en: ['2 eggs and toast', 'chicken breast 150g, rice', 'water 500', 'ran 30 min'],
};

/**
 * The one place to log anything. Type or dictate a sentence, or tap what you usually have
 * at this hour.
 */
export function QuickLogSheet() {
  const locale = useLocale();
  const preset = useHealthStore((s) => s.quickLog);
  const close = useHealthStore((s) => s.closeQuickLog);
  const commit = useHealthStore((s) => s.commitQuickLog);
  const askAi = useHealthStore((s) => s.askAi);
  const setQuickFoodMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const customFoods = useHealthStore((s) => s.customFoods);
  const weightUnit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const data = useDayData();
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const startMinutes = preset.minutes ?? (data.isToday ? minutesOfDay(data.now) : null);
  const [text, setText] = useState(preset.text ?? '');
  const [mealPick, setMealPick] = useState<MealType | null>(preset.mealType ?? null);
  const [time, setTime] = useState<number | null>(preset.minutes ?? null);
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [grams, setGrams] = useState<Record<number, number>>({});
  const [manual, setManual] = useState<Record<number, string>>({});

  const meal: MealType = mealPick ?? guessMealType(time ?? startMinutes ?? 720);
  const catalog = useMemo(() => [...customFoods, ...BUILTIN_FOODS], [customFoods]);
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
          })
        : [],
    [text, catalog, data.date, startMinutes, weightUnit, meal, time],
  );
  const usual = useMemo(
    () => usualFoodsAt(foodLogs, data.date, time ?? startMinutes ?? 720),
    [foodLogs, data.date, time, startMinutes],
  );

  const change = (v: string) => {
    setText(v);
    setRemoved(new Set());
    setGrams({});
    setManual({});
  };

  const shown = items.map((item, i) => ({ item, i })).filter(({ i }) => !removed.has(i));
  const foodOf = (item: Extract<QuickItem, { kind: 'food' }>, i: number) => {
    const g = grams[i] ?? item.grams;
    return { grams: g, macros: grams[i] ? scaleFoodMacros(item.food, g) : item.macros, label: grams[i] ? `${g}g` : item.servingLabel };
  };
  const totalKcal = shown.reduce(
    (s, { item, i }) =>
      s + (item.kind === 'food' ? foodOf(item, i).macros.calories : item.kind === 'unknown' ? Number(manual[i]) || 0 : 0),
    0,
  );
  const left = data.plan.targetCalories - data.macros.calories - totalKcal;
  const ready = shown.filter(({ item, i }) => item.kind !== 'unknown' || Number(manual[i]) > 0);
  const unresolved = shown.length - ready.length;

  const eatenAt = (item: { minutes: number | null; date: string; mealType: MealType }): Partial<NewFoodLog> =>
    item.minutes !== null ? { eatenAt: toHhMm(item.minutes) } : {};

  const save = () => {
    const batch: QuickLogBatch = { foods: [], waterMl: [], exercises: [] };
    for (const { item, i } of ready) {
      switch (item.kind) {
        case 'food': {
          const f = foodOf(item, i);
          batch.foods!.push({
            date: item.date, mealType: item.mealType, foodId: item.food.id, name: item.food.name,
            grams: f.grams, servingLabel: f.label, ...f.macros, ...eatenAt(item),
          });
          break;
        }
        case 'unknown': {
          const kcal = Math.round(Number(manual[i]));
          batch.foods!.push({
            date: item.date, mealType: item.mealType, name: item.raw, grams: 100,
            servingLabel: tr(locale, '自己估的', 'own estimate'),
            calories: kcal, protein: 0, carbs: 0, fat: 0, fiber: 0, ...eatenAt(item),
          });
          break;
        }
        case 'water':
          batch.waterMl!.push({ date: item.date, ml: item.ml });
          break;
        case 'exercise':
          batch.exercises!.push({
            date: item.date, name: item.preset.name, category: item.preset.category, durationMin: item.minutes,
            met: item.preset.met, caloriesBurned: estimateExerciseBurn(item.preset.met, data.weightKg, item.minutes),
          });
          break;
        case 'weight':
          batch.weight = { date: item.date, weightKg: item.kg, bodyFatPct: item.bodyFatPct, mood: 'calm' };
          break;
        case 'steps':
          batch.steps = { date: item.date, steps: item.steps };
          break;
        case 'sleep':
          batch.sleep = { date: item.date, hours: item.hours, quality: item.hours >= 7 ? 5 : item.hours >= 6 ? 4 : 2 };
          break;
        case 'measure':
          batch.measurement = { ...(batch.measurement ?? { date: item.date }), date: item.date, [item.field]: item.cm };
          break;
      }
    }
    if (commit(batch) > 0) close();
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
      case 'exercise':
        return [
          tr(locale, item.preset.name, item.preset.enName),
          tr(locale, `${item.minutes} 分钟，约 ${estimateExerciseBurn(item.preset.met, data.weightKg, item.minutes)} 千卡`, `${item.minutes} min, about ${estimateExerciseBurn(item.preset.met, data.weightKg, item.minutes)} kcal`),
        ];
    }
  };

  const when = formatDisplayDateLocalized(data.date, data.today, locale);

  return (
    <Modal open={preset.open} onClose={close} title={tr(locale, '记一笔', 'Log')} subtitle={when} maxWidth="max-w-xl">
      <textarea
        ref={inputRef}
        autoFocus
        rows={2}
        value={text}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && ready.length > 0) {
            e.preventDefault();
            save();
          }
        }}
        placeholder={tr(locale, '吃了什么，直接说：两个鸡蛋一杯豆浆', 'Say what you had: 2 eggs and toast')}
        aria-label={tr(locale, '用一句话记录', 'Log in one sentence')}
        className="w-full resize-none rounded-2xl bg-ink/7 px-4 py-3 text-base leading-relaxed text-ink outline-none placeholder:text-ink-3 focus:bg-ink/10"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Segmented
          label={tr(locale, '记到哪一餐', 'Which meal')}
          value={meal}
          onChange={(m) => setMealPick(m)}
          options={(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((m) => ({
            id: m,
            label: tr(locale, MEAL_LABEL[m].zh, MEAL_LABEL[m].en),
          }))}
        />
        <label className="flex h-9 items-center gap-2 rounded-full bg-ink/8 px-3.5 text-xs text-ink-2">
          {tr(locale, '时间', 'Time')}
          <TimeField
            minutes={time ?? startMinutes}
            label={tr(locale, '吃的时间', 'Time eaten')}
            onCommit={(m) => {
              setTime(m);
              if (preset.mealType === undefined) setMealPick(guessMealType(m));
            }}
            className="w-11 text-xs font-semibold text-ink"
          />
        </label>
      </div>

      {shown.length > 0 ? (
        <>
          <ul className="mt-4 divide-y divide-line border-y border-line-2">
            {shown.map(({ item, i }) => (
              <li key={i} className="flex items-center gap-3 py-2.5">
                {item.kind === 'food' ? (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-ink">{foodLabel({ name: item.food.name, foodId: item.food.id }, locale)}</div>
                      <div className="text-xs text-ink-3">
                        {item.mealType !== meal || item.date !== data.date
                          ? `${item.date !== data.date ? `${item.date.slice(5)} ` : ''}${tr(locale, MEAL_LABEL[item.mealType].zh, MEAL_LABEL[item.mealType].en)}，`
                          : ''}
                        {item.approximate
                          ? tr(locale, '份量按常见的算，可以改', 'Usual portion, adjust if needed')
                          : foodOf(item, i).label}
                      </div>
                    </div>
                    <label className="flex shrink-0 items-center rounded-full bg-ink/8 pr-3 text-xs text-ink-2">
                      <input
                        type="number"
                        inputMode="numeric"
                        value={foodOf(item, i).grams}
                        onChange={(e) => setGrams((g) => ({ ...g, [i]: Math.max(0, Number(e.target.value)) }))}
                        aria-label={tr(locale, `${item.food.name} 克数`, `Grams of ${item.food.name}`)}
                        className="no-spinner h-8 w-14 bg-transparent pr-1 text-right text-sm font-semibold tabular-nums text-ink outline-none"
                      />
                      {tr(locale, '克', 'g')}
                    </label>
                    <span className="w-16 shrink-0 text-right text-sm font-semibold tabular-nums text-ink">
                      {foodOf(item, i).macros.calories}
                    </span>
                  </>
                ) : item.kind === 'unknown' ? (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-ink">{item.raw}</div>
                      <div className="text-xs text-brine-t">
                        {tr(locale, '食物库里没有，填个大概热量，或让 AI 估', 'Not in the food list. Enter kcal or ask AI')}
                      </div>
                    </div>
                    <label className="flex shrink-0 items-center rounded-full bg-ink/8 pr-3 text-xs text-ink-2">
                      <input
                        type="number"
                        inputMode="numeric"
                        placeholder="0"
                        value={manual[i] ?? ''}
                        onChange={(e) => setManual((m) => ({ ...m, [i]: e.target.value }))}
                        aria-label={tr(locale, `${item.raw} 的热量`, `Calories in ${item.raw}`)}
                        className="no-spinner h-8 w-14 bg-transparent pr-1 text-right text-sm font-semibold tabular-nums text-ink outline-none"
                      />
                      {tr(locale, '千卡', 'kcal')}
                    </label>
                    <Button size="sm" variant="subtle" onClick={() => askAi(tr(locale, `帮我估一下「${item.raw}」的热量和蛋白质，并填好记录。`, `Estimate the calories and protein in "${item.raw}" and fill in the entry.`))}>
                      {tr(locale, '问 AI', 'Ask AI')}
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="min-w-0 flex-1 text-sm font-medium text-ink">{describe(item)[0]}</div>
                    <span className="text-sm font-semibold tabular-nums text-ink">{describe(item)[1]}</span>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setRemoved((r) => new Set(r).add(i))}
                  aria-label={tr(locale, '去掉这条', 'Remove')}
                  className="cursor-pointer rounded-full p-1.5 text-ink-3 hover:bg-ink/8 hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-sm text-ink-2">
              {totalKcal > 0 && (
                <>
                  <strong className="text-lg font-bold tabular-nums text-ink">{totalKcal}</strong>{' '}
                  {tr(
                    locale,
                    `千卡，记完${left >= 0 ? '还能吃' : '超出'} ${Math.abs(left).toLocaleString()}`,
                    `kcal, ${Math.abs(left).toLocaleString()} ${left >= 0 ? 'left after this' : 'over after this'}`,
                  )}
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
                    onClick={() => {
                      change(ex);
                      inputRef.current?.focus();
                    }}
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
              { icon: Camera, zh: '拍照识别', en: 'Photo', run: () => { close(); setActiveTab('ai'); } },
              { icon: ListPlus, zh: '翻食物库', en: 'Food list', run: () => { close(); setQuickFoodMeal(meal); } },
              { icon: Scale, zh: '记体重', en: 'Weight', run: () => { close(); setQuickWeighOpen(true); } },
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
    </Modal>
  );
}
