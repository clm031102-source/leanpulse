import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { addDaysIso, parseIsoDate, toLocalIsoDate } from '@/lib/date';
import { formatDisplayDateLocalized, tr } from '@/lib/i18n';
import { habitLabel } from '@/lib/labels';
import { computeLogStreak, trendDeltaOverDays } from '@/lib/nutrition';
import { formatWeightDelta } from '@/lib/units';
import { useDayMarks, useWeightSeries } from '@/lib/useDayData';
import { useActiveHabits } from '@/lib/useActiveHabits';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import type { HabitCategory } from '@/types/health';
import { MiniDial } from '@/components/today/MiniDial';
import { Button, Fold, IconButton, Num, PanelTitle } from '@/components/ui';
import { HabitChips } from './HabitChips';

const WEEKS = 24;
const CATEGORY_COLOR: Record<HabitCategory, string> = {
  nutrition: '#f0664c', hydration: '#4a97cf', movement: '#2ba08a', recovery: '#9a84ee', mindfulness: '#ffb81f',
};

/** Every day as a small yolk. The wall is the record: nothing to earn, nothing to lose. */
function DayWall({ today }: { today: string }) {
  const locale = useLocale();
  const [hover, setHover] = useState<string | null>(null);
  const setSelectedDate = useHealthStore((s) => s.setSelectedDate);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const rested = useHealthStore((s) => s.streakFreezeDates);

  // Columns are Monday-first weeks, ending with the current one
  const dow = (parseIsoDate(today).getUTCDay() + 6) % 7;
  const all = useDayMarks(addDaysIso(today, 6 - dow), WEEKS * 7);
  const firstUsed = all.findIndex((d) => d.kcal > 0);
  // A new diary gets a wall sized to what it holds, not half a year of blanks
  const startWeek = firstUsed < 0 ? WEEKS - 4 : Math.max(0, Math.min(WEEKS - 4, Math.floor(firstUsed / 7)));
  const days = all.slice(startWeek * 7);
  const weeks = days.length / 7;
  const focus = hover ? days.find((d) => d.date === hover) : null;
  const dayText = (kcal: number, target: number, meals: number) =>
    kcal
      ? tr(locale, `吃了 ${Math.round(kcal).toLocaleString()} 千卡，目标 ${target.toLocaleString()}，${meals} 餐`, `${Math.round(kcal).toLocaleString()} of ${target.toLocaleString()} kcal, ${meals} meals`)
      : tr(locale, '没有记录', 'Nothing logged');

  return (
    <div>
      <p className="min-h-6 text-sm text-ink-2" aria-live="polite">
        {focus ? (
          <>
            <strong className="font-semibold text-ink">{formatDisplayDateLocalized(focus.date, today, locale)}</strong>{' '}
            {dayText(focus.kcal, focus.target, focus.meals.length)}
          </>
        ) : (
          tr(locale, '每天一颗蛋黄：填得越满，吃得越接近目标；每根光芒是一餐；橙色是吃多了。点一天可以回去看。', 'One yolk a day: fuller means closer to target, each ray is a meal, orange is a day over. Tap a day to open it.')
        )}
      </p>
      <div className="no-scrollbar mt-4 overflow-x-auto pb-1" ref={(el) => { if (el && el.scrollLeft === 0) el.scrollLeft = el.scrollWidth; }}>
        <div
          className="grid grid-flow-col grid-rows-[18px_repeat(7,auto)] gap-0.5"
          style={{ gridTemplateColumns: `22px repeat(${weeks}, minmax(${weeks > 14 ? 34 : 44}px, ${weeks > 14 ? '1fr' : '72px'}))` }}
        >
          <span />
          {['一', '', '三', '', '五', '', '日'].map((l, i) => (
            <span key={i} className="flex items-center text-xs text-ink-3">
              {locale === 'en' ? ['M', '', 'W', '', 'F', '', 'S'][i] : l}
            </span>
          ))}
          {Array.from({ length: weeks }, (_, w) => {
            const col = days.slice(w * 7, w * 7 + 7);
            const month = Number(col[0].date.slice(5, 7));
            const prev = w > 0 ? Number(days[(w - 1) * 7].date.slice(5, 7)) : null;
            return [
              <span key={`m${w}`} className="whitespace-nowrap text-xs text-ink-3">
                {month !== prev ? tr(locale, `${month}月`, parseIsoDate(col[0].date).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short' })) : ''}
              </span>,
              ...col.map((d) => {
                if (d.date > today) return <span key={d.date} />;
                const level = d.kcal / Math.max(1, d.target);
                return (
                  <button
                    key={d.date}
                    type="button"
                    onPointerEnter={() => setHover(d.date)}
                    onPointerLeave={() => setHover(null)}
                    onFocus={() => setHover(d.date)}
                    onBlur={() => setHover(null)}
                    onClick={() => {
                      setSelectedDate(d.date);
                      setActiveTab('today');
                    }}
                    aria-label={`${d.date} ${dayText(d.kcal, d.target, d.meals.length)}`}
                    className={cn('lp-press flex aspect-square cursor-pointer items-center justify-center rounded-xl hover:bg-panel', d.date === today && 'bg-panel')}
                  >
                    <MiniDial meals={d.meals} fill={level} over={level > 1.08} frozen={rested.includes(d.date)} className="h-full w-full max-w-[60px]" />
                  </button>
                );
              }),
            ];
          })}
        </div>
      </div>
    </div>
  );
}

function ManageHabits({ today }: { today: string }) {
  const locale = useLocale();
  const active = useActiveHabits();
  const checkIns = useHealthStore((s) => s.habitCheckIns);
  const addHabit = useHealthStore((s) => s.addHabit);
  const deleteHabit = useHealthStore((s) => s.deleteHabit);
  const [name, setName] = useState('');
  const [target, setTarget] = useState(5);
  const [category, setCategory] = useState<HabitCategory>('nutrition');
  const week = useMemo(() => {
    const dow = (parseIsoDate(today).getUTCDay() + 6) % 7;
    return Array.from({ length: dow + 1 }, (_, i) => addDaysIso(today, -i));
  }, [today]);

  return (
    <div className="pt-3">
      <ul className="divide-y divide-line border-y border-line-2">
        {active.map((h) => {
          const done = week.filter((d) => checkIns[d]?.includes(h.id)).length;
          return (
            <li key={h.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-ink">{habitLabel(h, locale)}</div>
                <div className="truncate text-xs text-ink-3">{h.description}</div>
              </div>
              <span className={cn('shrink-0 text-xs tabular-nums', done >= h.targetPerWeek ? 'text-leaf-t' : 'text-ink-2')}>
                {tr(locale, `本周 ${done} / ${h.targetPerWeek} 天`, `${done} of ${h.targetPerWeek} this week`)}
              </span>
              <IconButton label={tr(locale, `删除 ${h.name}`, `Delete ${h.name}`)} onClick={() => deleteHabit(h.id)} className="-mr-2 text-ink-3 hover:bg-chili/14 hover:text-chili-t">
                <Trash2 className="h-4 w-4" />
              </IconButton>
            </li>
          );
        })}
      </ul>
      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          addHabit({
            name: name.trim().slice(0, 40),
            description: tr(locale, `每周 ${target} 天`, `${target} days a week`),
            category,
            color: CATEGORY_COLOR[category],
            targetPerWeek: target,
          });
          setName('');
        }}
      >
        <label className="min-w-48 flex-1 text-xs text-ink-2">
          {tr(locale, '新习惯，越小越容易坚持', 'New habit. Small ones stick')}
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={tr(locale, '晚饭后走 20 分钟', 'Walk 20 min after dinner')} className="lp-field mt-1 block h-11 w-full rounded-xl px-3 text-base" />
        </label>
        <label className="text-xs text-ink-2">
          {tr(locale, '类别', 'Type')}
          <select value={category} onChange={(e) => setCategory(e.target.value as HabitCategory)} className="lp-field mt-1 block h-11 rounded-xl px-3 text-sm">
            <option value="nutrition">{tr(locale, '饮食', 'Food')}</option>
            <option value="movement">{tr(locale, '活动', 'Movement')}</option>
            <option value="hydration">{tr(locale, '喝水', 'Water')}</option>
            <option value="recovery">{tr(locale, '睡眠', 'Sleep')}</option>
            <option value="mindfulness">{tr(locale, '记录', 'Logging')}</option>
          </select>
        </label>
        <label className="text-xs text-ink-2">
          {tr(locale, '每周几天', 'Days a week')}
          <select value={target} onChange={(e) => setTarget(Number(e.target.value))} className="lp-field mt-1 block h-11 rounded-xl px-3 text-sm">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        <Button type="submit" disabled={!name.trim()}>{tr(locale, '加上', 'Add')}</Button>
      </form>
    </div>
  );
}

/** How long it has been kept up, shown as the days themselves */
export function StreakView() {
  const locale = useLocale();
  const today = toLocalIsoDate();
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const rested = useHealthStore((s) => s.streakFreezeDates);
  const checkIns = useHealthStore((s) => s.habitCheckIns[today]);
  const openLog = useHealthStore((s) => s.openLog);
  const habits = useActiveHabits();
  const series = useWeightSeries();

  const streak = useMemo(() => computeLogStreak(foodLogs, rested, today), [foodLogs, rested, today]);
  const loggedDays = useMemo(() => new Set(foodLogs.map((f) => f.date)).size, [foodLogs]);
  const loggedToday = useMemo(() => foodLogs.some((f) => f.date === today), [foodLogs, today]);
  const week = useDayMarks(addDaysIso(today, -1), 7).filter((d) => d.kcal > 0);
  const weekAvg = week.length ? Math.round(week.reduce((s, d) => s + d.kcal, 0) / week.length) : 0;
  const weekProtein = week.length ? Math.round(week.reduce((s, d) => s + d.proteinG, 0) / week.length) : 0;
  const onTarget = week.filter((d) => d.kcal <= d.target * 1.08).length;
  const weekDelta = trendDeltaOverDays(series, today, 7);
  const workouts = exerciseLogs.filter((e) => e.date > addDaysIso(today, -7) && e.date <= today).length;
  const habitsDone = habits.filter((h) => checkIns?.includes(h.id)).length;

  return (
    <div className="space-y-11">
      <section>
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <p className="flex items-end gap-3 text-ink">
            <Num value={streak.current} className="text-[104px] font-extrabold leading-[0.78] tracking-tight sm:text-[136px]" />
            <span className="pb-1 text-lg text-ink-2">{tr(locale, streak.current > 0 ? '天，连着记' : '天', streak.current === 1 ? 'day in a row' : 'days in a row')}</span>
          </p>
          <div className="max-w-[40ch] flex-1 basis-64 text-sm leading-relaxed text-ink-2">
            <p>
              {streak.current === 0
                ? tr(locale, '今天记一餐，就从 1 开始。', 'Log one meal today and this starts at 1.')
                : loggedToday
                  ? tr(locale, '今天已经记上了。', 'Today is already in.')
                  : tr(locale, '今天还没记。记一餐，这个数就接着往上走。', 'Nothing logged today yet. One meal keeps this going.')}{' '}
              {loggedDays > 0 && tr(locale, `最长连着 ${streak.best} 天，一共记了 ${loggedDays} 天。`, `Longest run ${streak.best} days, ${loggedDays} days logged in all.`)}
            </p>
            {!loggedToday && <Button className="mt-4" onClick={() => openLog()}>{tr(locale, '记一餐', 'Log a meal')}</Button>}
          </div>
        </div>
        <div className="mt-8">
          <DayWall today={today} />
        </div>
      </section>

      <div className="grid gap-x-14 gap-y-10 lg:grid-cols-12">
        <section className="lg:col-span-7">
          <div className="flex items-baseline justify-between">
            <PanelTitle zh="今天的小习惯" en="Today's habits" />
            {habits.length > 0 && <span className="text-sm tabular-nums text-ink-3">{habitsDone} / {habits.length}</span>}
          </div>
          {habits.length > 0 ? (
            <div className="mt-3">
              <HabitChips date={today} />
            </div>
          ) : (
            <p className="mt-2 text-sm text-ink-2">{tr(locale, '还没有习惯。加一个小到不会失败的。', 'No habits yet. Add one too small to fail.')}</p>
          )}
          <Fold className="mt-4" summaryClassName="w-auto justify-start gap-1.5" defaultOpen={habits.length === 0} summary={tr(locale, '增加或删除习惯', 'Add or remove habits')}>
            <ManageHabits today={today} />
          </Fold>
        </section>

        <section className="lg:col-span-5">
          <PanelTitle zh="最近 7 天" en="The last 7 days" />
          <dl className="mt-2 divide-y divide-line-2">
            {[
              { k: tr(locale, '体重趋势', 'Weight trend'), v: series.length > 1 ? formatWeightDelta(weekDelta, unit, 1) : '–' },
              { k: tr(locale, '平均每天吃', 'Average intake'), v: week.length ? tr(locale, `${weekAvg.toLocaleString()} 千卡`, `${weekAvg.toLocaleString()} kcal`) : '–' },
              { k: tr(locale, '在目标以内', 'Days within target'), v: week.length ? tr(locale, `${onTarget} / ${week.length} 天`, `${onTarget} of ${week.length}`) : '–' },
              { k: tr(locale, '平均蛋白质', 'Average protein'), v: week.length ? tr(locale, `${weekProtein} 克`, `${weekProtein} g`) : '–' },
              { k: tr(locale, '运动', 'Workouts'), v: tr(locale, `${workouts} 次`, `${workouts}`) },
            ].map((r) => (
              <div key={r.k} className="flex items-baseline justify-between py-3">
                <dt className="text-sm text-ink-2">{r.k}</dt>
                <dd className="text-lg font-bold tabular-nums text-ink">{r.v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
