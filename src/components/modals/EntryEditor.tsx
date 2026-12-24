import { useMemo, useState } from 'react';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { toHhMm } from '@/lib/clock';
import { toLocalIsoDate } from '@/lib/date';
import { foodMinutes } from '@/lib/dayClock';
import { tr } from '@/lib/i18n';
import { exerciseLabel } from '@/lib/labels';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { workoutMinutes } from '@/lib/lifts';
import { estimateExerciseBurn, scaleFoodMacros } from '@/lib/nutrition';
import { useDayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { isStrength } from '@/lib/workout';
import type { ExerciseLogEntry, FoodLogEntry, MealType } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { LiftEditor } from '@/components/exercise/LiftEditor';
import { NearFoods } from '@/components/food/NearFoods';
import { NumberField } from '@/components/ui/NumberField';
import { Button, Modal, Segmented } from '@/components/ui/Primitives';
import { TimeField } from '@/components/ui/TimeField';

/** Everything about one past entry, in one place */
export function EntryEditor() {
  const editing = useHealthStore((s) => s.editing);
  const food = useHealthStore((s) => (s.editing?.kind === 'food' ? s.foodLogs.find((f) => f.id === s.editing!.id) : undefined));
  const exercise = useHealthStore((s) => (s.editing?.kind === 'exercise' ? s.exerciseLogs.find((e) => e.id === s.editing!.id) : undefined));
  if (food) return <FoodEditor key={editing!.id} entry={food} />;
  if (exercise) return <ExerciseEditor key={editing!.id} entry={exercise} />;
  return null;
}

function DayField({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const locale = useLocale();
  return (
    <label className="block text-xs text-ink-2">
      {tr(locale, '哪一天', 'Day')}
      <input
        type="date"
        required
        max={toLocalIsoDate()}
        value={value}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="lp-field mt-1 block h-11 w-full rounded-xl px-3 text-base"
      />
    </label>
  );
}

function FoodEditor({ entry }: { entry: FoodLogEntry }) {
  const locale = useLocale();
  const close = () => useHealthStore.getState().setEditing(null);
  const update = useHealthStore((s) => s.updateFoodLog);
  const remove = useHealthStore((s) => s.deleteFoodLog);
  const customFoods = useHealthStore((s) => s.customFoods);
  const catalog = useMemo(() => [...customFoods, ...BUILTIN_FOODS], [customFoods]);
  const [draft, setDraft] = useState(entry);
  const [timeTouched, setTimeTouched] = useState(false);
  const set = (patch: Partial<FoodLogEntry>) => setDraft((d) => ({ ...d, ...patch }));

  /** The numbers follow the weight, from whatever they are now */
  const setGrams = (grams: number) => {
    const k = grams / (draft.grams || 1);
    const r = (n: number) => Math.round(n * k * 10) / 10;
    set({
      grams, servingLabel: `${grams}g`, calories: Math.round(draft.calories * k),
      protein: r(draft.protein), carbs: r(draft.carbs), fat: r(draft.fat), fiber: r(draft.fiber),
    });
  };

  const save = () => {
    const { name, foodId, grams, servingLabel, calories, protein, carbs, fat, fiber, mealType, date, eatenAt } = draft;
    update(entry.id, {
      name: name.trim() || entry.name, foodId, grams, servingLabel, calories, protein, carbs, fat, fiber, mealType, date,
      // Moving it to another meal moves it on the dial too, unless a time was set by hand
      eatenAt: timeTouched || (mealType === entry.mealType && date === entry.date) ? eatenAt : undefined,
    });
    close();
  };

  return (
    <Modal open onClose={close} title={tr(locale, '改这条', 'Edit entry')} maxWidth="max-w-lg">
      <label className="block text-xs text-ink-2">
        {tr(locale, '吃的什么', 'Food')}
        <input value={draft.name} onChange={(e) => set({ name: e.target.value })} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base" />
      </label>
      <NearFoods
        said={draft.name}
        catalog={catalog}
        current={catalog.find((f) => f.id === draft.foodId)}
        kcalOf={(f) => scaleFoodMacros(f, draft.grams).calories}
        onPick={(f) => set({ foodId: f.id, ...scaleFoodMacros(f, draft.grams) })}
      />
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <NumberField label={tr(locale, '重量', 'Weight')} suffix="g" min={0.1} max={5000} value={draft.grams} onCommit={(v) => v && setGrams(v)} />
        <NumberField label={tr(locale, '热量', 'Calories')} suffix="kcal" min={0} max={9000} value={draft.calories} onCommit={(v) => v !== null && set({ calories: Math.round(v) })} />
        <NumberField label={tr(locale, '蛋白质', 'Protein')} suffix="g" min={0} max={500} value={draft.protein} onCommit={(v) => v !== null && set({ protein: v })} />
        <NumberField label={tr(locale, '碳水', 'Carbs')} suffix="g" min={0} max={1000} value={draft.carbs} onCommit={(v) => v !== null && set({ carbs: v })} />
        <NumberField label={tr(locale, '脂肪', 'Fat')} suffix="g" min={0} max={500} value={draft.fat} onCommit={(v) => v !== null && set({ fat: v })} />
        <DayField value={draft.date} onChange={(date) => set({ date })} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Segmented<MealType>
          label={tr(locale, '哪一餐', 'Meal')}
          value={draft.mealType}
          onChange={(mealType) => set({ mealType })}
          options={(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((m) => ({ id: m, label: tr(locale, MEAL_LABEL[m].zh, MEAL_LABEL[m].en) }))}
        />
        <label className="flex h-9 items-center gap-2 rounded-full bg-ink/8 px-3.5 text-xs text-ink-2">
          {tr(locale, '时间', 'Time')}
          <TimeField
            minutes={timeTouched || (draft.mealType === entry.mealType && draft.date === entry.date) ? foodMinutes(draft).minutes : null}
            label={tr(locale, '吃的时间', 'Time eaten')}
            onCommit={(m) => {
              set({ eatenAt: toHhMm(m) });
              setTimeTouched(true);
            }}
            className="w-11 text-xs font-semibold text-ink"
          />
        </label>
      </div>
      <Actions
        onDelete={() => {
          close();
          remove(entry.id);
        }}
        onSave={save}
      />
    </Modal>
  );
}

function ExerciseEditor({ entry }: { entry: ExerciseLogEntry }) {
  const locale = useLocale();
  const { weightKg } = useDayData();
  const close = () => useHealthStore.getState().setEditing(null);
  const update = useHealthStore((s) => s.updateExerciseLog);
  const remove = useHealthStore((s) => s.deleteExerciseLog);
  const [draft, setDraft] = useState(entry);
  const set = (patch: Partial<ExerciseLogEntry>) => setDraft((d) => ({ ...d, ...patch }));
  const setMinutes = (durationMin: number, autoMinutes: boolean) => ({
    durationMin, autoMinutes: autoMinutes || undefined, caloriesBurned: estimateExerciseBurn(entry.met, weightKg, durationMin),
  });

  return (
    <Modal open onClose={close} title={tr(locale, '改这次运动', 'Edit workout')} subtitle={exerciseLabel(entry.name, locale)} maxWidth="max-w-lg">
      {isStrength(entry) && (
        <div className="mb-5">
          <LiftEditor value={draft.lifts ?? []} date={draft.date} onChange={(lifts) => set({ lifts: lifts.length ? lifts : undefined, ...(draft.autoMinutes ? setMinutes(workoutMinutes(lifts), true) : {}) })} />
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <NumberField label={tr(locale, '时长', 'Duration')} suffix={tr(locale, '分钟', 'min')} min={1} max={600} value={draft.durationMin} onCommit={(v) => v && set(setMinutes(Math.round(v), false))} />
        <NumberField label={tr(locale, '消耗', 'Burned')} suffix="kcal" min={0} max={5000} value={draft.caloriesBurned} onCommit={(v) => v !== null && set({ caloriesBurned: Math.round(v) })} />
        <DayField value={draft.date} onChange={(date) => set({ date })} />
        <label className="col-span-2 block text-xs text-ink-2 sm:col-span-3">
          {tr(locale, '备注，可不填', 'Note, optional')}
          <input value={draft.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base" />
        </label>
      </div>
      <Actions
        onDelete={() => {
          close();
          remove(entry.id);
        }}
        onSave={() => {
          const { durationMin, autoMinutes, caloriesBurned, date, lifts, notes } = draft;
          update(entry.id, { durationMin, autoMinutes, caloriesBurned, date, lifts, notes: notes?.trim() || undefined });
          close();
        }}
      />
    </Modal>
  );
}

function Actions({ onDelete, onSave }: { onDelete: () => void; onSave: () => void }) {
  const locale = useLocale();
  return (
    <div className="mt-6 flex items-center justify-between">
      <Button variant="ghost" className="-ml-4 hover:bg-chili/14 hover:text-chili-t" onClick={onDelete}>{tr(locale, '删掉', 'Delete')}</Button>
      <Button size="lg" onClick={onSave}>{tr(locale, '保存', 'Save')}</Button>
    </div>
  );
}
