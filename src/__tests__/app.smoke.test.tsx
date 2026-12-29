import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { createDemoHealthState } from '@/data/demoSeed';
import { toLocalIsoDate } from '@/lib/date';
import { useHealthStore } from '@/store/useHealthStore';
import type { AppTab } from '@/types/health';

const store = useHealthStore.getState;

/** Lazy pages and sheets arrive a tick after they are asked for */
async function settle() {
  await act(async () => {
    await vi.dynamicImportSettled();
  });
}

describe('the whole app, wired together', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    act(() => {
      store().loadDemoData();
      store().setActiveTab('today');
      store().closeSheet();
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('opens every page on the sample diary without an error', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<App />);
    for (const tab of ['today', 'trends', 'streak', 'ai', 'me'] satisfies AppTab[]) {
      act(() => store().setActiveTab(tab));
      await settle();
      expect(screen.queryByText('这一页出错了')).toBeNull();
      expect(document.querySelector('main')?.textContent?.length).toBeGreaterThan(40);
    }
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('opens every page on a brand-new, empty diary', async () => {
    act(() => store().resetToFreshProfile({ name: '新人' }));
    render(<App />);
    for (const tab of ['today', 'trends', 'streak', 'ai', 'me'] satisfies AppTab[]) {
      act(() => store().setActiveTab(tab));
      await settle();
      expect(screen.queryByText('这一页出错了')).toBeNull();
    }
  });

  it('opens each sheet, and Escape puts it away again', async () => {
    render(<App />);
    const sheets = [
      () => store().openLog(),
      () => store().openLog({ mode: 'foods' }),
      () => store().openLog({ mode: 'move' }),
      () => store().openLog({ mode: 'weight' }),
      () => store().openSheet({ kind: 'fasting' }),
      () => store().openSheet({ kind: 'setup' }),
      () => store().openSheet({ kind: 'apps' }),
      () => store().openSheet({ kind: 'shortcuts' }),
    ];
    for (const open of sheets) {
      act(open);
      await settle();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(store().sheet).toBeNull();
    }
  });

  it('logs a food from the list, shows it on the day, and undoes it', async () => {
    act(() => store().resetToFreshProfile({ name: '新人' }));
    render(<App />);
    act(() => store().openLog({ mode: 'foods' }));
    await settle();
    const sheet = screen.getByRole('dialog');
    fireEvent.change(within(sheet).getByLabelText('找食物'), { target: { value: '鸡蛋' } });
    fireEvent.click(within(sheet).getAllByRole('button', { name: /^记上 / })[0]);
    expect(store().foodLogs).toHaveLength(1);
    expect(store().foodLogs[0].date).toBe(toLocalIsoDate());
    fireEvent.click(screen.getByRole('button', { name: '撤销' }));
    expect(store().foodLogs).toHaveLength(0);
  });

  it('saves a weigh-in typed into the weight sheet', async () => {
    act(() => store().resetToFreshProfile({ name: '新人', startWeightKg: 70 }));
    render(<App />);
    act(() => store().openLog({ mode: 'weight' }));
    await settle();
    const sheet = screen.getByRole('dialog');
    fireEvent.change(within(sheet).getByLabelText(/体重，单位/), { target: { value: '69.4' } });
    fireEvent.click(within(sheet).getByRole('button', { name: '记下来' }));
    expect(store().weightLogs.at(-1)).toMatchObject({ weightKg: 69.4, date: toLocalIsoDate() });
    expect(store().sheet).toBeNull();
  });

  it('refuses a weight that cannot be real', async () => {
    act(() => store().resetToFreshProfile({ name: '新人' }));
    render(<App />);
    act(() => store().openLog({ mode: 'weight' }));
    await settle();
    const sheet = screen.getByRole('dialog');
    const before = store().weightLogs.length;
    const input = within(sheet).getByLabelText(/体重，单位/);
    fireEvent.change(input, { target: { value: '7' } });
    expect(within(sheet).getByRole('button', { name: '记下来' })).toBeDisabled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(store().weightLogs).toHaveLength(before);
  });

  it('keeps a diary saved by 3.0 intact, including fields 3.5 no longer shows', async () => {
    const old = createDemoHealthState(toLocalIsoDate());
    const saved = {
      ...old,
      commandPaletteConfig: { pinned: ['log-water'], custom: [{ id: 'c1', label: '加餐酸奶', text: '一杯酸奶' }] },
      streakFreezeDates: ['2026-12-01'],
    };
    act(() => {
      const res = store().importJsonBackup(JSON.stringify(saved));
      expect(res.ok).toBe(true);
    });
    render(<App />);
    await settle();
    const now = store().getHealthDataSnapshot();
    expect(now.foodLogs).toHaveLength(old.foodLogs.length);
    expect(now.weightLogs).toHaveLength(old.weightLogs.length);
    expect(now.streakFreezeDates).toEqual(['2026-12-01']);
    expect(now.commandPaletteConfig).toEqual(saved.commandPaletteConfig);
    expect(screen.queryByText('这一页出错了')).toBeNull();
  });
});
