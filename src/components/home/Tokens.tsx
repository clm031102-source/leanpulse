import { useMemo, useRef } from 'react';
import { foodLabel } from '@/lib/foodNames';
import { tr } from '@/lib/i18n';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { oneTapFoods, type OneTap } from '@/lib/oneTap';
import type { DayData } from '@/lib/useDayData';
import { useFlip } from '@/lib/useFlip';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';
import type { StageHandle } from '@/components/stage/Stage';
import { MiniStack } from './bits';

/** What they usually have around now. One tap and it falls into the yolk */
export function Tokens({ data, meal, stage, children }: {
  data: DayData;
  meal: MealType;
  stage: React.RefObject<StageHandle | null>;
  /** The button that goes with the sentence above, first in the row */
  children?: React.ReactNode;
}) {
  const locale = useLocale();
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const commit = useHealthStore((s) => s.commitQuickLog);
  const left = data.plan.targetCalories - data.macros.calories;
  const list = useMemo(
    () => (data.isToday ? oneTapFoods({ foodLogs, date: data.date, meal, minutes: data.nowMinutes, left, locale }) : []),
    [data.isToday, data.date, data.nowMinutes, foodLogs, meal, left, locale],
  );
  const row = useRef<HTMLDivElement>(null);
  useFlip(row, list.map((t) => t.key).join());

  const take = (t: OneTap, from: DOMRect) => {
    stage.current?.drop(from, t);
    commit({
      foods: t.items.map((f) => ({
        date: data.date, mealType: meal, foodId: f.foodId, name: f.name, grams: f.grams, servingLabel: f.servingLabel,
        calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat, fiber: f.fiber,
      })),
    });
  };

  if (!children && list.length === 0) return null;
  return (
    <div ref={row} className="tokens no-scrollbar" role="group" aria-label={tr(locale, '点一下就记上', 'One tap to log')}>
      {children}
      {list.map((t) => {
        const name = t.kind === 'same'
          ? tr(locale, `和昨天的${MEAL_LABEL[meal].zh}一样`, `Yesterday's ${MEAL_LABEL[meal].en.toLowerCase()}`)
          : foodLabel(t.items[0], locale, true);
        return (
          <button
            key={t.key}
            data-flip={t.key}
            type="button"
            className="token"
            title={t.items.map((i) => foodLabel(i, locale)).join(tr(locale, '、', ', '))}
            onClick={(e) => take(t, e.currentTarget.getBoundingClientRect())}
          >
            <MiniStack food={t} />
            <span className="sr-only">{tr(locale, '记上', 'Log')} </span>
            <span className="truncate">{name}</span>{' '}
            <span className="tabular-nums text-ink-2">{Math.round(t.calories)}<span className="sr-only"> {tr(locale, '千卡', 'kcal')}</span></span>
          </button>
        );
      })}
    </div>
  );
}
