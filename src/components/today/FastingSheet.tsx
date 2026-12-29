import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { addDaysIso, beijingDateTimeMs, formatBeijingTime, formatMonthDay, toLocalIsoDate } from '@/lib/date';
import { deriveOvernightFasts, timeSinceLastMeal } from '@/lib/dayClock';
import { tr } from '@/lib/i18n';
import { checkFastWindow } from '@/lib/mealFasting';
import { getProtocolHours } from '@/lib/nutrition';
import { useLocale } from '@/lib/useLocale';
import { useWallClock } from '@/lib/useNow';
import { useHealthStore } from '@/store/useHealthStore';
import type { FastingProtocol } from '@/types/health';
import { Chart } from '@/components/charts/Chart';
import { Button, Fold, IconButton, Modal, ProgressBar, Segmented } from '@/components/ui';

const DAYS = 14;
const PROTOCOLS: FastingProtocol[] = ['14:10', '16:8', '18:6', '20:4'];

/** The running fast, the last two weeks, and a way to add one that was not timed */
export function FastingSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const locale = useLocale();
  return (
    <Modal open={open} onClose={onClose} title={tr(locale, '断食', 'Fasting')} maxWidth="max-w-2xl">
      <FastingBody />
    </Modal>
  );
}

export function FastingBody() {
  const locale = useLocale();
  const sessions = useHealthStore((s) => s.fastingSessions);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const profile = useHealthStore((s) => s.profile);
  const selected = useHealthStore((s) => s.selectedDate);
  const updateProfile = useHealthStore((s) => s.updateProfile);
  const startFasting = useHealthStore((s) => s.startFasting);
  const stopFasting = useHealthStore((s) => s.stopFasting);
  const logCompletedFast = useHealthStore((s) => s.logCompletedFast);
  const deleteFastingSession = useHealthStore((s) => s.deleteFastingSession);
  const [hours, setHours] = useState('14');
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);

  const goal = getProtocolHours(profile.fastingProtocol, profile.customFastingHours);
  const now = useWallClock();
  const nowMs = now.getTime();
  const today = toLocalIsoDate(now);

  const active = sessions.find((s) => s.endAt === null) ?? null;
  const gap = useMemo(() => timeSinceLastMeal(foodLogs, today, nowMs), [foodLogs, today, nowMs]);
  const liveHours = active ? (nowMs - active.startAt) / 3_600_000 : (gap?.hours ?? null);
  const liveGoal = active?.targetHours ?? goal;
  const hh = liveHours !== null ? Math.floor(liveHours) : 0;
  const mm = liveHours !== null ? Math.floor((liveHours - hh) * 60) : 0;

  // Adding a past fast
  const endDay = date ?? selected;
  const endTime = time ?? formatBeijingTime(nowMs);
  const end = beijingDateTimeMs(endDay, endTime);
  const issue = checkFastWindow(sessions, Number(hours), end, nowMs);
  const start = end - Number(hours) * 3_600_000;
  const startLabel = issue ? '' : `${formatMonthDay(toLocalIsoDate(new Date(start)))} ${formatBeijingTime(start)}`;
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
    const day = addDaysIso(today, i - DAYS + 1);
    const t = timed.filter((x) => x.date === day).sort((a, b) => b.hours - a.hours)[0];
    const f = fromFood.find((x) => x.date === day);
    return { date: day, hours: t?.hours ?? f?.hours ?? null, timed: Boolean(t), estimated: !t && Boolean(f?.estimated) };
  });
  const known = byDay.filter((d) => d.hours !== null);
  const avg = known.length ? known.reduce((s, d) => s + (d.hours as number), 0) / known.length : 0;
  const hit = known.filter((d) => (d.hours as number) >= goal - 0.25).length;

  return (
    <div className="space-y-7">
      <section>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <div className="text-sm text-ink-2">{active ? tr(locale, '正在计时', 'Fast running') : tr(locale, '距离上一口', 'Since last bite')}</div>
            <div className="mt-1 flex items-baseline gap-2 text-ink">
              <span className="text-[56px] font-extrabold leading-none tabular-nums tracking-tight">
                {liveHours === null ? '–:––' : `${hh}:${String(mm).padStart(2, '0')}`}
              </span>
              <span className="text-sm text-ink-2">{tr(locale, `/ ${liveGoal} 小时`, `/ ${liveGoal} h`)}</span>
            </div>
          </div>
          <Button size="lg" variant={active ? 'secondary' : 'primary'} onClick={() => (active ? stopFasting() : startFasting())}>
            {active ? tr(locale, '结束断食', 'End the fast') : tr(locale, '开始计时', 'Start a fast')}
          </Button>
        </div>
        <ProgressBar value={liveHours ?? 0} max={liveGoal} colorClass={active ? 'bg-yolk' : 'bg-ink-3'} className="mt-4" />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-ink-2">{tr(locale, '每次空腹的目标', 'Goal for each fast')}</span>
          <Segmented
            label={tr(locale, '断食窗口', 'Fasting window')}
            value={PROTOCOLS.includes(profile.fastingProtocol) ? profile.fastingProtocol : '16:8'}
            onChange={(p) => updateProfile({ fastingProtocol: p })}
            options={PROTOCOLS.map((p) => ({ id: p, label: p }))}
          />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-ink-3">
          {tr(
            locale,
            '记下当天的一餐（25 千卡以上、开始计时 30 分钟之后），计时会自己结束。断食只是控制进食时间的办法，瘦不瘦看全天总量。怀孕、哺乳、有糖尿病或吃过饮食失调苦头的人不要用。',
            'Logging a meal of 25 kcal or more, at least 30 minutes in, ends the timer by itself. Fasting only limits when you eat; total intake decides weight. Skip it if you are pregnant, breastfeeding, diabetic or have had an eating disorder.',
          )}
        </p>
      </section>

      <section className="border-t border-line-2 pt-6">
        <p className="font-display text-[24px] leading-tight text-ink">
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
              height={210}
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
              note={(i) => (byDay[i].timed ? tr(locale, '计时的', 'Timed') : byDay[i].estimated ? tr(locale, '用餐时间是估的', 'Meal time estimated') : null)}
            />
          </div>
        )}
      </section>

      <Fold
        className="border-t border-line-2 pt-5"
        summaryClassName="text-base font-semibold text-ink"
        summary={tr(locale, '补一次没计时的断食', 'Add a fast that was not timed')}
      >
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!issue) logCompletedFast(Number(hours), goal, end);
          }}
        >
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-xs text-ink-2">{tr(locale, '结束于（北京时间）', 'Ended at (UTC+8)')}</legend>
            <div className="grid grid-cols-[1.25fr_1fr] gap-2 sm:max-w-sm">
              <input type="date" required max={today} value={endDay} onChange={(e) => setDate(e.target.value)}
                aria-label={tr(locale, '断食结束日期', 'Fast end date')} className="lp-field h-11 w-full min-w-0 rounded-xl px-2 text-base" />
              <input type="time" required max={endDay === today ? formatBeijingTime(nowMs) : undefined}
                value={endTime} onChange={(e) => setTime(e.target.value)}
                aria-label={tr(locale, '断食结束时间', 'Fast end time')} className="lp-field h-11 w-full min-w-0 rounded-xl px-2 text-base" />
            </div>
          </fieldset>
          <div className="flex flex-wrap items-center gap-2">
            {[14, 16, 18].map((h) => (
              <Button key={h} size="sm" aria-pressed={Number(hours) === h} variant={Number(hours) === h ? 'secondary' : 'subtle'} onClick={() => setHours(String(h))}>
                {tr(locale, `${h} 小时`, `${h} h`)}
              </Button>
            ))}
            <label className="flex items-center gap-2 text-sm text-ink-2">
              <input type="number" required min={4} max={48} step={0.5} value={hours} onChange={(e) => setHours(e.target.value)}
                aria-label={tr(locale, '断食小时数', 'Hours fasted')} className="lp-field no-spinner h-9 w-16 rounded-xl px-2 text-center text-base font-semibold" />
              {tr(locale, '小时', 'hours')}
            </label>
            <Button type="submit" disabled={Boolean(issue)} className="ml-auto">{tr(locale, '补上', 'Add')}</Button>
          </div>
          <p className={warning ? 'text-xs text-brine-t' : 'text-xs text-ink-2'} role="status">
            {warning || tr(locale, `从 ${startLabel} 开始`, `Started ${startLabel}`)}
          </p>
        </form>
      </Fold>

      {timed.length > 0 && (
        <section className="border-t border-line-2 pt-5">
          <h3 className="text-base font-semibold text-ink">{tr(locale, '计时过的断食', 'Timed fasts')}</h3>
          <ul className="mt-2 divide-y divide-line">
            {timed.slice(0, 8).map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="min-w-0 flex-1 text-ink-2">
                  {t.date.slice(5)} {formatBeijingTime(t.end)}
                  {t.endedByFood && <span className="ml-2 text-xs text-ink-3">{tr(locale, '吃饭时结束', 'Ended by a meal')}</span>}
                </span>
                <span className="font-semibold tabular-nums text-ink">{tr(locale, `${t.hours} 小时`, `${t.hours} h`)}</span>
                <IconButton
                  label={tr(locale, `删除 ${t.date} 的断食`, `Delete fast on ${t.date}`)}
                  onClick={() => deleteFastingSession(t.id)}
                  className="-mr-2 p-1.5 text-ink-3 hover:bg-chili/14 hover:text-chili-t"
                >
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
