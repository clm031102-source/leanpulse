import type { MealType } from '@/types/health';

export const MEAL_LABEL: Record<MealType, { zh: string; en: string }> = {
  breakfast: { zh: '早餐', en: 'Breakfast' },
  lunch: { zh: '午餐', en: 'Lunch' },
  dinner: { zh: '晚餐', en: 'Dinner' },
  snack: { zh: '加餐', en: 'Snack' },
};
