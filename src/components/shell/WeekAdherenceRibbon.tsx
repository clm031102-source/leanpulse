import { useMemo } from 'react';
import { CalendarDays, RotateCcw } from 'lucide-react';
import { toLocalIsoDate } from '@/lib/date';
import { isEnglishLocale, tr } from '@/lib/i18n';
import { computeWeightTrendSeries } from '@/lib/nutrition';
import { buildSevenDayAdherenceWindow } from '@/lib/weekRibbon';
import { useHealthStore } from '@/store/useHealthStore';

export function WeekAdherenceRibbon() {
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const setSelectedDate = useHealthStore((s) => s.setSelectedDate);
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const isEn = isEnglishLocale(locale);
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);

  const todayIso = toLocalIsoDate();

  const currentWeightKg = useMemo(() => {
    const series = computeWeightTrendSeries(weightLogs);
    return series[series.length - 1]?.trendKg ?? profile.startWeightKg;
  }, [weightLogs, profile.startWeightKg]);

  const summary = useMemo(
    () =>
      buildSevenDayAdherenceWindow({
        todayIso,
        selectedDate,
        profile,
        currentWeightKg,
        foodLogs,
        waterLogs,
        exerciseLogs,
      }),
    [todayIso, selectedDate, profile, currentWeightKg, foodLogs, waterLogs, exerciseLogs],
  );

  const isViewingPastOrFuture = selectedDate !== todayIso;

  return (
    <section
      aria-label={tr(locale, '近7日打卡速切日历条', '7-Day Adherence Quick-Jump Ribbon')}
      className="lp-card rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            <span className="whitespace-nowrap">
              {tr(locale, '近 7 日打卡速切', '7-Day Quick-Jump')}
            </span>
          </span>
          <span className="whitespace-nowrap rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium tabular-nums text-emerald-500">
            {tr(
              locale,
              `热量达标 ${summary.onTargetCalorieDays}/7 天`,
              `${summary.onTargetCalorieDays}/7 on target`,
            )}
          </span>
          {summary.perfectDays > 0 && (
            <span className="hidden whitespace-nowrap rounded-full bg-cyan-500/12 px-2 py-0.5 text-[11px] font-medium tabular-nums text-cyan-500 sm:inline-flex">
              {tr(
                locale,
                `三项全满 ${summary.perfectDays} 天`,
                `${summary.perfectDays} perfect`,
              )}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-[var(--text-muted)] sm:text-[11px]">
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {tr(locale, '热量', 'Kcal')}
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
            {tr(locale, '蛋白', 'Pro')}
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
            {tr(locale, '饮水', 'H₂O')}
          </span>
          {isViewingPastOrFuture && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayIso)}
              className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-500 transition hover:bg-emerald-500/20"
            >
              <RotateCcw className="h-3 w-3" />
              {tr(locale, '回今日', 'Today')}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {summary.days.map((day) => {
          const calDotClass =
            day.calorieStatus === 'on-target'
              ? 'bg-emerald-500'
              : day.calorieStatus === 'over'
                ? 'bg-amber-400'
                : 'bg-[var(--border-strong)]';
          const proDotClass =
            day.proteinStatus === 'hit'
              ? 'bg-cyan-400'
              : day.proteinStatus === 'partial'
                ? 'bg-amber-400/75'
                : 'bg-[var(--border-strong)]';
          const waterDotClass =
            day.waterStatus === 'hit' ? 'bg-sky-400' : 'bg-[var(--border-strong)]';

          const tooltip = isEn
            ? `${day.date} · ${day.calories}/${day.calorieTarget} kcal · Protein ${day.proteinG}g · Water ${day.waterMl}ml`
            : `${day.date} · 热量 ${day.calories}/${day.calorieTarget} kcal · 蛋白 ${day.proteinG}g · 饮水 ${day.waterMl}ml`;

          return (
            <button
              key={day.date}
              type="button"
              aria-pressed={day.isSelected}
              title={tooltip}
              onClick={() => setSelectedDate(day.date)}
              className={`flex min-w-0 cursor-pointer flex-col items-center justify-center rounded-xl border px-0.5 py-1.5 transition sm:px-2 sm:py-2 ${
                day.isSelected
                  ? 'border-emerald-500/60 bg-emerald-500/12 ring-1 ring-emerald-500/25'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/55 hover:border-emerald-500/35 hover:bg-[var(--bg-surface-2)]'
              }`}
            >
              <span
                className={`text-[10px] leading-tight sm:text-[11px] ${
                  day.isToday
                    ? 'font-semibold text-emerald-500'
                    : day.isSelected
                      ? 'font-medium text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)]'
                }`}
              >
                {day.isToday
                  ? tr(locale, '今日', 'Now')
                  : isEn
                    ? day.weekdayEn
                    : day.weekdayZh}
              </span>
              <span
                className={`mt-0.5 font-mono text-xs font-bold tabular-nums leading-tight sm:text-sm ${
                  day.isSelected ? 'text-emerald-500' : 'text-[var(--text-primary)]'
                }`}
              >
                {day.dayNum}
              </span>
              <div className="mt-1 flex items-center gap-0.5 sm:gap-1" aria-hidden="true">
                <span className={`h-1.5 w-1.5 rounded-full ${calDotClass}`} />
                <span className={`h-1.5 w-1.5 rounded-full ${proDotClass}`} />
                <span className={`h-1.5 w-1.5 rounded-full ${waterDotClass}`} />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
