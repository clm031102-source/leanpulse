import { beforeEach, describe, expect, it } from 'vitest';
import { EXERCISE_PRESETS } from '@/data/exercisePresets';
import { useHealthStore } from '@/store/useHealthStore';
import type { LiftEntry } from '@/types/health';

const state = useHealthStore.getState;
const DAY = '2026-12-24';
const bench = (kg: number, n = 3): LiftEntry => ({ id: 'bench-press', sets: Array.from({ length: n }, () => ({ kg, reps: 8 })) });
const squat: LiftEntry = { id: 'squat', sets: [{ kg: 80, reps: 5 }] };
const strength = EXERCISE_PRESETS.find((p) => p.id === 'strength-training')!;
const timed = (minutes: number) => ({ date: DAY, name: strength.name, category: strength.category, met: strength.met, durationMin: minutes, caloriesBurned: minutes * 6 });

describe('strength sessions', () => {
  beforeEach(() => state().resetToFreshProfile({ name: 'Test' }));

  it('puts everything lifted on one day into one session, in the order it was done', () => {
    state().commitQuickLog({ lifts: [{ date: DAY, lifts: [bench(60)] }] });
    state().commitQuickLog({ lifts: [{ date: DAY, lifts: [bench(55, 1), squat] }] });
    expect(state().exerciseLogs).toHaveLength(1);
    const [s] = state().exerciseLogs;
    expect(s.lifts!.map((l) => [l.id, l.sets.length])).toEqual([['bench-press', 4], ['squat', 1]]);
    // Five sets at about three minutes each
    expect(s.durationMin).toBe(15);
    expect(s.caloriesBurned).toBeGreaterThan(0);
    state().commitQuickLog({ lifts: [{ date: '2026-12-23', lifts: [squat] }] });
    expect(state().exerciseLogs).toHaveLength(2);
  });

  it('takes the time given afterwards instead of adding a second session', () => {
    state().commitQuickLog({ lifts: [{ date: DAY, lifts: [bench(60)] }] });
    state().commitQuickLog({ exercises: [timed(70)] });
    expect(state().exerciseLogs).toMatchObject([{ durationMin: 70, caloriesBurned: 420, lifts: [{ id: 'bench-press' }] }]);
    // More sets no longer change a time that was measured
    state().commitQuickLog({ lifts: [{ date: DAY, lifts: [squat] }] });
    expect(state().exerciseLogs[0].durationMin).toBe(70);
  });

  it('keeps two timed sessions apart', () => {
    state().commitQuickLog({ exercises: [timed(30)] });
    state().commitQuickLog({ exercises: [timed(40)] });
    expect(state().exerciseLogs).toHaveLength(2);
  });

  it('puts the session back the way it was on undo', () => {
    state().commitQuickLog({ lifts: [{ date: DAY, lifts: [bench(60)] }] });
    state().commitQuickLog({ lifts: [{ date: DAY, lifts: [squat] }] });
    state().toast!.undo!();
    expect(state().exerciseLogs).toMatchObject([{ durationMin: 9, lifts: [{ id: 'bench-press' }] }]);
    expect(state().exerciseLogs[0].lifts).toHaveLength(1);
  });

  it('edits a session as a whole, with a way back', () => {
    state().commitQuickLog({ lifts: [{ date: DAY, lifts: [bench(60)] }] });
    const id = state().exerciseLogs[0].id;
    state().updateExerciseLog(id, { durationMin: 50, autoMinutes: false, lifts: [bench(62.5)] });
    expect(state().exerciseLogs[0]).toMatchObject({ id, durationMin: 50, lifts: [{ sets: [{ kg: 62.5 }, {}, {}] }] });
    expect(state().exerciseLogs[0].updatedAt).toBeGreaterThan(0);
    state().toast!.undo!();
    expect(state().exerciseLogs[0]).toMatchObject({ durationMin: 9, lifts: [{ sets: [{ kg: 60 }, {}, {}] }] });
  });
});
