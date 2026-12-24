import { BUILTIN_FOODS } from '@/data/foodCatalog';

/** The catalogue uses descriptive names; these are what people call the same thing in a small space */
const SHORT: Record<string, string> = {
  '香煎/水煮鸡胸肉': '鸡胸肉',
  '白灼/清炒西兰花': '西兰花',
  '脱脂/燕麦无糖拿铁': '无糖拿铁',
  '脱脂/低脂纯牛奶': '低脂牛奶',
  '100%全麦吐司面包': '全麦吐司',
  '轻食鸡胸肉藜麦能量碗 (油醋汁)': '鸡胸肉藜麦碗',
  '减脂版清汤/番茄麻辣烫 (少麻酱)': '清汤麻辣烫',
  '啵啵动力 无淀粉香辣鸡胸肉丸': '香辣鸡胸肉丸',
};

const EN_NAME = new Map(BUILTIN_FOODS.filter((f) => f.enName).map((f) => [f.id, f.enName!]));

export function shortFoodName(name: string): string {
  if (SHORT[name]) return SHORT[name];
  // "鸡蛋 / 茶叶蛋" are alternatives, so the first one will do. "白切鸡/去皮烧鸡饭" shares its
  // ending, so only the last part is a whole name.
  const plain = name.replace(/\s*[(（].*$/, '').split(' / ')[0].trim();
  const parts = plain.split('/');
  return parts[parts.length - 1].trim() || name;
}

export function foodLabel(food: { name: string; foodId?: string }, locale: 'zh' | 'en', short = false): string {
  if (locale === 'en') {
    const en = food.foodId ? EN_NAME.get(food.foodId) : undefined;
    if (en) return en;
  }
  return short ? shortFoodName(food.name) : food.name;
}

/** Serving labels are written in Chinese ("2个 (110g)"), so English falls back to grams */
export function servingText(food: { grams: number; servingLabel?: string }, locale: 'zh' | 'en'): string {
  if (locale === 'en' || !food.servingLabel) return `${food.grams} g`;
  return food.servingLabel;
}

const SET_EN: Record<string, string> = {
  'tpl-power-breakfast': 'Eggs, toast and latte',
  'tpl-office-lunch': 'Chicken, rice and broccoli',
  'tpl-light-dinner': 'Shrimp, squash and greens',
  'tpl-post-workout': 'Whey and a banana',
};

export function mealSetLabel(set: { id: string; name: string }, locale: 'zh' | 'en'): string {
  return locale === 'en' ? (SET_EN[set.id] ?? set.name) : set.name;
}
