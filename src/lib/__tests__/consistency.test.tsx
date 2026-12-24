import { render, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TodayView } from '@/components/today/TodayView';
import { TrendsView } from '@/components/trends/TrendsView';
import { createDemoHealthState } from '@/data/demoSeed';
import { autoCheckIns, withAuto } from '@/lib/autoHabits';
import { analyzeBodyCompositionAndDeficit } from '@/lib/bodyComposition';
import { computeWeightTrendSeries, trendDeltaOverDays } from '@/lib/nutrition';
import { useHealthStore } from '@/store/useHealthStore';

/** The same thing said in two places has to be the same thing */
const TODAY = '2026-12-24';
const s = useHealthStore.getState;
const text = () => document.body.textContent ?? '';
const open = (name: string) => act(() => screen.getByRole('button', { name }).click());

describe('one app, one story', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T09:20:00Z') });
    s().loadDemoData();
    act(() => s().setSelectedDate(TODAY));
  });
  afterEach(() => vi.useRealTimers());

  it('the month is as long on the body page as on the weight page', () => {
    const demo = createDemoHealthState(TODAY);
    const month = trendDeltaOverDays(computeWeightTrendSeries(demo.weightLogs), TODAY, 30);
    const comp = analyzeBodyCompositionAndDeficit({ ...demo, referenceDateIso: TODAY, todayIso: TODAY });
    expect(comp.actualTrendLossKg).toBeCloseTo(-month, 2);
    expect(comp.loggedFoodDays).toBe(30);
    expect(comp.fatDeltaKg! + comp.leanDeltaKg!).toBeCloseTo(month, 1);
  });

  it('the days within target are the same number on both trend pages', () => {
    render(<TrendsView />);
    const [, logged, within] = text().match(/近两周记了 (\d+) 天，(\d+) 天吃在目标以内/)!;
    open('饮食');
    expect(text()).toContain(`记了 ${logged} 天，${within} 天在目标以内`);
  });

  it('a target that fits is not followed by a button to change it', () => {
    render(<TrendsView />);
    expect(text()).toContain('现在的目标正合适，不用改。');
    expect(text()).toContain('吃的量不用动');
    expect(screen.queryByRole('button', { name: /^改成/ })).toBeNull();
  });

  it('the sample does not tick a habit that its own log says is not done yet', () => {
    const demo = createDemoHealthState(TODAY);
    const ticks = withAuto(demo.habitCheckIns, autoCheckIns(demo))[TODAY];
    expect(ticks).toEqual(expect.arrayContaining(['h-sleep', 'h-no-sugar-drink']));
    expect(ticks).not.toContain('h-water');
    expect(ticks).not.toContain('h-log-meals');
    render(<TodayView />);
    expect(text()).toContain('2 / 6');
  });

  it('a week that is over does not call it what is left', () => {
    render(<TodayView />);
    expect(text()).toMatch(/这周到现在多吃235千卡/);
  });

  it('a date worked out from the plan is not called the present pace', () => {
    render(<TodayView />);
    expect(text()).toContain('照这个速度，2027 年 3 月中旬到目标');
    act(() => useHealthStore.setState((x) => ({ weightLogs: x.weightLogs.map((w) => (w.date > '2026-11-20' ? { ...w, weightKg: 77 } : w)) })));
    expect(text()).not.toContain('照这个速度');
    expect(text()).toMatch(/按计划的速度，2027 年 \d 月.旬到目标/);
  });
});
