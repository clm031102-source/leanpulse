import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QuickLogSheet } from '@/components/modals/QuickLogSheet';
import { addDaysIso, toLocalIsoDate } from '@/lib/date';
import { useHealthStore } from '@/store/useHealthStore';

const s = useHealthStore.getState;
const today = () => toLocalIsoDate();
const yesterday = () => addDaysIso(today(), -1);

const type = (text: string) => {
  act(() => s().openQuickLog({}));
  render(<QuickLogSheet />);
  fireEvent.change(screen.getByLabelText('用一句话记录'), { target: { value: text } });
};
const save = () => fireEvent.click(screen.getByRole('button', { name: /记下来|先记这/ }));

describe('the log sheet', () => {
  beforeEach(() => {
    s().resetToFreshProfile({ name: 'Test', startWeightKg: 71 });
    useHealthStore.setState({ weightLogs: [{ id: 'w0', date: addDaysIso(today(), -9), weightKg: 71, createdAt: 1 }] });
  });

  it('saves the weight of both days, and shows which day is not today', () => {
    type('昨天体重70.8，今天70.5');
    const day = yesterday().slice(5).replace('-', '/');
    expect(screen.getByText(`${day} 体重`)).toBeInTheDocument();
    expect(screen.getByText('体重')).toBeInTheDocument();
    save();
    expect(s().weightLogs.slice(1).map((w) => [w.date, w.weightKg])).toEqual([[yesterday(), 70.8], [today(), 70.5]]);
  });

  it('takes their own figure for the energy', () => {
    type('火锅 1500大卡');
    expect(screen.getByText('按你说的热量')).toBeInTheDocument();
    save();
    expect(s().foodLogs[0]).toMatchObject({ name: '火锅', calories: 1500 });
    // Protein, carbs and fat follow
    expect(s().foodLogs[0].protein).toBeGreaterThan(70);
  });

  it('follows the grams when they are changed after that', () => {
    type('一个三明治350卡');
    const grams = screen.getByLabelText('三明治 克数') as HTMLInputElement;
    expect(grams.value).toBe('170');
    fireEvent.change(grams, { target: { value: '85' } });
    save();
    expect(s().foodLogs[0]).toMatchObject({ grams: 85, calories: 175 });
  });

  it('needs nothing more for a dish it does not know when the label was read out', () => {
    type('佛跳墙 800大卡，蛋白质40克，碳水30克');
    save();
    expect(s().foodLogs[0]).toMatchObject({ name: '佛跳墙', calories: 800, protein: 40, carbs: 30 });
  });

  it('uses what the watch said was burned', () => {
    type('跑步30分钟，消耗300大卡');
    expect(screen.getByText('30 分钟，300 千卡')).toBeInTheDocument();
    save();
    expect(s().exerciseLogs[0]).toMatchObject({ durationMin: 30, caloriesBurned: 300 });
  });

  it('counts what is left of a day only with what was eaten that day', () => {
    const summary = () => screen.getByRole('button', { name: '记下来' }).parentElement!.querySelector('p')!.textContent;
    type('昨天一碗牛肉面');
    expect(summary()).toBe('518 千卡');
    fireEvent.change(screen.getByLabelText('用一句话记录'), { target: { value: '一碗牛肉面' } });
    const alone = summary();
    expect(alone).toMatch(/^518 千卡，记完还能吃/);
    fireEvent.change(screen.getByLabelText('用一句话记录'), { target: { value: '一碗牛肉面，昨天两个鸡蛋' } });
    expect(summary()).toBe(alone);
  });

  it('says so when there is nothing to log in a sentence', () => {
    type('今天没运动');
    expect(screen.getByText(/还没看到要记的/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '记下来' })).toBeNull();
  });

  it('keeps what it could not read in the box', () => {
    type('两个鸡蛋，一份佛跳墙');
    save();
    expect(s().foodLogs).toHaveLength(1);
    expect(screen.getByLabelText('用一句话记录')).toHaveValue('一份佛跳墙');
  });
});

describe('the time a meal is put down for', () => {
  const box = () => screen.getByLabelText('吃的时间') as HTMLInputElement;
  const setTime = (time: string) => {
    fireEvent.focus(box());
    fireEvent.change(box(), { target: { value: time } });
    fireEvent.blur(box());
  };
  const saved = () => s().foodLogs.map((f) => [f.name, f.mealType, f.eatenAt]);

  beforeEach(() => {
    // 17:20 in Beijing
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T09:20:00Z') });
    s().resetToFreshProfile({ name: 'Test', startWeightKg: 71 });
  });
  afterEach(() => vi.useRealTimers());

  it('is when it was eaten, not when it is being typed', () => {
    type('中午一碗牛肉面');
    expect(screen.getByRole('button', { name: '午餐' })).toHaveAttribute('aria-pressed', 'true');
    expect(box().value).toBe('12:15');
  });

  it('is the hour they said', () => {
    type('早上8点两个鸡蛋');
    expect(box().value).toBe('08:00');
  });

  it('is now when the sentence does not say', () => {
    type('一碗牛肉面');
    expect(box().value).toBe('17:20');
    save();
    expect(saved()).toEqual([['牛肉面', 'dinner', '17:20']]);
  });

  it('can be set by hand, whatever part of the day the sentence names', () => {
    type('中午一碗牛肉面');
    setTime('14:30');
    expect(box().value).toBe('14:30');
    save();
    expect(saved()).toEqual([['牛肉面', 'lunch', '14:30']]);
  });

  it('moves with the meal that is tapped', () => {
    type('一碗牛肉面');
    fireEvent.click(screen.getByRole('button', { name: '午餐' }));
    expect(box().value).toBe('12:15');
  });

  it('comes from the sentence rather than from where the sheet was opened', () => {
    act(() => s().openQuickLog({ mealType: 'dinner', minutes: 18 * 60 + 40 }));
    render(<QuickLogSheet />);
    expect(box().value).toBe('18:40');
    fireEvent.change(screen.getByLabelText('用一句话记录'), { target: { value: '中午一碗牛肉面' } });
    expect(box().value).toBe('12:15');
    save();
    expect(saved()).toEqual([['牛肉面', 'lunch', undefined]]);
  });

  it('is shown for each meal when there are several, with no buttons that would do nothing', () => {
    type('早上两个鸡蛋，中午一碗牛肉面');
    expect(screen.queryByLabelText('吃的时间')).toBeNull();
    expect(screen.queryByRole('button', { name: '午餐' })).toBeNull();
    expect(screen.getByText(/^早餐 08:00/)).toBeInTheDocument();
    expect(screen.getByText(/^午餐 12:15/)).toBeInTheDocument();
  });

  it('is the usual hour of that meal on another day', () => {
    type('昨天一碗牛肉面');
    expect(box().value).toBe('18:40');
    expect(screen.getByText(/^12\/23 晚餐，/)).toBeInTheDocument();
  });

  it('set by hand only moves what the sentence left open', () => {
    type('一个苹果，中午一碗牛肉面');
    expect(screen.getByText(/^午餐 12:15/)).toBeInTheDocument();
    setTime('16:00');
    save();
    expect(saved()).toEqual([['苹果', 'snack', '16:00'], ['牛肉面', 'lunch', undefined]]);
  });
});
