import { describe, expect, it } from 'vitest';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { parseChineseNumber, parseQuickLog, type QuickItem } from '@/lib/quickLog';

const at = (nowMinutes: number) => ({ catalog: BUILTIN_FOODS, date: '2026-12-24', nowMinutes });
const parse = (s: string, now = 12 * 60) => parseQuickLog(s, at(now));
const foods = (items: QuickItem[]) =>
  items.flatMap((i) => (i.kind === 'food' ? [`${i.food.id}:${i.grams}`] : i.kind === 'unknown' ? [`?${i.raw}`] : []));

describe('quick log sentence parser', () => {
  it('reads Chinese numbers', () => {
    expect([...'半一两十'].map(parseChineseNumber)).toEqual([0.5, 1, 2, 10]);
    expect(parseChineseNumber('十二')).toBe(12);
    expect(parseChineseNumber('一百五十')).toBe(150);
    expect(parseChineseNumber('一半')).toBe(1.5);
  });

  it('splits foods written without separators, amount first or last', () => {
    expect(foods(parse('两个鸡蛋一杯豆浆'))).toEqual(['boiled-egg:110', 'unsweetened-soy-milk:300']);
    expect(foods(parse('鸡蛋两个 豆浆一杯'))).toEqual(['boiled-egg:110', 'unsweetened-soy-milk:300']);
    expect(foods(parse('180g鸡胸肉 半碗糙米饭'))).toEqual(['chicken-breast-cooked:180', 'brown-quinoa-rice:75']);
    expect(foods(parse('米饭 青菜 虾'))).toEqual(['white-rice-cooked:150', 'leafy-greens-stirfry:200', 'shrimp-cooked:100']);
  });

  it('does not turn an unknown dish into the ingredient inside its name', () => {
    expect(foods(parse('一块蛋糕'))).toEqual(['cake-cream:100']);
    expect(foods(parse('番茄炒蛋'))).toEqual(['tomato-egg-stirfry:220']);
    expect(foods(parse('一份佛跳墙'))).toEqual(['?一份佛跳墙']);
    expect(foods(parse('牛奶巧克力两小块'))).toEqual(['milk-chocolate:20']);
    expect(foods(parse('蛋炒饭一盘'))).toEqual(['fried-rice-egg:350']);
  });

  it('keeps water apart from boiled eggs, fruit and dumplings', () => {
    expect(parse('喝水500').map((i) => i.kind === 'water' && i.ml)).toEqual([500]);
    expect(parse('刚才喝了500水').map((i) => i.kind === 'water' && i.ml)).toEqual([500]);
    expect(parse('喝了两杯水').map((i) => i.kind === 'water' && i.ml)).toEqual([500]);
    expect(foods(parse('2个水煮蛋'))).toEqual(['boiled-egg:110']);
    expect(foods(parse('水饺10个'))).toEqual(['pork-dumplings:200']);
  });

  it('assigns meals, times and dates from the sentence', () => {
    const items = parse('早上8点半两个鸡蛋，午餐一碗牛肉面，昨晚一杯红酒', 20 * 60);
    expect(items.map((i) => (i.kind === 'food' ? [i.mealType, i.minutes, i.date] : null))).toEqual([
      ['breakfast', 510, '2026-12-24'],
      ['lunch', null, '2026-12-24'],
      ['dinner', null, '2026-12-23'],
    ]);
  });

  it('logs weight, steps, exercise and sleep in one go', () => {
    const items = parse('体重152.4斤 体脂22.5，走了1.2万步，跑步半小时，睡了七个半小时');
    expect(items).toMatchObject([
      { kind: 'weight', kg: 76.2, bodyFatPct: 22.5 },
      { kind: 'steps', steps: 12000 },
      { kind: 'exercise', minutes: 30, preset: { id: 'jogging' } },
      { kind: 'sleep', hours: 7.5 },
    ]);
  });

  it('uses the chosen unit when a weight has none', () => {
    const [w] = parseQuickLog('体重152', { ...at(480), weightUnit: 'jin' });
    expect(w).toMatchObject({ kind: 'weight', kg: 76 });
  });

  it('understands simple English', () => {
    expect(foods(parse('2 boiled egg, 150g chicken breast'))).toEqual(['boiled-egg:110', 'chicken-breast-cooked:150']);
    expect(parse('ran 30 min, water 500')).toMatchObject([
      { kind: 'exercise', minutes: 30 },
      { kind: 'water', ml: 500 },
    ]);
  });
});
