import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { OnboardingModal } from '@/components/modals/OnboardingModal';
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

describe('a device outside China', () => {
  const tz = process.env.TZ;
  beforeEach(() => {
    process.env.TZ = 'America/Los_Angeles';
    vi.useFakeTimers({ now: new Date('2026-12-24T17:00:00Z') }); // 09:00 there, 01:00 on the 25th in Beijing
    vi.stubGlobal('fetch', vi.fn());
    useHealthStore.getState().resetToFreshProfile();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    useHealthStore.getState().updateProfile({ clock: undefined });
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  });

  it('moves to its own today when asked to follow the device, and turns the page at its own midnight', () => {
    const { container } = render(<App />);
    const header = within(container.querySelector('header')!);
    expect(header.getByText('12月25日 周五')).toBeInTheDocument();
    act(() => useHealthStore.getState().updateProfile({ clock: 'device' }));
    expect(header.getByText('12月24日 周四')).toBeInTheDocument();
    expect(useHealthStore.getState().selectedDate).toBe('2026-12-24');
    act(() => vi.advanceTimersByTime(15 * 3_600_000 + 1000));
    expect(header.getByText('12月25日 周五')).toBeInTheDocument();
    expect(useHealthStore.getState().selectedDate).toBe('2026-12-25');
  });

  it('opens on its own today the next time', async () => {
    useHealthStore.getState().updateProfile({ clock: 'device' });
    useHealthStore.setState({ selectedDate: '2026-12-01' });
    await useHealthStore.persist.rehydrate();
    expect(useHealthStore.getState().selectedDate).toBe('2026-12-24');
  });

  it('asks a new user outside China which clock to keep, and nobody else', () => {
    useHealthStore.getState().setOnboardingOpen(true);
    const { unmount } = render(<OnboardingModal />);
    fireEvent.click(screen.getByRole('button', { name: /这台设备/ }));
    for (const [label, value] of [['年龄', '30'], ['身高', '170'], ['现在多重', '70'], ['想到多少', '65']]) {
      const field = screen.getByLabelText(new RegExp(label));
      fireEvent.change(field, { target: { value } });
      fireEvent.blur(field);
    }
    fireEvent.click(screen.getByRole('button', { name: '开始' }));
    expect(useHealthStore.getState().profile.clock).toBe('device');
    expect(useHealthStore.getState().selectedDate).toBe('2026-12-24');
    expect(useHealthStore.getState().weightLogs.map((w) => w.date)).toEqual(['2026-12-24']);
    unmount();
    process.env.TZ = 'Asia/Shanghai';
    useHealthStore.getState().updateProfile({ clock: undefined });
    render(<OnboardingModal />);
    expect(screen.queryByRole('button', { name: /这台设备/ })).toBeNull();
  });
});
