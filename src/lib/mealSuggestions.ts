import type { FoodItem, MacroValues } from '@/types/health';
import { scaleFoodMacros } from '@/lib/nutrition';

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
