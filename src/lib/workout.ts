import { EXERCISE_PRESETS } from '@/data/exercisePresets';
import { mergeLifts, workoutMinutes } from '@/lib/lifts';
import { estimateExerciseBurn } from '@/lib/nutrition';
import type { ExerciseLogEntry, HealthDataState, LiftEntry } from '@/types/health';

export type NewExercise = Omit<ExerciseLogEntry, 'id' | 'timestamp'>;
export interface LiftedOn {
  date: string;
  lifts: LiftEntry[];
}

export const STRENGTH = EXERCISE_PRESETS.find((p) => p.id === 'strength-training')!;
export const isStrength = (e: Pick<ExerciseLogEntry, 'name'>) => e.name === STRENGTH.name;

function weightOn(state: HealthDataState, date: string): number {
  const logs = state.weightLogs.filter((w) => w.date <= date);
  const last = logs.sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1)).at(-1);
  return last?.weightKg ?? state.profile.startWeightKg;
}

export interface TrainingPlan {
  /** Entries to add as they are */
  plain: NewExercise[];
  /** Strength sessions to add, or to put in place of `prev` */
  sessions: { prev?: ExerciseLogEntry; next: NewExercise }[];
}

/**
 * Lifts are typed one at a time while training, and the time is often only known at the end.
 * All of that is one session a day: sets join it, and a time given later replaces the guess.
 */
export function planTraining(state: HealthDataState, exercises: NewExercise[], lifted: LiftedOn[]): TrainingPlan {
  const plain: NewExercise[] = [];
  const timed = new Map<string, NewExercise>();
  const openOn = (date: string) => {
    const that = state.exerciseLogs.filter((e) => e.date === date && isStrength(e));
    return that.find((e) => e.lifts?.length) ?? that[0];
  };
  for (const e of exercises) {
    const joins = isStrength(e) && !timed.has(e.date) && (lifted.some((l) => l.date === e.date) || openOn(e.date)?.autoMinutes);
    if (joins) timed.set(e.date, e);
    else plain.push(e);
  }

  const sessions = [...new Set([...lifted.map((l) => l.date), ...timed.keys()])].map((date) => {
    const prev = openOn(date);
    const given = timed.get(date);
    const lifts = mergeLifts(prev?.lifts ?? [], lifted.filter((l) => l.date === date).flatMap((l) => l.lifts));
    const measured = given ?? (prev && !prev.autoMinutes ? prev : undefined);
    const durationMin = measured?.durationMin ?? workoutMinutes(lifts);
    const base: NewExercise = prev ?? { date, name: STRENGTH.name, category: STRENGTH.category, met: STRENGTH.met, durationMin, caloriesBurned: 0 };
    return {
      prev,
      next: {
        ...base,
        notes: given?.notes ?? base.notes,
        durationMin,
        caloriesBurned: measured?.caloriesBurned ?? estimateExerciseBurn(STRENGTH.met, weightOn(state, date), durationMin),
        autoMinutes: !measured,
        lifts,
      },
    };
  });
  return { plain, sessions };
}
