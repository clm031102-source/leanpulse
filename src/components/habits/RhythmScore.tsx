import { tr } from '@/lib/i18n';
import { computeDailyVitalityScore } from '@/lib/nutrition';
import { useCheckIns } from '@/lib/useCheckIns';
import type { DayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';

/** How the day scores so far, and what the points are made of */
export function RhythmScore({ data }: { data: DayData }) {
  const locale = useLocale();
  const steps = useHealthStore((s) => s.dailySteps[data.date] ?? 0);
  const habits = useHealthStore((s) => s.habits);
  const done = useCheckIns().all[data.date];
  const activeHabits = habits.filter((h) => !h.archived);
  const v = computeDailyVitalityScore({
    consumedCalories: data.macros.calories,
    targetCalories: data.plan.targetCalories,
    consumedProtein: data.macros.protein,
    targetProtein: data.plan.proteinG,
    waterMl: data.waterMl,
    waterTargetMl: data.profile.waterTargetMl,
    steps,
    stepTarget: data.profile.stepTarget,
    exerciseMinutes: data.exercises.reduce((s, e) => s + e.durationMin, 0),
    completedHabits: activeHabits.filter((h) => done?.includes(h.id)).length,
    totalActiveHabits: activeHabits.length,
  });
  const parts = [
    { zh: '热量', en: 'Energy', v: v.calorieScore, max: 30 },
    { zh: '蛋白质', en: 'Protein', v: v.proteinScore, max: 25 },
    { zh: '喝水', en: 'Water', v: v.hydrationScore, max: 15 },
    { zh: '活动', en: 'Move', v: v.movementScore, max: 15 },
    { zh: '习惯', en: 'Habits', v: v.habitScore, max: 15 },
  ];
  return (
    <div className="border-t border-line-2 pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-ink-2">{tr(locale, data.isToday ? '到现在的节律分' : '节律分', data.isToday ? 'Score so far' : 'Score')}</span>
        <span className="text-ink">
          <strong className="text-[22px] font-bold leading-none">{v.total}</strong>
          <span className="ml-1.5 text-xs text-ink-3">/ 100</span>
        </span>
      </div>
      <div className="mt-3 flex gap-1.5">
        {parts.map((p) => (
          <div key={p.zh} style={{ flex: p.max }} title={`${p.v} / ${p.max}`}>
            <div className="h-2 overflow-hidden rounded-full bg-ink/10">
              <div className="h-full rounded-full bg-ink-2 transition-[width] duration-700" style={{ width: `${(p.v / p.max) * 100}%` }} />
            </div>
            <div className="mt-1.5 truncate text-xs text-ink-3">{tr(locale, p.zh, p.en)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
