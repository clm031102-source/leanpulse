import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { toLocalIsoDate } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { computeAdaptiveTdee } from '@/lib/nutrition';
import { diagnoseFatLossPlateau } from '@/lib/plateauEngine';
import { useWeightSeries, weightAsOf } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, Segmented } from '@/components/ui';
import { BodyTrend } from './BodyTrend';
import { FoodTrend } from './FoodTrend';
import { WeightTrend } from './WeightTrend';

const Report = lazy(() => import('./Report').then((m) => ({ default: m.Report })));

type Section = 'weight' | 'food' | 'body';

/** Where things are heading, read up to the day shown in the header */
export function TrendsView() {
  const locale = useLocale();
  const date = useHealthStore((s) => s.selectedDate);
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const sleepLogs = useHealthStore((s) => s.sleepLogs);
  const [section, setSection] = useState<Section>('weight');
  const [reportOpen, setReportOpen] = useState(false);
  const closeReport = useCallback(() => setReportOpen(false), []);
  const series = useWeightSeries();
  const today = toLocalIsoDate();
  const weightKg = weightAsOf(series, date, profile.startWeightKg);

  const adaptive = useMemo(() => computeAdaptiveTdee(profile, foodLogs, weightLogs, date, today), [profile, foodLogs, weightLogs, date, today]);
  const plateau = useMemo(
    () => diagnoseFatLossPlateau({ profile, weightLogs, foodLogs, sleepLogs, referenceDateIso: date }),
    [profile, weightLogs, foodLogs, sleepLogs, date],
  );

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Section>
          size="md"
          label={tr(locale, '看哪一类趋势', 'Trend sections')}
          value={section}
          onChange={setSection}
          options={[
            { id: 'weight', label: tr(locale, '体重', 'Weight') },
            { id: 'food', label: tr(locale, '饮食', 'Food') },
            { id: 'body', label: tr(locale, '身体', 'Body') },
          ]}
        />
        <Button size="sm" variant="ghost" className="max-sm:-ml-3.5 sm:-mr-3.5" onClick={() => setReportOpen(true)}>
          {tr(locale, '30 天报告，可打印', '30-day report to print')}
        </Button>
      </div>

      <div key={section} className="view-in">
        {section === 'weight' && <WeightTrend adaptive={adaptive} plateau={plateau} profile={profile} date={date} unit={unit} weightKg={weightKg} />}
        {section === 'food' && <FoodTrend date={date} today={today} />}
        {section === 'body' && <BodyTrend date={date} unit={unit} weightKg={weightKg} />}
      </div>

      <Suspense fallback={null}>
        {reportOpen && <Report date={date} weightKg={weightKg} adaptive={adaptive} plateau={plateau} onClose={closeReport} />}
      </Suspense>
    </div>
  );
}
