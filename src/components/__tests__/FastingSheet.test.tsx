import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FastingBody } from '@/components/today/FastingSheet';
import { useHealthStore } from '@/store/useHealthStore';

const state = useHealthStore.getState;

describe('backdating timed fasts', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-20T16:09:59.900Z') });
    state().resetToFreshProfile();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('prefills the browsed day, uses Beijing time and rejects a second overlapping fast', () => {
    state().setSelectedDate('2026-12-19');
    render(<FastingBody />);
    fireEvent.click(screen.getByRole('button', { name: '补一次没计时的断食' }));
    expect(screen.getByLabelText('断食结束日期')).toHaveValue('2026-12-19');
    fireEvent.change(screen.getByLabelText('断食结束时间'), { target: { value: '11:15' } });
    fireEvent.click(screen.getByRole('button', { name: '16 小时' }));
    expect(screen.getByText('从 12/18 19:15 开始')).toBeInTheDocument();
    const add = screen.getByRole('button', { name: '补上' });
    fireEvent.click(add);
    expect(state().fastingSessions[0]).toMatchObject({
      startAt: Date.parse('2026-12-18T19:15:00+08:00'), endAt: Date.parse('2026-12-19T11:15:00+08:00'),
    });
    expect(add).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '删除 2026-12-19 的断食' }));
    expect(add).toBeEnabled();
  });

  it('blocks a future minute until the clock reaches it and rejects missing dates', () => {
    render(<FastingBody />);
    fireEvent.click(screen.getByRole('button', { name: '补一次没计时的断食' }));
    const add = screen.getByRole('button', { name: '补上' });
    fireEvent.change(screen.getByLabelText('断食结束时间'), { target: { value: '00:10' } });
    expect(add).toBeDisabled();
    act(() => vi.advanceTimersByTime(110));
    expect(add).toBeEnabled();
    fireEvent.change(screen.getByLabelText('断食结束日期'), { target: { value: '' } });
    expect(add).toBeDisabled();
  });
});
