import { describe, expect, it } from 'vitest';
import { findDates } from '@/lib/findDates';

const read = (text: string) => findDates(text).map((d) => [d.year, d.month, d.day].filter(Boolean).join('-'));

describe('calendar dates in a sentence', () => {
  it.each([
    ['12月20号体重70.4', ['12-20']],
    ['2026年12月20日 晚饭', ['2026-12-20']],
    ['2026-12-20 体重70.1', ['2026-12-20']],
    ['2026/12/20 12:30 吃了面', ['2026-12-20']],
    ['12/20 晚饭 牛排200g', ['12-20']],
    ['12/20 steak 8oz', ['12-20']],
    ['1/2 晚饭 牛排200g', ['1-2']],
    ['1/2 dinner: steak', ['1-2']],
    ['11/3 午餐 沙拉一份', ['11-3']],
    ['12-20 早餐 两个鸡蛋', ['12-20']],
    ['12.20 体重 70.2', ['12-20']],
    ['体重70.2 12/20', ['12-20']],
  ])('%s', (text, want) => expect(read(text)).toEqual(want));

  it.each([
    '1/2 cup of rice', '1/2个苹果', '1/2 pizza', '3/4 cup oats', '吃了2-3片面包', '2-3 slices of pizza', '8-10个虾', '跑步 10.25', '喝水1.50升',
    '体重 70.4', '走了 3.25 公里', '卧推 12/10/8', '3x8-10', '13/40 晚饭', '10.5 小时', '1.25 喝了',
  ])('no date in "%s"', (text) => expect(read(text)).toEqual([]));
});
