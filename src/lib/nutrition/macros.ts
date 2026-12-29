import type { FoodItem, FoodLogEntry, MacroValues } from '@/types/health';

export function scaleFoodMacros(food: FoodItem, grams: number): MacroValues {
  const ratio = Math.max(0, grams) / 100;
  return {
    calories: Math.round(food.caloriesPer100g * ratio),
    protein: Number((food.proteinPer100g * ratio).toFixed(1)),
    carbs: Number((food.carbsPer100g * ratio).toFixed(1)),
    fat: Number((food.fatPer100g * ratio).toFixed(1)),
    fiber: Number((food.fiberPer100g * ratio).toFixed(1)),
  };
}

export function sumMacros(entries: Pick<FoodLogEntry, 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber'>[]): MacroValues {
  const acc = entries.reduce(
    (sum, item) => ({
      calories: sum.calories + item.calories,
      protein: sum.protein + item.protein,
      carbs: sum.carbs + item.carbs,
      fat: sum.fat + item.fat,
      fiber: sum.fiber + item.fiber,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
  );
  return {
    calories: Math.round(acc.calories),
    protein: Number(acc.protein.toFixed(1)),
    carbs: Number(acc.carbs.toFixed(1)),
    fat: Number(acc.fat.toFixed(1)),
    fiber: Number(acc.fiber.toFixed(1)),
  };
}
