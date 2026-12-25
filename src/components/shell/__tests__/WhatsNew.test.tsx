import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WhatsNewModal } from '@/components/modals/WhatsNewModal';
import { WhatsNewNotice } from '@/components/shell/WhatsNew';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import * as dates from '@/lib/date';
import { SAYINGS } from '@/lib/news';
import { parseQuickLog, type QuickItem } from '@/lib/quickLog';
import { useHealthStore } from '@/store/useHealthStore';
import type { FoodLogEntry } from '@/types/health';

const s = useHealthStore.getState;
const egg: FoodLogEntry = {
  id: 'f1', date: '2026-12-20', mealType: 'breakfast', name: '鸡蛋', grams: 55, servingLabel: '1个', calories: 79, protein: 7, carbs: 1, fat: 5, fiber: 0, timestamp: 1,
};
/** Someone who has been logging since before this version */
const oldHand = () => {
  s().resetToFreshProfile({ name: 'Test' });
  useHealthStore.setState({ foodLogs: [egg] });
};
const notice = () => screen.queryByText(/更新到 3\.2 了/);

beforeEach(() => {
  localStorage.clear();
  useHealthStore.setState({ newsOpen: false, cloudSyncEnabled: false });
});
afterEach(() => vi.restoreAllMocks());

describe('the notice after an update', () => {
  it('is there once for someone with records from before', () => {
    oldHand();
    const { unmount } = render(<WhatsNewNotice />);
    expect(notice()).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '知道了' }));
    expect(notice()).toBeNull();
    unmount();
    render(<WhatsNewNotice />);
    expect(notice()).toBeNull();
  });

  it('opens the page and is done with', () => {
    oldHand();
    render(<WhatsNewNotice />);
    fireEvent.click(screen.getByRole('button', { name: '看看有什么新的' }));
    expect(s().newsOpen).toBe(true);
    expect(notice()).toBeNull();
  });

  it('is not for someone who starts with this version', () => {
    s().loadDemoData();
    const { unmount } = render(<WhatsNewNotice />);
    expect(notice()).toBeNull();
    // They set themselves up and log a first meal, now and after opening the app again
    fireEvent.click(document.body);
    act(() => oldHand());
    unmount();
    render(<WhatsNewNotice />);
    expect(notice()).toBeNull();
  });
});

describe('the page behind it', () => {
  it('quotes only what the log understands', () => {
    const read = (text: string) =>
      parseQuickLog(text, { catalog: BUILTIN_FOODS, date: '2026-12-24', nowMinutes: 1140, lastWeightKg: 70.8 }).map((i: QuickItem) =>
        i.kind === 'food' ? `${i.food.name} ${i.macros.calories}` : i.kind === 'weight' ? `${i.date} ${i.kg.toFixed(1)}` : i.kind === 'lift' ? `${i.lift.id} ${i.lift.sets.length}x${i.lift.sets[0].kg}x${i.lift.sets[0].reps}` : i.kind);
    const pizza = read('披萨375克')[0];
    for (const [lift, shared, own, days] of [SAYINGS.zh, SAYINGS.en]) {
      expect(read(lift)).toEqual(['bench-press 5x60x8']);
      expect(read(shared)).toEqual([pizza]);
      expect(read(own)).toEqual([expect.stringMatching(/火锅.* 1500$/)]);
      expect(read(days)).toEqual(['2026-12-23 70.8', '2026-12-24 70.5']);
    }
  });

  it('says that some foods are counted differently now', () => {
    oldHand();
    render(<WhatsNewModal />);
    expect(screen.getByText(/一碗米饭按 200 克算，以前是 150 克/)).toBeInTheDocument();
    expect(screen.getByText(/以前记的不会变/)).toBeInTheDocument();
  });

  it('asks for the other devices to be updated only where there are any', () => {
    oldHand();
    const { unmount } = render(<WhatsNewModal />);
    expect(screen.queryByText(/还在用 3\.0 的设备/)).toBeNull();
    unmount();
    useHealthStore.setState({ cloudSyncEnabled: true });
    render(<WhatsNewModal />);
    expect(screen.getByText(/还在用 3\.0 的设备/)).toBeInTheDocument();
  });

  it('mentions the clock only to someone outside Beijing time who has not chosen', () => {
    oldHand();
    const away = vi.spyOn(dates, 'deviceIsOnBeijingTime').mockReturnValue(true);
    const home = render(<WhatsNewModal />);
    expect(screen.queryByRole('button', { name: '去改' })).toBeNull();
    home.unmount();
    away.mockReturnValue(false);
    const abroad = render(<WhatsNewModal />);
    fireEvent.click(screen.getByRole('button', { name: '去改' }));
    expect(s().activeTab).toBe('plan');
    expect(s().newsOpen).toBe(false);
    abroad.unmount();
    s().updateProfile({ clock: 'device' });
    render(<WhatsNewModal />);
    expect(screen.queryByRole('button', { name: '去改' })).toBeNull();
  });

  it('shows what is new on the first page itself', () => {
    oldHand();
    s().setActiveTab('trends');
    const { unmount } = render(<WhatsNewModal />);
    fireEvent.click(screen.getByRole('button', { name: '放一遍' }));
    expect(s()).toMatchObject({ newsOpen: false, activeTab: 'dashboard', cue: 'replay' });
    unmount();
    render(<WhatsNewModal />);
    fireEvent.click(screen.getByRole('button', { name: '去看看' }));
    expect(s().cue).toBe('road');
  });

  it('lets them try a line right there', () => {
    oldHand();
    render(<WhatsNewModal />);
    fireEvent.click(screen.getByRole('button', { name: '试一句' }));
    expect(s().quickLog).toMatchObject({ open: true, text: '卧推60公斤 5组8个' });
    expect(s().newsOpen).toBe(false);
  });
});
