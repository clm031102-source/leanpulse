import type { FoodItem, MacroValues, MealType } from '@/types/health';
import { spokenDecimals } from '@/lib/amounts';
import { toLocalIsoDate } from '@/lib/date';
import { findDates } from '@/lib/findDates';
import { parseQuickLog, withoutNumbering, type QuickFood } from '@/lib/quickLog';

export interface ParsedMealLine {
  /** What they called it, when that reads better than the name in the list */
  name: string;
  food: FoodItem;
  grams: number;
  servingLabel: string;
  macros: MacroValues;
}

// Share date and clock tokens with the intent resolver so a serving like
// “吃了一点米饭” is neither interpreted nor removed as a time of day.
const AGO = /(\d+|半|一|两|二|三)个?(分钟|小时)前/g;
const CLOCK = /(\d{1,2}|[零一二两三四五六七八九十]{1,3})\s*(?::(\d{2})(?!\d)|[点时]((?:半|\d{2})(?![\d个颗只片块碗杯份勺袋根盒罐盘把瓶包克]|毫升|ml|g)|[\d零一二三四五六七八九十]{1,3}(?=分))?分?)/gi;
const MEAL_NAMES: [MealType, RegExp][] = [
  ['breakfast', /早[餐饭]|早上|今早|昨早|上午|早晨|\bbreakfast\b/i],
  ['lunch', /午[餐饭]|中[午餐饭]|\blunch\b/i],
  ['dinner', /晚[餐饭]|晚上|今晚|昨晚|\b(?:dinner|supper)\b/i],
  ['snack', /加餐|夜宵|宵夜|下午茶|零食|\bsnack\b/i],
];

/** The text both the intent resolver and the food reader work on: "一点五碗" is 1.5 bowls, not one o'clock */
export const spokenText = (input: string) => spokenDecimals(withoutNumbering(input).normalize('NFKC').trim());

export function mealTimePhrases(text: string) {
  const clockText = text.replace(/([吃喝加来]了?\s*)一点/g, '$1少量').replace(/一点(?=[点儿])/g, '少量');
  return {
    dates: findDates(text),
    ago: [...text.matchAll(AGO)],
    clocks: [...clockText.matchAll(CLOCK)],
    meals: MEAL_NAMES.filter(([, pattern]) => pattern.test(text)).map(([meal]) => meal),
  };
}

/** A rough amount, or none at all: a person has to look at it */
const ROUGH = /一点(?![一二三四五六七八九十\d])|几(?=\s*[个颗粒只片块碗杯份勺口根条串包盒把])|一些|少许|(?:^|[^\d.])0+(?:\.0+)?\s*(?:g|克|个|只|ml|毫升)/i;

/**
 * Automatic chat logging is all-or-nothing. It reads like the log sheet does, but there is
 * no preview here, so anything rough, close or left over sends the whole message to AI.
 */
export function parseQuickMealText(input: string, catalog: FoodItem[]): ParsedMealLine[] {
  const text = spokenText(input);
  if (!text || mealTimePhrases(text).meals.length > 1 || ROUGH.test(text)) return [];
  const leftOver: string[] = [];
  const items = parseQuickLog(text.replace(AGO, ' '), { catalog, date: toLocalIsoDate(), nowMinutes: 720, leftOver });
  const lines = items.flatMap((item) => (item.kind === 'food' && isCertain(item) ? [item] : []));
  // Foods written in one word ("鸡蛋牛奶") or in a set meal are a guess at where one ends
  const apart = new Set(items.map((item) => item.raw)).size === items.length;
  if (!apart || leftOver.length || lines.length !== items.length) return [];
  return lines.map(({ food, said, grams, servingLabel, macros }) => ({
    name: /[一-龥]/.test(said) && !food.isCustom ? said : food.name, food, grams, servingLabel, macros,
  }));
}

function isCertain({ food, said, amounts, guess, portion, grams }: QuickFood): boolean {
  if (guess || !food || grams < 5 || grams > 2500) return false;
  if (/^(?:轻食|蛋白)$/.test(said) || (!amounts.length && said === '饭')) return false;
  return !amounts.some((a) => a.vague) && (!amounts.length || portion !== 'typical' || amounts.some((a) => a.unit === '份'));
}
