import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TodayView } from '@/components/today/TodayView';
import { useHealthStore } from '@/store/useHealthStore';
import { StageEngine } from '../engine';

let hidden = false;
const go = (away: boolean) =>
  act(() => {
    hidden = away;
    document.dispatchEvent(new Event('visibilitychange'));
  });

describe('coming back to the app', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T09:20:00Z') });
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    useHealthStore.getState().loadDemoData();
  });
  afterEach(() => {
    cleanup();
    hidden = false;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('plays the day so far again after a while, not after a glance at something else', () => {
    const replay = vi.spyOn(StageEngine.prototype, 'replay');
    render(<TodayView />);
    go(true);
    vi.setSystemTime(new Date('2026-12-24T09:25:00Z'));
    go(false);
    expect(replay).not.toHaveBeenCalled();
    go(true);
    vi.setSystemTime(new Date('2026-12-24T11:25:00Z'));
    go(false);
    expect(replay).toHaveBeenCalledTimes(1);
  });
});
