import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { toLocalIsoDate } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { computeAdaptiveTdee } from '@/lib/nutrition';
import { readPace } from '@/lib/pace';
import { inPhoneApp } from '@/lib/saveFile';
import { weightAsOf } from '@/lib/dayMarks';
import { useWeightSeries } from '@/lib/useDayData';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { BodyTrend } from './BodyTrend';
import { FoodTrend } from './FoodTrend';
import { WeightTrend } from './WeightTrend';
import { WhatIf } from './WhatIf';

const Report = lazy(() => import('./Report').then((m) => ({ default: m.Report })));

type Section = 'weight' | 'food' | 'body' | 'whatif';

export function TrendsView() {
  const locale = useLocale();
  const selected = useHealthStore((s) => s.selectedDate);
  const today = toLocalIsoDate();
  // There is no trend to read on a day that is still ahead
  const date = selected > today ? today : selected;
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const sleepLogs = useHealthStore((s) => s.sleepLogs);
  const [section, setSection] = useState<Section>('weight');
  const [reportOpen, setReportOpen] = useState(false);
  const closeReport = useCallback(() => setReportOpen(false), []);
  const series = useWeightSeries();
  const weightKg = weightAsOf(series, date, profile.startWeightKg);

  const adaptive = useMemo(
    () => computeAdaptiveTdee(profile, foodLogs, weightLogs, date),
    [profile, foodLogs, weightLogs, date],
  );
  const pace = useMemo(
    () => readPace({ profile, foodLogs, exerciseLogs, sleepLogs, date, today, unit, adaptive }),
    [profile, foodLogs, exerciseLogs, sleepLogs, date, today, unit, adaptive],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="-mx-1 max-w-full overflow-x-auto px-1 no-scrollbar">
          <Segmented<Section>
            label={tr(locale, '看哪一类趋势', 'Trend sections')}
            value={section}
            onChange={setSection}
            options={[
              { id: 'weight', label: tr(locale, '体重', 'Weight') },
              { id: 'food', label: tr(locale, '饮食', 'Food') },
              { id: 'body', label: tr(locale, '身体', 'Body') },
              { id: 'whatif', label: tr(locale, '如果……', 'What if') },
            ]}
          />
        </div>
        <Button size="sm" variant="ghost" className="max-sm:-ml-3.5 sm:-mr-3.5" onClick={() => setReportOpen(true)}>
          {inPhoneApp() ? tr(locale, '30 天报告', '30-day report') : tr(locale, '30 天报告，可打印', '30-day report')}
        </Button>
      </div>

      <div key={section} className="fade-in">
        {section === 'weight' && <WeightTrend adaptive={adaptive} pace={pace} profile={profile} date={date} unit={unit} />}
        {section === 'food' && <FoodTrend date={date} today={today} />}
        {section === 'body' && <BodyTrend date={date} unit={unit} weightKg={weightKg} />}
        {section === 'whatif' && (
          <WhatIf
            startKg={profile.startWeightKg}
            weightKg={weightKg}
            targetKg={profile.targetWeightKg}
            weeklyRateKg={adaptive.weeklyRateKg ?? profile.weeklyRateKg}
            planned={adaptive.weeklyRateKg === null}
            light={pace.status === 'light'}
            date={date}
            unit={unit}
          />
        )}
      </div>

      <Suspense fallback={null}>
        {reportOpen && <Report date={date} weightKg={weightKg} adaptive={adaptive} pace={pace} onClose={closeReport} />}
      </Suspense>
    </div>
  );
}
