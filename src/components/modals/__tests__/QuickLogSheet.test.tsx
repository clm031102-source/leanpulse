import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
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
