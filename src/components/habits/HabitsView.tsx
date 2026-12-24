import { isAutoHabit } from '@/lib/autoHabits';
import { habitLabel, habitNote } from '@/lib/labels';
import { useCheckIns } from '@/lib/useCheckIns';
import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { addDaysIso, parseIsoDate, toLocalIsoDate } from '@/lib/date';
import { analyzeHabitAdherence, habitTip } from '@/lib/habitAnalytics';
import { formatDisplayDateLocalized, tr } from '@/lib/i18n';
import { computeHabitStreakStats, recentChange } from '@/lib/nutrition';
import { formatWeight, formatWeightDelta } from '@/lib/units';
import { TARGET_ROOM, weightAsOf, type DayMark } from '@/lib/dayMarks';
import { useDayMarks, useWeightSeries } from '@/lib/useDayData';
import type { HabitCategory } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { cn } from '@/lib/cn';
import { Chart } from '@/components/charts/Chart';
import { PosterPreviewModal } from '@/components/modals/PosterPreviewModal';
import { MiniDial } from '@/components/today/MiniDial';
import { HabitChecks } from '@/components/today/SideNotes';
import { Button, Card, PanelTitle, ProgressBar, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';

type Lens = 'days' | 'habits' | 'protein' | 'water';
const WEEKS = 24;
const CATEGORY_COLOR: Record<HabitCategory, string> = {
  nutrition: '#f0664c', hydration: '#4a97cf', movement: '#2ba08a', recovery: '#9a84ee', mindfulness: '#ffb81f',
};

function DayWall({ today, currentStreak }: { today: string; currentStreak: number }) {
  const locale = useLocale();
  const [lens, setLens] = useState<Lens>('days');
  const [hover, setHover] = useState<string | null>(null);
  const setSelectedDate = useHealthStore((s) => s.setSelectedDate);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const habits = useHealthStore((s) => s.habits);
  const { all: checkIns } = useCheckIns();
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const waterTarget = useHealthStore((s) => s.profile.waterTargetMl);
  const frozen = useHealthStore((s) => s.streakFreezeDates);

  // Columns are Monday-first weeks, ending with the current one
  const dow = (parseIsoDate(today).getUTCDay() + 6) % 7;
  const lastSunday = addDaysIso(today, 6 - dow);
  const all = useDayMarks(lastSunday, WEEKS * 7);
  const firstUsed = all.findIndex((d) => d.kcal > 0 || checkIns[d.date]?.length);
  // A new user sees a wall sized to what they have, not half a year of blanks
  const startWeek = firstUsed < 0 ? WEEKS - 4 : Math.max(0, Math.min(WEEKS - 4, Math.floor(firstUsed / 7)));
  const days = all.slice(startWeek * 7);
  const weeks = days.length / 7;

  const water = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of waterLogs) m.set(w.date, (m.get(w.date) ?? 0) + w.amountMl);
    return m;
  }, [waterLogs]);
  const activeIds = useMemo(() => new Set(habits.filter((h) => !h.archived).map((h) => h.id)), [habits]);

  const read = (d: DayMark): { level: number; text: string } => {
    if (lens === 'habits') {
      const done = (checkIns[d.date] ?? []).filter((id) => activeIds.has(id)).length;
      return { level: activeIds.size ? done / activeIds.size : 0, text: tr(locale, `完成 ${done} / ${activeIds.size} 个小习惯`, `${done} of ${activeIds.size} habits`) };
    }
    if (lens === 'protein') return { level: d.proteinG / Math.max(1, d.proteinTarget), text: tr(locale, `蛋白质 ${Math.round(d.proteinG)} / ${d.proteinTarget} 克`, `${Math.round(d.proteinG)} / ${d.proteinTarget} g protein`) };
    if (lens === 'water') {
      const ml = water.get(d.date) ?? 0;
      return { level: ml / Math.max(1, waterTarget), text: tr(locale, `喝水 ${ml} / ${waterTarget} 毫升`, `${ml} / ${waterTarget} ml water`) };
    }
    return {
      level: d.kcal / Math.max(1, d.target),
      text: d.kcal
        ? tr(locale, `吃了 ${Math.round(d.kcal).toLocaleString()} 千卡，目标 ${d.target.toLocaleString()}，${d.meals.length} 餐`, `${Math.round(d.kcal).toLocaleString()} of ${d.target.toLocaleString()} kcal, ${d.meals.length} meals`)
        : tr(locale, '没有记录', 'Nothing logged'),
    };
  };
  const lensColor = { days: '', habits: 'var(--yolk)', protein: 'var(--protein)', water: 'var(--water)' }[lens];
  const focus = hover ? days.find((d) => d.date === hover) : null;

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <p className="font-display text-[34px] leading-tight text-ink sm:text-[40px]">
          {currentStreak > 0 ? tr(locale, `连续 ${currentStreak} 天`, `${currentStreak} days in a row`) : tr(locale, '从今天开始', 'Start today')}
        </p>
        <Segmented<Lens>
          label={tr(locale, '看什么', 'Show')}
          value={lens}
          onChange={setLens}
          options={[
            { id: 'days', label: tr(locale, '每一天', 'Days') },
            { id: 'habits', label: tr(locale, '小习惯', 'Habits') },
            { id: 'protein', label: tr(locale, '蛋白质', 'Protein') },
            { id: 'water', label: tr(locale, '喝水', 'Water') },
          ]}
        />
      </div>
      <p className="mt-2 min-h-6 text-sm text-ink-2" aria-live="polite">
        {focus ? (
          <>
            <strong className="font-semibold text-ink">{formatDisplayDateLocalized(focus.date, today, locale)}</strong>{' '}
            {read(focus).text}
            {frozen.includes(focus.date) && tr(locale, '，用了休息券', ', rest pass used')}
          </>
        ) : lens === 'days' ? (
          tr(locale, '每天一颗蛋黄：填得越满，吃得越接近目标，每根光芒是一餐。橙色是吃多了的日子。', 'One yolk a day: fuller means closer to target, each ray is a meal, orange is a day over.')
        ) : (
          tr(locale, '颜色越满，那天完成得越多。点一天可以回去看。', 'Fuller colour means more done that day. Tap a day to open it.')
        )}
      </p>

      <div className="no-scrollbar mt-4 overflow-x-auto pb-1" ref={(el) => { if (el && el.scrollLeft === 0) el.scrollLeft = el.scrollWidth; }}>
        <div className="grid grid-flow-col grid-rows-[18px_repeat(7,auto)] gap-0.5" style={{ gridTemplateColumns: `22px repeat(${weeks}, minmax(${weeks > 14 ? 34 : 44}px, ${weeks > 14 ? '1fr' : '72px'}))` }}>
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
                const r = read(d);
                const rest = frozen.includes(d.date);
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
                      setActiveTab('dashboard');
                    }}
                    aria-label={`${d.date} ${r.text}`}
                    className={cn('flex aspect-square cursor-pointer items-center justify-center rounded-xl hover:bg-panel', d.date === today && 'bg-panel')}
                  >
                    {lens === 'days' ? (
                      <MiniDial meals={d.meals} fill={r.level} over={r.level > TARGET_ROOM} frozen={rest} className="h-full w-full max-w-[60px]" />
                    ) : (
                      <span
                        className="rounded-full"
                        style={{
                          width: `${r.level > 0 ? 26 + 50 * Math.min(1, r.level) : 14}%`,
                          height: `${r.level > 0 ? 26 + 50 * Math.min(1, r.level) : 14}%`,
                          background: r.level > 0 ? lensColor : 'var(--line-2)',
                          opacity: r.level > 0 ? 0.45 + 0.55 * Math.min(1, r.level) : 1,
                          outline: rest ? '2px solid var(--water)' : undefined,
                          outlineOffset: 2,
                        }}
                      />
                    )}
                  </button>
                );
              }),
            ];
          })}
        </div>
      </div>
    </section>
  );
}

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
  const weightKg = weightAsOf(series, today, profile.startWeightKg);
  const week = useDayMarks(addDaysIso(today, -1), 7).filter((d) => d.kcal > 0);
  const weekAvg = week.length ? Math.round(week.reduce((s, d) => s + d.kcal, 0) / week.length) : 0;
  const weekProtein = week.length ? Math.round(week.reduce((s, d) => s + d.proteinG, 0) / week.length) : 0;
  const weekChange = recentChange(series, today, 7);
  const weekDelta = weekChange ? formatWeightDelta(weekChange.deltaKg, unit, 1) : null;
  const workouts = exerciseLogs.filter((e) => e.date > addDaysIso(today, -7) && e.date <= today).length;
  const yesterday = addDaysIso(today, -1);

  const milestones = useMemo(() => {
    const lost = Math.max(0, profile.startWeightKg - weightKg);
    const loggedDays = new Set(foodLogs.map((f) => f.date)).size;
    const byDay = new Map<string, number>();
    for (const w of waterLogs) byDay.set(w.date, (byDay.get(w.date) ?? 0) + w.amountMl);
    const waterDays = [...byDay.values()].filter((v) => v >= profile.waterTargetMl * 0.9).length;
    const kg = (n: number) => formatWeight(n, unit, unit === 'lbs' ? 1 : 0);
    return [
      { zh: '连续 7 天', en: '7 days in a row', has: streak.bestStreak, need: 7 },
      { zh: '连续 21 天', en: '21 days in a row', has: streak.bestStreak, need: 21 },
      { zh: '记满 14 天饮食', en: '14 days of food logged', has: loggedDays, need: 14 },
      { zh: '运动 12 次', en: '12 workouts', has: exerciseLogs.length, need: 12 },
      { zh: '喝够水 15 天', en: '15 days of enough water', has: waterDays, need: 15 },
      { zh: `轻了 ${kg(1)}`, en: `Down ${kg(1)}`, has: lost, need: 1 },
      { zh: `轻了 ${kg(3)}`, en: `Down ${kg(3)}`, has: lost, need: 3 },
      { zh: `轻了 ${kg(5)}`, en: `Down ${kg(5)}`, has: lost, need: 5 },
    ];
  }, [profile, weightKg, foodLogs, waterLogs, exerciseLogs, streak.bestStreak, unit]);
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
      <DayWall today={today} currentStreak={streak.currentStreak} />

      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <HabitChecks date={selectedDate} />
          <Button size="sm" variant="ghost" className="-ml-3.5 mt-3" onClick={() => setManaging((v) => !v)} aria-expanded={managing}>
            {managing ? tr(locale, '改好了', 'Done') : tr(locale, '增加或删除习惯', 'Add or remove habits')}
          </Button>
          {managing && <ManageHabits />}
        </div>
        <div className="lg:col-span-5">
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

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-[60ch]">
          <PanelTitle zh="休息券" en="Rest passes" />
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
            {tr(
              locale,
              `生病、出差、聚餐，漏一天很正常。用一张休息券，连续天数不会断。每坚持 7 天送一张，最多存 3 张，你现在有 ${streak.availableShields} 张。`,
              `Sick, travelling, eating out: missing a day is normal. A pass keeps your streak. You earn one every 7 days, up to 3. You have ${streak.availableShields}.`,
            )}
          </p>
        </div>
        {freezeDates.includes(yesterday) ? (
          <span className="text-sm text-water-t">{tr(locale, '昨天已经用了一张', 'Used for yesterday')}</span>
        ) : (
          <Button variant="subtle" disabled={streak.availableShields === 0} onClick={() => activateStreakFreeze(yesterday)}>
            {tr(locale, '给昨天用一张', 'Use one for yesterday')}
          </Button>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <PanelTitle zh="每周走势" en="Week by week" />
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{habitTip(adherence, locale, (h) => habitLabel({ id: h.habitId, name: h.name }, locale, profile))}</p>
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
        </Card>
        <Card className="lg:col-span-5">
          <PanelTitle zh="哪个最稳" en="Steadiest habits" />
          <p className="mt-1.5 text-sm text-ink-2">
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
        </Card>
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
