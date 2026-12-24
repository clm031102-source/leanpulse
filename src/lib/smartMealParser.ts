import type { FoodItem, MacroValues } from '@/types/health';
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
  'lean-beef-cooked': ['牛肉', '牛腱', '卤牛肉', '瘦牛肉', '牛排', 'beef'],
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
  'soba-noodles-cooked': ['荞麦面', ' soba'],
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
  'subway-turkey-6inch': ['赛百味', '潜艇堡', '三明治'],
  'mcd-grilled-chicken-burger': ['板烧鸡腿堡', '麦当劳', '板烧'],
  'iced-americano': ['美式', '冰美式', '黑咖啡', '美式咖啡', 'americano'],
  'skim-latte': ['拿铁', '脱脂拿铁', '燕麦拿铁', 'latte'],
  'coconut-latte-light': ['生椰拿铁', '瑞幸生椰'],
  'light-milk-tea': ['轻乳茶', '伯牙绝弦', '霸王茶姬', '奶茶'],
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
  const segments = input
    .split(/[+＋,，、;；\n]+|\s{2,}|\s+(?=(?:\d+(?:\.\d+)?|[半一两二三四五六])(?:个|颗|只|片|块|碗|杯|份|勺|袋|根|盒|罐|盘|克|g|ml|毫升))/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const results: ParsedMealLine[] = [];

  for (const seg of segments) {
    const lower = seg.toLowerCase();

    // Extract explicit gram/ml quantity first, e.g. 150g / 200克 / 350ml
    const gramMatch = seg.match(/(\d+(?:\.\d+)?)\s*(g|克|ml|毫升)/i);
    // Or unit count, e.g. 2个 / 半碗 / 1.5杯 / 2片
    const countMatch = seg.match(/(\d+(?:\.\d+)?|[半一两二三四五六])\s*(个|颗|只|片|块|碗|杯|份|勺|袋|根|盒|罐|盘|把)/);

    let bestFood: FoodItem | null = null;
    let bestScore = 0;

    for (const food of catalog) {
      let score = 0;
      const aliases = SYNONYM_MAP[food.id] ?? [];
      for (const alias of aliases) {
        if (lower.includes(alias.toLowerCase())) {
          score = Math.max(score, 100 + alias.length * 16);
        }
      }
      const cleanFoodName = food.name.replace(/\s*\(.*?\)\s*/g, '').toLowerCase();
      for (const part of cleanFoodName.split('/')) {
        const p = part.trim();
        if (p.length >= 2 && !GENERIC_PREFIX_TOKENS.has(p) && lower.includes(p)) {
          score = Math.max(score, 105 + p.length * 14);
        }
      }
      if (food.enName && lower.includes(food.enName.toLowerCase())) {
        score = Math.max(score, 100 + food.enName.length * 6);
      }

      if (score > bestScore) {
        bestScore = score;
        bestFood = food;
      }
    }

    if (!bestFood) continue;

    let grams = bestFood.defaultServingGrams;
    let servingLabel = bestFood.defaultServingName;

    if (gramMatch) {
      grams = Math.max(5, Math.min(2500, Math.round(Number(gramMatch[1]))));
      servingLabel = `${grams}${gramMatch[2].toLowerCase().includes('ml') || gramMatch[2] === '毫升' ? 'ml' : 'g'}`;
    } else if (countMatch) {
      const qty = parseChineseOrArabicNumber(countMatch[1]) ?? 1;
      const unit = countMatch[2];
      // Adjust defaultServingGrams when default serving is multi-unit (e.g. "2个 (110g)" or "2片 (70g)")
      const defCountMatch = bestFood.defaultServingName.match(/^(\d+(?:\.\d+)?)\s*(个|片|只|颗|勺|包)/);
      const basePerUnit =
        defCountMatch && Number(defCountMatch[1]) > 1 && defCountMatch[2] === unit
          ? bestFood.defaultServingGrams / Number(defCountMatch[1])
          : bestFood.defaultServingGrams;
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
      title: '零负担高蛋白补口',
      reason: '热量极低却能精准补齐 26g+ 蛋白质，适合预算偏紧时守住肌肉',
      picks: [pick('whey-protein-scoop', 32), pick('cucumber-fresh', 180)],
      tier: 'light',
    },
    {
      id: 'rec-yogurt-berry',
      title: '控糖解馋希腊酸奶杯',
      reason: '低 GI 抗饿不升糖，下午或睡前微饿时的完美方案',
      picks: [pick('greek-yogurt-unsweetened', 150), pick('blueberries', 80)],
      tier: 'light',
    },
    {
      id: 'rec-shrimp-pumpkin',
      title: '高饱腹低脂海鲜晚餐',
      reason: '白灼虾 + 贝贝南瓜 + 清炒时蔬，体积极大且睡前不易水肿',
      picks: [pick('shrimp-cooked', 150), pick('pumpkin-steamed', 180), pick('leafy-greens-stirfry', 200)],
      tier: 'medium',
    },
    {
      id: 'rec-basa-tofu',
      title: '嫩滑巴沙鱼豆腐高蛋白碗',
      reason: '动植物双蛋白协同，几乎无多余油脂，轻松稳住热量缺口',
      picks: [pick('basa-fish', 160), pick('firm-tofu', 150), pick('broccoli-steamed', 200)],
      tier: 'medium',
    },
    {
      id: 'rec-beef-potato',
      title: '扎实卤牛腱优质碳水餐',
      reason: '预算充足时的黄金配比，补铁补蛋白，训练日尤其推荐',
      picks: [pick('lean-beef-cooked', 150), pick('sweet-potato-steamed', 200), pick('broccoli-steamed', 200)],
      tier: 'hearty',
    },
    {
      id: 'rec-salmon-quinoa',
      title: 'Omega-3 三文鱼能量碗',
      reason: '补充优质脂肪与抗炎营养，提升皮肤状态与睡眠质量',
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
