import type { FoodItem, MacroValues, MealType } from '@/types/health';
import { gramsOf, parseChineseNumber } from '@/lib/amounts';
import { readFoods } from '@/lib/foodMatch';
import { scaleFoodMacros } from '@/lib/nutrition';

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
const DATE = /(?:(\d{4})[-/年])?(\d{1,2})[-/月](\d{1,2})[号日]?(?!\d|\s*(?:[个颗只片块碗杯份勺袋根盒罐盘把瓶包克]|毫升|ml|g))/gi;
const AGO = /(\d+|半|一|两|二|三)个?(分钟|小时)前/g;
const CLOCK = /(\d{1,2}|[零一二两三四五六七八九十]{1,3})\s*(?::(\d{2})(?!\d)|[点时]((?:半|\d{2})(?![\d个颗只片块碗杯份勺袋根盒罐盘把瓶包克]|毫升|ml|g)|[\d零一二三四五六七八九十]{1,3}(?=分))?分?)/gi;
const MEAL_NAMES: [MealType, RegExp][] = [
  ['breakfast', /早[餐饭]|早上|今早|昨早|上午|早晨|\bbreakfast\b/i],
  ['lunch', /午[餐饭]|中[午餐饭]|\blunch\b/i],
  ['dinner', /晚[餐饭]|晚上|今晚|昨晚|\b(?:dinner|supper)\b/i],
  ['snack', /加餐|夜宵|宵夜|下午茶|零食|\bsnack\b/i],
];

export function mealTimePhrases(text: string) {
  const clockText = text.replace(/([吃喝加来]了?\s*)一点/g, '$1少量');
  return {
    dates: [...text.matchAll(DATE)],
    ago: [...text.matchAll(AGO)],
    clocks: [...clockText.matchAll(CLOCK)],
    meals: MEAL_NAMES.filter(([, pattern]) => pattern.test(text)).map(([meal]) => meal),
  };
}

/**
 * Automatic chat logging is all-or-nothing. In contrast with the editable
 * quick-food preview, partial matches and unparsed ingredients must go to AI.
 */
export function parseQuickMealText(input: string, catalog: FoodItem[]): ParsedMealLine[] {
  const normalized = input.normalize('NFKC');
  if (mealTimePhrases(normalized).meals.length > 1 || /[吃喝加来]了?\s*一点/.test(normalized)) return [];
  const text = normalized
    .replace(DATE, ' ').replace(CLOCK, ' ').replace(AGO, ' ')
    .replace(/还有|以及|和|加(?!餐|工)上?|再来|又|还(?=[喝吃])|[。!]/g, ',')
    .replace(/(?:^|[,，、+；;\s])(?:我|请|帮我|给我|刚才|刚刚?|现在|已经|补记|补录|记录|记一下|记下|记个|今[天早晚日]|昨[天早晚日]|前[天晚]|上午|早上|中午|下午|晚上|凌晨|早餐|早饭|午餐|午饭|晚餐|晚饭|加餐|夜宵|宵夜|是|在|的|:|\s)+/g, ',')
    .replace(/[吃喝](?:完了?|了|过|的是|的)?/g, ',')
    .replace(/(?:^|,)\s*(?=个|杯|碗|根|片|勺|颗|袋|只|盒|份|瓶)/g, ',一');
  const lines: ParsedMealLine[] = [];
  for (const segment of text
    .split(/[+＋,，、;；\n]+|\s{2,}|\s+(?=(?:\d+(?:\.\d+)?|[半一两二三四五六七八九十])(?:个|颗|只|片|块|碗|杯|份|勺|袋|根|盒|罐|盘|瓶|克|g|ml|毫升))/i)
    .map((s) => s.trim())
    .filter(Boolean)) {
    const line = readLine(segment, catalog);
    if (!line) return [];
    lines.push(line);
  }
  return lines;
}

/** One food with at most one amount, understood completely, or nothing */
function readLine(segment: string, catalog: FoodItem[]): ParsedMealLine | null {
  const weight = /(\d+(?:\.\d+)?)\s*(g|克|ml|毫升)/i.exec(segment);
  const count = weight ? null : /(\d+(?:\.\d+)?|[半一两二三四五六七八九十])\s*(个|颗|只|片|块|碗|杯|份|勺|袋|根|盒|罐|盘|把|瓶|包)/.exec(segment);
  const portion = weight ?? count;
  const name = (portion ? segment.replace(portion[0], '') : segment).trim();
  if (/^(?:轻食|蛋白)$/.test(name) || (!portion && name === '饭')) return null;
  const [hit, ...more] = readFoods(name, catalog);
  if (!hit?.exact || more.length) return null;

  const { food } = hit;
  let grams = food.defaultServingGrams;
  let servingLabel = food.defaultServingName;
  if (weight) {
    grams = Math.round(Number(weight[1]));
    servingLabel = `${grams}${/ml|毫升/i.test(weight[2]) ? 'ml' : 'g'}`;
  } else if (count) {
    const amount = gramsOf(food, { n: parseChineseNumber(count[1]) ?? 0, unit: count[2] });
    if (!amount.known && count[2] !== '份') return null;
    grams = Math.round(amount.grams);
    servingLabel = `${count[1]}${count[2]} (${grams}g)`;
  }
  if (grams < 5 || grams > 2500) return null;
  return { name: /[一-龥]/.test(hit.said) ? hit.said : food.name, food, grams, servingLabel, macros: scaleFoodMacros(food, grams) };
}

export interface SmartMealSuggestion {
  id: string;
  title: string;
  reason: string;
  items: {
    food: FoodItem;
    grams: number;
    servingLabel: string;
    macros: MacroValues;
  }[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
}

/**
 * Recommends 3 realistic fat-loss meal combos tailored to user's EXACT remaining
 * daily calories and remaining protein so decision fatigue disappears.
 */
export function buildRemainingBudgetSuggestions(
  remainingCalories: number,
  remainingProtein: number,
  catalog: FoodItem[],
): SmartMealSuggestion[] {
  const byId = new Map(catalog.map((f) => [f.id, f]));
  const pick = (id: string, grams?: number) => {
    const food = byId.get(id);
    if (!food) return null;
    const g = grams ?? food.defaultServingGrams;
    return {
      food,
      grams: g,
      servingLabel: g === food.defaultServingGrams ? food.defaultServingName : `${g}g`,
      macros: scaleFoodMacros(food, g),
    };
  };

  const candidates: {
    id: string;
    title: string;
    reason: string;
    picks: ReturnType<typeof pick>[];
    tier: 'light' | 'medium' | 'hearty';
  }[] = [
    {
      id: 'rec-pure-protein',
      title: '蛋白粉配黄瓜',
      reason: '热量很低，主要补蛋白质，剩得不多时用它',
      picks: [pick('whey-protein-scoop', 32), pick('cucumber-fresh', 180)],
      tier: 'light',
    },
    {
      id: 'rec-yogurt-berry',
      title: '酸奶蓝莓杯',
      reason: '下午或睡前有点饿的时候吃',
      picks: [pick('greek-yogurt-unsweetened', 150), pick('blueberries', 80)],
      tier: 'light',
    },
    {
      id: 'rec-shrimp-pumpkin',
      title: '虾、南瓜和青菜',
      reason: '一大盘，油少，吃得饱',
      picks: [pick('shrimp-cooked', 150), pick('pumpkin-steamed', 180), pick('leafy-greens-stirfry', 200)],
      tier: 'medium',
    },
    {
      id: 'rec-basa-tofu',
      title: '龙利鱼豆腐碗',
      reason: '鱼和豆腐一起补蛋白质，几乎没有多余的油',
      picks: [pick('basa-fish', 160), pick('firm-tofu', 150), pick('broccoli-steamed', 200)],
      tier: 'medium',
    },
    {
      id: 'rec-beef-potato',
      title: '牛腱、红薯和西兰花',
      reason: '主食和肉都有，适合训练日',
      picks: [pick('lean-beef-cooked', 150), pick('sweet-potato-steamed', 200), pick('broccoli-steamed', 200)],
      tier: 'hearty',
    },
    {
      id: 'rec-salmon-quinoa',
      title: '三文鱼杂粮饭',
      reason: '三文鱼的脂肪以不饱和脂肪为主，配杂粮饭和青菜',
      picks: [pick('salmon-fillet', 130), pick('brown-quinoa-rice', 150), pick('leafy-greens-stirfry', 200)],
      tier: 'hearty',
    },
  ];

  const desiredTier: 'light' | 'medium' | 'hearty' =
    remainingCalories <= 280 ? 'light' : remainingCalories <= 520 ? 'medium' : 'hearty';

  const built: (SmartMealSuggestion & { score: number })[] = [];

  for (const c of candidates) {
    const items = c.picks.filter((x): x is NonNullable<typeof x> => x !== null);
    if (items.length === 0) continue;
    const totalCalories = items.reduce((s, i) => s + i.macros.calories, 0);
    const totalProtein = Number(items.reduce((s, i) => s + i.macros.protein, 0).toFixed(1));
    const totalCarbs = Number(items.reduce((s, i) => s + i.macros.carbs, 0).toFixed(1));
    const totalFat = Number(items.reduce((s, i) => s + i.macros.fat, 0).toFixed(1));

    // Score closer to remaining budget (without exceeding) and rewarding protein when protein is needed
    let score = c.tier === desiredTier ? 40 : 0;
    if (totalCalories <= Math.max(220, remainingCalories + 50)) {
      score += 35 - Math.abs(remainingCalories - totalCalories) / 25;
    } else {
      score -= (totalCalories - remainingCalories) / 15;
    }
    if (remainingProtein > 15) {
      score += Math.min(30, totalProtein * 0.8);
    }

    built.push({
      id: c.id,
      title: c.title,
      reason: c.reason,
      items,
      totalCalories,
      totalProtein,
      totalCarbs,
      totalFat,
      score,
    });
  }

  return built
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ score: _unused, ...rest }) => {
      void _unused;
      return rest;
    });
}
