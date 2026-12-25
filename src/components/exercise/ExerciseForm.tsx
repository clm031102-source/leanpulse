import { useState } from 'react';
import { EXERCISE_PRESETS } from '@/data/exercisePresets';
import { tr } from '@/lib/i18n';
import { exerciseLabel } from '@/lib/labels';
import { workoutMinutes } from '@/lib/lifts';
import { estimateExerciseBurn } from '@/lib/nutrition';
import type { DayData } from '@/lib/useDayData';
import { STRENGTH } from '@/lib/workout';
import type { ExercisePreset, LiftEntry } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { cn } from '@/lib/cn';
import { Button, PanelTitle } from '@/components/ui/Primitives';
import { Tape } from '@/components/ui/Tape';
import { useLocale } from '@/lib/useLocale';
import { LiftEditor } from './LiftEditor';

export function ExerciseForm({ data }: { data: DayData }) {
  const locale = useLocale();
  const commit = useHealthStore((s) => s.commitQuickLog);
  const ratio = data.profile.exerciseEatBackRatio;
  const [preset, setPreset] = useState<ExercisePreset>(EXERCISE_PRESETS[0]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [lifts, setLifts] = useState<LiftEntry[]>([]);
  const [note, setNote] = useState('');
  const lifting = preset.id === STRENGTH.id;
  // Until the slider is moved, the time follows the number of sets
  const minutes = chosen ?? (lifting && lifts.length ? workoutMinutes(lifts) : preset.defaultMinutes);
  const kcal = estimateExerciseBurn(preset.met, data.weightKg, minutes);

  const save = () => {
    const entry = {
      date: data.date, name: preset.name, category: preset.category, durationMin: minutes,
      met: preset.met, caloriesBurned: kcal, notes: note.trim() || undefined,
    };
    const withSets = lifting && lifts.length > 0;
    commit({
      exercises: withSets && chosen === null && !note.trim() ? [] : [entry],
      lifts: withSets ? [{ date: data.date, lifts }] : [],
    });
    setNote('');
    setLifts([]);
    setChosen(null);
  };

  return (
    <section>
      <PanelTitle zh="记运动" en="Log exercise" />
      <div className="mt-3 flex flex-wrap gap-2">
        {EXERCISE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === preset.id}
            onClick={() => {
              setPreset(p);
              setChosen(null);
            }}
            className={cn('press cursor-pointer rounded-full px-4 py-2 text-sm', p.id === preset.id ? 'bg-ink text-canvas' : 'bg-ink/8 text-ink-2 hover:bg-ink/14 hover:text-ink')}
          >
            {exerciseLabel(p.name, locale)}
          </button>
        ))}
      </div>
      {lifting && (
        <div className="fade-in mt-5">
          <LiftEditor value={lifts} onChange={setLifts} date={data.date} />
        </div>
      )}
      <div className="mt-6 flex items-baseline justify-between">
        <span className="text-ink">
          <strong className="text-4xl font-bold leading-none">{minutes}</strong>
          <span className="ml-1.5 text-sm text-ink-2">
            {lifting && lifts.length > 0 && chosen === null ? tr(locale, '分钟，按组数估的', 'min, from the sets') : tr(locale, '分钟', 'min')}
          </span>
        </span>
        <span className="text-sm text-ink-2">{tr(locale, `约消耗 ${kcal} 千卡`, `about ${kcal} kcal`)}</span>
      </div>
      <div className="mt-3">
        <Tape min={5} max={180} step={5} gap={16} every={3} value={minutes} onChange={setChosen} label={tr(locale, '运动分钟数', 'Minutes')} text={tr(locale, `${minutes} 分钟`, `${minutes} min`)} mark={(v) => String(v)} />
      </div>
      <div className="mt-4 flex gap-2">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr(locale, '备注，可不填', 'Note, optional')} aria-label={tr(locale, '备注', 'Note')} className="lp-field h-10 min-w-0 flex-1 rounded-full px-4 text-sm" />
        <Button onClick={save}>{tr(locale, '记下来', 'Save')}</Button>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-3">
        {tr(
          locale,
          `运动消耗容易估高，所以只把其中 ${Math.round(ratio * 100)}% 加到今天能吃的量里。可以在“方案和数据”里改。`,
          `Exercise burn is easy to overestimate, so only ${Math.round(ratio * 100)}% is added to today's food. Change it under Plan & data.`,
        )}
      </p>
    </section>
  );
}
