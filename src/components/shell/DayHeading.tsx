import { ChevronLeft, ChevronRight } from 'lucide-react';
import { diffDaysIso, formatShortDateZh, parseIsoDate } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, IconButton } from '@/components/ui';

const WEEK_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/** Which day the app is showing, with a step back and forward */
export function DayHeading({ today }: { today: string }) {
  const locale = useLocale();
  const selected = useHealthStore((s) => s.selectedDate);
  const shift = useHealthStore((s) => s.shiftSelectedDate);
  const setSelectedDate = useHealthStore((s) => s.setSelectedDate);
  const diff = diffDaysIso(today, selected);
  const d = parseIsoDate(selected);
  const dateZh = formatShortDateZh(selected);
  const en = (opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
  const word =
    diff === 0
      ? tr(locale, '今天', 'Today')
      : diff === -1
        ? tr(locale, '昨天', 'Yesterday')
        : tr(locale, dateZh, en({ month: 'short', day: 'numeric' }));
  const rest =
    diff >= -1
      ? tr(locale, `${dateZh} ${WEEK_ZH[d.getUTCDay()]}`, en({ weekday: 'short', month: 'short', day: 'numeric' }))
      : tr(locale, WEEK_ZH[d.getUTCDay()], en({ weekday: 'long' }));

  return (
    <div className="flex min-w-0 items-center gap-0.5">
      <IconButton label={tr(locale, '前一天', 'Previous day')} onClick={() => shift(-1)} className="-ml-2 p-1.5 md:-ml-9">
        <ChevronLeft className="h-5 w-5" />
      </IconButton>
      <div key={selected} className="fade-in flex min-w-0 items-baseline gap-2 whitespace-nowrap">
        <h1 className="font-display text-[26px] leading-none text-ink">{word}</h1>
        <span className="truncate text-sm tabular-nums text-ink-2">{rest}</span>
      </div>
      <IconButton label={tr(locale, '后一天', 'Next day')} onClick={() => shift(1)} disabled={diff >= 0} className="p-1.5">
        <ChevronRight className="h-5 w-5" />
      </IconButton>
      {diff !== 0 && (
        <Button size="sm" variant="subtle" className="pop-in ml-1" onClick={() => setSelectedDate(today)}>
          {tr(locale, '回今天', 'Today')}
        </Button>
      )}
    </div>
  );
}
