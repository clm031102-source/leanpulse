import { useMemo } from 'react';
import { autoCheckIns, withAuto } from '@/lib/autoHabits';
import { useHealthStore } from '@/store/useHealthStore';

type Inputs = Parameters<typeof autoCheckIns>[0];
let last: { from: Inputs; auto: Record<string, string[]> } | null = null;

/** The shell, the day page and the habits page ask at the same time; work it out once */
function shared(from: Inputs): Record<string, string[]> {
  if (!last || (Object.keys(from) as (keyof Inputs)[]).some((k) => last!.from[k] !== from[k])) last = { from, auto: autoCheckIns(from) };
  return last.auto;
}

/** Habits done each day: ticked by hand, plus the ones the log answers itself */
export function useCheckIns(): { all: Record<string, string[]>; auto: Record<string, string[]> } {
  const profile = useHealthStore((s) => s.profile);
  const habits = useHealthStore((s) => s.habits);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const dailySteps = useHealthStore((s) => s.dailySteps);
  const sleepLogs = useHealthStore((s) => s.sleepLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const byHand = useHealthStore((s) => s.habitCheckIns);
  const auto = useMemo(
    () => shared({ profile, habits, foodLogs, waterLogs, dailySteps, sleepLogs, weightLogs }),
    [profile, habits, foodLogs, waterLogs, dailySteps, sleepLogs, weightLogs],
  );
  const all = useMemo(() => withAuto(byHand, auto), [byHand, auto]);
  return { all, auto };
}
