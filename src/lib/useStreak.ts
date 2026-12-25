import { useEffect, useMemo, useRef } from 'react';
import { computeHabitStreakStats, type HabitStreakStats } from '@/lib/nutrition';
import { useCheckIns } from '@/lib/useCheckIns';
import { useHealthStore } from '@/store/useHealthStore';

/** Days in a row up to today, from everything on record */
export function useStreak(today: string): HabitStreakStats {
  const habits = useHealthStore((s) => s.habits);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const passes = useHealthStore((s) => s.streakFreezeDates);
  const { all: checkIns } = useCheckIns();
  return useMemo(() => computeHabitStreakStats(habits, checkIns, foodLogs, waterLogs, passes, today), [habits, checkIns, foodLogs, waterLogs, passes, today]);
}

/** Calls `up` when something that was just logged by hand makes today count */
export function useStreakUp(days: number, today: string, up: (days: number, toastId: string) => void) {
  const toast = useHealthStore((s) => s.toast);
  const was = useRef({ days, today });
  const tell = useRef(up);
  useEffect(() => { tell.current = up; });
  useEffect(() => {
    const before = was.current;
    was.current = { days, today };
    if (toast?.undo && before.today === today && days === before.days + 1 && days > 1) tell.current(days, toast.id);
  }, [days, today, toast]);
}
