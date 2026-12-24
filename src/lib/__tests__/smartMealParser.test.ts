import { describe, expect, it } from 'vitest';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { buildRemainingBudgetSuggestions } from '@/lib/mealSuggestions';
import { parseQuickMealText } from '@/lib/smartMealParser';

describe('chat meal parser and remaining-budget ideas', () => {
  it('parses natural Chinese meal sentences with units and grams accurately', () => {
    const parsed = parseQuickMealText('2个水煮蛋 2片全麦吐司 1杯脱脂拿铁', BUILTIN_FOODS);
    expect(parsed).toHaveLength(3);
    expect(parsed[0].food.id).toBe('boiled-egg');
    expect(parsed[0].grams).toBe(110);
    expect(parsed[1].food.id).toBe('whole-wheat-bread');
    expect(parsed[1].grams).toBe(70);
    expect(parsed[2].food.id).toBe('skim-latte');
  });

  it('respects explicit gram overrides and fractional Chinese numbers', () => {
    const parsed = parseQuickMealText('180g鸡胸肉 + 半碗糙米饭', BUILTIN_FOODS);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].grams).toBe(180);
    expect(parsed[1].grams).toBe(100);
  });

  it('recommends 3 sensible fat-loss meal combos matching remaining calories and protein', () => {
    const lightSugs = buildRemainingBudgetSuggestions(220, 25, BUILTIN_FOODS);
    expect(lightSugs).toHaveLength(3);
    expect(lightSugs[0].totalCalories).toBeLessThanOrEqual(280);

    const heartySugs = buildRemainingBudgetSuggestions(650, 45, BUILTIN_FOODS);
    expect(heartySugs).toHaveLength(3);
    expect(heartySugs[0].totalProtein).toBeGreaterThanOrEqual(30);
  });

  it('gracefully ignores empty or unrecognized prose without crashing', () => {
    expect(parseQuickMealText('', BUILTIN_FOODS)).toEqual([]);
    expect(parseQuickMealText('   ', BUILTIN_FOODS)).toEqual([]);
    expect(parseQuickMealText('喝了一口西北风', BUILTIN_FOODS)).toEqual([]);
  });

  it('parses newly added packaged Chinese fitness foods (ciabatta, buckwheat noodles, chicken meatballs)', () => {
    const parsed = parseQuickMealText('2个全麦中式恰巴塔面包 + 1袋鸡胸肉丸', BUILTIN_FOODS);
    expect(parsed.length).toBeGreaterThanOrEqual(2);
    expect(parsed.every((p) => p.macros.calories > 0 && p.grams > 0)).toBe(true);
  });
});

describe('parseQuickMealText (automatic chat entries)', () => {
  const parse = (text: string) => parseQuickMealText(text, BUILTIN_FOODS)
    .map((line) => [line.food.id, line.grams]);
  it.each([
    ['我刚吃了两个鸡蛋和一杯牛奶', [['boiled-egg', 110], ['whole-milk', 250]]],
    ['早餐：1颗鸡蛋，250ml牛奶', [['boiled-egg', 55], ['whole-milk', 250]]],
    ['昨天早上八点半吃了鸡蛋一个', [['boiled-egg', 55]]],
    ['昨晚 19:30 我吃了鸡胸肉150克，还有半碗糙米饭', [['chicken-breast-cooked', 150], ['brown-quinoa-rice', 100]]],
    ['吃了一个鸡蛋和一块蛋糕', [['boiled-egg', 55], ['cake-cream', 100]]],
    ['我刚喝了杯牛奶', [['whole-milk', 250]]],
    ['我刚才喝了一杯脱脂牛奶', [['skim-milk', 250]]],
    ['昨天上午8点10只虾仁', [['shrimp-cooked', 100]]],
    ['我今天早餐吃了两个鸡蛋，还喝了250ml牛奶', [['boiled-egg', 110], ['whole-milk', 250]]],
    ['半小时前吃了半个牛油果', [['avocado', 70]]],
    ['1根香蕉 2片全麦吐司', [['banana', 110], ['whole-wheat-bread', 70]]],
    ['我吃了一个苹果', [['apple-fresh', 200]]],
    ['刚刚吃了一袋鸡胸肉丸', [['duck-breast-smoked', 100]]],
    ['我吃了1/2个苹果', [['apple-fresh', 100]]],
    ['午饭一点五碗米饭', [['white-rice-cooked', 300]]],
    ['早上8点2个鸡蛋', [['boiled-egg', 110]]],
    ['肠粉一份加蛋', [['rice-rolls', 250], ['boiled-egg', 55]]],
    ['1. 鸡蛋 2个\n2. 牛奶 250ml', [['boiled-egg', 110], ['whole-milk', 250]]],
    ['牛排150g，一个三明治，一杯奶茶', [['sliced-beef-sirloin', 150], ['sandwich', 170], ['bubble-tea', 500]]],
  ])('only saves complete, unambiguous items for %s', (text, expected) => {
    expect(parse(text)).toEqual(expected);
  });

  it.each([
    '吃了一个鸡蛋和一份佛跳墙', '吃了佛跳墙', '饭后', '牛肉炒饭', '一份鸡胸肉三明治',
    '1个鸡蛋、300g未知菜肴', '鸡蛋牛奶', '午饭吃了鸡蛋，晚饭吃了苹果',
    '鸡蛋2个 另加几块饼干', '0克鸡蛋', '3000g米饭', '一杯鸡蛋', '我刚吃了一点米饭',
    '我刚吃了两个鸡蛋，还有多少热量？', '吃了鸡蛋，但不记录', '鸡蛋还有什么做法', '一点点坚果', '没吃米饭，吃了两个鸡蛋', '巨无霸套餐',
  ])('sends the full message to AI rather than committing partial matches for %s', (text) => {
    expect(parse(text)).toEqual([]);
  });
});
