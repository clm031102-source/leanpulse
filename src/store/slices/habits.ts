import { removeWithUndo, uid } from '../helpers';
import type { HabitSlice, SliceTools } from '../types';

export function createHabitSlice(tools: SliceTools): HabitSlice {
  const { set, get, say, toast } = tools;
  return {
    toggleHabitCheckIn: (date, habitId) => {
      const existing = get().habitCheckIns[date] ?? [];
      const willCheck = !existing.includes(habitId);
      const next = willCheck ? [...existing, habitId] : existing.filter((id) => id !== habitId);
      set((s) => ({ habitCheckIns: { ...s.habitCheckIns, [date]: next } }));
      return willCheck;
    },

    addHabit: (habit) =>
      set((s) => ({
        habits: [...s.habits, { ...habit, id: uid('hab') }],
        toast: toast(say(`加上了“${habit.name}”`, `Added “${habit.name}”`)),
      })),

    // Check-ins point at the habit by id, so an undone delete brings back the same habit
    deleteHabit: (habitId) =>
      removeWithUndo(tools, 'habits', habitId, null, say('习惯删掉了，打过的卡还在', 'Habit removed. Past check-ins are kept')),
  };
}
