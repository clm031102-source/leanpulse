import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { addDaysIso, parseIsoDate } from '@/lib/date';
import { TARGET_ROOM, type DayMark } from '@/lib/dayMarks';
import { formatDisplayDateLocalized, tr } from '@/lib/i18n';
import { noStreakLabel } from '@/lib/labels';
import { calm } from '@/lib/motion';
import { useCheckIns } from '@/lib/useCheckIns';
import { useDayMarks } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { MiniDial } from '@/components/today/MiniDial';
import { Segmented } from '@/components/ui/Primitives';

type Lens = 'days' | 'habits' | 'protein' | 'water';

/**
 * Every day as a yolk. A finger or a mouse moving over the wall swells the days around it, so
 * even on a phone each one can be read and picked.
 */
export function DayWall({ today, currentStreak, hasEarlier, weeks: most = 24, lenses = true, note, aside }: {
  today: string;
  currentStreak: number;
  hasEarlier: boolean;
  /** How far back it goes at most */
  weeks?: number;
  lenses?: boolean;
  /** Said under the headline while no day is being looked at */
  note?: React.ReactNode;
  aside?: React.ReactNode;
}) {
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
  const wall = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const down = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  // Columns are Monday-first weeks, ending with the current one
  const dow = (parseIsoDate(today).getUTCDay() + 6) % 7;
  const lastSunday = addDaysIso(today, 6 - dow);
  const all = useDayMarks(lastSunday, most * 7);
  const firstUsed = all.findIndex((d) => d.kcal > 0 || checkIns[d.date]?.length);
  // A new user sees a wall sized to what they have, not half a year of blanks
  const startWeek = firstUsed < 0 ? most - 4 : Math.max(0, Math.min(most - 4, Math.floor(firstUsed / 7)));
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

  const open = (date: string) => {
    setSelectedDate(date);
    setActiveTab('dashboard');
    window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  };

  /** Swells the days near a point and pushes their neighbours aside; null puts everything back */
  const swell = useCallback((at: { x: number; y: number } | null) => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const el = wall.current;
      if (!el) return;
      const cells = [...el.querySelectorAll<HTMLElement>('[data-cell]')];
      if (!at || calm()) {
        for (const c of cells) if (c.style.transform) c.style.transform = '';
        return;
      }
      const box = el.getBoundingClientRect();
      const size = cells[0]?.offsetWidth ?? 30;
      const reach = Math.max(46, size * 1.7);
      const big = Math.min(1.1, 46 / size);
      for (const c of cells) {
        const cx = c.offsetLeft + c.offsetWidth / 2 - el.scrollLeft;
        const cy = c.offsetTop + c.offsetHeight / 2;
        const dx = cx - (at.x - box.left);
        const dy = cy - (at.y - box.top);
        const d = Math.hypot(dx, dy);
        if (d > reach * 2.4) {
          if (c.style.transform) c.style.transform = '';
          continue;
        }
        const f = Math.exp(-((d / reach) ** 2));
        const push = d > 1 ? (size * 0.34 * big * Math.exp(-(((d - reach) / reach) ** 2))) / d : 0;
        c.style.transform = `translate(${(dx * push).toFixed(1)}px, ${(dy * push).toFixed(1)}px) scale(${(1 + big * f).toFixed(3)})`;
        c.style.zIndex = String(Math.round(f * 10));
      }
    });
  }, []);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const nearest = (e: { clientX: number; clientY: number }): string | null => {
    const el = wall.current!;
    const box = el.getBoundingClientRect();
    let best: string | null = null;
    let least = Infinity;
    for (const c of el.querySelectorAll<HTMLElement>('[data-cell]')) {
      const d = Math.hypot(c.offsetLeft + c.offsetWidth / 2 - el.scrollLeft - (e.clientX - box.left), c.offsetTop + c.offsetHeight / 2 - (e.clientY - box.top));
      if (d < least) { least = d; best = c.dataset.cell!; }
    }
    return least < 60 ? best : null;
  };
  const leave = () => {
    down.current = null;
    setHover(null);
    swell(null);
  };

  // The wall fills week by week the first time it is looked at
  const [seen, setSeen] = useState(() => calm() || typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen) return;
    const o = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold: 0.3 });
    o.observe(wall.current!);
    return () => o.disconnect();
  }, [seen]);

  return (
    <section className={cn(!lenses && 'day-wall-side')}>
      <div className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <p className="font-display text-[34px] leading-tight text-ink sm:text-[40px]">
          {currentStreak > 0 ? tr(locale, `连续 ${currentStreak} 天`, `${currentStreak} days in a row`) : noStreakLabel(hasEarlier, locale)}
        </p>
        {lenses && (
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
        )}
        {aside}
      </div>
      <p className="mt-2 min-h-11 max-w-[60ch] text-sm leading-relaxed text-ink-2" aria-live="polite">
        {focus ? (
          <>
            <strong className="font-semibold text-ink">{formatDisplayDateLocalized(focus.date, today, locale)}</strong>{' '}
            {read(focus).text}
            {frozen.includes(focus.date) && tr(locale, '，用了休息券', ', rest pass used')}
          </>
        ) : note ?? (lens === 'days' ? (
          tr(locale, '每天一颗蛋黄：填得越满，吃得越接近目标，每根光芒是一餐。橙色是吃多了的日子。', 'One yolk a day: fuller means closer to target, each ray is a meal, orange is a day over.')
        ) : (
          tr(locale, '颜色越满，那天完成得越多。点一天可以回去看。', 'Fuller colour means more done that day. Tap a day to open it.')
        ))}
      </p>
      </div>

      <div
        ref={wall}
        className={cn('day-wall mt-3', seen && 'is-seen')}
        style={{ gridTemplateColumns: `16px repeat(${weeks}, minmax(0, ${weeks > 14 ? '1fr' : '64px'}))` }}
        onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY, moved: false }; }}
        onPointerMove={(e) => {
          if (down.current && Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 8) down.current.moved = true;
          if (e.pointerType !== 'mouse' && !down.current) return;
          swell({ x: e.clientX, y: e.clientY });
          setHover(nearest(e));
        }}
        onPointerUp={(e) => {
          const tap = down.current && !down.current.moved;
          const day = nearest(e);
          if (e.pointerType !== 'mouse') leave();
          down.current = null;
          if (tap && day) open(day);
        }}
        onPointerLeave={leave}
        onPointerCancel={leave}
      >
        <div className="day-week" aria-hidden="true">
          <span className="day-month" />
          {(locale === 'en' ? ['M', '', 'W', '', 'F', '', 'S'] : ['一', '', '三', '', '五', '', '日']).map((l, i) => <span key={i} className="day-cell day-name">{l}</span>)}
        </div>
        {Array.from({ length: weeks }, (_, w) => {
          const col = days.slice(w * 7, w * 7 + 7);
          const month = Number(col[0].date.slice(5, 7));
          const prev = w > 0 ? Number(days[(w - 1) * 7].date.slice(5, 7)) : null;
          return (
            <div key={col[0].date} className="day-week">
              <span className="day-month">
                {month !== prev ? tr(locale, `${month}月`, parseIsoDate(col[0].date).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short' })) : ''}
              </span>
              {col.map((d, i) => {
                if (d.date > today) return <span key={d.date} className="day-cell" />;
                const r = read(d);
                const rest = frozen.includes(d.date);
                return (
                  <button
                    key={d.date}
                    data-cell={d.date}
                    type="button"
                    onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHover(d.date)}
                    onBlur={() => setHover(null)}
                    onClick={(e) => { if (e.detail === 0) open(d.date); }}
                    aria-label={`${d.date} ${r.text}`}
                    className={cn('day-cell', d.date === today && 'is-today')}
                    style={{ '--in': `${Math.min(24, w) * 34 + i * 16}ms` } as React.CSSProperties}
                  >
                    {lens === 'days' ? (
                      <MiniDial meals={d.meals} fill={r.level} over={r.level > TARGET_ROOM} frozen={rest} className="h-full w-full" />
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
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
