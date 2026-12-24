import { useState } from 'react';
import { tr } from '@/lib/i18n';
import { markNewsSeen, NEWS_VERSION, newsSeen } from '@/lib/news';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Button } from '@/components/ui/Primitives';

/** One line after an update, once on each device, for people who knew the version before */
export function WhatsNewNotice() {
  const locale = useLocale();
  const newHere = useHealthStore((s) => s.preferences.showDemoBanner || (s.foodLogs.length === 0 && s.weightLogs.length <= 1));
  const setNewsOpen = useHealthStore((s) => s.setNewsOpen);
  const [seen, setSeen] = useState(() => {
    if (newsSeen()) return true;
    if (!newHere) return false;
    // Someone who starts with this version has nothing to catch up on, today or after their first meal
    markNewsSeen();
    return true;
  });
  if (seen) return null;

  const done = () => {
    markNewsSeen();
    setSeen(true);
  };
  return (
    <div className="mx-auto w-full max-w-[1180px] px-4 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[20px] bg-panel px-5 py-3 text-sm text-ink">
        <p className="min-w-0 flex-1 basis-64 text-balance">
          {tr(
            locale,
            `更新到 ${NEWS_VERSION} 了。能记组数和重量，话也可以说得更随便。`,
            `Updated to ${NEWS_VERSION}. Log sets and weights, and say things your own way.`,
          )}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" onClick={() => { done(); setNewsOpen(true); }}>{tr(locale, '看看有什么新的', 'See what is new')}</Button>
          <Button size="sm" variant="ghost" onClick={done}>{tr(locale, '知道了', 'Got it')}</Button>
        </div>
      </div>
    </div>
  );
}
