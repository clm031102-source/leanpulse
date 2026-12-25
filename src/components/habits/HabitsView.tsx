import { isAutoHabit } from '@/lib/autoHabits';
import { habitLabel, habitNote } from '@/lib/labels';
import { useCheckIns } from '@/lib/useCheckIns';
import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { addDaysIso, toLocalIsoDate } from '@/lib/date';
import { analyzeHabitAdherence, habitTip } from '@/lib/habitAnalytics';
import { tr } from '@/lib/i18n';
import { computeHabitStreakStats, recentChange } from '@/lib/nutrition';
import { formatWeightDelta } from '@/lib/units';
import { places } from '@/lib/places';
import { useDayData, useDayMarks, useWeightSeries } from '@/lib/useDayData';
import type { HabitCategory } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { cn } from '@/lib/cn';
import { Chart } from '@/components/charts/Chart';
import { PosterPreviewModal } from '@/components/modals/PosterPreviewModal';
import { DayWall } from '@/components/habits/DayWall';
import { MiniDial } from '@/components/today/MiniDial';
import { HabitChecks } from '@/components/habits/HabitChecks';
import { RhythmScore } from '@/components/habits/RhythmScore';
import { Button, Card, PanelTitle, ProgressBar, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';

const CATEGORY_COLOR: Record<HabitCategory, string> = {
  nutrition: '#f0664c', hydration: '#4a97cf', movement: '#2ba08a', recovery: '#9a84ee', mindfulness: '#ffb81f',
};

function ManageHabits() {
  const locale = useLocale();
  const habits = useHealthStore((s) => s.habits);
  const addHabit = useHealthStore((s) => s.addHabit);
  const deleteHabit = useHealthStore((s) => s.deleteHabit);
  const profile = useHealthStore((s) => s.profile);
  const [name, setName] = useState('');
  const [target, setTarget] = useState(5);
  const [category, setCategory] = useState<HabitCategory>('nutrition');
  const active = habits.filter((h) => !h.archived);

  return (
    <div className="fade-in mt-4">
      <ul className="divide-y divide-line border-y border-line-2">
        {active.map((h) => (
          <li key={h.id} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-ink">{habitLabel(h, locale, profile)}</div>
              <div className="truncate text-xs text-ink-3">{isAutoHabit(h) ? tr(locale, '记录里够了会自己打勾', 'Ticks itself from what you log') : habitNote(h, locale)}</div>
            </div>
            <span className="shrink-0 text-xs text-ink-2">{tr(locale, `每周 ${h.targetPerWeek} 天`, `${h.targetPerWeek} days a week`)}</span>
            <button
              type="button"
              onClick={() => deleteHabit(h.id)}
              aria-label={tr(locale, `删除 ${habitLabel(h, locale, profile)}`, `Delete ${habitLabel(h, locale, profile)}`)}
              className="cursor-pointer rounded-full p-2 text-ink-3 hover:bg-chili/14 hover:text-chili-t"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          addHabit({
            name: name.trim(),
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
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr(locale, '晚饭后走 20 分钟', 'Walk 20 min after dinner')} className="lp-field mt-1 block h-10 w-full rounded-xl px-3 text-sm" />
        </label>
        <label className="text-xs text-ink-2">
          {tr(locale, '类别', 'Type')}
          <select value={category} onChange={(e) => setCategory(e.target.value as HabitCategory)} className="lp-field mt-1 block h-10 rounded-xl px-3 text-sm">
            <option value="nutrition">{tr(locale, '饮食', 'Food')}</option>
            <option value="movement">{tr(locale, '活动', 'Movement')}</option>
            <option value="hydration">{tr(locale, '喝水', 'Water')}</option>
            <option value="recovery">{tr(locale, '睡眠', 'Sleep')}</option>
            <option value="mindfulness">{tr(locale, '记录', 'Logging')}</option>
          </select>
        </label>
        <label className="text-xs text-ink-2">
          {tr(locale, '每周几天', 'Days a week')}
          <select value={target} onChange={(e) => setTarget(Number(e.target.value))} className="lp-field mt-1 block h-10 rounded-xl px-3 text-sm">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        <Button type="submit" disabled={!name.trim()}>{tr(locale, '加上', 'Add')}</Button>
      </form>
    </div>
  );
}

export function HabitsView() {
  const locale = useLocale();
  const today = toLocalIsoDate();
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const profile = useHealthStore((s) => s.profile);
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const habits = useHealthStore((s) => s.habits);
  const { all: habitCheckIns } = useCheckIns();
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const freezeDates = useHealthStore((s) => s.streakFreezeDates);
  const activateStreakFreeze = useHealthStore((s) => s.activateStreakFreeze);
  const showToast = useHealthStore((s) => s.showToast);
  const series = useWeightSeries();
  const day = useDayData();
  const [look, setLook] = useState<'weeks' | 'habits'>('weeks');
  const [managing, setManaging] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);

  const streak = useMemo(
    () => computeHabitStreakStats(habits, habitCheckIns, foodLogs, waterLogs, freezeDates, today),
    [habits, habitCheckIns, foodLogs, waterLogs, freezeDates, today],
  );
  // The first thing they logged, whatever it was
  const since = useMemo(
    () => foodLogs.reduce((min, f) => (f.date < min ? f.date : min), Object.keys(habitCheckIns).filter((d) => habitCheckIns[d].length > 0).sort()[0] ?? today),
    [foodLogs, habitCheckIns, today],
  );
  const adherence = useMemo(() => analyzeHabitAdherence(habits, habitCheckIns, today, 8, since), [habits, habitCheckIns, today, since]);
  const week = useDayMarks(addDaysIso(today, -1), 7).filter((d) => d.kcal > 0);
  const weekAvg = week.length ? Math.round(week.reduce((s, d) => s + d.kcal, 0) / week.length) : 0;
  const weekProtein = week.length ? Math.round(week.reduce((s, d) => s + d.proteinG, 0) / week.length) : 0;
  const weekChange = recentChange(series, today, 7);
  const weekDelta = weekChange ? formatWeightDelta(weekChange.deltaKg, unit, 1) : null;
  const workouts = exerciseLogs.filter((e) => e.date > addDaysIso(today, -7) && e.date <= today).length;
  const yesterday = addDaysIso(today, -1);

  const milestones = useMemo(
    () => places({ profile, series, foodLogs, waterLogs, exerciseLogs, bestStreak: streak.bestStreak, unit }),
    [profile, series, foodLogs, waterLogs, exerciseLogs, streak.bestStreak, unit],
  );
  const reached = milestones.filter((m) => m.has >= m.need).length;

  const copyReport = async () => {
    const text = [
      tr(locale, `轻律周报 ${today}`, `LeanPulse week, ${today}`),
      tr(locale, `连续记录 ${streak.currentStreak} 天`, `${streak.currentStreak} days in a row`),
      ...(weekDelta ? [tr(locale, `7 天体重趋势 ${weekDelta}`, `7-day weight trend ${weekDelta}`)] : []),
      ...(week.length ? [tr(locale, `平均每天 ${weekAvg.toLocaleString()} 千卡，蛋白质 ${weekProtein} 克`, `${weekAvg.toLocaleString()} kcal and ${weekProtein} g of protein a day`)] : []),
      tr(locale, `运动 ${workouts} 次`, `${workouts} workouts`),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast(tr(locale, '周报文字已复制', 'Weekly summary copied'));
    } catch {
      showToast(tr(locale, '浏览器不让复制，可以改用海报', 'Copy was blocked. Try the poster instead'));
    }
  };

  return (
    <div className="space-y-12">
      <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
        <div>
          <DayWall today={today} currentStreak={streak.currentStreak} hasEarlier={since < today} />
          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-2">
            <span className="flex items-center gap-2 text-ink">
              <span className="flex gap-1" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className={cn('rest-pass', i < streak.availableShields && 'is-left')} />)}</span>
              {tr(locale, `休息券 ${streak.availableShields} 张`, `${streak.availableShields} rest ${streak.availableShields === 1 ? 'pass' : 'passes'}`)}
            </span>
            {freezeDates.includes(yesterday) ? (
              <span className="text-water-t">{tr(locale, '昨天已经用了一张', 'Used for yesterday')}</span>
            ) : (
              <Button size="sm" variant="subtle" disabled={streak.availableShields === 0} onClick={() => activateStreakFreeze(yesterday)}>
                {tr(locale, '给昨天用一张', 'Use one for yesterday')}
              </Button>
            )}
            <span className="basis-full text-xs text-ink-3">
              {tr(locale, '漏一天很正常，用一张，连续天数不会断。每坚持 7 天送一张，最多存 3 张。', 'Missing a day is normal. A pass keeps your streak. You earn one every 7 days, up to 3.')}
            </span>
          </div>
        </div>
        <div>
          <HabitChecks date={selectedDate > today ? today : selectedDate} />
          {day.when !== 'ahead' && <div className="mt-6"><RhythmScore data={day} /></div>}
          <Button size="sm" variant="ghost" className="-ml-3.5 mt-3" onClick={() => setManaging((v) => !v)} aria-expanded={managing}>
            {managing ? tr(locale, '改好了', 'Done') : tr(locale, '增加或删除习惯', 'Add or remove habits')}
          </Button>
          {managing && <ManageHabits />}
        </div>
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PanelTitle zh="做得怎么样" en="How it is going" />
            <Segmented<'weeks' | 'habits'>
              label={tr(locale, '看什么', 'Show')} value={look} onChange={setLook}
              options={[{ id: 'weeks', label: tr(locale, '每周走势', 'Week by week') }, { id: 'habits', label: tr(locale, '哪个最稳', 'Steadiest') }]}
            />
          </div>
          {look === 'weeks' ? (
            <div key="weeks" className="page-in">
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{habitTip(adherence, locale, (h) => habitLabel({ id: h.habitId, name: h.name }, locale, profile))}</p>
              {adherence.avg8WeekPct > 0 && adherence.weeklyTrend.length > 1 && <div className="mt-3">
                <Chart
                  label={tr(locale, '每周习惯完成率', 'Weekly habit completion')}
                  height={210}
                  names={adherence.weeklyTrend.map((w) => `${w.startIso.slice(5)} – ${w.endIso.slice(5)}`)}
                  ticks={adherence.weeklyTrend.map((w, i, a) => (i === a.length - 1 ? tr(locale, '本周', 'Now') : `${Number(w.startIso.slice(5, 7))}/${Number(w.startIso.slice(8))}`))}
                  series={[{ id: 'pct', label: tr(locale, '完成率', 'Done'), color: 'var(--yolk)', kind: 'bars', values: adherence.weeklyTrend.map((w) => w.adherencePct) }]}
                  format={(v) => `${v}%`}
                  fromZero
                />
              </div>}
            </div>
          ) : (
            <div key="habits" className="page-in">
              <p className="mt-2 text-sm text-ink-2">
                {adherence.daysSeen >= 29
                  ? tr(locale, '近 30 天，按每周目标算', 'Last 30 days against the weekly goal')
                  : tr(locale, '从开始那天算起，按每周目标算', 'Since your first day, against the weekly goal')}
              </p>
              <ul className="mt-4 space-y-3.5">
                {adherence.rankings.map((h) => (
                  <li key={h.habitId}>
                    <div className="flex justify-between text-sm">
                      <span className="text-ink">{habitLabel({ id: h.habitId, name: h.name }, locale, profile)}</span>
                      <span className="text-ink-2">{tr(locale, `${h.done30d} 天，${h.adherencePct}%`, `${h.done30d} d, ${h.adherencePct}%`)}</span>
                    </div>
                    <ProgressBar value={h.adherencePct} max={100} colorClass={h.adherencePct >= 80 ? 'bg-ink' : 'bg-ink-3'} heightClass="h-1.5" className="mt-1.5" />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
        <div>
          <PanelTitle zh="这一周" en="This week" />
          <dl className="mt-2 divide-y divide-line-2">
            {[
              { k: tr(locale, '体重趋势', 'Weight trend'), v: weekDelta ?? '–' },
              { k: tr(locale, '平均每天吃', 'Average intake'), v: week.length ? tr(locale, `${weekAvg.toLocaleString()} 千卡`, `${weekAvg.toLocaleString()} kcal`) : '–' },
              { k: tr(locale, '平均蛋白质', 'Average protein'), v: week.length ? tr(locale, `${weekProtein} 克`, `${weekProtein} g`) : '–' },
              { k: tr(locale, '运动', 'Workouts'), v: tr(locale, `${workouts} 次`, `${workouts}`) },
            ].map((r) => (
              <div key={r.k} className="flex items-baseline justify-between py-3">
                <dt className="text-sm text-ink-2">{r.k}</dt>
                <dd className="text-lg font-bold text-ink">{r.v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => setPosterOpen(true)}>{tr(locale, '做成海报', 'Make a poster')}</Button>
            <Button variant="subtle" onClick={copyReport}>{tr(locale, '复制文字', 'Copy text')}</Button>
          </div>
        </div>
      </div>

      <section>
        <div className="flex items-baseline justify-between">
          <PanelTitle zh="走到过的地方" en="Milestones" />
          <span className="text-sm text-ink-3">{reached} / {milestones.length}</span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
          {milestones.map((m) => {
            const f = Math.min(1, m.has / m.need);
            return (
              <div key={m.en} className="flex items-center gap-3">
                <MiniDial meals={f > 0 ? Array.from({ length: 8 }, (_, i) => ({ minutes: i * 180, calories: f >= 1 ? 300 : 0 })) : []} fill={f} className={cn('h-14 w-14 shrink-0', f < 1 && 'opacity-60')} />
                <div>
                  <div className={cn('text-sm', f >= 1 ? 'font-semibold text-ink' : 'text-ink-2')}>{tr(locale, m.zh, m.en)}</div>
                  {f < 1 && <div className="text-xs text-ink-3">{Math.round(f * 100)}%</div>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {posterOpen && <PosterPreviewModal open={posterOpen} onClose={() => setPosterOpen(false)} />}
    </div>
  );
}
