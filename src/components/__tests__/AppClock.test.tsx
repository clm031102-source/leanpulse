import { act, cleanup, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { useHealthStore } from '@/store/useHealthStore';

vi.mock('@/components/shell/CloudSyncManager', () => ({ CloudSyncManager: () => null }));

describe('Beijing midnight in the navigation bar', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-31T15:59:59.900Z') });
    vi.stubGlobal('fetch', vi.fn());
    useHealthStore.getState().resetToFreshProfile();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('follows today across years at Beijing midnight', () => {
    const { container } = render(<App />);
    const header = within(container.querySelector('header')!);
    expect(header.getByText('12月31日 周四')).toBeInTheDocument();
    expect(useHealthStore.getState().selectedDate).toBe('2026-12-31');
    act(() => vi.advanceTimersByTime(101));
    expect(header.getByText('1月1日 周五')).toBeInTheDocument();
    expect(useHealthStore.getState().selectedDate).toBe('2027-01-01');
  });

  it('refreshes on resume without changing the selected history date', () => {
    useHealthStore.getState().setSelectedDate('2026-12-30');
    const { container } = render(<App />);
    const header = within(container.querySelector('header')!);
    expect(header.getByText('昨天')).toBeInTheDocument();
    vi.setSystemTime(new Date('2027-01-01T03:15:00Z'));
    act(() => { window.dispatchEvent(new Event('pageshow')); });
    expect(header.getByText('12月30日')).toBeInTheDocument();
    expect(header.getByText('周三')).toBeInTheDocument();
    expect(useHealthStore.getState().selectedDate).toBe('2026-12-30');
  });
});
