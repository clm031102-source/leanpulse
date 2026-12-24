import { describe, expect, it } from 'vitest';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { findAmounts, gramsOf } from '@/lib/amounts';
import { closeFoods, readFoods, searchFoods, shield } from '@/lib/foodMatch';
import type { FoodItem } from '@/types/health';

const ids = (s: string, catalog: FoodItem[] = BUILTIN_FOODS) => readFoods(s, catalog).map((f) => f.food.id);
const food = (id: string) => BUILTIN_FOODS.find((f) => f.id === id)!;

describe('food names', () => {
  it('looks past where it was bought and how it was cooked', () => {
    expect(ids('肯德基吮指原味鸡')).toEqual(['original-fried-chicken']);
    expect(ids('黑椒牛排')).toEqual(['sliced-beef-sirloin']);
    expect(ids('grilled chicken breast')).toEqual(['chicken-breast-cooked']);
    expect(ids('冰拿铁')).toEqual(['latte']);
  });

  it('goes by the end of a dish name, where the main thing is', () => {
    expect(ids('牛奶巧克力')).toEqual(['milk-chocolate']);
    expect(ids('mango smoothie')).toEqual(['smoothie']);
    // 玉米 + 饼, not 玉 + 米饼
    expect(ids('紫米饼')).toEqual(['puffed-rice-cake']);
    expect(ids('玉米饼')).toEqual(['pumpkin-cake']);
  });

  it('prefers a food the person made over a built-in with the same name', () => {
    const mine: FoodItem = { ...food('white-rice-cooked'), id: 'mine', name: '米饭', aka: undefined, isCustom: true };
    expect(ids('米饭', [mine, ...BUILTIN_FOODS])).toEqual(['mine']);
  });

  it('uses the word the way this person used it last time', () => {
    const words = new Map([['拿铁', food('skim-latte')]]);
    expect(readFoods('拿铁', BUILTIN_FOODS, words)[0].food.id).toBe('skim-latte');
  });

  it('returns nothing rather than something unrelated', () => {
    for (const s of ['佛跳墙', '什么', '好的', 'hello', '蛋白粉饼干渣渣渣渣']) expect(ids(s), s).toEqual([]);
  });

  it('suggests near names for something it does not have', () => {
    expect(closeFoods('麦当劳', BUILTIN_FOODS).map((f) => f.id)).toContain('big-mac');
    expect(closeFoods('红烧茄盒', BUILTIN_FOODS)[0].id).toBe('eggplant-garlic');
    expect(closeFoods('奶茶', BUILTIN_FOODS, 4, 'bubble-tea').map((f) => f.id)).not.toContain('bubble-tea');
  });

  it('hides names with numbers and joining words while a sentence is cut up', () => {
    const { text, restore } = shield('三明治和包子', BUILTIN_FOODS);
    expect(text).toMatch(/^[\ue000-\uf8ff]和[\ue000-\uf8ff]$/);
    expect(restore(text)).toBe('三明治和包子');
  });
});

describe('searching the food list', () => {
  const find = (q: string, often?: Map<string, number>) => searchFoods(q, BUILTIN_FOODS, often).map((r) => r.food.id);

  it('puts the food itself before dishes made from it', () => {
    expect(find('土豆')[0]).toBe('potato-boiled');
    expect(find('土豆')).toContain('potato-shreds');
  });

  it('finds a food by what people call it, and shows that name', () => {
    expect(searchFoods('可颂', BUILTIN_FOODS)[0]).toMatchObject({ food: { id: 'croissant' }, as: '可颂' });
    expect(searchFoods('牛角包', BUILTIN_FOODS)[0]).toMatchObject({ food: { id: 'croissant' }, as: undefined });
  });

  it('offers near names when nothing contains the words', () => {
    expect(find('红烧茄盒')).toContain('eggplant-garlic');
    expect(find('zzzz')).toEqual([]);
  });

  it('starts with what they eat most when nothing is typed', () => {
    const all = find('', new Map([['latte', 9], ['pho', 3]]));
    expect(all.slice(0, 2)).toEqual(['latte', 'pho']);
    expect(all).toHaveLength(BUILTIN_FOODS.length);
  });
});

describe('amounts', () => {
  const read = (s: string) => findAmounts(s).map(({ n, unit, size }) => `${n}${size ?? ''}${unit}`);

  it('reads numbers and units in Chinese and English', () => {
    expect(read('两个')).toEqual(['2个']);
    expect(read('一大碗')).toEqual(['1大碗']);
    expect(read('两三个')).toEqual(['2.5个']);
    expect(read('十来个')).toEqual(['10个']);
    expect(read('一百五十克')).toEqual(['150g']);
    expect(read('half a cup')).toEqual(['0.5cup']);
    expect(read('a couple of slices')).toEqual(['2片']);
    expect(read('大半碗')).toEqual(['0.7碗']);
  });

  it('falls back from the unit said to one the food lists', () => {
    const grams = (id: string, n: number, unit: string, size?: string) => gramsOf(food(id), { n, unit, size }).grams;
    expect(grams('boiled-egg', 3, '只')).toBe(165);
    expect(grams('bubble-tea', 1, '杯', '大')).toBe(700);
    expect(grams('cola', 1, '听')).toBe(330);
    expect(grams('xiaolongbao', 1, '笼')).toBe(200);
    expect(gramsOf(food('apple-fresh'), { n: 1, unit: '瓶' }).known).toBe(false);
  });
});
