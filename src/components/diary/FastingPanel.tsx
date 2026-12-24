import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { addDaysIso, clockName, dateTimeMs, formatMonthDay, formatTime, toLocalIsoDate } from '@/lib/date';
import { checkFastWindow } from '@/lib/mealFasting';
import { useWallClock } from '@/lib/useNow';
import { deriveOvernightFasts } from '@/lib/dayClock';
import { tr } from '@/lib/i18n';
import { getProtocolHours } from '@/lib/nutrition';
import { useHealthStore } from '@/store/useHealthStore';
import { Chart } from '@/components/charts/Chart';
import { Button, Card, PanelTitle } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';

const DAYS = 14;

export function FastingPanel() {
  const locale = useLocale();
  const sessions = useHealthStore((s) => s.fastingSessions);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const profile = useHealthStore((s) => s.profile);
  const logCompletedFast = useHealthStore((s) => s.logCompletedFast);
  const deleteFastingSession = useHealthStore((s) => s.deleteFastingSession);
  const [hours, setHours] = useState('14');
  const selected = useHealthStore((s) => s.selectedDate);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const goal = getProtocolHours(profile.fastingProtocol, profile.customFastingHours);
  const now = useWallClock();
  const today = toLocalIsoDate(now);
  const endDay = date ?? selected;
  const endTime = time ?? formatTime(now.getTime());
  const end = dateTimeMs(endDay, endTime);
  const issue = checkFastWindow(sessions, Number(hours), end, now.getTime());
  const start = end - Number(hours) * 3_600_000;
  const startLabel = issue ? '' : `${formatMonthDay(toLocalIsoDate(new Date(start)))} ${formatTime(start)}`;
  const warning = issue && {
    duration: tr(locale, '时长请填 4 到 48 小时', 'Enter 4 to 48 hours'),
    time: tr(locale, '结束时间不能留空或晚于现在', 'Choose an end time up to now'),
    overlap: tr(locale, '和已有的计时重叠了', 'Overlaps another fast'),
  }[issue];

  const timed = useMemo(
    () =>
      sessions
        .filter((s) => s.endAt !== null && s.endAt > s.startAt)
        .map((s) => ({
          id: s.id,
          date: toLocalIsoDate(new Date(s.endAt as number)),
          hours: Number((((s.endAt as number) - s.startAt) / 3_600_000).toFixed(1)),
          end: s.endAt as number,
          endedByFood: Boolean(s.endedByFoodId),
        }))
        .sort((a, b) => b.end - a.end),
    [sessions],
  );
  const fromFood = useMemo(() => deriveOvernightFasts(foodLogs, sessions, today, DAYS), [foodLogs, sessions, today]);

  const byDay = Array.from({ length: DAYS }, (_, i) => {
    const date = addDaysIso(today, i - DAYS + 1);
    const t = timed.filter((x) => x.date === date).sort((a, b) => b.hours - a.hours)[0];
    const f = fromFood.find((x) => x.date === date);
    return { date, hours: t?.hours ?? f?.hours ?? null, timed: Boolean(t), estimated: !t && Boolean(f?.estimated) };
  });
  const known = byDay.filter((d) => d.hours !== null);
  const avg = known.length ? known.reduce((s, d) => s + (d.hours as number), 0) / known.length : 0;
  const hit = known.filter((d) => (d.hours as number) >= goal - 0.25).length;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      <Card className="lg:col-span-8">
        <p className="font-display text-[28px] leading-tight text-ink">
          {known.length === 0
            ? tr(locale, '还没有断食记录', 'No fasts yet')
            : tr(locale, `平均每晚空腹 ${avg.toFixed(1)} 小时`, `${avg.toFixed(1)} hours overnight on average`)}
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
          {known.length === 0
            ? tr(locale, '只要记了晚餐和第二天的第一餐，这里就会自己算，不用按计时。', 'Log dinner and the next first meal, and this fills itself in. No timer needed.')
            : tr(
                locale,
                `从每天最后一餐算到第二天第一餐。近 ${known.length} 天里有 ${hit} 天达到 ${goal} 小时。`,
                `From the last meal to the first one next day. ${hit} of ${known.length} days reached ${goal} hours.`,
              )}
        </p>
        {known.length > 0 && (
          <div className="mt-4">
            <Chart
              label={tr(locale, '每晚空腹小时数', 'Hours fasted each night')}
              height={240}
              names={byDay.map((d) => d.date)}
              ticks={byDay.map((d) => formatMonthDay(d.date))}
              series={[{
                id: 'h', label: tr(locale, '空腹', 'Fasted'), color: 'var(--ink-3)', kind: 'bars',
                values: byDay.map((d) => d.hours),
                colors: byDay.map((d) => ((d.hours ?? 0) >= goal - 0.25 ? 'var(--yolk)' : undefined)),
              }]}
              refLine={{ y: goal, label: tr(locale, `${goal} 小时`, `${goal} h`) }}
              format={(v) => tr(locale, `${v.toFixed(1)} 小时`, `${v.toFixed(1)} h`)}
              axisFormat={(v) => String(v)}
              fromZero
              note={(i) => (byDay[i].timed ? tr(locale, '手动计时', 'Timed') : byDay[i].estimated ? tr(locale, '用餐时间是估的', 'Meal time estimated') : null)}
            />
          </div>
        )}
      </Card>
      <Card className="lg:col-span-4">
        <PanelTitle zh="手动补一次" en="Add one by hand" />
        <p className="mt-1.5 text-sm text-ink-2">{tr(locale, '选结束时间，再填这次空腹多久。', 'Choose when the fast ended and how long it lasted.')}</p>
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!issue) logCompletedFast(Number(hours), goal, end);
          }}
        >
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-xs font-semibold text-ink-2">{tr(locale, '结束于', 'Ended at')}{clockName(locale) && tr(locale, `（${clockName(locale)}）`, ` (${clockName(locale)})`)}</legend>
            <div className="grid grid-cols-[1.25fr_1fr] gap-2">
              <input type="date" required max={today} value={endDay} onChange={(e) => setDate(e.target.value)}
                aria-label={tr(locale, '断食结束日期', 'Fast end date')} className="lp-field h-10 w-full min-w-0 rounded-xl px-1.5 text-base" />
              <input type="time" required max={endDay === today ? formatTime(now.getTime()) : undefined}
                value={endTime} onChange={(e) => setTime(e.target.value)}
                aria-label={tr(locale, '断食结束时间', 'Fast end time')} className="lp-field h-10 w-full min-w-0 rounded-xl px-1.5 text-base" />
            </div>
          </fieldset>
          <div className="flex gap-2">
            {[14, 16, 18].map((h) => (
              <Button key={h} size="sm" className="grow" aria-pressed={Number(hours) === h}
                variant={Number(hours) === h ? 'secondary' : 'subtle'} onClick={() => setHours(String(h))}>
                {tr(locale, `${h} 小时`, `${h} h`)}
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input type="number" required min={4} max={48} step={0.5} value={hours} onChange={(e) => setHours(e.target.value)} aria-label={tr(locale, '断食小时数', 'Hours fasted')} className="lp-field no-spinner h-10 w-20 rounded-xl px-3 text-center text-base font-semibold" />
            <span className="text-sm text-ink-2">{tr(locale, '小时', 'hours')}</span>
            <Button type="submit" variant="primary" disabled={!!issue} className="ml-auto">{tr(locale, '补上', 'Add')}</Button>
          </div>
          <p className="text-xs text-ink-2" role="status">
            {warning || tr(locale, `从 ${startLabel} 开始`, `Started ${startLabel}`)}
          </p>
        </form>
        {timed.length > 0 && (
          <ul className="mt-5 divide-y divide-line border-t border-line">
            {timed.slice(0, 6).map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2 text-sm">
                <span className="text-ink-2">
                  {t.date.slice(5)} {formatTime(t.end)}
                  {t.endedByFood && <small className="block">{tr(locale, '进食结束', 'Ended by meal')}</small>}
                </span>
                <span className="font-semibold text-ink">{tr(locale, `${t.hours} 小时`, `${t.hours} h`)}</span>
                <button type="button" onClick={() => deleteFastingSession(t.id)} aria-label={tr(locale, `删除 ${t.date} 的断食`, `Delete fast on ${t.date}`)} className="cursor-pointer rounded-full p-1.5 text-ink-3 hover:bg-chili/14 hover:text-chili-t">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
