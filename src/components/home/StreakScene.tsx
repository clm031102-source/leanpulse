import { lazy, Suspense, useMemo, useState } from 'react';
import { tr } from '@/lib/i18n';
import { computeHabitStreakStats } from '@/lib/nutrition';
import { useCheckIns } from '@/lib/useCheckIns';
import type { DayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useMedia } from '@/lib/useMedia';
import type { NextSteps } from '@/lib/useNextSteps';
import { useHealthStore } from '@/store/useHealthStore';
import { DayWall } from '@/components/habits/DayWall';
import { Button } from '@/components/ui/Primitives';

const PosterPreviewModal = lazy(() => import('@/components/modals/PosterPreviewModal').then((m) => ({ default: m.PosterPreviewModal })));

/** How the week adds up, in one line */
function WeekNote({ data, pool }: { data: DayData; pool: NextSteps['pool'] }) {
  const locale = useLocale();
  const thisWeek = pool.weekDates.includes(data.today);
  const saved = pool.bankedKcal > 0;
  const amount = Math.abs(pool.bankedKcal).toLocaleString();
  const span = data.isToday
    ? tr(locale, '这周到现在', 'So far this week')
    : tr(locale, `${thisWeek ? '这' : '那'}周到这天`, `${thisWeek ? 'This' : 'That'} week up to this day`);
  return (
    <>
      {pool.loggedDays > 0 && (
        <strong className="font-semibold text-ink">
          {span}
          {pool.bankedKcal === 0
            ? tr(locale, '正好', ': even')
            : tr(locale, `${saved ? '省下' : '多吃'} ${amount} 千卡`, `: ${amount} kcal ${saved ? 'saved' : 'over'}`)}
          {tr(locale, '。', '. ')}
        </strong>
      )}
      {data.isToday
        ? tr(locale, pool.messageZh, pool.messageEn)
        : tr(locale, `到这天记了 ${pool.loggedDays} 天。`, `${pool.loggedDays} ${pool.loggedDays === 1 ? 'day' : 'days'} logged up to this day.`)}
    </>
  );
}

export function StreakScene({ data, next }: { data: DayData; next: NextSteps }) {
  const locale = useLocale();
  const wide = useMedia('(min-width: 1024px)');
  const habits = useHealthStore((s) => s.habits);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const freezeDates = useHealthStore((s) => s.streakFreezeDates);
  const { all: checkIns } = useCheckIns();
  const [poster, setPoster] = useState(false);
  const { today } = data;
  const streak = useMemo(
    () => computeHabitStreakStats(habits, checkIns, foodLogs, waterLogs, freezeDates, today).currentStreak,
    [habits, checkIns, foodLogs, waterLogs, freezeDates, today],
  );
  const hasEarlier = foodLogs.some((f) => f.date < today);
  return (
    <div className="scene">
      <DayWall
        today={today} currentStreak={streak} hasEarlier={hasEarlier} weeks={wide ? 24 : 12} lenses={false}
        note={<WeekNote data={data} pool={next.pool} />}
        aside={<Button size="sm" variant="ghost" className="-mr-3.5" onClick={() => setPoster(true)}>{tr(locale, '做成海报', 'Make a poster')}</Button>}
      />
      {poster && <Suspense fallback={null}><PosterPreviewModal open onClose={() => setPoster(false)} /></Suspense>}
    </div>
  );
}
