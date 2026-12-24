import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HabitsView } from '@/components/habits/HabitsView';
import { TodayView } from '@/components/today/TodayView';
import { TrendsView } from '@/components/trends/TrendsView';
import { createDemoHealthState } from '@/data/demoSeed';
import { useHealthStore } from '@/store/useHealthStore';
import type { HealthDataState } from '@/types/health';
import { back, forgetsDinner, gaining, holding, newcomer, NOW, onlyWeighs, TODAY } from './fixtures/people';

/** What each page says, in words, to people who are not the sample journey */
type Page = 'today' | 'weight' | 'food' | 'body' | 'whatif' | 'habits';
const TABS: Partial<Record<Page, string>> = { food: '饮食', body: '身体', whatif: '如果……' };

function read(who: HealthDataState, page: Page): string {
  cleanup();
  act(() => useHealthStore.setState({ ...who, selectedDate: TODAY }));
  render(page === 'today' ? <TodayView /> : page === 'habits' ? <HabitsView /> : <TrendsView />);
  const tab = TABS[page];
  if (tab) act(() => screen.getByRole('button', { name: tab }).click());
  return document.body.textContent ?? '';
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
  useHealthStore.getState().resetToFreshProfile();
});

describe('on the third day', () => {
  it('measures habits from the day they started', () => {
    const text = read(newcomer(3), 'habits');
    expect(text).not.toMatch(/天，[1-9]%/);
    expect(text).toContain('优质蛋白达标2 天，100%');
    expect(text).not.toContain('先把目标减半');
  });
  it('does not speak of eight weeks after ten days', () => {
    const text = read(newcomer(10), 'habits');
    expect(text).not.toContain('八周');
    expect(text).toMatch(/这 2 周平均做到 \d+%/);
  });
  it('does not call two days two weeks, nor three days a month', () => {
    expect(read(newcomer(3), 'food')).toContain('2 天里平均每天吃');
    const body = read(newcomer(3), 'body');
    expect(body).not.toContain('近 30 天脂肪');
    expect(body).not.toContain('按饮食算（');
    expect(read(newcomer(3), 'whatif')).toContain('照计划是');
  });
});

describe('back after three weeks away', () => {
  it('is met where they are, not with news from last month', () => {
    const today = read(back(24), 'today');
    expect(today).toContain('回来就好');
    expect(today).toContain('上次记到 11/30');
    expect(today).toContain('最近一次称是 11/30 的 75.9');
    expect(today).not.toContain('近 7 天');
  });
  it('does not call an old change the last 30 days', () => {
    expect(read(back(24), 'weight')).toMatch(/上次称是 24 天前/);
    expect(read(back(24), 'weight')).not.toContain('近 30 天轻了');
    const body = read(back(24), 'body');
    expect(body).not.toMatch(/实际瘦了 \d|按饮食算（/);
  });
  it('is not told off by the habit page', () => {
    const text = read(back(24), 'habits');
    expect(text).not.toContain('先把目标减半');
    expect(text).toContain('歇了一阵没关系');
    expect(text).toMatch(/体重趋势–/);
  });
});

describe('someone who forgets to log dinner', () => {
  it('has saved nothing by that', () => {
    const today = read(forgetsDinner(), 'today');
    expect(today).not.toContain('聚餐可以从这里出');
    expect(today).toMatch(/\d 天像是没记全，按正常吃算/);
  });
  it('is told what does not add up', () => {
    const weight = read(forgetsDinner(), 'weight');
    expect(weight).toMatch(/记录里平均每天吃 1,\d{3} 千卡，体重却没往下走，对不上，多半有东西没记上/);
    expect(weight).toContain('先记全三五天');
    const food = read(forgetsDinner(), 'food');
    expect(food).toMatch(/比你躺着不动一天要的 1,\d{3} 千卡还少/);
    expect(food).not.toContain('照这样吃就行');
    const whatIf = read(forgetsDinner(), 'whatif');
    expect(whatIf).toContain('照现在的样子，体重基本不往下走');
    // 2,000 steps against a standstill is 80 g a week, lost in the noise
    expect(whatIf).toContain('这样到不了目标');
  });
});

describe('someone who eats to the target', () => {
  it('is not told it is too little, though a cut goes below what a body burns at rest', () => {
    const food = read({ ...createDemoHealthState(TODAY) }, 'food');
    expect(food).toContain('两周里平均每天吃 1,601 千卡');
    expect(food).not.toContain('比你躺着不动');
  });
});

describe('someone who holds or gains on purpose', () => {
  it('reads a gain as a gain', () => {
    const body = read(gaining(), 'body');
    expect(body).not.toMatch(/瘦了 -|该瘦 -/);
    expect(body).toMatch(/重了 0\.8\d kg/);
    expect(body).toMatch(/这 7 周体重涨了 1\.\d kg/);
  });
  it('sees no minus zero', () => {
    for (const page of ['today', 'weight', 'body', 'habits'] as const) expect(read(holding(), page), page).not.toMatch(/[-+]0(\.0+)? kg/);
  });
});

describe('someone who only steps on the scale', () => {
  it('still gets a date from the pace of the scale', () => {
    expect(read(onlyWeighs(), 'today')).toContain('照这个速度，2027 年 3 月');
    expect(read(onlyWeighs(), 'whatif')).toContain('照现在是 2027-03');
    expect(read(onlyWeighs(), 'weight')).toContain('近两周没记吃的');
  });
});
