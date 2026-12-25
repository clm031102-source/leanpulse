import { useLayoutEffect, useRef, useState } from 'react';
import { toHhMm } from '@/lib/clock';
import type { DayDialModel, DialMeal } from '@/lib/dayClock';
import { tr, type AppLocale } from '@/lib/i18n';
import { exerciseLabel } from '@/lib/labels';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { useKnown } from '@/lib/knows';
import { calm, curve } from '@/lib/motion';
import type { MealType } from '@/types/health';
import {
  angleToMinute, arcPath, BAR_MAX, BAR_W, C, eggWhitePath, mealBarLength, minuteToAngle, polar,
  R_BAR, R_MOVE, R_PROTEIN, R_RING, R_WATER, R_WHITE, R_YOLK, STAGE,
} from './geometry';
import type { StageEngine } from './engine';

export interface DialSuggestion {
  mealType: MealType;
  minutes: number;
  kcal: number;
}

/** The way ahead of the sun, as a line to write on. Letters stand upright in both halves of the dial. Null where there is no room */
function hintPath(now: number, length: number): string | null {
  const lower = now >= 14 * 60;
  // Clear of the hours on the ring, which it often has to pass
  const r = lower ? 193 : 175;
  const long = ((length + 16) / r) * (720 / Math.PI);
  const from = now + 52;
  if (from + long > 1425) return null;
  const a = polar(C, r, from);
  const b = polar(C, r, from + long);
  const [p, q] = lower ? [b, a] : [a, b];
  return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}A${r} ${r} 0 0 ${lower ? 0 : 1} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
}

const WHITE = eggWhitePath(C, R_WHITE);
const RAYS = Array.from({ length: 8 }, (_, i) => i * 45);

function MealBar({ meal, active, dimmed }: { meal: DialMeal; active: boolean; dimmed: boolean }) {
  const len = mealBarLength(meal.calories, BAR_MAX);
  const energy = [
    { v: meal.protein * 4, fill: 'var(--protein)' },
    { v: meal.carbs * 4, fill: 'var(--carb)' },
    { v: meal.fat * 9, fill: 'var(--fat)' },
  ];
  const total = energy.reduce((s, e) => s + e.v, 0);
  const grow = useRef<SVGGElement>(null);
  const before = useRef(len);
  // More food in the same meal: the bar grows from where it was
  useLayoutEffect(() => {
    const was = before.current;
    before.current = len;
    if (was === len || calm()) return;
    grow.current?.animate?.([{ transform: `scaleY(${was / len})` }, { transform: 'scaleY(1)' }], { duration: 620, easing: curve('bouncy') });
  }, [len]);
  let y = C - R_BAR;
  return (
    <g ref={grow} className="stage-grow" opacity={dimmed ? 0.35 : meal.estimated ? 0.72 : 1} style={{ transition: 'opacity 150ms' }}>
      {total <= 0 ? (
        <rect x={C - BAR_W / 2} y={y - len} width={BAR_W} height={len} rx={4} fill="var(--ink-3)" />
      ) : (
        energy.map((e) => {
          const h = (e.v / total) * len;
          y -= h;
          return h > 2.2 ? <rect key={e.fill} x={C - BAR_W / 2} y={y + 1} width={BAR_W} height={h - 2} rx={4} fill={e.fill} /> : null;
        })
      )}
      {active && <rect x={C - BAR_W / 2 - 5} y={C - R_BAR - len - 5} width={BAR_W + 10} height={len + 10} rx={9} fill="none" stroke="var(--ink)" strokeWidth={2.4} />}
    </g>
  );
}

/** Everything around the egg: the hours, what was recorded at each of them, and the sun */
export function Ring({
  engine, svgRef, living, model, when, nowMinutes, end, center, suggestion, locale, activeKey, onActive, onPick, onAddAt, onMoveMeal, onYolk,
}: {
  engine: React.RefObject<StageEngine | null>;
  svgRef: React.RefObject<SVGSVGElement | null>;
  /** False where the browser cannot draw the egg itself */
  living: boolean;
  model: DayDialModel;
  when: 'past' | 'today' | 'ahead';
  nowMinutes: number | null;
  end: number;
  center: { zh: string; en: string; kcal: number };
  suggestion: DialSuggestion | null;
  locale: AppLocale;
  activeKey: string | null;
  onActive: (key: string | null) => void;
  onPick: (key: string) => void;
  onAddAt: (minutes: number, mealType?: MealType) => void;
  onMoveMeal: (meal: DialMeal, minutes: number) => void;
  /** Without it the yolk only wobbles */
  onYolk?: () => void;
}) {
  const [drag, setDrag] = useState<{ key: string; minutes: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const sunAt = useRef<number | null>(null);
  const [knowsSun, learnSun] = useKnown('sun');
  const hint = tr(locale, '拖动太阳，回看这一天', 'Drag the sun to look back');
  const way = knowsSun || nowMinutes === null ? null : hintPath(nowMinutes, hint.length * (locale === 'en' ? 10 : 20));

  const minuteFrom = (e: { clientX: number; clientY: number }): number => {
    const box = svgRef.current!.getBoundingClientRect();
    const deg = (Math.atan2(e.clientY - (box.top + box.height / 2), e.clientX - (box.left + box.width / 2)) * 180) / Math.PI + 90;
    return angleToMinute(deg);
  };
  const snap = (e: { clientX: number; clientY: number }) => Math.round(minuteFrom(e) / 5) * 5;
  const clampToNow = (m: number) => Math.min(m % 1440, nowMinutes ?? 1439);
  const inEgg = (e: React.PointerEvent) => {
    const box = svgRef.current!.getBoundingClientRect();
    const unit = box.width / STAGE;
    return [(e.clientX - box.left - box.width / 2) / unit / R_YOLK, (e.clientY - box.top - box.height / 2) / unit / R_YOLK] as const;
  };

  const holdSun = (minutes: number | null) => {
    sunAt.current = minutes;
    engine.current?.hold(minutes);
    if (minutes === null) learnSun();
  };

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${STAGE} ${STAGE}`}
      className="absolute inset-0 block h-full w-full select-none"
      role="group"
      aria-label={tr(
        locale,
        `一天的律盘。${center.zh} ${center.kcal} 千卡，记了 ${model.meals.length} 餐。`,
        `Day dial. ${center.en}: ${center.kcal} kcal, ${model.meals.length} meals logged.`,
      )}
    >
      {!living && (
        <g className="stage-flat">
          <defs>
            <clipPath id="stage-yolk"><circle cx={C} cy={C} r={R_YOLK} /></clipPath>
          </defs>
          <path d={WHITE} fill="var(--egg-white)" />
          <circle cx={C} cy={C} r={R_PROTEIN} fill="none" stroke="var(--on-yolk)" strokeOpacity={0.09} strokeWidth={9} />
          <circle data-protein cx={C} cy={C} r={R_PROTEIN} fill="none" stroke="var(--protein)" strokeWidth={9} strokeLinecap="round" pathLength={100} strokeDasharray="0 100" transform={`rotate(-90 ${C} ${C})`} />
          <circle cx={C} cy={C} r={R_YOLK} fill="var(--yolk-pale)" />
          <g clipPath="url(#stage-yolk)">
            <path data-level d={`M${C - 130} 0q32.5 -11 65 0t65 0t65 0t65 0V260H${C - 130}Z`} fill="var(--yolk)" transform={`translate(0 ${C + R_YOLK})`} />
          </g>
          <path d={`M${C - 82} ${C - 40}A91 91 0 0 1 ${C - 44} ${C - 80}`} fill="none" stroke="#fff" strokeOpacity={0.75} strokeWidth={8} strokeLinecap="round" />
        </g>
      )}

      <g className="stage-around">
      {/* Empty stretch of the ring: press anywhere to log at that time */}
      <circle
        cx={C} cy={C} r={R_BAR + BAR_MAX / 2} fill="none" stroke="transparent" strokeWidth={BAR_MAX}
        className="cursor-pointer" pointerEvents="stroke"
        onClick={(e) => onAddAt(clampToNow(snap(e)))}
      />

      {/* What has passed is drawn, what is ahead is dotted */}
      <circle cx={C} cy={C} r={R_RING} fill="none" stroke="var(--line-2)" strokeWidth={2} strokeLinecap="round" strokeDasharray=".1 9.2" />
      <g transform={`rotate(90 ${C} ${C})`} fill="none">
        <circle data-from={0} data-to={1440} cx={C} cy={C} r={R_RING} pathLength={1440} stroke="color-mix(in srgb, var(--ink) 34%, var(--canvas))" strokeWidth={2.4} />
        {model.fasts.map((f) => (
          <circle key={`${f.from}-${f.to}`} data-from={f.from} data-to={f.to} cx={C} cy={C} r={R_RING} pathLength={1440} stroke="color-mix(in srgb, var(--ink) 34%, var(--canvas))" strokeWidth={7} />
        ))}
      </g>
      {[0, 6, 12, 18].map((h) => {
        const p = polar(C, R_RING, h * 60);
        return (
          <g key={h}>
            <circle cx={p.x} cy={p.y} r={17} fill="var(--canvas)" />
            <text x={p.x} y={p.y + 6} textAnchor="middle" fontSize={17} fontWeight={600} fill="var(--ink-3)" className="tabular-nums">{h}</text>
          </g>
        );
      })}

      {model.exercise.map((e) => (
        <path key={e.id} data-at={e.startMinutes} className="stage-draw" pathLength={100} d={arcPath(C, R_MOVE, e.startMinutes, e.startMinutes + Math.max(14, e.durationMin))} fill="none" stroke="var(--leaf)" strokeWidth={8} strokeLinecap="round">
          <title>{`${toHhMm(e.startMinutes)} ${exerciseLabel(e.name, locale)} ${tr(locale, `${e.durationMin} 分钟`, `${e.durationMin} min`)}`}</title>
        </path>
      ))}
      {model.water.map((w) => {
        const p = polar(C, R_WATER, w.minutes);
        return (
          <circle key={w.id} data-at={w.minutes} className="stage-pop" cx={p.x} cy={p.y} r={Math.min(9, 2.8 + Math.sqrt(w.ml) / 4.6)} fill="var(--water)">
            <title>{`${toHhMm(w.minutes)} ${w.ml} ml`}</title>
          </circle>
        );
      })}
      {model.weighInMinutes !== null && (
        <g transform={`rotate(${minuteToAngle(model.weighInMinutes)} ${C} ${C}) rotate(45 ${C} ${C - R_RING})`}>
          <rect data-at={model.weighInMinutes} className="stage-pop" x={C - 6} y={C - R_RING - 6} width={12} height={12} fill="var(--ink)">
            <title>{`${toHhMm(model.weighInMinutes)} ${tr(locale, '称重', 'Weigh-in')}`}</title>
          </rect>
        </g>
      )}
      </g>

      <circle data-gleam cx={C} cy={C} r={R_PROTEIN} fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" pathLength={100} strokeDasharray="14 86" opacity={0} transform={`rotate(-90 ${C} ${C})`} pointerEvents="none" />

      {/* The yolk answers a touch, and turns over to show what is in it */}
      <circle
        cx={C} cy={C} r={R_WHITE - 6} fill="transparent"
        {...(onYolk ? { role: 'button', tabIndex: 0, 'aria-label': tr(locale, '看成分表', 'Show nutrition facts') } : {})}
        className={onYolk ? 'cursor-pointer outline-none' : undefined}
        onPointerDown={(e) => {
          const [x, y] = inEgg(e);
          engine.current?.poke(x, y, 0.42);
        }}
        onPointerMove={(e) => e.pointerType === 'mouse' && engine.current?.sway(Math.max(-1, Math.min(1, e.movementX / 26)))}
        onClick={onYolk}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          onYolk?.();
        }}
      />
      <g pointerEvents="none" fill="var(--on-yolk)" textAnchor="middle">
        <text data-label x={C} y={C - 39} fontSize={20} fontWeight={500} className="tabular-nums" />
        <text data-figure x={C} y={C + 28} fontSize={72} fontWeight={800} letterSpacing={-1.5} className="tabular-nums" />
        <text x={C} y={C + 60} fontSize={19} fontWeight={500}>{tr(locale, '千卡', 'kcal')}</text>
      </g>

      <g className="stage-around">
      {/* The next meal, sketched where it would fall */}
      {suggestion && (
        <g
          role="button" tabIndex={0} className="cursor-pointer outline-none"
          aria-label={tr(
            locale,
            `记${MEAL_LABEL[suggestion.mealType].zh}，建议 ${suggestion.kcal} 千卡以内`,
            `Log ${MEAL_LABEL[suggestion.mealType].en}, up to ${suggestion.kcal} kcal`,
          )}
          transform={`rotate(${minuteToAngle(suggestion.minutes)} ${C} ${C})`}
          onClick={() => onAddAt(suggestion.minutes, suggestion.mealType)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            onAddAt(suggestion.minutes, suggestion.mealType);
          }}
        >
          <rect x={C - 24} y={C - R_BAR - BAR_MAX - 6} width={48} height={BAR_MAX + 12} fill="transparent" />
          <rect className="stage-next" x={C - BAR_W / 2} y={C - R_BAR - mealBarLength(suggestion.kcal, BAR_MAX)} width={BAR_W} height={mealBarLength(suggestion.kcal, BAR_MAX)} rx={5} fill="none" stroke="var(--ink-3)" strokeWidth={2} strokeDasharray="4 4" />
          <path d={`M${C - 5.5} ${C - R_BAR - 13}h11M${C} ${C - R_BAR - 18.5}v11`} stroke="var(--ink-2)" strokeWidth={2.4} strokeLinecap="round" />
        </g>
      )}

      {model.meals.map((meal) => {
        const m = drag?.key === meal.key ? drag.minutes : meal.minutes;
        const name = MEAL_LABEL[meal.mealType];
        return (
          <g
            key={meal.key}
            role="button"
            tabIndex={0}
            aria-label={tr(
              locale,
              `${toHhMm(meal.minutes)} ${name.zh}，${Math.round(meal.calories)} 千卡，蛋白质 ${Math.round(meal.protein)} 克。按左右方向键调整时间`,
              `${toHhMm(meal.minutes)} ${name.en}, ${Math.round(meal.calories)} kcal, ${Math.round(meal.protein)} g protein. Arrow keys change the time`,
            )}
            className="cursor-grab outline-none active:cursor-grabbing"
            data-own-touch
            style={{ touchAction: 'none' }}
            onPointerEnter={(e) => e.pointerType === 'mouse' && onActive(meal.key)}
            onPointerLeave={() => !drag && onActive(null)}
            onFocus={() => onActive(meal.key)}
            onBlur={() => onActive(null)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              onActive(meal.key);
              dragged.current = false;
              setDrag({ key: meal.key, minutes: meal.minutes, moved: false });
            }}
            onPointerMove={(e) => {
              if (drag?.key !== meal.key) return;
              const next = clampToNow(snap(e));
              if (!drag.moved && Math.abs(next - meal.minutes) < 10) return;
              dragged.current = true;
              setDrag({ key: meal.key, minutes: next, moved: true });
            }}
            onPointerUp={() => {
              if (drag?.key === meal.key && drag.moved) onMoveMeal(meal, drag.minutes);
              setDrag(null);
            }}
            onPointerCancel={() => setDrag(null)}
            onClick={() => !dragged.current && onPick(meal.key)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onPick(meal.key);
                return;
              }
              const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 5 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -5 : 0;
              if (!step) return;
              e.preventDefault();
              onMoveMeal(meal, Math.max(0, clampToNow(meal.minutes + step)));
            }}
          >
            <g transform={`rotate(${minuteToAngle(m)} ${C} ${C})`}>
              <rect x={C - 24} y={C - R_BAR - BAR_MAX - 6} width={48} height={BAR_MAX + 14} fill="transparent" />
              <g data-at={meal.minutes} className="stage-bar">
                <MealBar meal={meal} active={activeKey === meal.key} dimmed={activeKey !== null && activeKey !== meal.key} />
              </g>
              <g className="stage-seeds" aria-hidden="true">
                {['--protein', '--carb', '--fat'].map((c, i) => (
                  <rect key={c} x={C - 5 + (i - 1) * 11} y={C - R_BAR} width={10} height={10} rx={2.5} fill={`var(${c})`} style={{ animationDelay: `${i * 26}ms` }} />
                ))}
              </g>
            </g>
            {drag?.key === meal.key && drag.moved && (
              <text {...(() => {
                const p = polar(C, R_BAR + BAR_MAX + 10, m);
                return { x: Math.min(STAGE - 26, Math.max(26, p.x)), y: p.y + 7 };
              })()} textAnchor="middle" fontSize={20} fontWeight={700} fill="var(--ink)" className="tabular-nums">
                {toHhMm(m)}
              </text>
            )}
          </g>
        );
      })}

      {way && (
        <g className="stage-hint" aria-hidden="true" pointerEvents="none">
          <path id="stage-way" d={way} fill="none" />
          <text fontSize={20} fontWeight={500} fill="var(--ink-2)" textAnchor="middle"><textPath href="#stage-way" startOffset="50%">{hint}</textPath></text>
        </g>
      )}
      {when !== 'ahead' && (
        <g data-sun transform={`rotate(${minuteToAngle(end)} ${C} ${C})`}>
          <g
            transform={`translate(${C} ${C - R_RING})`}
            role="slider"
            tabIndex={0}
            aria-label={tr(locale, '拖动太阳，回看这一天', 'Drag the sun to replay the day')}
            aria-valuemin={0}
            aria-valuemax={end}
            aria-valuenow={end}
            aria-valuetext={toHhMm(Math.min(1439, end))}
            className="stage-sun cursor-grab outline-none active:cursor-grabbing"
            data-own-touch
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              holdSun(end);
            }}
            onPointerMove={(e) => {
              if (sunAt.current === null) return;
              const m = minuteFrom(e);
              // Crossing midnight is the end of the day, not the start of another turn
              holdSun(Math.abs(m - sunAt.current) > 720 ? (sunAt.current > 720 ? end : 0) : Math.min(end, m));
            }}
            onPointerUp={() => holdSun(null)}
            onPointerCancel={() => holdSun(null)}
            onBlur={() => sunAt.current !== null && holdSun(null)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') return holdSun(null);
              const step = { ArrowLeft: -15, ArrowDown: -15, ArrowRight: 15, ArrowUp: 15, PageDown: -120, PageUp: 120 }[e.key];
              const to = e.key === 'Home' ? 0 : e.key === 'End' ? end : step ? (sunAt.current ?? end) + step : null;
              if (to === null) return;
              e.preventDefault();
              holdSun(Math.max(0, Math.min(end, to)));
            }}
          >
            <circle r={36} fill="transparent" />
            <circle r={26} fill="var(--canvas)" className="stage-sun-ground" />
            <g className="stage-sun-rays" stroke="var(--ink)" strokeWidth={3.6} strokeLinecap="round">
              {RAYS.map((a) => <path key={a} d="M0 -18.5V-23.5" transform={`rotate(${a})`} />)}
            </g>
            <circle r={13} fill="var(--yolk)" className="stage-sun-disc" />
            <path d="M5.5 -13.4A14.5 14.5 0 1 0 14.2 5.2A11.6 11.6 0 0 1 5.5 -13.4Z" fill="var(--yolk-pale)" className="stage-moon" />
          </g>
        </g>
      )}
      </g>
    </svg>
  );
}
