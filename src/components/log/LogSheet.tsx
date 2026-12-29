import { useState } from 'react';
import { minutesOfDay } from '@/lib/clock';
import { guessMealType } from '@/lib/dayClock';
import { formatDisplayDateLocalized, tr } from '@/lib/i18n';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { useDayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import type { LogMode, Sheet } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';
import { Modal, Segmented, TimeField } from '@/components/ui';
import { FoodsPane } from './FoodsPane';
import { MovePane } from './MovePane';
import { SayPane } from './SayPane';
import { WeightPane } from './WeightPane';

const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export interface MealSlot {
  meal: MealType;
  /** Minute of the day the food was eaten, when the person has said so */
  time: number | null;
}

/**
 * The one place to log anything. Four ways in, side by side: say it, pick it from the food
 * list, a workout, the scale. Food goes to the meal and time shown at the top.
 */
export function LogSheet({ open, preset, onClose }: { open: boolean; preset: Extract<Sheet, { kind: 'log' }>; onClose: () => void }) {
  const locale = useLocale();
  const data = useDayData();
  const [mode, setMode] = useState<LogMode>(preset.mode);
  const [mealPick, setMealPick] = useState<MealType | null>(preset.mealType ?? null);
  const [time, setTime] = useState<number | null>(preset.minutes ?? null);

  const nowMinutes = data.isToday ? minutesOfDay(data.now) : null;
  const meal: MealType = mealPick ?? guessMealType(time ?? nowMinutes ?? 720);
  const slot: MealSlot = { meal, time };
  const food = mode === 'say' || mode === 'foods';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr(locale, '记一笔', 'Log')}
      subtitle={formatDisplayDateLocalized(data.date, data.today, locale)}
      maxWidth="max-w-xl"
      header={
        <Segmented<LogMode>
          size="md"
          className="flex w-full [&>button]:flex-1"
          label={tr(locale, '记什么', 'What to log')}
          value={mode}
          onChange={setMode}
          options={[
            { id: 'say', label: tr(locale, '说一句', 'Say it') },
            { id: 'foods', label: tr(locale, '食物库', 'Food list') },
            { id: 'move', label: tr(locale, '运动', 'Exercise') },
            { id: 'weight', label: tr(locale, '体重', 'Weight') },
          ]}
        />
      }
    >
      {food && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Segmented
            label={tr(locale, '记到哪一餐', 'Which meal')}
            value={meal}
            onChange={setMealPick}
            options={MEALS.map((m) => ({ id: m, label: tr(locale, MEAL_LABEL[m].zh, MEAL_LABEL[m].en) }))}
          />
          <label className="flex h-9 items-center gap-2 rounded-full bg-ink/8 px-3.5 text-xs text-ink-2">
            {tr(locale, '时间', 'Time')}
            <TimeField
              minutes={time ?? nowMinutes}
              label={tr(locale, '吃的时间', 'Time eaten')}
              onCommit={(m) => {
                setTime(m);
                if (preset.mealType === undefined) setMealPick(guessMealType(m));
              }}
              className="w-11 text-xs font-semibold text-ink"
            />
          </label>
        </div>
      )}
      <div key={mode} className="fade-in">
        {mode === 'say' && <SayPane data={data} slot={slot} startMinutes={preset.minutes ?? nowMinutes} initialText={preset.text} onDone={onClose} onBrowse={() => setMode('foods')} />}
        {mode === 'foods' && <FoodsPane date={data.date} slot={slot} onDone={onClose} />}
        {mode === 'move' && <MovePane data={data} onDone={onClose} />}
        {mode === 'weight' && <WeightPane date={data.date} onDone={onClose} />}
      </div>
    </Modal>
  );
}
