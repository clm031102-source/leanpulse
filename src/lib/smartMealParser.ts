import type { FoodItem, MacroValues, MealType } from '@/types/health';
import { scaleFoodMacros } from '@/lib/nutrition';

export interface ParsedMealLine {
  rawSegment: string;
  food: FoodItem;
  grams: number;
  servingLabel: string;
  macros: MacroValues;
  confidence: 'high' | 'medium';
}

export const SYNONYM_MAP: Record<string, string[]> = {
  'boiled-egg': ['鸡蛋', '水煮蛋', '茶叶蛋', '荷包蛋', '蛋', 'egg'],
  'egg-white': ['蛋白', '鸡蛋白'],
  'chicken-breast-cooked': ['鸡胸肉', '鸡胸', '鸡肉', 'chicken'],
  'duck-breast-smoked': ['鸡胸肉丸'],
  'lean-beef-cooked': ['牛肉', '牛腱', '卤牛肉', '瘦牛肉', 'beef'],
  'sliced-beef-sirloin': ['牛排', '西冷牛排', '菲力牛排', 'steak'],
  'shrimp-cooked': ['虾', '虾仁', '白灼虾', '基围虾', '大虾', 'shrimp'],
  'salmon-fillet': ['三文鱼', 'salmon'],
  'basa-fish': ['巴沙鱼', '龙利鱼', '鱼柳'],
  'steamed-sea-bass': ['鲈鱼', '清蒸鱼', '清蒸鲈鱼'],
  'whey-protein-scoop': ['蛋白粉', '乳清', 'whey'],
  'greek-yogurt-unsweetened': ['酸奶', '希腊酸奶', '无糖酸奶', 'yogurt'],
  'skim-milk': ['脱脂奶', '低脂奶', '低脂牛奶', '脱脂牛奶'],
  'whole-milk': ['牛奶', '纯牛奶', '鲜奶', 'milk'],
  'unsweetened-soy-milk': ['豆浆', '无糖豆浆'],
  'firm-tofu': ['豆腐', '北豆腐', '香干', '豆干'],
  'white-rice-cooked': ['米饭', '白米饭', '大米饭', '饭', 'rice'],
  'brown-quinoa-rice': ['糙米', '杂粮饭', '藜麦', '糙米饭'],
  'sweet-potato-steamed': ['红薯', '紫薯', '地瓜', '番薯'],
  'sweet-corn': ['玉米', '甜玉米', '糯玉米'],
  'rolled-oats': ['燕麦', '麦片', '燕麦片', 'oats'],
  'whole-wheat-bread': ['吐司', '全麦吐司', '全麦面包', '面包'],
  'whole-wheat-ciabatta': ['恰巴塔', '恰巴塔面包'],
  'soba-noodles-cooked': ['荞麦面', 'soba'],
  'pumpkin-steamed': ['南瓜', '贝贝南瓜'],
  'broccoli-steamed': ['西兰花', '花椰菜', 'broccoli'],
  'leafy-greens-stirfry': ['青菜', '生菜', '油麦菜', '菠菜', '蔬菜', '时蔬', '绿叶菜'],
  'cucumber-fresh': ['黄瓜', '青瓜', '拍黄瓜'],
  'tomato-cherry': ['小番茄', '圣女果', '西红柿', '番茄'],
  'apple-fresh': ['苹果', 'apple'],
  'blueberries': ['蓝莓'],
  'banana': ['香蕉', 'banana'],
  'strawberries': ['草莓'],
  'avocado': ['牛油果'],
  'light-salad-chicken': ['沙拉', '轻食', '能量碗', '鸡胸肉沙拉'],
  'malatang-healthy': ['麻辣烫', '冒菜'],
  'lanzhou-beef-noodle': ['牛肉面', '拉面'],
  'poke-bowl-salmon': ['波奇饭', 'poke'],
  'subway-turkey-6inch': ['赛百味', '潜艇堡'],
  'mcd-grilled-chicken-burger': ['板烧鸡腿堡', '麦当劳', '板烧'],
  'iced-americano': ['美式', '冰美式', '黑咖啡', '美式咖啡', 'americano'],
  'skim-latte': ['拿铁', '脱脂拿铁', '燕麦拿铁', 'latte'],
  'coconut-latte-light': ['生椰拿铁', '瑞幸生椰'],
  'light-milk-tea': ['轻乳茶', '伯牙绝弦', '霸王茶姬'],
  'bubble-tea': ['奶茶'],
  'almonds-roasted': ['坚果', '巴旦木', '杏仁'],
  'dark-chocolate-85': ['黑巧', '巧克力'],
  'beef-jerky-lean': ['牛肉干'],
  'onigiri-tuna': ['饭团', '全家饭团', '711饭团'],
};

const CHINESE_NUM_MAP: Record<string, number> = {
  半: 0.5,
  一: 1,
  两: 2,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

function parseChineseOrArabicNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (CHINESE_NUM_MAP[trimmed] !== undefined) return CHINESE_NUM_MAP[trimmed];
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const GENERIC_PREFIX_TOKENS = new Set([
  '脱脂',
  '低脂',
  '无糖',
  '香煎',
  '水煮',
  '白灼',
  '清炒',
  '清蒸',
  '即食',
  '原味',
]);

/**
 * Deterministic local Chinese/English natural-language meal parser.
 * Example input: "2个水煮蛋 + 1杯脱脂拿铁，150g鸡胸肉 半碗糙米饭"
 */
export function parseNaturalMealText(input: string, catalog: FoodItem[]): ParsedMealLine[] {
  return parseMealText(input, catalog, false);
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
  return parseMealText(text, catalog, true);
}

function parseMealText(input: string, catalog: FoodItem[], strict: boolean): ParsedMealLine[] {
  const segments = input
    .split(/[+＋,，、;；\n]+|\s{2,}|\s+(?=(?:\d+(?:\.\d+)?|[半一两二三四五六七八九十])(?:个|颗|只|片|块|碗|杯|份|勺|袋|根|盒|罐|盘|瓶|克|g|ml|毫升))/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const results: ParsedMealLine[] = [];

  for (const seg of segments) {
    const lower = seg.toLowerCase();

    // Extract explicit gram/ml quantity first, e.g. 150g / 200克 / 350ml
    const gramMatch = seg.match(/(\d+(?:\.\d+)?)\s*(g|克|ml|毫升)/i);
    // Or unit count, e.g. 2个 / 半碗 / 1.5杯 / 2片
    const countMatch = seg.match(/(\d+(?:\.\d+)?|[半一两二三四五六七八九十])\s*(个|颗|只|片|块|碗|杯|份|勺|袋|根|盒|罐|盘|把|瓶|包)/);
    const portion = gramMatch ?? countMatch;
    const nameOnly = portion ? seg.replace(portion[0], '').trim().toLowerCase() : lower;
    if (strict && (/^(麦当劳|赛百味|轻食|蛋白)$/.test(nameOnly) || (!portion && nameOnly === '饭'))) return [];
    const matches = (name: string) => strict ? nameOnly === name : lower.includes(name);

    let bestFood: FoodItem | null = null;
    let bestScore = 0;

    for (const food of catalog) {
      let score = 0;
      const aliases = SYNONYM_MAP[food.id] ?? [];
      for (const alias of aliases) {
        if (matches(alias.toLowerCase())) {
          score = Math.max(score, 100 + alias.length * 16);
        }
      }
      const cleanFoodName = food.name.replace(/\s*\(.*?\)\s*/g, '').toLowerCase();
      for (const part of cleanFoodName.split('/')) {
        const p = part.trim();
        if (p.length >= 2 && !GENERIC_PREFIX_TOKENS.has(p) && matches(p)) {
          score = Math.max(score, 105 + p.length * 14);
        }
      }
      if (food.enName && matches(food.enName.toLowerCase())) {
        score = Math.max(score, 100 + food.enName.length * 6);
      }

      if (score > bestScore) {
        bestScore = score;
        bestFood = food;
      }
    }

    if (!bestFood) {
      if (strict) return [];
      continue;
    }

    let grams = bestFood.defaultServingGrams;
    let servingLabel = bestFood.defaultServingName;

    if (gramMatch) {
      if (strict && (Number(gramMatch[1]) < 5 || Number(gramMatch[1]) > 2500)) return [];
      grams = Math.max(5, Math.min(2500, Math.round(Number(gramMatch[1]))));
      servingLabel = `${grams}${gramMatch[2].toLowerCase().includes('ml') || gramMatch[2] === '毫升' ? 'ml' : 'g'}`;
    } else if (countMatch) {
      const qty = parseChineseOrArabicNumber(countMatch[1]);
      if (!qty) {
        if (strict) return [];
        continue;
      }
      const unit = countMatch[2];
      // Adjust defaultServingGrams when default serving is multi-unit (e.g. "2个 (110g)" or "2片 (70g)")
      const defCountMatch = bestFood.defaultServingName.match(/^(\d+(?:\.\d+)?|半)\s*[小中大]?([个片只颗勺包块盒杯碗袋根罐盘把瓶份])/);
      const sameUnit = defCountMatch && (defCountMatch[2] === unit ||
        ['个颗', '包袋'].some((group) => group.includes(defCountMatch[2]) && group.includes(unit)) ||
        (/ml/i.test(bestFood.defaultServingName) && '杯盒瓶'.includes(unit)));
      if (strict && !sameUnit && unit !== '份' && !bestFood.defaultServingName.includes(unit)) return [];
      const servingCount = sameUnit ? parseChineseOrArabicNumber(defCountMatch[1]) : null;
      const basePerUnit = bestFood.defaultServingGrams / (servingCount ?? 1);
      if (strict && (basePerUnit * qty < 5 || basePerUnit * qty > 2500)) return [];
      grams = Math.max(5, Math.min(2500, Math.round(basePerUnit * qty)));
      servingLabel = `${countMatch[1]}${unit} (${grams}g)`;
    }

    results.push({
      rawSegment: seg,
      food: bestFood,
      grams,
      servingLabel,
      macros: scaleFoodMacros(bestFood, grams),
      confidence: bestScore >= 115 ? 'high' : 'medium',
    });
  }

  return results;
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
