import { describe, expect, it } from 'vitest';
import { resolveMealIntent } from '@/lib/mealIntent';

const now = Date.parse('2026-12-21T00:15:18.801+08:00');
const today = '2026-12-21';
const yesterday = '2026-12-20';

describe('resolveMealIntent', () => {
  it.each([
    '我吃了一个苹果', '刚喝了一杯牛奶', '两个鸡蛋和250ml牛奶', '午餐：牛肉面',
    '香蕉', '150g鸡胸肉', '帮我记录一份杂粮煎饼', '补录早餐，两个馒头', 'I ate an egg',
    '我刚吃了两个鸡蛋，还有多少热量？', '我喝了250ml牛奶，帮我算一下热量',
    '我吃了1/2个苹果', '记录两片面包，帮我分析一下',
  ])('accepts a reported meal or concise diary entry: %s', (text) => {
    expect(resolveMealIntent(text, today, now)).toMatchObject({ kind: 'log', date: today, at: now });
  });

  it.each([
    '我想吃一碗面', '今天准备喝牛奶', '明早吃两个鸡蛋', '推荐个高蛋白午餐',
    '饮食建议', '鸡蛋和米饭哪个更好', '两个鸡蛋热量多少', '鸡蛋200g营养表',
    '我没吃晚饭', '我没有喝奶茶', '我刚吃了面包，不要记录', '别再记两个鸡蛋了',
    '举个例子，我刚吃了一个苹果', '如果我吃了两个鸡蛋，还剩多少热量',
    '我今天吃了什么？', '我吃了两个鸡蛋吗', '我应该吃几个鸡蛋', '我朋友吃了1个苹果',
    '把早餐从鸡蛋改成苹果', '那袋面我已经记录过了', '今年每天早餐吃了2个鸡蛋',
    '查看早餐记录', '提醒我吃一个苹果', '火锅', '自助餐', 'Can I eat two eggs?', 'Do not log breakfast', 'I did not eat dinner',
  ])('does not automatically log questions, plans and negations: %s', (text) => {
    expect(resolveMealIntent(text, today, now).kind).not.toBe('log');
  });

  it('only automates photos with an explicit meal report', () => {
    expect(resolveMealIntent('', today, now, true).kind).toBe('review');
    expect(resolveMealIntent('午餐，1个', today, now, true).kind).toBe('review');
    expect(resolveMealIntent('识别一下图1的营养表', today, now, true).kind).toBe('review');
    expect(resolveMealIntent('我吃了图1、图2里的食物', today, now, true).kind).toBe('log');
  });

  it('keeps the selected date for backfills unless the user names the day or reports “just now”', () => {
    const selected = '2026-11-02';
    expect(resolveMealIntent('补记早餐鸡蛋', selected, now)).toMatchObject({
      date: selected, at: Date.parse(selected + 'T00:15:00+08:00'), explicitTime: false, mealType: 'breakfast',
    });
    expect(resolveMealIntent('今天吃了香蕉', selected, now)).toMatchObject({ date: today, at: now });
    expect(resolveMealIntent('刚刚吃了一个苹果', selected, now)).toMatchObject({ date: today, at: now, explicitTime: true });
    expect(resolveMealIntent('昨天午饭吃了碗面', selected, now)).toMatchObject({
      date: yesterday, mealType: 'lunch', explicitTime: false,
    });
  });

  it.each([
    ['昨晚八点半吃了面', '20:30'],
    ['昨天晚餐 6:05 一碗饭', '18:05'],
    ['昨天上午十点二十分吃了包子', '10:20'],
    ['昨天早上8点吃了鸡蛋，晚上可以吃什么？', '08:00'],
    ['昨天早上8点10个虾仁', '08:00'],
    ['补记昨天中午一点吃的米饭', '13:00'],
    ['2026年12月20日 23:59 吃了夜宵', '23:59'],
    ['2026-12-20 12:30 吃了面', '12:30'],
    ['12月20日 08：02 早餐一杯豆浆', '08:02'],
  ])('parses an explicit Beijing meal time in %s', (text, time) => {
    expect(resolveMealIntent(text, today, now)).toMatchObject({
      date: yesterday, kind: 'log', explicitTime: true, at: Date.parse(yesterday + 'T' + time + ':00+08:00'),
    });
  });

  it('does not take a fraction, a range or a spoken decimal for a date or a time', () => {
    for (const text of ['1 cup of rice, 1/2 cup of beans', '2-3 slices of turkey', '午饭一点五碗米饭', '1. 鸡蛋 2个']) {
      expect(resolveMealIntent(text, today, now)).toMatchObject({ kind: 'log', date: today, explicitTime: false });
    }
  });

  it('allows relative times to cross midnight, and does not mistake portions for times', () => {
    for (const text of ['半小时前吃了夜宵', '30分钟前吃了香蕉']) {
      expect(resolveMealIntent(text, today, now)).toMatchObject({
        date: yesterday, at: now - 30 * 60_000, explicitTime: true, kind: 'log',
      });
    }
    expect(resolveMealIntent('吃了一点米饭', today, now)).toMatchObject({ at: now, explicitTime: false, kind: 'review' });
  });

  it.each([
    '昨天吃了两个鸡蛋，今天吃了苹果', '上周五午餐两碗米饭', '前几天吃了苹果',
    '今天8点吃了一个鸡蛋', '昨天上午八点和下午三点吃了鸡蛋',
    '昨天26:75吃了零食', '昨天8:5吃了包子', '2026-02-29吃了苹果', '12月22日早餐香蕉一根',
  ])('leaves unclear, invalid, multi-time and future dates for review: %s', (text) => {
    expect(resolveMealIntent(text, today, now).kind).toBe('review');
  });
});
