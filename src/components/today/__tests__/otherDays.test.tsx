import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiaryView } from '@/components/diary/DiaryView';
import { TodayView } from '@/components/today/TodayView';
import { TrendsView } from '@/components/trends/TrendsView';
import { createDemoHealthState } from '@/data/demoSeed';
import { useHealthStore } from '@/store/useHealthStore';

const TODAY = '2026-12-24';
const text = () => document.body.textContent ?? '';
const read = (page: React.ReactNode, selectedDate: string) => {
  cleanup();
  const s = createDemoHealthState(TODAY);
  act(() => useHealthStore.setState({ ...s, preferences: { ...s.preferences, showDemoBanner: false }, selectedDate }));
  render(page);
  return text();
};

describe('a day that is not today', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T09:20:00Z') });
  });
  afterEach(() => vi.useRealTimers());

  it('that is still ahead is not one that was forgotten', () => {
    const t = read(<TodayView />, '2026-12-25');
    expect(t).toContain('这天还没到');
    expect(t).not.toMatch(/没记|想起来|补记|没有记录|昨晚|这周到现在|节律分/);
    act(() => screen.getByRole('button', { name: '先排一餐' }).click());
    expect(useHealthStore.getState().quickLog.open).toBe(true);
    act(() => useHealthStore.getState().closeQuickLog());
    expect(read(<DiaryView />, '2026-12-25')).toMatch(/早餐还没到.*午餐还没到.*晚餐还没到/);
  });

  it('shows what was planned for it', () => {
    read(<TodayView />, '2026-12-25');
    act(() => useHealthStore.getState().addFoodLog({
      date: '2026-12-25', mealType: 'dinner', name: '火锅', grams: 600, servingLabel: '一顿', calories: 1200, protein: 60, carbs: 60, fat: 70, fiber: 8,
    }));
    expect(text()).toContain('这天先排了 1,200 千卡');
  });

  it('does not move the trends into the future', () => {
    const now = read(<TrendsView />, TODAY);
    expect(read(<TrendsView />, '2026-12-25')).toBe(now);
  });

  it('that is over is spoken of as that day, with no advice for it', () => {
    const t = read(<TodayView />, '2026-12-23');
    expect(t).toContain('当天成分表');
    expect(t).toContain('前一晚睡了');
    expect(t).toContain('这周到这天');
    expect(t).not.toMatch(/今日|昨晚|到现在|照常吃|后面 \d 天|和昨天一样/);
    const old = read(<TodayView />, '2026-11-20');
    expect(old).toContain('那周到这天');
    expect(old).not.toMatch(/照常吃|周末聚餐可以/);
    expect(read(<TodayView />, TODAY)).toMatch(/还能吃.*今日成分表.*昨晚睡了.*这周到现在/);
  });

  it('has nothing left to eat once it is over', () => {
    expect(read(<TodayView />, '2026-12-23')).toMatch(/比目标多\s*432/);
    const under = read(<TodayView />, '2026-12-20');
    expect(under).not.toContain('还能吃');
    expect(under).toMatch(/比目标[多少]/);
    // Nothing logged is not eating nothing
    const empty = read(<TodayView />, '2026-09-01');
    expect(empty).not.toMatch(/还能吃|比目标/);
    expect(empty).toContain('这天没有记录');
  });
});
