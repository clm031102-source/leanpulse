import { useState } from 'react';
import { EXERCISE_PRESETS } from '@/data/exercisePresets';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { exerciseLabel } from '@/lib/labels';
import { estimateExerciseBurn } from '@/lib/nutrition';
import type { DayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import type { ExercisePreset } from '@/types/health';
import { Button, Num, Slider } from '@/components/ui';

/** A workout: what it was and how long. The burn is an estimate from body weight. */
export function MovePane({ data, onDone }: { data: DayData; onDone: () => void }) {
  const locale = useLocale();
  const addExerciseLog = useHealthStore((s) => s.addExerciseLog);
  const ratio = data.profile.exerciseEatBackRatio;
  const [preset, setPreset] = useState<ExercisePreset>(EXERCISE_PRESETS[0]);
  const [minutes, setMinutes] = useState(EXERCISE_PRESETS[0].defaultMinutes);
  const [note, setNote] = useState('');
  const kcal = estimateExerciseBurn(preset.met, data.weightKg, minutes);

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {EXERCISE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === preset.id}
            onClick={() => {
              setPreset(p);
              setMinutes(p.defaultMinutes);
            }}
            className={cn('lp-press cursor-pointer rounded-full px-4 py-2 text-sm', p.id === preset.id ? 'bg-ink text-canvas' : 'bg-ink/8 text-ink-2 hover:bg-ink/14 hover:text-ink')}
          >
            {exerciseLabel(p.name, locale)}
          </button>
        ))}
      </div>
      <div className="mt-7 flex items-baseline justify-between">
        <span className="text-ink">
          <strong className="text-[52px] font-extrabold leading-none tabular-nums tracking-tight">{minutes}</strong>
          <span className="ml-1.5 text-sm text-ink-2">{tr(locale, '分钟', 'min')}</span>
        </span>
        <span className="text-sm text-ink-2">
          {tr(locale, '约消耗 ', 'about ')}
          <Num value={kcal} className="font-semibold text-ink" />
          {tr(locale, ' 千卡', ' kcal')}
        </span>
      </div>
      <Slider min={5} max={180} step={5} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} aria-label={tr(locale, '运动分钟数', 'Minutes')} className="mt-3 w-full" />
      <div className="mt-5 flex gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={tr(locale, '备注，可不填', 'Note, optional')}
          aria-label={tr(locale, '备注', 'Note')}
          className="lp-field h-12 min-w-0 flex-1 rounded-full px-4 text-base"
        />
        <Button
          size="lg"
          onClick={() => {
            addExerciseLog({
              date: data.date, name: preset.name, category: preset.category, durationMin: minutes,
              met: preset.met, caloriesBurned: kcal, notes: note.trim() || undefined,
            });
            onDone();
          }}
        >
          {tr(locale, '记下来', 'Save')}
        </Button>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-ink-3">
        {tr(
          locale,
          `运动消耗容易估高，所以只把其中 ${Math.round(ratio * 100)}% 加到当天能吃的量里。可以在“我的”里改。`,
          `Exercise burn is easy to overestimate, so only ${Math.round(ratio * 100)}% is added to the day's food. Change it under Me.`,
        )}
      </p>
    </div>
  );
}
