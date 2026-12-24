import type { FoodItem, FoodLogEntry, MealTemplate, MealType } from '@/types/health';
import { buildRemainingBudgetSuggestions } from '@/lib/mealSuggestions';

export interface MealIdea {
  id: string;
  source: 'history' | 'template' | 'builtin';
  /** Last day this exact meal was eaten, for `history` */
  lastDate?: string;
  name?: string;
  items: Pick<FoodLogEntry, 'foodId' | 'name' | 'grams' | 'servingLabel' | 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber'>[];
  calories: number;
  protein: number;
}

const sum = (items: { calories: number }[]) => items.reduce((s, i) => s + i.calories, 0);
const sumP = (items: { protein: number }[]) => Number(items.reduce((s, i) => s + i.protein, 0).toFixed(1));

/**
 * What to eat with what is left. The person's own past meals come first: they already like
 * them, know how to get them, and the numbers are theirs.
 */
export function buildMealIdeas(params: {
  budgetKcal: number;
  proteinGap: number;
  mealType: MealType;
  date: string;
  foodLogs: FoodLogEntry[];
  templates: MealTemplate[];
  catalog: FoodItem[];
}): MealIdea[] {
  const { budgetKcal, proteinGap, mealType, date, foodLogs, templates, catalog } = params;
  const cap = budgetKcal + 60;

  const byDay = new Map<string, FoodLogEntry[]>();
  for (const f of foodLogs) {
    if (f.mealType !== mealType || f.date >= date) continue;
    const list = byDay.get(f.date);
    if (list) list.push(f);
    else byDay.set(f.date, [f]);
  }
  const distinct = new Map<string, { idea: MealIdea; times: number }>();
  for (const [day, items] of byDay) {
    const key = items.map((i) => i.foodId ?? i.name).sort().join('|');
    const seen = distinct.get(key);
    if (seen) {
      seen.times++;
      if (day > (seen.idea.lastDate ?? '')) seen.idea = { ...seen.idea, lastDate: day, items, calories: sum(items), protein: sumP(items) };
    } else {
      distinct.set(key, {
        times: 1,
        idea: { id: `h-${key}`, source: 'history', lastDate: day, items, calories: sum(items), protein: sumP(items) },
      });
    }
  }

  const fit = (idea: MealIdea, bonus: number) => {
    if (idea.calories > cap || idea.calories < 60) return -1;
    const energy = 1 - Math.min(1, Math.abs(budgetKcal - idea.calories) / Math.max(250, budgetKcal));
    const protein = proteinGap > 5 ? Math.min(1, idea.protein / proteinGap) : 0.5;
    return energy * 0.9 + protein * 1.4 + bonus;
  };

  const own = [...distinct.values()]
    .map((d) => ({ idea: d.idea, score: fit(d.idea, Math.min(0.5, d.times * 0.08)) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);
  const fromTemplates = templates
    .filter((t) => t.mealType === mealType)
    .map((t) => ({
      id: t.id,
      source: 'template' as const,
      name: t.name,
      items: t.items,
      calories: sum(t.items),
      protein: sumP(t.items),
    }))
    .map((idea) => ({ idea, score: fit(idea, 0.1) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 1);
  const builtin = buildRemainingBudgetSuggestions(Math.max(120, budgetKcal), proteinGap, catalog)
    .map((s) => ({
      id: s.id,
      source: 'builtin' as const,
      name: s.title,
      items: s.items.map((i) => ({
        foodId: i.food.id,
        name: i.food.name,
        grams: i.grams,
        servingLabel: i.servingLabel,
        ...i.macros,
      })),
      calories: s.totalCalories,
      protein: s.totalProtein,
    }))
    .map((idea) => ({ idea, score: fit(idea, 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  return [...own, ...fromTemplates, ...builtin].slice(0, 4).map((x) => x.idea);
}
