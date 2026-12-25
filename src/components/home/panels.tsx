import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { DialMeal } from '@/lib/dayClock';
import { shortFoodName } from '@/lib/foodNames';
import { tr } from '@/lib/i18n';
import { exerciseLabel } from '@/lib/labels';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { estimateExerciseBurn } from '@/lib/nutrition';
import type { DayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { usualMoves } from '@/lib/usualMoves';
import { useHealthStore } from '@/store/useHealthStore';
import { FoodRow } from '@/components/today/DayTimeline';
import { Button } from '@/components/ui/Primitives';
import { Tape } from '@/components/ui/Tape';
import { TimeField } from '@/components/ui/TimeField';

/** Every panel has its name on the left and the way out on the right */
export function PanelHead({ title, aside, onClose }: { title: string; aside?: React.ReactNode; onClose: () => void }) {
  const locale = useLocale();
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="font-display text-[26px] leading-tight text-ink">{title}</h2>
      <div className="flex items-center gap-1 text-sm text-ink-2">
        {aside}
        <button type="button" onClick={onClose} aria-label={tr(locale, '收起', 'Close')} className="press -mr-2 cursor-pointer rounded-full p-2 text-ink-2 hover:bg-ink/8 hover:text-ink">
          <X className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

/** One meal of the ring, with everything in it */
export function MealPanel({ meal, data, onClose }: { meal: DialMeal; data: DayData; onClose: () => void }) {
  const locale = useLocale();
  const setFoodTime = useHealthStore((s) => s.setFoodTime);
  const openQuickLog = useHealthStore((s) => s.openQuickLog);
  const addMealTemplate = useHealthStore((s) => s.addMealTemplate);
  const name = MEAL_LABEL[meal.mealType];
  return (
    <div>
      <PanelHead
        title={tr(locale, name.zh, name.en)}
        onClose={onClose}
        aside={
          <TimeField
            minutes={meal.minutes}
            onCommit={(m) => setFoodTime(meal.items.map((i) => i.id), m)}
            label={tr(locale, `${name.zh}的时间`, `Time of ${name.en}`)}
            title={meal.estimated ? tr(locale, '时间是估的，点这里改', 'Estimated time. Click to change') : tr(locale, '点一下改时间', 'Click to change')}
            className="h-8 w-14 cursor-pointer rounded-full bg-ink/8 text-center text-sm text-ink hover:bg-ink/14"
          />
        }
      />
      <p className="mt-1 text-sm tabular-nums text-ink-2">
        {tr(
          locale,
          `${Math.round(meal.calories)} 千卡，蛋白质 ${Math.round(meal.protein)} 克，碳水 ${Math.round(meal.carbs)} 克，脂肪 ${Math.round(meal.fat)} 克`,
          `${Math.round(meal.calories)} kcal, ${Math.round(meal.protein)} g protein, ${Math.round(meal.carbs)} g carbs, ${Math.round(meal.fat)} g fat`,
        )}
      </p>
      <ul className="-mx-2 mt-2 max-h-[34vh] overflow-y-auto lg:max-h-none">
        {meal.items.map((i) => <FoodRow key={i.id} item={i} />)}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="subtle" onClick={() => openQuickLog({ mealType: meal.mealType, minutes: data.when === 'ahead' ? undefined : meal.minutes })}>{tr(locale, '再加一样', 'Add to it')}</Button>
        <Button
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
      </div>
    </div>
  );
}

export function StepsPanel({ data, onDraft, onClose }: { data: DayData; onDraft: (steps: number | null) => void; onClose: () => void }) {
  const locale = useLocale();
  const now = useHealthStore((s) => s.dailySteps[data.date] ?? 0);
  const setSteps = useHealthStore((s) => s.setStepsForDate);
  const addExercise = useHealthStore((s) => s.addExerciseLog);
  const logs = useHealthStore((s) => s.exerciseLogs);
  const moves = useMemo(() => usualMoves(logs, data.date), [logs, data.date]);
  const [text, setText] = useState(String(now || 5000));
  const value = Math.min(100_000, Number(text) || 0);
  const change = (v: number) => {
    setText(String(v));
    onDraft(v);
  };
  const save = () => {
    setSteps(data.date, value);
    onClose();
  };
  return (
    <div>
      <PanelHead title={tr(locale, '走动和运动', 'Steps and exercise')} onClose={onClose} />
      <input
        type="text" inputMode="numeric" value={text && Number(text).toLocaleString('en-US')}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const t = e.target.value.replace(/[^\d]/g, '').slice(0, 6);
          setText(t);
          onDraft(Number(t) || 0);
        }}
        onKeyDown={(e) => e.key === 'Enter' && save()}
        aria-label={tr(locale, '这天的步数', 'Steps this day')}
        className="lp-inline mt-1 block w-full bg-transparent text-center text-[56px] font-extrabold leading-none tabular-nums tracking-tight text-ink outline-none"
      />
      <p className="mb-3 mt-1.5 text-center text-sm text-ink-2">
        {value >= data.profile.stepTarget
          ? tr(locale, '今天走够了。', 'That is your goal for the day.')
          : tr(locale, `离 ${data.profile.stepTarget.toLocaleString()} 还差 ${(data.profile.stepTarget - value).toLocaleString()} 步`, `${(data.profile.stepTarget - value).toLocaleString()} to go to ${data.profile.stepTarget.toLocaleString()}`)}
      </p>
      <Tape
        value={value} min={0} max={30_000} step={100} gap={7}
        label={tr(locale, '滑动选步数', 'Slide to set the steps')} text={value.toLocaleString()}
        mark={(v) => tr(locale, v === 0 ? '0' : v % 10_000 === 0 ? `${v / 10_000} 万` : `${v / 1000} 千`, `${v / 1000}k`)}
        onChange={change}
      />
      <Button size="lg" className="mt-3 w-full" onClick={save}>{tr(locale, '记下来', 'Save')}</Button>
      <p className="mt-4 text-sm text-ink-2">{tr(locale, '做了运动，点一下就记上', 'Worked out? One tap logs it')}</p>
      <div className="tokens no-scrollbar !mt-2">
        {moves.map((m) => (
          <button
            key={m.name} type="button" className="token"
            onClick={() => {
              addExercise({
                date: data.date, name: m.name, category: m.category, durationMin: m.minutes, met: m.met,
                caloriesBurned: estimateExerciseBurn(m.met, data.weightKg, m.minutes),
              });
              onClose();
            }}
          >
            <span className="day-bar !h-[22px] !w-2" aria-hidden="true" />
            {exerciseLabel(m.name, locale)}
            <span className="tabular-nums text-ink-2">{tr(locale, `${m.minutes} 分钟`, `${m.minutes} min`)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function SleepPanel({ data, onDraft, onClose }: { data: DayData; onDraft: (hours: number | null) => void; onClose: () => void }) {
  const locale = useLocale();
  const sleep = useHealthStore((s) => s.sleepLogs.find((x) => x.date === data.date));
  const upsert = useHealthStore((s) => s.upsertSleepLog);
  const [hours, setHours] = useState(sleep?.hours ?? 7.5);
  const [salty, setSalty] = useState(sleep?.highSodium ?? false);
  const night = tr(locale, data.isToday ? '昨晚' : '前一晚', 'last night');
  return (
    <div>
      <PanelHead title={tr(locale, data.isToday ? '昨晚睡了' : '前一晚睡了', 'Slept')} onClose={onClose} />
      <p className="mt-1 text-center text-[56px] font-extrabold leading-none tabular-nums tracking-tight text-ink">
        {hours}<span className="ml-2 text-sm font-medium tracking-normal text-ink-2">{tr(locale, '小时', 'hours')}</span>
      </p>
      <p className="mb-3 mt-1.5 text-center text-sm text-ink-2">
        {hours >= 7 ? tr(locale, '睡够了，胃口也会稳一些。', 'Enough sleep keeps the appetite steady.') : tr(locale, '睡得少的第二天更容易饿，不是你意志力差。', 'Short nights make people hungrier. It is not a lack of will.')}
      </p>
      <Tape
        value={hours} min={2} max={14} step={0.1} gap={8}
        label={tr(locale, '滑动选睡了多久', 'Slide to set the hours slept')} text={tr(locale, `${hours} 小时`, `${hours} hours`)}
        mark={(v) => String(v)}
        onChange={(v) => { setHours(v); onDraft(v); }}
      />
      <div className="mt-3 flex gap-2">
        <button
          type="button" aria-pressed={salty} onClick={() => setSalty((v) => !v)}
          title={tr(locale, '吃咸了第二天会多存一些水，标记后趋势页不会把它当成长胖', 'Salty food holds water. Flagging it keeps the trend from reading it as fat')}
          className={cn('press h-12 cursor-pointer rounded-full px-4 text-sm font-medium', salty ? 'bg-brine/22 text-brine-t' : 'bg-ink/8 text-ink-2 hover:bg-ink/14')}
        >
          {tr(locale, `${night}吃得咸${salty ? '' : '？'}`, `Salty dinner${salty ? '' : '?'}`)}
        </button>
        <Button
          size="lg" className="flex-1"
          onClick={() => {
            upsert({ date: data.date, hours, quality: hours >= 7 ? 5 : hours >= 6 ? 4 : 2, highSodium: salty });
            onClose();
          }}
        >
          {tr(locale, '记下来', 'Save')}
        </Button>
      </div>
    </div>
  );
}
