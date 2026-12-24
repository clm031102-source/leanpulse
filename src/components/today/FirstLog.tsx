import { Button, Card, PanelTitle } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { tr } from '@/lib/i18n';
import { useHealthStore } from '@/store/useHealthStore';

/** Shown only until the first meal is logged */
export function FirstLog() {
  const locale = useLocale();
  const show = useHealthStore((s) => !s.preferences.showDemoBanner && s.foodLogs.length === 0);
  const openQuickLog = useHealthStore((s) => s.openQuickLog);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  if (!show) return null;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
      <div className="max-w-[52ch]">
        <PanelTitle zh="从最近一顿开始" en="Start with your last meal" />
        <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
          {tr(
            locale,
            '不用选分类，直接说吃了什么，比如“早上两个鸡蛋一杯豆浆，刚才喝了一大杯水”。记完你会看到第一道光芒。',
            'Just say what you had, like “2 eggs and a latte this morning”. The first ray appears when you save.',
          )}
        </p>
      </div>
      <div className="flex gap-1">
        <Button onClick={() => openQuickLog()}>{tr(locale, '记第一笔', 'Log it')}</Button>
        <Button variant="ghost" onClick={() => setActiveTab('ai')}>{tr(locale, '用照片记', 'Use a photo')}</Button>
      </div>
    </Card>
  );
}
