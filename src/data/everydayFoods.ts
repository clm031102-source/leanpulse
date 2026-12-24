import type { FoodItem } from '@/types/health';

/**
 * Everyday Chinese foods the first catalogue left out. Values per 100 g are rounded,
 * typical figures for an average home or street version, not lab results; dishes vary a
 * lot with oil, so treat them as estimates and adjust the grams.
 */
type Row = [
  id: string,
  name: string,
  enName: string,
  category: FoodItem['category'],
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
  fiber: number,
  serving: string,
  grams: number,
  tags?: string[],
];

const ROWS: Row[] = [
  // Staples
  ['mantou', '馒头', 'Steamed Bun', 'staple', 223, 7, 47, 1.1, 1.3, '1个 (100g)', 100],
  ['huajuan', '花卷', 'Flower Roll', 'staple', 214, 6.4, 45.6, 1, 1.5, '1个 (80g)', 80],
  ['veggie-baozi', '素菜包', 'Vegetable Bun', 'staple', 180, 6, 30, 4, 2, '1个 (90g)', 90],
  ['xiaolongbao', '小笼包', 'Soup Dumplings', 'staple', 235, 8.5, 28, 10, 1, '1个 (25g)', 25],
  ['pork-dumplings', '猪肉水饺', 'Pork Dumplings', 'staple', 215, 8, 25, 9, 1.2, '1个 (20g)', 20],
  ['wonton-soup', '馄饨', 'Wonton Soup', 'staple', 90, 4.5, 11, 3, 0.5, '1碗 (400g)', 400],
  ['rice-porridge', '白粥', 'Rice Porridge', 'staple', 46, 1.1, 9.9, 0.3, 0.1, '1碗 (300g)', 300],
  ['millet-porridge', '小米粥', 'Millet Porridge', 'staple', 46, 1.4, 8.4, 0.7, 0.3, '1碗 (300g)', 300],
  ['youtiao', '油条', 'Fried Dough Stick', 'staple', 388, 6.9, 51, 17.6, 0.9, '1根 (60g)', 60],
  ['noodles-cooked', '面条', 'Boiled Noodles', 'staple', 110, 3.9, 22, 0.6, 0.9, '1碗 (300g)', 300],
  ['rice-noodles', '米粉', 'Rice Noodles', 'staple', 110, 2, 25, 0.3, 0.4, '1碗 (300g)', 300],
  ['instant-noodles', '方便面', 'Instant Noodles (dry)', 'staple', 470, 9.5, 61, 21, 2, '1包 (100g)', 100],
  ['potato-boiled', '土豆', 'Potato', 'staple', 81, 2.6, 17.8, 0.2, 1.1, '1个 (200g)', 200],
  ['shouzhuabing', '手抓饼', 'Scallion Pancake', 'staple', 300, 6, 38, 14, 1.5, '1张 (120g)', 120],
  // Dishes and set meals
  ['fried-rice-egg', '蛋炒饭', 'Egg Fried Rice', 'takeout', 185, 5, 26, 6.8, 0.6, '1盘 (350g)', 350],
  ['fried-noodles', '炒面', 'Fried Noodles', 'takeout', 180, 5.5, 25, 6.5, 1.2, '1盘 (350g)', 350],
  ['luosifen', '螺蛳粉', 'Snail Rice Noodles', 'takeout', 115, 3.5, 15, 4.5, 0.8, '1碗 (550g)', 550, ['高钠']],
  ['kung-pao-chicken', '宫保鸡丁', 'Kung Pao Chicken', 'takeout', 170, 13, 7, 10, 1.2, '1份 (250g)', 250],
  ['shredded-pork-pepper', '青椒肉丝', 'Pork with Peppers', 'takeout', 130, 10, 4, 8, 1.2, '1份 (250g)', 250],
  ['mapo-tofu', '麻婆豆腐', 'Mapo Tofu', 'takeout', 125, 7.5, 4, 9, 0.8, '1份 (300g)', 300],
  ['braised-pork', '红烧肉', 'Braised Pork Belly', 'takeout', 390, 11, 5, 36, 0, '1份 (120g)', 120],
  ['sweet-sour-ribs', '糖醋排骨', 'Sweet and Sour Ribs', 'takeout', 265, 14, 14, 17, 0.2, '1份 (200g)', 200],
  ['boiled-fish', '酸菜鱼', 'Fish with Pickled Greens', 'takeout', 95, 10, 2.5, 5, 0.6, '1份 (400g)', 400, ['高钠']],
  ['fried-chicken', '炸鸡', 'Fried Chicken', 'takeout', 280, 18, 12, 18, 0.5, '1份 (150g)', 150],
  ['roast-duck', '烤鸭', 'Roast Duck', 'takeout', 335, 17, 3, 28, 0, '1份 (120g)', 120],
  ['pizza', '披萨', 'Pizza', 'takeout', 260, 11, 31, 10, 2, '1片 (110g)', 110],
  ['burrito-bowl', '墨西哥卷饼碗', 'Burrito Bowl', 'takeout', 140, 8.5, 14, 5.5, 2.8, '1份 (500g)', 500],
  ['hamburger', '牛肉汉堡', 'Beef Burger', 'takeout', 250, 13, 25, 11, 1.3, '1个 (200g)', 200],
  ['french-fries', '薯条', 'French Fries', 'snack', 310, 3.4, 41, 15, 3.8, '1份 (115g)', 115],
  ['sandwich', '三明治', 'Sandwich', 'takeout', 220, 10.5, 25, 8.5, 1.8, '1个 (170g)', 170],
  // Meat
  ['chicken-wings', '鸡翅', 'Chicken Wings', 'protein', 215, 18, 3, 14.5, 0, '1个 (40g)', 40],
  ['ham-sausage', '火腿肠', 'Ham Sausage', 'protein', 212, 14, 15.6, 10.4, 0, '1根 (50g)', 50, ['高钠']],
  // Fruit
  ['orange', '橙子', 'Orange', 'fruit', 48, 0.8, 11, 0.2, 2, '1个 (180g)', 180],
  ['pear', '梨', 'Pear', 'fruit', 51, 0.3, 13, 0.1, 2.6, '1个 (200g)', 200],
  ['grapes', '葡萄', 'Grapes', 'fruit', 45, 0.4, 10.3, 0.3, 1, '1小串 (150g)', 150],
  ['watermelon', '西瓜', 'Watermelon', 'fruit', 31, 0.5, 6.8, 0.3, 0.3, '1块 (250g)', 250],
  ['kiwi', '猕猴桃', 'Kiwi', 'fruit', 61, 0.8, 14.5, 0.6, 2.6, '1个 (80g)', 80],
  ['mandarin', '橘子', 'Mandarin', 'fruit', 44, 0.8, 10.2, 0.1, 0.9, '1个 (90g)', 90],
  // Drinks
  ['cola', '可乐', 'Cola', 'drink', 43, 0, 10.6, 0, 0, '1罐 (330ml)', 330],
  ['zero-cola', '无糖可乐', 'Zero Cola', 'drink', 0, 0, 0, 0, 0, '1罐 (330ml)', 330],
  ['orange-juice', '橙汁', 'Orange Juice', 'drink', 45, 0.7, 10.4, 0.2, 0.2, '1杯 (250ml)', 250],
  ['beer', '啤酒', 'Beer', 'drink', 41, 0.4, 3.3, 0, 0, '1罐 (330ml)', 330],
  ['red-wine', '红酒', 'Red Wine', 'drink', 83, 0.1, 2.6, 0, 0, '1杯 (150ml)', 150],
  ['bubble-tea', '珍珠奶茶', 'Bubble Tea', 'drink', 75, 0.8, 13, 2.2, 0.1, '1杯 (500ml)', 500],
  ['cappuccino', '卡布奇诺', 'Cappuccino', 'drink', 42, 2.3, 3.6, 2.1, 0, '1杯 (300ml)', 300],
  // Snacks
  ['cake-cream', '奶油蛋糕', 'Cream Cake', 'snack', 350, 5, 40, 19, 0.6, '1块 (100g)', 100],
  ['cookies', '曲奇饼干', 'Cookies', 'snack', 490, 6, 63, 24, 2, '1块 (12g)', 12],
  ['potato-chips', '薯片', 'Potato Chips', 'snack', 545, 6, 52, 35, 4, '1小包 (40g)', 40],
  ['ice-cream', '冰淇淋', 'Ice Cream', 'snack', 200, 3.5, 24, 10.5, 0.5, '1个 (75g)', 75],
  ['milk-chocolate', '牛奶巧克力', 'Milk Chocolate', 'snack', 540, 7.5, 59, 30, 3, '1小块 (10g)', 10],
  ['protein-bar', '蛋白棒', 'Protein Bar', 'snack', 360, 33, 35, 11, 7, '1根 (50g)', 50],
];

export const EVERYDAY_FOODS: FoodItem[] = ROWS.map(
  ([id, name, enName, category, kcal, protein, carbs, fat, fiber, serving, grams, tags]) => ({
    id,
    name,
    enName,
    category,
    caloriesPer100g: kcal,
    proteinPer100g: protein,
    carbsPer100g: carbs,
    fatPer100g: fat,
    fiberPer100g: fiber,
    defaultServingName: serving,
    defaultServingGrams: grams,
    tags: ['估算', ...(tags ?? [])],
  }),
);
