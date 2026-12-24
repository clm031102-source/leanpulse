import { addDaysIso, diffDaysIso, parseIsoDate } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { withinTarget } from '@/lib/dayMarks';
import { useDayMarks } from '@/lib/useDayData';
import { useHealthStore } from '@/store/useHealthStore';
import { cn } from '@/lib/cn';
import { useLocale } from '@/lib/useLocale';
import { MiniDial } from './MiniDial';

const ZH = ['日', '一', '二', '三', '四', '五', '六'];
const EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The last seven days as small dials. Tap one to open that day. */
export function WeekStrip({ today }: { today: string }) {
  const locale = useLocale();
  const selected = useHealthStore((s) => s.selectedDate);
  const setSelectedDate = useHealthStore((s) => s.setSelectedDate);
  const back = diffDaysIso(selected, today);
  const candidate = back > 6 ? addDaysIso(selected, 3) : back < 0 ? selected : today;
  const end = back > 6 && candidate > today ? today : candidate;
  const marks = useDayMarks(end, 7);

  return (
    <nav aria-label={tr(locale, '最近七天', 'Last seven days')} className="grid grid-cols-7 gap-0.5 sm:gap-2">
      {marks.map((d) => {
        const on = d.date === selected;
        const dt = parseIsoDate(d.date);
        const over = !withinTarget(d);
        const day = d.date === today ? tr(locale, '今天', 'Today') : `${tr(locale, ZH[dt.getUTCDay()], EN[dt.getUTCDay()])} ${dt.getUTCDate()}`;
        const summary = d.kcal
          ? tr(locale, `${Math.round(d.kcal)} / ${d.target} 千卡`, `${Math.round(d.kcal)} / ${d.target} kcal`)
          : tr(locale, '没有记录', 'nothing logged');
        return (
          <button
            key={d.date}
            type="button"
            aria-pressed={on}
            aria-label={tr(locale, `${day}，${summary}`, `${day}, ${summary}`)}
            title={summary}
            onClick={() => setSelectedDate(d.date)}
            className={cn(
              'flex cursor-pointer flex-col items-center rounded-2xl pb-2 pt-1.5 transition-colors',
              on ? 'bg-panel' : 'hover:bg-panel/60',
            )}
          >
            <MiniDial meals={d.meals} fill={d.kcal / Math.max(1, d.target)} over={over} className="h-12 w-12 sm:h-16 sm:w-16" />
            <span className={cn('mt-0.5 text-xs tabular-nums', on ? 'font-semibold text-ink' : 'text-ink-3')}>
              {day}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
