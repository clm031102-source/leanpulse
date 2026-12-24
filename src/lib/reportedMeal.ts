import type { AiScreenshotExtraction } from './aiScreenshotImport';
import type { MealIntent } from './mealIntent';
import { formatBeijingTime, toLocalIsoDate } from './date';
import { defaultEatenAt } from './dayClock';

/** Anchor both local and AI entries to the send time, keeping v3 estimates for untimed backfills. */
export function mealTime(intent: MealIntent, sentAt: number) {
  if (intent.kind !== 'log') return undefined;
  if (intent.explicitTime) return formatBeijingTime(intent.at);
  const sent = new Date(sentAt);
  if (intent.date !== toLocalIsoDate(sent)) return undefined;
  if (intent.mealType && defaultEatenAt(intent.mealType, intent.date, sent) === null) return undefined;
  return formatBeijingTime(sentAt);
}

export function splitReportedMeal(actions: AiScreenshotExtraction, intent: MealIntent, sentAt: number) {
  const canLog = intent.kind === 'log' && !actions.needsFoodReview && actions.foods.length > 0 &&
    new Set(actions.foods.map((f) => f.mealType)).size === 1 &&
    actions.foods.every((f) => f.calories > 0 && f.grams > 0);
  const foods = canLog ? actions.foods.map((f) => ({
    ...f, mealType: intent.mealType ?? f.mealType, date: intent.date, eatenAt: mealTime(intent, sentAt),
  })) : [];
  const pending = canLog || intent.kind === 'skip' ? { ...actions, foods: [] } : actions;
  const needsConfirmation = pending.foods.length || pending.weight || pending.measurements ||
    pending.steps || pending.exercises.length || pending.waterMl || pending.sleep;
  return { foods, pending: needsConfirmation ? pending : null };
}
