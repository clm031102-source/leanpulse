import { useMemo } from 'react';
import { useHealthStore } from '@/store/useHealthStore';

/** Habits that are still in use */
export function useActiveHabits() {
  const habits = useHealthStore((s) => s.habits);
  return useMemo(() => habits.filter((h) => !h.archived), [habits]);
}
