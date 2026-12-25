import { useMemo } from 'react';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { formatDisplayDateLocalized, tr } from '@/lib/i18n';
import { buildMealIdeas } from '@/lib/mealIdeas';
import type { DayData } from '@/lib/useDayData';
import type { MealType } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { Button } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { foodLabel } from '@/lib/foodNames';
import type { Macros } from '@/components/stage/fly';
import { MiniStack } from '@/components/home/bits';

export function MealIdeas({
  data,
  mealType,
  budgetKcal,
  onTake,
  onDone,
}: {
  data: DayData;
  mealType: MealType;
  budgetKcal: number;
  /** Where the meal was on screen, right before it is put on record */
  onTake?: (from: DOMRect, food: Macros) => void;
  onDone: () => void;
}) {
  const locale = useLocale();
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const templates = useHealthStore((s) => s.mealTemplates);
  const customFoods = useHealthStore((s) => s.customFoods);
  const commit = useHealthStore((s) => s.commitQuickLog);
  const proteinGap = Math.max(0, data.plan.proteinG - data.macros.protein);
  const left = data.plan.targetCalories - data.macros.calories;

  const ideas = useMemo(
    () =>
      buildMealIdeas({
        budgetKcal,
        proteinGap,
        mealType,
        date: data.date,
        foodLogs,
        templates,
        catalog: [...customFoods, ...BUILTIN_FOODS],
      }),
    [budgetKcal, proteinGap, mealType, data.date, foodLogs, templates, customFoods],
  );

  if (ideas.length === 0) {
    return (
      <p className="py-3 text-sm text-ink-2">
        {tr(locale, '剩下的热量不多了，想吃就吃点蔬菜或一小杯无糖酸奶。', 'Not much left. Vegetables or a small plain yogurt would fit.')}
      </p>
    );
  }

  return (
    <ul className="divide-y divide-line">
      {ideas.map((idea) => {
        const title =
          idea.source === 'history'
            ? tr(
                locale,
                `${formatDisplayDateLocalized(idea.lastDate!, data.today, 'zh')}吃过`,
                `Eaten ${formatDisplayDateLocalized(idea.lastDate!, data.today, 'en')}`,
              )
            : idea.source === 'template'
              ? tr(locale, '你存的套餐', 'Your saved meal')
              : tr(locale, '可以试试', 'Something new');
        const after = left - idea.calories;
        const food = {
          calories: idea.calories,
          protein: idea.protein,
          carbs: idea.items.reduce((sum, i) => sum + i.carbs, 0),
          fat: idea.items.reduce((sum, i) => sum + i.fat, 0),
        };
        return (
          <li key={idea.id} className="row-in flex items-center gap-3 py-3">
            <MiniStack food={food} className="h-11 w-3.5" />
            <div className="min-w-0 flex-1">
              <div className="text-xs text-ink-3">{title}</div>
              <div className="mt-0.5 text-sm font-medium leading-snug text-ink">
                {idea.items.map((i) => `${foodLabel(i, locale, true)} ${i.grams}g`).join(tr(locale, '、', ', '))}
              </div>
              <div className="mt-1 text-xs tabular-nums text-ink-2">
                {tr(
                  locale,
                  `${idea.calories} 千卡，蛋白质 ${Math.round(idea.protein)} 克。${after >= 0 ? `吃完还剩 ${after} 千卡` : `会超出 ${-after} 千卡`}`,
                  `${idea.calories} kcal, ${Math.round(idea.protein)} g protein. ${after >= 0 ? `${after} kcal left after` : `${-after} kcal over`}`,
                )}
              </div>
            </div>
            <Button
              size="sm"
              variant="subtle"
              onClick={(e) => {
                onTake?.(e.currentTarget.closest('li')!.getBoundingClientRect(), food);
                commit({
                  foods: idea.items.map((i) => ({
                    foodId: i.foodId,
                    name: i.name,
                    grams: i.grams,
                    servingLabel: i.servingLabel,
                    calories: i.calories,
                    protein: i.protein,
                    carbs: i.carbs,
                    fat: i.fat,
                    fiber: i.fiber,
                    date: data.date,
                    mealType,
                  })),
                });
                onDone();
              }}
            >
              {tr(locale, `记为${MEAL_LABEL[mealType].zh}`, `Log as ${MEAL_LABEL[mealType].en.toLowerCase()}`)}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
