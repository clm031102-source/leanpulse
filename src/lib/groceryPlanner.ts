import { foodLabel } from '@/lib/foodNames';
import { tr } from '@/lib/i18n';
import type { FoodCategory, FoodItem, MealTemplate } from '@/types/health';

export type GroceryAisle = 'meat' | 'veggie' | 'staple' | 'dairy' | 'other';

export interface GroceryItem {
  id: string;
  name: string;
  aisle: GroceryAisle;
  totalGrams: number;
  displayAmount: string;
  sourceTemplates: string[];
}

export interface GroceryAisleGroup {
  aisle: GroceryAisle;
  labelZh: string;
  items: GroceryItem[];
}

export const AISLE_META: Record<GroceryAisle, { labelZh: string; labelEn: string; order: number }> = {
  meat: { labelZh: '肉和海鲜', labelEn: 'Meat and seafood', order: 1 },
  veggie: { labelZh: '蔬菜水果', labelEn: 'Vegetables and fruit', order: 2 },
  staple: { labelZh: '主食', labelEn: 'Staples', order: 3 },
  dairy: { labelZh: '蛋奶豆', labelEn: 'Eggs, dairy, soy', order: 4 },
  other: { labelZh: '其他', labelEn: 'Other', order: 5 },
};

function mapCategoryToAisle(cat?: FoodCategory): GroceryAisle {
  switch (cat) {
    case 'protein':
      return 'meat';
    case 'veggie':
    case 'fruit':
      return 'veggie';
    case 'staple':
      return 'staple';
    case 'dairy':
      return 'dairy';
    default:
      return 'other';
  }
}

function formatPurchaseAmount(name: string, totalGrams: number, aisle: GroceryAisle): string {
  if (name.includes('鸡蛋') || name.includes('茶叶蛋')) {
    const count = Math.max(1, Math.round(totalGrams / 55));
    return `约 ${count} 个 (${totalGrams}g)`;
  }
  if (
    aisle === 'other' &&
    (name.includes('拿铁') || name.includes('美式') || name.includes('牛奶') || name.includes('豆浆'))
  ) {
    return totalGrams >= 1000
      ? `${(totalGrams / 1000).toFixed(1)} L`
      : `${totalGrams} ml`;
  }
  if (name.includes('牛奶') || name.includes('豆浆')) {
    return totalGrams >= 1000
      ? `${(totalGrams / 1000).toFixed(1)} L`
      : `${totalGrams} ml`;
  }
  if (totalGrams >= 1000) {
    return `${(totalGrams / 1000).toFixed(2).replace(/\.?0+$/, '')} kg`;
  }
  return `${totalGrams} g`;
}

/**
 * Aggregates meal templates across `prepDays` into a supermarket aisle-grouped shopping list.
 */
export function buildWeeklyGroceryPlan(
  templates: MealTemplate[],
  selectedTemplateIds: string[],
  prepDays: number,
  catalog: FoodItem[],
): GroceryAisleGroup[] {
  const days = Math.max(1, Math.min(14, Math.round(prepDays)));
  const foodById = new Map(catalog.map((f) => [f.id, f]));
  const selectedSet = new Set(selectedTemplateIds);
  const activeTemplates = templates.filter((t) => selectedSet.has(t.id));

  const aggregated = new Map<
    string,
    { id: string; name: string; aisle: GroceryAisle; totalGrams: number; sources: Set<string> }
  >();

  for (const tpl of activeTemplates) {
    for (const item of tpl.items) {
      const key = item.foodId || item.name;
      const food = item.foodId ? foodById.get(item.foodId) : undefined;
      const aisle = mapCategoryToAisle(food?.category);
      const prev = aggregated.get(key);
      if (prev) {
        prev.totalGrams += Math.round(item.grams * days);
        prev.sources.add(tpl.name);
      } else {
        aggregated.set(key, {
          id: key,
          name: item.name,
          aisle,
          totalGrams: Math.round(item.grams * days),
          sources: new Set([tpl.name]),
        });
      }
    }
  }

  const byAisle = new Map<GroceryAisle, GroceryItem[]>();
  for (const entry of aggregated.values()) {
    const list = byAisle.get(entry.aisle) ?? [];
    list.push({
      id: entry.id,
      name: entry.name,
      aisle: entry.aisle,
      totalGrams: entry.totalGrams,
      displayAmount: formatPurchaseAmount(entry.name, entry.totalGrams, entry.aisle),
      sourceTemplates: [...entry.sources],
    });
    byAisle.set(entry.aisle, list);
  }

  return [...byAisle.entries()]
    .sort((a, b) => AISLE_META[a[0]].order - AISLE_META[b[0]].order)
    .map(([aisle, items]) => ({
      aisle,
      labelZh: AISLE_META[aisle].labelZh,
      items: items.sort((x, y) => y.totalGrams - x.totalGrams),
    }));
}

export function formatGroceryListText(
  groups: GroceryAisleGroup[],
  prepDays: number,
  checkedIds: string[],
  locale: 'zh' | 'en' = 'zh',
): string {
  const checked = new Set(checkedIds);
  const lines: string[] = [tr(locale, `轻律采购清单（${prepDays} 天）`, `LeanPulse shopping list (${prepDays} days)`)];
  for (const g of groups) {
    lines.push(`\n${tr(locale, AISLE_META[g.aisle].labelZh, AISLE_META[g.aisle].labelEn)}`);
    for (const item of g.items) {
      const mark = checked.has(item.id) ? '[x]' : '[ ]';
      const name = foodLabel({ name: item.name, foodId: item.id }, locale);
      lines.push(`${mark} ${name}  ${tr(locale, item.displayAmount, `${item.totalGrams} g`)}`);
    }
  }
  return lines.join('\n');
}
