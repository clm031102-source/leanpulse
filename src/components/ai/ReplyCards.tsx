import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import type { AiScreenshotExtraction } from '@/lib/aiScreenshotImport';
import { formatTime } from '@/lib/date';
import { foodLabel, servingText } from '@/lib/foodNames';
import { tr } from '@/lib/i18n';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { sumMacros } from '@/lib/nutrition';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';
import type { Macros } from '@/components/stage/fly';
import { Button } from '@/components/ui/Primitives';

/** What a message has put on record, with a way back */
export function MealReceipt({ ids }: { ids: string[] }) {
  const locale = useLocale();
  const logs = useHealthStore((s) => s.foodLogs);
  const sessions = useHealthStore((s) => s.fastingSessions);
  const undo = useHealthStore((s) => s.undoFoodBatch);
  const rows = logs.filter((f) => ids.includes(f.id));
  if (!rows.length) {
    return <p className="mt-2 text-xs text-ink-3">{tr(locale, '这餐已撤销或移除', 'Meal removed')}</p>;
  }
  const ended = sessions.find((s) => s.endedByFoodId && ids.includes(s.endedByFoodId));
  const total = sumMacros(rows);
  return (
    <section aria-label={tr(locale, '入账明细', 'Logged foods')} className="mt-3 space-y-2 text-xs tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="inline-flex items-center gap-1 text-leaf-t">
          <Check className="h-4 w-4" /> {tr(locale, '已经记上了', 'Logged')}
        </strong>
        <span className="text-ink-2">{rows[0].date}</span>
      </div>
      <div className="space-y-2 border-y border-line py-2">
        {rows.map((f) => (
          <div key={f.id} className="flex items-center justify-between gap-3">
            <span className="min-w-0 break-words">
              {f.eatenAt} {MEAL_LABEL[f.mealType][locale]} · {foodLabel(f, locale, true)}
              <span className="ml-1.5 text-ink-2">{servingText(f, locale)}</span>
            </span>
            <span className="shrink-0">{f.calories} kcal</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{total.calories} kcal · {tr(locale, '蛋白质', 'Protein')} {total.protein} g</strong>
        <Button size="sm" variant="subtle" onClick={() => undo(rows.map((f) => f.id))}>
          {tr(locale, '撤销这餐', 'Undo meal')}
        </Button>
      </div>
      {ended?.endAt && (
        <p className="text-leaf-t">{tr(locale, '断食结束于', 'Fast ended at')} {formatTime(ended.endAt)}</p>
      )}
    </section>
  );
}

/** What was found in photos or words, to be checked before it is put on record */
export function ActionConfirmCard({
  messageId,
  initialActions,
  committed,
  selectedDate,
  eatenAt,
  brief = false,
  onGhost,
  onLeave,
  onCommitted,
}: {
  messageId: string;
  initialActions: AiScreenshotExtraction;
  committed?: boolean;
  selectedDate: string;
  eatenAt?: string;
  /** Leave out how many and for when, where that has been said already */
  brief?: boolean;
  /** What the day would gain from what is ticked */
  onGhost?: (ghost: { kcal: number; protein: number } | null) => void;
  /** Called with the foods and where they are, right before they are put on record */
  onLeave?: (foods: { food: Macros; from: DOMRect }[]) => void;
  onCommitted: (msgId: string, selected: AiScreenshotExtraction | null, ids?: string[]) => void;
}) {
  const locale = useLocale();
  const commit = useHealthStore((s) => s.commitQuickLog);
  const addFoodBatch = useHealthStore((s) => s.addFoodBatch);
  const customFoods = useHealthStore((s) => s.customFoods);
  const addCustomFood = useHealthStore((s) => s.addCustomFood);
  const updateCustomFood = useHealthStore((s) => s.updateCustomFood);

  const [draft, setDraft] = useState<AiScreenshotExtraction>(initialActions);
  const [checkedFoodIdx, setCheckedFoodIdx] = useState<number[]>(() =>
    initialActions.foods.map((_, i) => i),
  );
  const [saveToCatalog, setSaveToCatalog] = useState(true);
  const [includeWeight, setIncludeWeight] = useState(Boolean(initialActions.weight));
  const [includeMeasurements, setIncludeMeasurements] = useState(Boolean(initialActions.measurements));
  const [includeSteps, setIncludeSteps] = useState(Boolean(initialActions.steps));
  const [includeEx, setIncludeEx] = useState(initialActions.exercises.length > 0);
  const [includeWater, setIncludeWater] = useState(Boolean(initialActions.waterMl));
  const [includeSleep, setIncludeSleep] = useState(Boolean(initialActions.sleep));

  const updateFoodGrams = (idx: number, newGrams: number) => {
    const safeG = Math.max(5, Math.min(3000, Math.round(newGrams)));
    setDraft((prev) => {
      const target = prev.foods[idx];
      if (!target) return prev;
      const ratio = safeG / Math.max(1, target.grams);
      const updated = {
        ...target,
        grams: safeG,
        servingLabel: `${safeG}g`,
        calories: Math.round(target.calories * ratio),
        protein: Number((target.protein * ratio).toFixed(1)),
        carbs: Number((target.carbs * ratio).toFixed(1)),
        fat: Number((target.fat * ratio).toFixed(1)),
        fiber: Number((target.fiber * ratio).toFixed(1)),
      };
      return {
        ...prev,
        foods: prev.foods.map((f, i) => (i === idx ? updated : f)),
      };
    });
  };

  const updateFoodMeal = (idx: number, mealType: MealType) => {
    setDraft((prev) => ({
      ...prev,
      foods: prev.foods.map((f, i) => (i === idx ? { ...f, mealType } : f)),
    }));
  };

  const totalSelected =
    checkedFoodIdx.length +
    (includeWeight && draft.weight ? 1 : 0) +
    (includeSteps && draft.steps ? 1 : 0) +
    (includeEx ? draft.exercises.length : 0) +
    (includeWater && draft.waterMl ? 1 : 0) +
    (includeSleep && draft.sleep ? 1 : 0) +
    (includeMeasurements && draft.measurements ? 1 : 0);

  const totalKcal = checkedFoodIdx.reduce((s, idx) => s + (draft.foods[idx]?.calories ?? 0), 0);
  const totalProtein = checkedFoodIdx.reduce((s, idx) => s + (draft.foods[idx]?.protein ?? 0), 0);

  const box = useRef<HTMLDivElement>(null);
  const ghost = useRef(onGhost);
  useEffect(() => { ghost.current = onGhost; }, [onGhost]);
  useEffect(() => {
    ghost.current?.(!committed && totalKcal > 0 ? { kcal: totalKcal, protein: totalProtein } : null);
  }, [committed, totalKcal, totalProtein]);
  useEffect(() => () => ghost.current?.(null), []);

  const handleCommit = () => {
    if (committed || totalSelected === 0) return;
    const picked = checkedFoodIdx.map((i) => draft.foods[i]).filter(Boolean);
    const rows = box.current!.querySelectorAll('[data-food]');
    onLeave?.(checkedFoodIdx.map((i) => ({ food: draft.foods[i], from: rows[i].getBoundingClientRect() })));
    if (saveToCatalog) {
      for (const f of picked) {
        if (f.grams <= 0) continue;
        const per100 = (v: number) => Number(((v * 100) / f.grams).toFixed(1));
        const food = {
          name: f.name,
          category: 'custom' as const,
          caloriesPer100g: Math.round(per100(f.calories)),
          proteinPer100g: per100(f.protein),
          carbsPer100g: per100(f.carbs),
          fatPer100g: per100(f.fat),
          fiberPer100g: per100(f.fiber),
          defaultServingName: f.servingLabel,
          defaultServingGrams: f.grams,
          tags: [],
        };
        // The same packet photographed twice should not end up in the list twice
        const known = customFoods.find((c) => c.name === f.name);
        if (known) updateCustomFood(known.id, food);
        else addCustomFood(food);
      }
    }
    const foods = picked.map((f) => ({ ...f, date: selectedDate, eatenAt }));
    if (foods.length === totalSelected) {
      onCommitted(messageId, null, addFoodBatch(foods));
      return;
    }
    // Keep a single v3 undo for cards that also include health metrics.
    commit({
      foods,
      weight:
        includeWeight && draft.weight
          ? [{ date: selectedDate, weightKg: draft.weight.weightKg, bodyFatPct: draft.weight.bodyFatPct, mood: draft.weight.mood ?? 'calm', note: draft.weight.note }]
          : [],
      measurement: includeMeasurements && draft.measurements ? [{ date: selectedDate, ...draft.measurements }] : [],
      steps: includeSteps && draft.steps ? [{ date: selectedDate, steps: draft.steps }] : [],
      exercises: includeEx
        ? draft.exercises.map((ex) => ({ date: selectedDate, name: ex.name, category: ex.category, durationMin: ex.durationMin, met: 5, caloriesBurned: ex.caloriesBurned }))
        : [],
      waterMl: includeWater && draft.waterMl ? [{ date: selectedDate, ml: draft.waterMl }] : [],
      sleep:
        includeSleep && draft.sleep
          ? [{ date: selectedDate, hours: draft.sleep.hours, quality: draft.sleep.quality, highSodium: draft.sleep.highSodium }]
          : [],
    });
    onCommitted(messageId, {
      ...draft, foods: picked,
      weight: includeWeight ? draft.weight : null,
      measurements: includeMeasurements ? draft.measurements : null,
      steps: includeSteps ? draft.steps : null,
      exercises: includeEx ? draft.exercises : [],
      waterMl: includeWater ? draft.waterMl : null,
      sleep: includeSleep ? draft.sleep : null,
    });
  };

  return (
    <div ref={box} className="@container mt-4 min-w-0 max-w-full text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!brief && <span className="font-semibold text-ink">{committed ? tr(locale, '已经记上了', 'Logged') : tr(locale, `要记的 ${totalSelected} 样`, `${totalSelected} to log`)} · {selectedDate} {draft.foods.length > 0 && eatenAt}</span>}
        {totalKcal > 0 && (
          <span className="text-ink-2">{tr(locale, `${totalKcal.toLocaleString()} 千卡，蛋白质 ${totalProtein.toFixed(0)} 克`, `${totalKcal.toLocaleString()} kcal, ${totalProtein.toFixed(0)} g protein`)}</span>
        )}
      </div>

      {/* Foods editable list */}
      {!committed && draft.needsFoodReview && draft.foods.length > 0 && (
        <p className="mt-2 text-xs text-brine-t">{tr(locale, '食物明细或份量不确定，请核对后再记。', 'Not sure about the foods or amounts. Check them before logging.')}</p>
      )}
      {draft.foods.length > 0 && (
        <div className="mt-2 divide-y divide-line border-y border-line">
          {draft.foods.map((f, idx) => {
            const checked = checkedFoodIdx.includes(idx);
            return (
              <div
                key={idx}
                data-food
                style={{ animationDelay: `${idx * 70}ms` }}
                className="row-in flex min-w-0 flex-col gap-2 py-2.5 @2xl:flex-row @2xl:items-center @2xl:justify-between"
              >
                <button
                  type="button"
                  disabled={committed}
                  onClick={() =>
                    setCheckedFoodIdx((prev) =>
                      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx],
                    )
                  }
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left disabled:cursor-default"
                >
                  <span
                    className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border-[1.5px] ${
                      checked
                        ? 'border-yolk bg-yolk text-on-yolk'
                        : 'border-line-2'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                  <span className="truncate font-medium text-ink">{f.name}</span>
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums sm:justify-end">
                  <select
                    disabled={committed}
                    value={f.mealType}
                    onChange={(e) => updateFoodMeal(idx, e.target.value as MealType)}
                    aria-label={tr(locale, `${f.name} 记到哪一餐`, `Meal for ${f.name}`)}
                    className="rounded-lg bg-ink/8 px-2 py-1 text-sm text-ink outline-none"
                  >
                    {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((m) => (
                      <option key={m} value={m}>{MEAL_LABEL[m][locale]}</option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1 rounded-lg bg-ink/8 px-2 py-1">
                    <input
                      type="number"
                      disabled={committed}
                      value={f.grams}
                      onChange={(e) => updateFoodGrams(idx, Number(e.target.value) || f.grams)}
                      aria-label={tr(locale, `${f.name} 克重`, `Grams of ${f.name}`)}
                      className="no-spinner w-12 bg-transparent text-right text-sm font-semibold text-ink outline-none"
                    />
                    <span className="text-xs text-ink-3">{tr(locale, '克', 'g')}</span>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
                    <span className="text-ink-2">{tr(locale, `蛋白质 ${f.protein}`, `${f.protein} g protein`)}</span>
                    <span className="w-12 text-right font-semibold text-ink">{f.calories}</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Other health metrics */}
      {(draft.weight || draft.measurements || draft.steps || draft.exercises.length > 0 || draft.waterMl || draft.sleep) && (
        <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {draft.measurements && (
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input type="checkbox" disabled={committed} checked={includeMeasurements}
                onChange={(e) => setIncludeMeasurements(e.target.checked)} />
              <span>{([
                [tr(locale, '腰围', 'Waist'), draft.measurements.waistCm],
                [tr(locale, '臀围', 'Hips'), draft.measurements.hipCm],
                [tr(locale, '胸围', 'Chest'), draft.measurements.chestCm],
                [tr(locale, '大腿围', 'Thigh'), draft.measurements.thighCm],
              ] as const).filter(([, cm]) => cm !== undefined).map(([label, cm]) => `${label} ${cm} cm`).join(' / ')}</span>
            </label>
          )}
          {draft.weight && (
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeWeight}
                onChange={(e) => setIncludeWeight(e.target.checked)}
                className=""
              />
              <span>
                {tr(locale, '体重', 'Weight')} <strong>{draft.weight.weightKg} kg</strong>
                {draft.weight.bodyFatPct ? tr(locale, `，体脂 ${draft.weight.bodyFatPct}%`, `, ${draft.weight.bodyFatPct}% fat`) : ''}
              </span>
            </label>
          )}
          {draft.steps && (
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeSteps}
                onChange={(e) => setIncludeSteps(e.target.checked)}
                className=""
              />
              <span>
                {tr(locale, '步数', 'Steps')} <strong>{draft.steps.toLocaleString()}</strong>
              </span>
            </label>
          )}
          {draft.exercises.length > 0 && (
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeEx}
                onChange={(e) => setIncludeEx(e.target.checked)}
                className=""
              />
              <span>
                {draft.exercises.map((e) => `${e.name} (${e.caloriesBurned}kcal)`).join(' / ')}
              </span>
            </label>
          )}
          {draft.waterMl && (
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeWater}
                onChange={(e) => setIncludeWater(e.target.checked)}
                className=""
              />
              <span>{tr(locale, '饮水', 'Water')} +{draft.waterMl} ml</span>
            </label>
          )}
          {draft.sleep && (
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeSleep}
                onChange={(e) => setIncludeSleep(e.target.checked)}
                className=""
              />
              <span>{tr(locale, `睡眠 ${draft.sleep.hours} 小时`, `Sleep ${draft.sleep.hours} h`)}</span>
            </label>
          )}
        </div>
      )}

      {!committed && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          {draft.foods.length > 0 ? (
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-ink-2">
              <input
                type="checkbox"
                checked={saveToCatalog}
                onChange={(e) => setSaveToCatalog(e.target.checked)}
                className=""
              />
              {tr(locale, '存下来，下次不用再拍', 'Keep these, so no photo next time')}
            </label>
          ) : (
            <span />
          )}
          <Button disabled={totalSelected === 0} onClick={handleCommit}>
            {tr(locale, '记上', 'Log')}
          </Button>
        </div>
      )}
    </div>
  );
}
