import { useEffect, useMemo, useState } from 'react';
import { addDaysIso, toLocalIsoDate } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { computeHabitStreakStats } from '@/lib/nutrition';
import { posterFile, renderPoster, type PosterData, type PosterTheme } from '@/lib/posterExporter';
import { toDisplayWeight, weightUnitLabel } from '@/lib/units';
import { weightAsOf } from '@/lib/dayMarks';
import { useDayMarks, useWeightSeries } from '@/lib/useDayData';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, Modal, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { useCheckIns } from '@/lib/useCheckIns';
import { useSaveFile } from '@/lib/useSaveFile';

const DAYS = 100;

export function PosterPreviewModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const locale = useLocale();
  const save = useSaveFile();
  const today = toLocalIsoDate();
  const profile = useHealthStore((s) => s.profile);
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const habits = useHealthStore((s) => s.habits);
  const { all: checkIns } = useCheckIns();
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const freezes = useHealthStore((s) => s.streakFreezeDates);
  const series = useWeightSeries();
  const marks = useDayMarks(today, DAYS);
  const [theme, setTheme] = useState<PosterTheme>('aubergine');
  const [showWeight, setShowWeight] = useState(false);
  const [url, setUrl] = useState<string | null>(null);

  const data = useMemo<PosterData>(() => {
    const kg = weightAsOf(series, today, profile.startWeightKg);
    const first = marks.findIndex((d) => d.meals.length > 0);
    const days = first < 0 ? marks.slice(-7) : marks.slice(first);
    const week = marks.slice(-8, -1).filter((d) => d.kcal > 0);
    const n = Math.max(1, week.length);
    return {
      today,
      days,
      streak: computeHabitStreakStats(habits, checkIns, foodLogs, waterLogs, freezes, today).currentStreak,
      lost: toDisplayWeight(profile.startWeightKg - kg, unit),
      unit: weightUnitLabel(unit),
      progress: (profile.startWeightKg - kg) / Math.max(0.1, profile.startWeightKg - profile.targetWeightKg),
      avgKcal: Math.round(week.reduce((s, d) => s + d.kcal, 0) / n),
      avgProtein: Math.round(week.reduce((s, d) => s + d.proteinG, 0) / n),
      workouts: exerciseLogs.filter((e) => e.date > addDaysIso(today, -7) && e.date <= today).length,
      weightNow: toDisplayWeight(kg, unit).toFixed(1),
    };
  }, [series, today, profile, marks, habits, checkIns, foodLogs, waterLogs, freezes, unit, exerciseLogs]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    void renderPoster(data, { theme, showWeight, locale }).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [open, data, theme, showWeight, locale]);

  return (
    <Modal open={open} onClose={onClose} title={tr(locale, '海报', 'Poster')} subtitle={tr(locale, '把记过的每一天放在一张图里', 'Every day you logged, on one page')} maxWidth="max-w-lg">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<PosterTheme>
          label={tr(locale, '底色', 'Colour')}
          value={theme}
          onChange={setTheme}
          options={[
            { id: 'aubergine', label: tr(locale, '茄紫', 'Aubergine') },
            { id: 'scallion', label: tr(locale, '葱白', 'Scallion') },
            { id: 'yolk', label: tr(locale, '蛋黄', 'Yolk') },
          ]}
        />
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
          <input type="checkbox" checked={showWeight} onChange={(e) => setShowWeight(e.target.checked)} className="h-4 w-4" />
          {tr(locale, '写上现在的体重', 'Show my weight')}
        </label>
      </div>
      <div className="mt-4 flex aspect-[3/4] items-center justify-center overflow-hidden rounded-2xl bg-ink/8">
        {url && <img src={url} alt={tr(locale, '海报预览', 'Poster preview')} className="h-full w-full object-contain" />}
      </div>
      <Button size="lg" className="mt-4 w-full" disabled={!url} onClick={() => url && void save(posterFile(url), `leanpulse-${today}.png`, 'image/png', tr(locale, '图片已保存', 'Image saved'))}>
        {tr(locale, '保存图片', 'Save image')}
      </Button>
    </Modal>
  );
}
