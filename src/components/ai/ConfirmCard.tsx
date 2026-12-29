import { useState } from 'react';
import type { AiScreenshotExtraction } from '@/lib/aiScreenshotImport';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';
import { Tick } from '@/components/streak/HabitChips';
import { Button, Caution } from '@/components/ui';

const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

/**
 * What the model read off a photo, for you to check before any of it is saved.
 * Nothing here reaches the diary until "记上" is pressed.
 */
export function ConfirmCard({
  messageId, initialActions, committed, date, eatenAt, onCommitted,
}: {
  messageId: string;
  initialActions: AiScreenshotExtraction;
  committed?: boolean;
  date: string;
  eatenAt?: string;
  onCommitted: (msgId: string, selected: AiScreenshotExtraction | null, ids?: string[]) => void;
}) {
  const locale = useLocale();
  const commit = useHealthStore((s) => s.commitQuickLog);
  const addFoodBatch = useHealthStore((s) => s.addFoodBatch);
  const customFoods = useHealthStore((s) => s.customFoods);
  const addCustomFood = useHealthStore((s) => s.addCustomFood);
  const updateCustomFood = useHealthStore((s) => s.updateCustomFood);

  const [draft, setDraft] = useState<AiScreenshotExtraction>(initialActions);
  const [picked, setPicked] = useState<number[]>(() => initialActions.foods.map((_, i) => i));
  const [saveToList, setSaveToList] = useState(true);
  const [use, setUse] = useState({
    weight: Boolean(initialActions.weight),
    measurements: Boolean(initialActions.measurements),
    steps: Boolean(initialActions.steps),
    exercises: initialActions.exercises.length > 0,
    water: Boolean(initialActions.waterMl),
    sleep: Boolean(initialActions.sleep),
  });

  const setGrams = (idx: number, grams: number) => {
    const g = Math.max(5, Math.min(3000, Math.round(grams)));
    setDraft((prev) => {
      const f = prev.foods[idx];
      if (!f) return prev;
      const k = g / Math.max(1, f.grams);
      const scale = (v: number) => Number((v * k).toFixed(1));
      const next = { ...f, grams: g, servingLabel: `${g}g`, calories: Math.round(f.calories * k), protein: scale(f.protein), carbs: scale(f.carbs), fat: scale(f.fat), fiber: scale(f.fiber) };
      return { ...prev, foods: prev.foods.map((x, i) => (i === idx ? next : x)) };
    });
  };

  const others: { key: keyof typeof use; text: string }[] = [];
  if (draft.weight) {
    others.push({ key: 'weight', text: tr(locale, `体重 ${draft.weight.weightKg} kg${draft.weight.bodyFatPct ? `，体脂 ${draft.weight.bodyFatPct}%` : ''}`, `Weight ${draft.weight.weightKg} kg${draft.weight.bodyFatPct ? `, body fat ${draft.weight.bodyFatPct}%` : ''}`) });
  }
  if (draft.measurements) {
    const m = draft.measurements;
    const parts = ([['腰围', 'Waist', m.waistCm], ['臀围', 'Hips', m.hipCm], ['胸围', 'Chest', m.chestCm], ['大腿围', 'Thigh', m.thighCm]] as const)
      .filter(([, , cm]) => cm !== undefined)
      .map(([zh, en, cm]) => `${tr(locale, zh, en)} ${cm} cm`);
    others.push({ key: 'measurements', text: parts.join(tr(locale, '，', ', ')) });
  }
  if (draft.steps) others.push({ key: 'steps', text: tr(locale, `步数 ${draft.steps.toLocaleString()} 步`, `${draft.steps.toLocaleString()} steps`) });
  if (draft.exercises.length) others.push({ key: 'exercises', text: draft.exercises.map((e) => `${e.name} ${e.caloriesBurned} kcal`).join(tr(locale, '，', ', ')) });
  if (draft.waterMl) others.push({ key: 'water', text: tr(locale, `喝水 ${draft.waterMl} ml`, `Water ${draft.waterMl} ml`) });
  if (draft.sleep) others.push({ key: 'sleep', text: tr(locale, `睡眠 ${draft.sleep.hours} 小时`, `Sleep ${draft.sleep.hours} h`) });

  const count = picked.length + others.reduce((n, o) => n + (use[o.key] ? (o.key === 'exercises' ? draft.exercises.length : 1) : 0), 0);
  const kcal = picked.reduce((s, i) => s + (draft.foods[i]?.calories ?? 0), 0);
  const protein = picked.reduce((s, i) => s + (draft.foods[i]?.protein ?? 0), 0);

  const save = () => {
    if (committed || count === 0) return;
    const chosen = picked.map((i) => draft.foods[i]).filter(Boolean);
    if (saveToList) {
      for (const f of chosen) {
        if (f.grams <= 0) continue;
        const per100 = (v: number) => Number(((v * 100) / f.grams).toFixed(1));
        const food = {
          name: f.name, category: 'custom' as const, caloriesPer100g: Math.round(per100(f.calories)),
          proteinPer100g: per100(f.protein), carbsPer100g: per100(f.carbs), fatPer100g: per100(f.fat), fiberPer100g: per100(f.fiber),
          defaultServingName: f.servingLabel, defaultServingGrams: f.grams, tags: [],
        };
        // The same packet photographed twice should not end up in the list twice
        const known = customFoods.find((c) => c.name === f.name);
        if (known) updateCustomFood(known.id, food);
        else addCustomFood(food);
      }
    }
    const foods = chosen.map((f) => ({ ...f, date, eatenAt }));
    if (foods.length === count) {
      onCommitted(messageId, null, addFoodBatch(foods));
      return;
    }
    // One undo covers the foods and the readings saved with them
    commit({
      foods,
      weight: use.weight && draft.weight ? { date, weightKg: draft.weight.weightKg, bodyFatPct: draft.weight.bodyFatPct, mood: draft.weight.mood ?? 'calm', note: draft.weight.note } : undefined,
      measurement: use.measurements && draft.measurements ? { date, ...draft.measurements } : undefined,
      steps: use.steps && draft.steps ? { date, steps: draft.steps } : undefined,
      exercises: use.exercises ? draft.exercises.map((ex) => ({ date, name: ex.name, category: ex.category, durationMin: ex.durationMin, met: 5, caloriesBurned: ex.caloriesBurned })) : [],
      waterMl: use.water && draft.waterMl ? [{ date, ml: draft.waterMl }] : [],
      sleep: use.sleep && draft.sleep ? { date, hours: draft.sleep.hours, quality: draft.sleep.quality, highSodium: draft.sleep.highSodium } : undefined,
    });
    onCommitted(messageId, {
      ...draft,
      foods: chosen,
      weight: use.weight ? draft.weight : null,
      measurements: use.measurements ? draft.measurements : null,
      steps: use.steps ? draft.steps : null,
      exercises: use.exercises ? draft.exercises : [],
      waterMl: use.water ? draft.waterMl : null,
      sleep: use.sleep ? draft.sleep : null,
    });
  };

  return (
    <div className="mt-3 min-w-0 max-w-full rounded-2xl bg-panel px-4 py-3 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold text-ink">
          {committed ? tr(locale, '已经记上了', 'Logged') : tr(locale, `要记的 ${count} 样`, `${count} to log`)}
          <span className="ml-2 text-xs font-normal text-ink-3">{date} {draft.foods.length > 0 && eatenAt}</span>
        </span>
        {kcal > 0 && (
          <span className="tabular-nums text-ink-2">{tr(locale, `${kcal.toLocaleString()} 千卡，蛋白质 ${protein.toFixed(0)} 克`, `${kcal.toLocaleString()} kcal, ${protein.toFixed(0)} g protein`)}</span>
        )}
      </div>

      {!committed && draft.needsFoodReview && draft.foods.length > 0 && (
        <Caution className="mt-2 px-3 py-2 text-xs">{tr(locale, '食物明细或份量不确定，请核对后再记。', 'The foods or portions are uncertain. Check them before logging.')}</Caution>
      )}

      {draft.foods.length > 0 && (
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {draft.foods.map((f, idx) => {
            const on = picked.includes(idx);
            return (
              <li key={idx} className="flex min-w-0 flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  disabled={committed}
                  onClick={() => setPicked((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]))}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left disabled:cursor-default"
                >
                  <span className={cn('flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border-[1.5px] transition-colors', on ? 'border-yolk bg-yolk text-on-yolk' : 'border-line-2')}>
                    {on && <Tick className="h-3 w-3" />}
                  </span>
                  <span className={cn('truncate font-medium', on ? 'text-ink' : 'text-ink-3 line-through')}>{f.name}</span>
                </button>
                <div className="flex flex-wrap items-center gap-2 tabular-nums sm:justify-end">
                  <select
                    disabled={committed}
                    value={f.mealType}
                    onChange={(e) => setDraft((prev) => ({ ...prev, foods: prev.foods.map((x, i) => (i === idx ? { ...x, mealType: e.target.value as MealType } : x)) }))}
                    aria-label={tr(locale, `${f.name} 记到哪一餐`, `Meal for ${f.name}`)}
                    className="lp-inline h-9 rounded-lg bg-ink/8 px-2 text-sm text-ink outline-none"
                  >
                    {MEALS.map((m) => <option key={m} value={m}>{MEAL_LABEL[m][locale]}</option>)}
                  </select>
                  <span className="flex h-9 items-center gap-1 rounded-lg bg-ink/8 px-2">
                    <input
                      type="number"
                      inputMode="numeric"
                      disabled={committed}
                      value={f.grams}
                      onChange={(e) => setGrams(idx, Number(e.target.value) || f.grams)}
                      aria-label={tr(locale, `${f.name} 克重`, `Grams of ${f.name}`)}
                      className="lp-inline no-spinner w-12 bg-transparent text-right text-sm font-semibold text-ink outline-none"
                    />
                    <span className="text-xs text-ink-3">g</span>
                  </span>
                  <span className="ml-auto w-14 text-right font-semibold text-ink sm:ml-0">{f.calories}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {others.length > 0 && (
        <div className="mt-2 grid grid-cols-1 gap-x-4 sm:grid-cols-2">
          {others.map((o) => (
            <label key={o.key} className="flex cursor-pointer items-center gap-2.5 py-1.5 text-ink">
              <input type="checkbox" disabled={committed} checked={use[o.key]} onChange={(e) => setUse((u) => ({ ...u, [o.key]: e.target.checked }))} />
              <span>{o.text}</span>
            </label>
          ))}
        </div>
      )}

      {!committed && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          {draft.foods.length > 0 ? (
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-ink-2">
              <input type="checkbox" checked={saveToList} onChange={(e) => setSaveToList(e.target.checked)} />
              {tr(locale, '存下来，下次不用再拍', 'Save these so one tap logs them next time')}
            </label>
          ) : (
            <span />
          )}
          <Button disabled={count === 0} onClick={save}>{tr(locale, '记上', 'Log it')}</Button>
        </div>
      )}
    </div>
  );
}
