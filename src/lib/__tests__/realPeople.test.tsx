import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HabitsView } from '@/components/habits/HabitsView';
import { PlanView } from '@/components/plan/PlanView';
import { TodayView } from '@/components/today/TodayView';
import { TrendsView } from '@/components/trends/TrendsView';
import { createDemoHealthState } from '@/data/demoSeed';
import { useHealthStore } from '@/store/useHealthStore';
import type { HealthDataState } from '@/types/health';
import { arrived, back, forgetsDinner, gaining, holding, newcomer, NOW, onlyWeighs, TODAY, tooLight, twoYears } from './fixtures/people';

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
  cleanup();
  vi.useRealTimers();
  useHealthStore.getState().resetToFreshProfile();
});

describe('on the third day', () => {
  it('measures habits from the day they started', () => {
    read(newcomer(3), 'habits');
    act(() => screen.getByRole('button', { name: '哪个最稳' }).click());
    const text = document.body.textContent;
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

describe('the wall of someone who just started', () => {
  it('is eight weeks wide: the days logged, then the days to come', () => {
    read(newcomer(3), 'habits');
    const wall = document.querySelector('.day-wall')!;
    expect(wall.querySelectorAll('.day-week')).toHaveLength(9);
    // From the Monday of the week they began up to today, each day can be opened
    expect(wall.querySelectorAll('[data-cell]').length).toBeLessThanOrEqual(14);
    expect(wall.querySelectorAll('.day-soon').length).toBeGreaterThan(40);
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

describe('how the week adds up', () => {
  it('says the amount once, then what to do about it', () => {
    expect(read(gaining(), 'today')).toMatch(/这周到现在多吃 [\d,]+ 千卡。后面 \d 天每天吃到/);
    expect(read(newcomer(3), 'today')).toMatch(/这周到现在省下 [\d,]+ 千卡。周末聚餐可以从这里出/);
  });
});

describe('someone who only steps on the scale', () => {
  it('still gets a date from the pace of the scale', () => {
    expect(read(onlyWeighs(), 'today')).toContain('照这个速度，2027 年 3 月');
    expect(read(onlyWeighs(), 'whatif')).toContain('照现在是 2027-03');
    expect(read(onlyWeighs(), 'weight')).toContain('近两周没记吃的');
  });
});

describe('two years in', () => {
  const pick = (name: string) => act(() => screen.getByRole('button', { name }).click());
  const text = () => document.body.textContent ?? '';

  it('does not take the December before last for this one', () => {
    expect(read(twoYears(), 'body')).toContain('从 2024/12/05 起 -3.9 cm');
    pick('体重');
    pick('全部');
    expect(text()).toContain('2025/');
  });

  it('gets a headline for the range that is picked', () => {
    const who = twoYears();
    expect(read(who, 'weight')).toContain('近 30 天体重没怎么动');
    pick('全部');
    expect(text()).toContain('一共轻了 15.5 kg');
    pick('90 天');
    expect(text()).toContain('近 90 天体重没怎么动');
    expect(read(createDemoHealthState(TODAY), 'weight')).toContain('近 30 天轻了 2.0 kg');
    pick('14 天');
    expect(text()).toMatch(/近 14 天轻了 0\.\d kg/);
  });

  it('is not given a date for a goal reached long ago', () => {
    cleanup();
    act(() => useHealthStore.setState({ ...twoYears(), selectedDate: TODAY }));
    render(<PlanView />);
    expect(text()).not.toMatch(/到目标的日子2026/);
    expect(text()).toContain('到目标的日子已经到了');
  });

  it('keeps every badge and still has rest passes', () => {
    const habits = read(twoYears(), 'habits');
    expect(habits).toContain('8 / 8');
    expect(habits).toContain('休息券 3 张');
  });
});

describe('an evening with nothing logged yet', () => {
  it('has one figure for dinner, on the card and on the dial', () => {
    const who = createDemoHealthState(TODAY);
    const today = read({ ...who, foodLogs: who.foodLogs.filter((f) => f.date < TODAY) }, 'today');
    const kcal = /晚餐可以吃到 ([\d,]+) 千卡/.exec(today)![1];
    expect(Number(kcal.replace(',', ''))).toBeLessThan(750);
    expect(screen.getByRole('button', { name: `记晚餐，建议 ${kcal} 千卡以内` })).toBeInTheDocument();
    act(() => screen.getByRole('button', { name: '补记午餐' }).click());
    expect(useHealthStore.getState().quickLog?.mealType).toBe('lunch');
    act(() => useHealthStore.getState().closeQuickLog());
  });
});

describe('the day a goal is reached', () => {
  const text = () => document.body.textContent ?? '';
  const target = () => Number(text().match(/能量[\d,]+千卡([\d,]+)/)![1].replace(',', ''));

  it('comes first, and one tap ends the diet', () => {
    expect(read(arrived(), 'today')).toContain('到目标了，接下来守住它');
    const before = target();
    act(() => screen.getByRole('button', { name: '改成保持体重' }).click());
    expect(text()).not.toContain('到目标了，接下来守住它');
    expect(target()).toBeGreaterThan(before + 300);
    expect(useHealthStore.getState().profile).toMatchObject({ weeklyRateKg: 0, goalMode: 'maintain' });
    act(() => useHealthStore.getState().toast!.undo!());
    expect(target()).toBe(before);
    expect(text()).toContain('到目标了，接下来守住它');
  });

  it('is the same news on the trend page', () => {
    const kcal = /加到 ([\d,]+) 千卡/.exec(read(arrived(), 'today'))![1];
    const weight = read(arrived(), 'weight');
    expect(weight).toContain('到目标了，每周还在掉 0.45 kg');
    expect(weight).toContain(`想停在这里，每天可以吃到 ${kcal} 千卡`);
    expect(weight).not.toMatch(/速度正好|正合适|别因为着急/);
    act(() => screen.getByRole('button', { name: '改成保持体重' }).click());
    expect(useHealthStore.getState().profile.weeklyRateKg).toBe(0);
    expect(text()).not.toContain('到目标了');
  });

  it('can be followed by another goal', () => {
    read(arrived(), 'today');
    act(() => screen.getByRole('button', { name: '换个目标' }).click());
    expect(useHealthStore.getState().activeTab).toBe('plan');
  });

  it('is not announced early, nor to someone who already holds', () => {
    expect(read(createDemoHealthState(TODAY), 'today')).not.toContain('到目标了');
    expect(read(holding(), 'today')).not.toContain('到目标了，');
    expect(read(gaining(), 'today')).not.toContain('到目标了');
  });

  it('is also reached from below', () => {
    const who = gaining();
    const text2 = read({ ...who, profile: { ...who.profile, targetWeightKg: 68.2 } }, 'today');
    expect(text2).toContain('到目标了，接下来守住它');
    expect(text2).toMatch(/每天的量可以从 [\d,]+ 减到 [\d,]+ 千卡/);
  });
});

describe('someone light enough already', () => {
  const text = () => document.body.textContent ?? '';

  it('is asked to stop before anything else, on both pages', () => {
    const today = read(tooLight(), 'today');
    expect(today).toContain('体重已经够轻了，先别再减');
    expect(today).toContain('按你的身高，低于 50.4 kg 就偏瘦了');
    expect(screen.queryByRole('button', { name: '换个目标' })).toBeNull();
    const weight = read(tooLight(), 'weight');
    expect(weight).toContain('体重已经够轻了');
    expect(weight).not.toMatch(/速度正好|比计划的|再瘦一点/);
    expect(read(tooLight(), 'whatif')).not.toMatch(/早 \d+ 天|每天多走/);
    read(tooLight(), 'weight');
    act(() => screen.getByRole('button', { name: '改成保持体重' }).click());
    expect(useHealthStore.getState().profile.weeklyRateKg).toBe(0);
  });

  it('is not shown a road further down', () => {
    const text = read(tooLight(), 'today');
    expect(text).not.toContain('下一站');
    expect(text).not.toContain('到目标');
  });
  it('is not congratulated on a goal below what is healthy', () => {
    const today = read(tooLight(46.8), 'today');
    expect(today).toContain('先别再减');
    expect(today).not.toContain('到目标了');
  });

  it('is not invited to lose more from a goal just above it', () => {
    const today = read(tooLight(51, 51.2), 'today');
    expect(today).toContain('到目标了，接下来守住它');
    expect(screen.queryByRole('button', { name: '换个目标' })).toBeNull();
    expect(read(tooLight(51, 51.2), 'weight')).not.toContain('再瘦一点');
  });

  it('hears of it where the goal is changed', () => {
    const plan = (who: HealthDataState) => {
      cleanup();
      act(() => useHealthStore.setState({ ...who, selectedDate: TODAY }));
      render(<PlanView />);
      return text();
    };
    expect(plan(tooLight(56, 47))).toContain('按你的身高，低于 50.4 kg 就偏瘦了');
    expect(plan(tooLight(56, 52))).not.toContain('就偏瘦了');
    // At the lowest target there is, moving more is no advice for someone who should not lose
    expect(plan(tooLight())).toContain('已经停在这条安全线上');
    expect(plan(tooLight())).not.toContain('想更快');
    expect(plan(tooLight(56, 52))).toContain('想更快，靠多动');
    expect(plan(createDemoHealthState(TODAY))).not.toContain('就偏瘦了');
  });
});

describe('the way there', () => {
  it('is drawn for someone gaining too', () => {
    const today = read(gaining(), 'today');
    expect(today).toMatch(/下一站 70\.0，还有 1\.\d kg/);
  });

  it('turns into how long it has been held', () => {
    expect(read(twoYears(), 'today')).toMatch(/在目标附近守住 4\d 周了/);
    expect(read(holding(), 'today')).toMatch(/在目标附近守住 \d 周了/);
  });
});
