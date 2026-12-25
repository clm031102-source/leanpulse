import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { addDaysIso, formatPastDay, formatShortDateZh, parseIsoDate } from '@/lib/date';
import { daysHeld, goalDirection, tooLight } from '@/lib/goal';
import { tr } from '@/lib/i18n';
import { kgAt, weightJourney, weightSpan } from '@/lib/journey';
import { simulateWhatIfTrajectory } from '@/lib/labelAndSimulator';
import { buildWeightMilestonePlan } from '@/lib/milestones';
import { calm, easeInOut, easeOut, tween } from '@/lib/motion';
import { recentChange, type AdaptiveTdeeReport } from '@/lib/nutrition';
import { roughly } from '@/lib/roughDate';
import { formatWeight, formatWeightNumber, weightUnitLabel } from '@/lib/units';
import type { DayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { lightness, weightTypeStyle } from '@/lib/weightType';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, PanelTitle } from '@/components/ui/Primitives';

const WALK = 2000;
const LESS = -100;

/**
 * The yolk rolls down the line of their weight and stops at today. Pulled back it shows any day
 * behind, pulled ahead the days to come; the figure loses weight along with the number.
 */
export function WeightScene({ data, adaptive }: { data: DayData; adaptive: AdaptiveTdeeReport }) {
  const locale = useLocale();
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const { profile, series, weightKg, date } = data;
  const [w, setW] = useState(358);
  const [walk, setWalk] = useState(false);
  const [less, setLess] = useState(false);

  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const number = useRef<HTMLSpanElement>(null);
  const caption = useRef<HTMLSpanElement>(null);
  const at = useRef<number | null>(null);
  const pace = useRef(0);
  const stop = useRef<() => void>(() => {});
  const seen = useRef(false);
  const held = useRef(false);

  const plan = useMemo(
    () => buildWeightMilestonePlan({
      startWeightKg: profile.startWeightKg, currentWeightKg: weightKg, targetWeightKg: profile.targetWeightKg,
      weeklyRateKg: adaptive.weeklyRateKg ?? profile.weeklyRateKg,
    }),
    [profile, weightKg, adaptive.weeklyRateKg],
  );
  // Light enough for their height already: no road further down is drawn
  const light = profile.weeklyRateKg < 0 && tooLight(profile, weightKg);
  const goalDate = plan.applicable && !plan.goalReached && !light ? adaptive.projectedGoalDate : null;
  const j = useMemo(() => weightJourney({ series, date, targetKg: profile.targetWeightKg, goalDate }), [series, date, profile.targetWeightKg, goalDate]);

  const upTo = series.filter((p) => p.date <= date);
  const last = upTo[upTo.length - 1];
  const week = recentChange(series, date, 7);
  const weighedOn = last && last.date !== date ? formatPastDay(last.date, date) : null;
  const weeksHeld = profile.weeklyRateKg === 0 ? Math.floor(daysHeld(profile, upTo) / 7) : 0;
  const holding = weeksHeld >= 2 ? tr(locale, `在目标附近守住 ${weeksHeld} 周了。`, `Held near your goal for ${weeksHeld} weeks.`) : null;
  const num = useCallback((kg: number) => formatWeightNumber(kg, unit, 1), [unit]);

  const canTry = data.isToday && goalDate !== null && goalDirection(profile) < 0;
  const trying = canTry && (walk || less);
  const sim = useMemo(
    () => (canTry && j
      ? simulateWhatIfTrajectory({
          currentWeightKg: weightKg, targetWeightKg: profile.targetWeightKg, baselineWeeklyRateKg: j.kgPerDay * 7, startDateIso: date,
          extraDailySteps: walk ? WALK : 0, dailyCalorieShift: less ? LESS : 0, refeedDaysPerMonth: 0,
        })
      : null),
    [canTry, j, weightKg, profile.targetWeightKg, date, walk, less],
  );

  // ------------------------------------------------------------ the map
  const [lo, hi] = useMemo(
    () => weightSpan(j ? [...j.past.flatMap((p) => [p.kg, p.scale]), kgAt(j, j.end), ...(j.goalDay ? [j.targetKg] : [])] : [profile.targetWeightKg]),
    [j, profile.targetWeightKg],
  );
  // A weight that stays where it is needs no tall picture
  const h = Math.round((w < 560 ? 236 : 320) * (hi - lo > 3.01 ? 1 : 0.76));
  const map = useMemo(() => {
    if (!j) return null;
    const room = hi - lo;
    const pad = { l: 12, r: j.end > j.today ? 30 : 16, t: 40, b: 40 };
    return {
      x: (day: number) => pad.l + (day / Math.max(1, j.end)) * (w - pad.l - pad.r),
      y: (kg: number) => pad.t + ((hi - kg) / room) * (h - pad.t - pad.b),
      day: (x: number) => Math.max(0, Math.min(j.end, ((x - pad.l) / (w - pad.l - pad.r)) * j.end)),
    };
  }, [j, w, h, lo, hi]);

  const lines = useMemo(() => {
    if (!j || !map) return null;
    return { past: j.past.map((p, i) => `${i ? 'L' : 'M'}${map.x(p.day).toFixed(1)} ${map.y(p.kg).toFixed(1)}`).join('') };
  }, [j, map]);

  const ahead = useCallback((kgPerDay: number) => {
    if (!j || !map || j.end <= j.today) return '';
    let d = '';
    for (let i = 0; i <= 40; i++) {
      const day = j.today + ((j.end - j.today) * i) / 40;
      d += `${i ? 'L' : 'M'}${map.x(day).toFixed(1)} ${map.y(kgAt(j, day, { kgPerDay })).toFixed(1)}`;
    }
    return d;
  }, [j, map]);

  /** Puts the yolk on a day, and everything that goes with it */
  const put = useCallback((day: number) => {
    if (!j || !map || !svg.current) return;
    at.current = day;
    const now = Math.abs(day - j.today) < 0.35;
    const kg = now ? weightKg : kgAt(j, day, { kgPerDay: pace.current });
    const [x, y] = [map.x(day), map.y(now ? j.past[j.past.length - 1].kg : kg)];
    const q = <T extends SVGElement>(sel: string) => svg.current!.querySelector<T>(sel);
    q('[data-ball]')?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((x / 13) * 57.3).toFixed(1)})`);
    q('[data-trail]')?.setAttribute('width', `${Math.max(0, map.x(Math.min(day, j.today))).toFixed(1)}`);
    q('[data-plumb]')?.setAttribute('d', `M${x.toFixed(1)} ${(y + 18).toFixed(1)}V${h - 26}`);
    const iso = addDaysIso(j.first, Math.round(day));
    const on = tr(locale, formatShortDateZh(iso), parseIsoDate(iso).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }));
    const word = now ? (data.isToday ? tr(locale, '今天', 'Today') : on) : day > j.today ? roughly(iso, locale, false) : on;
    const label = q<SVGTextElement>('[data-date]');
    if (label) {
      label.textContent = word;
      const half = word.length * (locale === 'zh' ? 6.5 : 3.6) + 2;
      label.setAttribute('x', `${Math.max(half, Math.min(w - half, x)).toFixed(1)}`);
    }
    for (const el of svg.current.querySelectorAll<SVGElement>('[data-day]')) el.toggleAttribute('data-in', Number(el.dataset.day) <= day + 0.5);
    if (number.current) {
      const text = num(kg);
      if (number.current.textContent !== text) number.current.textContent = text;
      Object.assign(number.current.style, weightTypeStyle(lightness(profile, kg)));
    }
    if (caption.current) {
      const reading = j.past.find((p) => p.day === Math.round(day));
      caption.current.textContent = now || !held.current
        ? ''
        : day > j.today
          ? tr(locale, `${word}，大约会是这个数。`, `About this much in ${word}.`)
          : tr(locale, `${word}${reading ? `，秤上是 ${num(reading.scale)}` : '，那天没称'}。`, `${word}. ${reading ? `The scale said ${num(reading.scale)}` : 'Not weighed that day'}.`);
    }
    q('[role=slider]')?.setAttribute('aria-valuetext', `${word} ${formatWeight(kg, unit, 1)}`);
  }, [j, map, weightKg, h, w, data.isToday, locale, num, profile, unit]);

  const drawAhead = useCallback((kgPerDay: number) => {
    pace.current = kgPerDay;
    svg.current?.querySelector('[data-ahead]')?.setAttribute('d', ahead(kgPerDay));
  }, [ahead]);

  // ------------------------------------------------------------ what moves it
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setW(Math.max(280, Math.round(el.clientWidth || 358)));
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const letGo = useCallback(() => {
    if (!held.current || !j) return;
    held.current = false;
    const from = at.current ?? j.today;
    stop.current = tween(620, easeInOut, (f) => put(from + (j.today - from) * f));
  }, [j, put]);

  /** From the first day to today. With nothing behind yet it runs ahead to show the way, and comes back */
  const roll = useCallback(() => {
    if (!j) return;
    stop.current();
    if (j.today > 0) {
      held.current = false;
      stop.current = tween(1500, easeInOut, (f) => put(f * j.today));
      return;
    }
    held.current = true;
    let back = 0;
    const run = tween(1700, easeInOut, (f) => put(f * j.end), () => { back = window.setTimeout(letGo, 700); });
    stop.current = () => { run(); window.clearTimeout(back); };
  }, [j, put, letGo]);

  const cue = useHealthStore((s) => s.cue);
  const cueTaken = useHealthStore((s) => s.cueTaken);
  useEffect(() => {
    if (cue !== 'road' || !box.current) return;
    cueTaken();
    const again = seen.current;
    box.current.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
    if (again) roll();
  }, [cue, cueTaken, roll]);

  const wanted = sim && trying ? sim.simulatedWeeklyRateKg / 7 : (j?.kgPerDay ?? 0);
  useLayoutEffect(() => {
    if (!j) return;
    if (!seen.current && !calm() && typeof IntersectionObserver !== 'undefined') {
      drawAhead(j.kgPerDay);
      put(0);
      const o = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        o.disconnect();
        seen.current = true;
        svg.current?.classList.add('is-seen');
        roll();
      }, { threshold: 0.45 });
      o.observe(svg.current!);
      return () => { o.disconnect(); stop.current(); };
    }
    seen.current = true;
    svg.current?.classList.add('is-seen');
    drawAhead(pace.current || j.kgPerDay);
    if (!held.current) put(j.today);
  }, [j, put, drawAhead, roll]);

  // Another pace bends the road ahead
  useEffect(() => {
    if (!j || !seen.current || Math.abs(pace.current - wanted) < 1e-6) return;
    const from = pace.current;
    return tween(560, easeOut, (f) => drawAhead(from + (wanted - from) * f));
  }, [wanted, j, drawAhead]);

  const pull = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    put(map!.day(((e.clientX - r.left) / r.width) * w));
  };

  // The figures at both ends keep clear of the line they belong to
  const ends = useMemo(() => {
    if (!j || !map) return null;
    const near = 46;
    const start = map.y(j.past[0].kg);
    const rises = map.y(kgAt(j, map.day(map.x(0) + near))) < start - 6;
    const goalX = map.x(j.end);
    const falls = map.y(kgAt(j, j.end)) - map.y(kgAt(j, map.day(goalX - near)));
    return { start: rises ? start + 32 : Math.max(24, start - 16), goal: -15 - Math.max(0, Math.min(34, falls)) };
  }, [j, map]);

  const goalText = goalDate ? roughly(goalDate, locale) : null;
  const nextKg = plan.nextMilestoneKg ?? profile.targetWeightKg;

  return (
    <section className="scene weight-scene" aria-label={tr(locale, '体重', 'Weight')}>
      <div className="min-w-0">
        <div className="flex items-baseline justify-between">
          <PanelTitle zh="体重" en="Weight" />
          <div className="-mr-3.5 flex gap-1 lg:hidden">
            <Button size="sm" variant="ghost" onClick={() => setActiveTab('trends')}>{tr(locale, '看趋势', 'See trends')}</Button>
            <Button size="sm" variant="ghost" onClick={() => setQuickWeighOpen(true)}>{tr(locale, '记体重', 'Log weight')}</Button>
          </div>
        </div>
        <div className="mt-3 flex items-end gap-3">
          <span ref={number} className="text-[92px] leading-[0.82] text-ink sm:text-[112px]" style={weightTypeStyle(lightness(profile, weightKg))}>{num(weightKg)}</span>
          <span className="pb-1 text-base text-ink-2">{weightUnitLabel(unit)}</span>
        </div>
        <p className="mt-3 min-h-11 max-w-[40ch] text-sm leading-relaxed text-ink-2">
          <span ref={caption} className="weight-when font-medium text-ink" />
          <span className="weight-now">
            {last
              ? tr(
                  locale,
                  `去掉水分波动后的体重，最近一次称是 ${weighedOn ? `${weighedOn} 的 ` : ''}${num(last.scaleKg)}。`,
                  `Weight with daily water swings removed. Your last reading was ${num(last.scaleKg)}${weighedOn ? ` on ${weighedOn}` : ''}. `,
                )
              : tr(locale, '称一次体重，这里就会开始画线。', 'Weigh in once and the line starts here.')}
            {week && upTo.length >= 4 &&
              (Math.abs(week.deltaKg) < 0.05
                ? tr(locale, `近 ${week.span} 天基本没变。`, `Flat over the last ${week.span} days. `)
                : tr(
                    locale,
                    `近 ${week.span} 天${week.deltaKg < 0 ? '轻了' : '重了'} ${formatWeight(Math.abs(week.deltaKg), unit, 1)}。`,
                    `${week.deltaKg < 0 ? 'Down' : 'Up'} ${formatWeight(Math.abs(week.deltaKg), unit, 1)} in ${week.span} days. `,
                  ))}
            {holding && ` ${holding}`}
            {plan.applicable && !holding && !light && (plan.goalReached
              ? tr(locale, '目标到了。接下来试试保持住。', 'You reached your goal. Next: hold it.')
              : tr(
                  locale,
                  `下一站 ${num(nextKg)}，还有 ${formatWeight(plan.kgToNextMilestone, unit, 1)}。`,
                  `Next stop ${num(nextKg)}, ${formatWeight(plan.kgToNextMilestone, unit, 1)} away. `,
                ))}
          </span>
        </p>
        <div className="mt-4 hidden gap-2 lg:flex">
          <Button variant="subtle" onClick={() => setQuickWeighOpen(true)}>{tr(locale, '记体重', 'Log weight')}</Button>
          <Button variant="ghost" onClick={() => setActiveTab('trends')}>{tr(locale, '看趋势', 'See trends')}</Button>
        </div>
      </div>

      {j && map && lines && ends && (
        <div ref={box} className="min-w-0">
          <svg
            ref={svg} viewBox={`0 0 ${w} ${h}`} data-begins={j.today === 0 || undefined} className="weight-map block w-full select-none" style={{ height: h }}
            role="group" aria-label={tr(locale, `从 ${num(j.past[0].kg)} 到 ${num(weightKg)} 的体重线`, `Weight line from ${num(j.past[0].kg)} to ${num(weightKg)}`)}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              stop.current();
              seen.current = true;
              held.current = true;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              pull(e);
            }}
            onPointerMove={(e) => held.current && pull(e)}
            onPointerUp={letGo}
            onPointerCancel={letGo}
          >
            <defs>
              <clipPath id="weight-trail"><rect data-trail x="0" y="0" height={h} width={map.x(j.today)} /></clipPath>
            </defs>
            <g className="weight-road">
              <path data-ahead d={ahead(j.kgPerDay)} fill="none" stroke="var(--ink-3)" strokeWidth={3.4} strokeLinecap="round" strokeDasharray=".1 8.6" />
              {j.goalDay !== null && (
                <g transform={`translate(${map.x(j.goalDay).toFixed(1)} ${map.y(j.targetKg).toFixed(1)})`}>
                  <circle r={6} fill="var(--canvas)" stroke="var(--ink)" strokeWidth={2.6} />
                  <text y={ends.goal} x={8} textAnchor="end" fontSize={w < 560 ? 24 : 30} fill="var(--ink)" style={weightTypeStyle(lightness(profile, j.targetKg))}>{num(j.targetKg)}</text>
                </g>
              )}
            </g>
            {j.past.map((p) => <circle key={p.day} data-day={p.day} className="stage-pop" cx={map.x(p.day)} cy={map.y(p.scale)} r={2.8} fill="var(--ink-3)" fillOpacity={0.62} />)}
            <path className="weight-behind" d={lines.past} fill="none" stroke="var(--ink)" strokeOpacity={0.2} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
            <path d={lines.past} clipPath="url(#weight-trail)" fill="none" stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
            {/* Where it began, once that is far enough behind to be another number than today's */}
            {map.x(j.today) - map.x(0) > 90 && (
              <text x={map.x(0)} y={ends.start} fontSize={w < 560 ? 24 : 30} fill="var(--ink)" style={weightTypeStyle(lightness(profile, j.past[0].kg))}>{num(j.past[0].kg)}</text>
            )}
            <path data-plumb stroke="var(--line-2)" strokeWidth={1.6} fill="none" />
            <text data-date y={h - 8} x={map.x(j.today)} textAnchor="middle" fontSize={13} fill="var(--ink-2)" className="tabular-nums" />
            <g
              data-ball role="slider" tabIndex={0} className="cursor-grab outline-none active:cursor-grabbing"
              aria-label={tr(locale, '拖动蛋黄，看哪天多重', 'Drag the yolk to see the weight on any day')}
              aria-valuemin={0} aria-valuemax={j.end} aria-valuenow={j.today}
              onKeyDown={(e) => {
                const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -7, PageUp: 7 }[e.key];
                const to = e.key === 'Home' ? 0 : e.key === 'End' ? j.end : by ? (at.current ?? j.today) + by : null;
                if (e.key === 'Escape') { held.current = true; letGo(); }
                if (to === null) return;
                e.preventDefault();
                stop.current();
                held.current = true;
                put(Math.max(0, Math.min(j.end, to)));
              }}
              onBlur={letGo}
            >
              <circle r={26} fill="transparent" />
              <circle r={15.5} fill="var(--canvas)" />
              <circle r={13} fill="var(--yolk)" />
              <path d="M-8.4 -3.4A9 9 0 0 1 -2.6 -8.6" fill="none" stroke="#fff" strokeOpacity={0.85} strokeWidth={2.6} strokeLinecap="round" />
            </g>
          </svg>
          {plan.applicable && !plan.goalReached && !holding && goalText && (
            <p className="mt-2 text-sm leading-relaxed text-ink-2" aria-live="polite">
              {trying && sim
                ? sim.simulatedEta
                  ? tr(
                      locale,
                      `这样走，${roughly(sim.simulatedEta, locale)}就能到目标${sim.daysSaved > 0 ? `，早 ${sim.daysSaved} 天` : ''}。`,
                      `This way you would get there in ${roughly(sim.simulatedEta, locale)}${sim.daysSaved > 0 ? `, ${sim.daysSaved} days sooner` : ''}.`,
                    )
                  : tr(locale, '这样还到不了目标。', 'This would not get there yet.')
                : adaptive.goalDateByPlan
                  ? tr(locale, `按计划的速度，${goalText}到目标。`, `Goal around ${goalText} if you keep to the plan.`)
                  : tr(locale, `照这个速度，${goalText}到目标。`, `Goal around ${goalText}.`)}
            </p>
          )}
          {canTry && (
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={tr(locale, '要是这样呢', 'What if')}>
              {[
                { on: walk, set: setWalk, label: tr(locale, `每天多走 ${WALK.toLocaleString()} 步`, `${WALK.toLocaleString()} more steps a day`) },
                { on: less, set: setLess, label: tr(locale, `每天少吃 ${-LESS} 千卡`, `${-LESS} kcal less a day`) },
              ].map((o) => (
                <button key={o.label} type="button" aria-pressed={o.on} onClick={() => o.set((v) => !v)} className={cn('press h-10 cursor-pointer rounded-full px-4 text-sm', o.on ? 'bg-ink font-medium text-canvas' : 'bg-ink/8 text-ink hover:bg-ink/14')}>
                  {o.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
