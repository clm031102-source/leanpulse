import { useEffect, useId, useRef, useState } from 'react';
import { toHhMm } from '@/lib/clock';
import type { DayDialModel, DialMeal } from '@/lib/dayClock';
import { exerciseLabel } from '@/lib/labels';
import { MEAL_LABEL } from '@/lib/mealLabels';
import type { MealType } from '@/types/health';
import { tr, type AppLocale } from '@/lib/i18n';
import { angleToMinute, arcPath, eggWhitePath, mealBarLength, minuteToAngle, polar } from './dialGeometry';

const S = 588;
const C = S / 2;
const R_YOLK = 96;
const R_PROTEIN = 115;
const R_WHITE = 138;
const R_WATER = 164;
const R_MOVE = 179;
const R_RING = 194;
const R_BAR = 207;
const BAR_MAX = 72;
const BAR_W = 23;
const WHITE = eggWhitePath(C, R_WHITE);

export interface DialSuggestion {
  mealType: MealType;
  minutes: number;
  kcal: number;
}

interface Props {
  model: DayDialModel;
  when: 'past' | 'today' | 'ahead';
  nowMinutes: number | null;
  eatenKcal: number;
  targetKcal: number;
  proteinRatio: number;
  suggestion: DialSuggestion | null;
  locale: AppLocale;
  activeKey: string | null;
  onActive: (key: string | null) => void;
  onAddAt: (minutes: number, mealType?: MealType) => void;
  onMoveMeal: (meal: DialMeal, minutes: number) => void;
}

function MealBar({
  meal,
  minutes,
  active,
  dimmed,
}: {
  meal: DialMeal;
  minutes: number;
  active: boolean;
  dimmed: boolean;
}) {
  const len = mealBarLength(meal.calories, BAR_MAX);
  const energy = [
    { v: meal.protein * 4, fill: 'var(--protein)' },
    { v: meal.carbs * 4, fill: 'var(--carb)' },
    { v: meal.fat * 9, fill: 'var(--fat)' },
  ];
  const total = energy.reduce((s, e) => s + e.v, 0);
  let y = C - R_BAR;
  return (
    <g
      transform={`rotate(${minuteToAngle(minutes)} ${C} ${C})`}
      opacity={dimmed ? 0.35 : meal.estimated ? 0.72 : 1}
      style={{ transition: 'opacity 150ms' }}
    >
      {total <= 0 ? (
        <rect x={C - BAR_W / 2} y={y - len} width={BAR_W} height={len} rx={3} fill="var(--ink-3)" />
      ) : (
        energy.map((e, i) => {
          const h = (e.v / total) * len;
          y -= h;
          return h > 2.2 ? (
            <rect key={i} x={C - BAR_W / 2} y={y + 1} width={BAR_W} height={h - 2} rx={3} fill={e.fill} />
          ) : null;
        })
      )}
      {active && (
        <rect
          x={C - BAR_W / 2 - 5}
          y={C - R_BAR - len - 5}
          width={BAR_W + 10}
          height={len + 10}
          rx={8}
          fill="none"
          stroke="var(--ink)"
          strokeWidth={2}
        />
      )}
    </g>
  );
}

/** What the figure in the yolk stands for. A day that is over has nothing left to eat, and one without records says nothing about it */
function yolk(when: Props['when'], meals: number, eatenKcal: number, targetKcal: number): { zh: string; en: string; kcal: number } {
  const left = Math.round(targetKcal - eatenKcal);
  const kcal = Math.abs(left);
  if (when === 'today') return left < 0 ? { zh: '多吃了', en: 'Over by', kcal } : { zh: '还能吃', en: 'Left today', kcal };
  if (when === 'ahead') return left < 0 ? { zh: '多排了', en: 'Over by', kcal } : { zh: '能吃', en: 'To eat', kcal };
  if (meals === 0) return { zh: '目标', en: 'Target', kcal: Math.round(targetKcal) };
  return left < 0 ? { zh: '比目标多', en: 'Over target', kcal } : { zh: '比目标少', en: 'Under target', kcal };
}

export function DayDial({
  model,
  when,
  nowMinutes,
  eatenKcal,
  targetKcal,
  proteinRatio,
  suggestion,
  locale,
  activeKey,
  onActive,
  onAddAt,
  onMoveMeal,
}: Props) {
  const uid = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ key: string; minutes: number; moved: boolean } | null>(null);
  const [wobble, setWobble] = useState(0);
  const lastKcal = useRef(eatenKcal);

  // The yolk answers when something is added or removed, not on load
  useEffect(() => {
    if (lastKcal.current === eatenKcal) return;
    lastKcal.current = eatenKcal;
    setWobble((w) => w + 1);
  }, [eatenKcal]);

  const over = Math.round(targetKcal - eatenKcal) < 0;
  const center = yolk(when, model.meals.length, eatenKcal, targetKcal);
  const fill = targetKcal > 0 ? Math.min(1, eatenKcal / targetKcal) : 0;
  const level = C + R_YOLK - R_YOLK * 2 * fill;
  const readTo = nowMinutes ?? 1440;

  const minuteFromEvent = (e: { clientX: number; clientY: number }): number => {
    const box = svgRef.current!.getBoundingClientRect();
    const dx = e.clientX - (box.left + box.width / 2);
    const dy = e.clientY - (box.top + box.height / 2);
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    return Math.round(angleToMinute(deg) / 5) * 5;
  };
  const clampToNow = (m: number) => Math.min(m % 1440, nowMinutes ?? 1439);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${S} ${S}`}
      className="block w-full select-none"
      role="group"
      aria-label={tr(
        locale,
        `一天的律盘。${center.zh} ${center.kcal} 千卡，记了 ${model.meals.length} 餐。`,
        `Day dial. ${center.en}: ${center.kcal} kcal, ${model.meals.length} meals logged.`,
      )}
    >
      <defs>
        <clipPath id={`y${uid}`}>
          <circle cx={C} cy={C} r={R_YOLK} />
        </clipPath>
      </defs>

      {/* Empty stretch of the ring: press anywhere to log at that time */}
      <circle
        cx={C}
        cy={C}
        r={R_BAR + BAR_MAX / 2}
        fill="none"
        stroke="transparent"
        strokeWidth={BAR_MAX}
        className="cursor-pointer"
        pointerEvents="stroke"
        onClick={(e) => onAddAt(clampToNow(minuteFromEvent(e)))}
      />

      {/* Ring: what has passed is drawn, what is ahead is dotted */}
      <circle cx={C} cy={C} r={R_RING} fill="none" stroke="var(--line-2)" strokeWidth={1.6} strokeDasharray="1.6 8.6" />
      <path d={arcPath(C, R_RING, 0, readTo)} fill="none" stroke="var(--line-2)" strokeWidth={1.6} />
      {model.fasts.map((f) => (
        <path
          key={`${f.from}-${f.to}`}
          d={arcPath(C, R_RING, f.from, f.to)}
          fill="none"
          stroke="var(--ink-3)"
          strokeOpacity={0.55}
          strokeWidth={6}
          strokeLinecap="round"
        />
      ))}
      {[0, 6, 12, 18].map((h) => {
        const p = polar(C, R_RING, h * 60);
        return (
          <g key={h}>
            <circle cx={p.x} cy={p.y} r={17} fill="var(--canvas)" />
            <text
              x={p.x}
              y={p.y + 5.5}
              textAnchor="middle"
              fontSize={16}
              fontWeight={600}
              fill="var(--ink-3)"
              className="tabular-nums"
            >
              {h}
            </text>
          </g>
        );
      })}

      {model.exercise.map((e) => (
        <path
          key={e.id}
          d={arcPath(C, R_MOVE, e.startMinutes, e.startMinutes + Math.max(12, e.durationMin))}
          fill="none"
          stroke="var(--leaf)"
          strokeWidth={7}
          strokeLinecap="round"
        >
          <title>{`${toHhMm(e.startMinutes)} ${exerciseLabel(e.name, locale)} ${tr(locale, `${e.durationMin} 分钟`, `${e.durationMin} min`)}`}</title>
        </path>
      ))}
      {model.water.map((w) => {
        const p = polar(C, R_WATER, w.minutes);
        return (
          <circle key={w.id} cx={p.x} cy={p.y} r={Math.min(8, 2.4 + Math.sqrt(w.ml) / 5)} fill="var(--water)">
            <title>{`${toHhMm(w.minutes)} ${w.ml} ml`}</title>
          </circle>
        );
      })}
      {model.weighInMinutes !== null && (
        <g transform={`rotate(${minuteToAngle(model.weighInMinutes)} ${C} ${C})`}>
          <rect
            x={C - 5.5}
            y={C - R_RING - 5.5}
            width={11}
            height={11}
            transform={`rotate(45 ${C} ${C - R_RING})`}
            fill="var(--ink)"
          >
            <title>{`${toHhMm(model.weighInMinutes)} ${tr(locale, '称重', 'Weigh-in')}`}</title>
          </rect>
        </g>
      )}

      {/* Egg: white carries protein, yolk carries energy */}
      <g key={wobble} className={wobble ? 'yolk-wobble' : undefined} style={{ transformOrigin: `${C}px ${C}px` }}>
        <path d={WHITE} fill="var(--egg-white)" />
        <circle cx={C} cy={C} r={R_PROTEIN} fill="none" stroke="var(--on-yolk)" strokeOpacity={0.09} strokeWidth={9} />
        {proteinRatio > 0.005 && (
          <circle
            cx={C}
            cy={C}
            r={R_PROTEIN}
            fill="none"
            stroke="var(--protein)"
            strokeWidth={9}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${Math.min(100, proteinRatio * 100)} 100`}
            transform={`rotate(-90 ${C} ${C})`}
            style={{ transition: 'stroke-dasharray 600ms ease-out' }}
          />
        )}
        <circle cx={C} cy={C} r={R_YOLK} fill="var(--yolk-pale)" />
        <g clipPath={`url(#y${uid})`}>
          <path
            d={`M${C - 130} 0q32.5 -11 65 0t65 0t65 0t65 0V260H${C - 130}Z`}
            fill={over ? 'var(--brine)' : 'var(--yolk)'}
            style={{
              transform: `translateY(${fill >= 1 ? C - R_YOLK - 12 : level}px)`,
              transition: 'transform 700ms cubic-bezier(0.3,0.9,0.3,1), fill 300ms',
            }}
          />
        </g>
        <path
          d={`M${C - 70} ${C - 34}A78 78 0 0 1 ${C - 38} ${C - 68}`}
          fill="none"
          stroke="#fff"
          strokeOpacity={0.75}
          strokeWidth={7}
          strokeLinecap="round"
        />
        <text x={C} y={C - 35} textAnchor="middle" fontSize={18} fontWeight={500} fill="var(--on-yolk)">
          {tr(locale, center.zh, center.en)}
        </text>
        <text
          x={C}
          y={C + 25}
          textAnchor="middle"
          fontSize={center.kcal >= 1000 ? 58 : 66}
          fontWeight={800}
          letterSpacing={-1.5}
          fill="var(--on-yolk)"
          className="tabular-nums"
        >
          {center.kcal.toLocaleString('en-US')}
        </text>
        <text x={C} y={C + 54} textAnchor="middle" fontSize={17} fontWeight={500} fill="var(--on-yolk)">
          {tr(locale, '千卡', 'kcal')}
        </text>
      </g>

      {/* The next meal, sketched where it would fall */}
      {suggestion && (
        <g
          role="button"
          tabIndex={0}
          aria-label={tr(
            locale,
            `记${MEAL_LABEL[suggestion.mealType].zh}，建议 ${suggestion.kcal} 千卡以内`,
            `Log ${MEAL_LABEL[suggestion.mealType].en}, up to ${suggestion.kcal} kcal`,
          )}
          className="cursor-pointer"
          transform={`rotate(${minuteToAngle(suggestion.minutes)} ${C} ${C})`}
          onClick={() => onAddAt(suggestion.minutes, suggestion.mealType)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onAddAt(suggestion.minutes, suggestion.mealType);
            }
          }}
        >
          <rect x={C - 20} y={C - R_BAR - BAR_MAX - 6} width={40} height={BAR_MAX + 12} fill="transparent" />
          <rect
            x={C - BAR_W / 2}
            y={C - R_BAR - mealBarLength(suggestion.kcal, BAR_MAX)}
            width={BAR_W}
            height={mealBarLength(suggestion.kcal, BAR_MAX)}
            rx={4}
            fill="none"
            stroke="var(--ink-3)"
            strokeWidth={1.8}
            strokeDasharray="4 4"
          />
          <path
            d={`M${C - 5} ${C - R_BAR - 12}h10M${C} ${C - R_BAR - 17}v10`}
            stroke="var(--ink-2)"
            strokeWidth={2.2}
            strokeLinecap="round"
          />
        </g>
      )}

      {nowMinutes !== null && (
        <g transform={`rotate(${minuteToAngle(nowMinutes)} ${C} ${C})`} pointerEvents="none">
          <line x1={C} x2={C} y1={C - R_RING - 6} y2={C - R_BAR - BAR_MAX - 2} stroke="var(--ink)" strokeWidth={2} />
          <circle cx={C} cy={C - R_RING} r={7.5} fill="var(--yolk)" stroke="var(--canvas)" strokeWidth={3} />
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
            style={{ touchAction: 'none' }}
            onPointerEnter={() => onActive(meal.key)}
            onPointerLeave={() => !drag && onActive(null)}
            onFocus={() => onActive(meal.key)}
            onBlur={() => onActive(null)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onActive(meal.key);
              setDrag({ key: meal.key, minutes: meal.minutes, moved: false });
            }}
            onPointerMove={(e) => {
              if (drag?.key !== meal.key) return;
              const next = clampToNow(minuteFromEvent(e));
              if (!drag.moved && Math.abs(next - meal.minutes) < 10) return;
              setDrag({ key: meal.key, minutes: next, moved: true });
            }}
            onPointerUp={() => {
              if (drag?.key === meal.key && drag.moved) onMoveMeal(meal, drag.minutes);
              setDrag(null);
            }}
            onPointerCancel={() => setDrag(null)}
            onKeyDown={(e) => {
              const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 5 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -5 : 0;
              if (!step) return;
              e.preventDefault();
              onMoveMeal(meal, Math.max(0, clampToNow(meal.minutes + step)));
            }}
          >
            <rect
              x={C - 22}
              y={C - R_BAR - BAR_MAX - 4}
              width={44}
              height={BAR_MAX + 10}
              fill="transparent"
              transform={`rotate(${minuteToAngle(m)} ${C} ${C})`}
            />
            <MealBar
              meal={meal}
              minutes={m}
              active={activeKey === meal.key}
              dimmed={activeKey !== null && activeKey !== meal.key}
            />
            {drag?.key === meal.key && drag.moved && (
              <text
                {...(() => {
                  const p = polar(C, R_BAR + BAR_MAX + 15, m);
                  return { x: p.x, y: p.y + 6 };
                })()}
                textAnchor="middle"
                fontSize={18}
                fontWeight={700}
                fill="var(--ink)"
                className="tabular-nums"
              >
                {toHhMm(m)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
