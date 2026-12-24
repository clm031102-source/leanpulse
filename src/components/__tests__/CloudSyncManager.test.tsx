import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CloudSyncManager } from '@/components/shell/CloudSyncManager';
import { CloudSyncCard } from '@/components/plan/CloudSyncCard';
import {
  CLOUD_SYNC_CONFIG_KEY, loadCloudSyncConfig, mergeHealthStates, saveCloudSyncConfig, syncCloudVault,
  type CloudSyncOutcome,
} from '@/lib/cloudSync';
import { useHealthStore } from '@/store/useHealthStore';

vi.mock('@/lib/cloudSync', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/cloudSync')>(),
  syncCloudVault: vi.fn(),
}));

const sync = vi.mocked(syncCloudVault);
const store = useHealthStore.getState;
const snapshot = () => store().getHealthDataSnapshot();
const outcome = (rev: number, action: CloudSyncOutcome['action'] = 'unchanged'): CloudSyncOutcome => ({
  ok: true, action, rev, updatedAt: null, updatedBy: 'test', message: 'synced',
});

function deferredSync() {
  let resolve!: (value: CloudSyncOutcome) => void;
  const pending = new Promise<CloudSyncOutcome>((done) => { resolve = done; });
  sync.mockReturnValueOnce(pending);
  return resolve;
}

function logMeal() {
  store().addFoodLog({
    date: store().selectedDate, name: '鸡蛋', mealType: 'snack', grams: 50, servingLabel: '1 个',
    calories: 70, carbs: 1, protein: 6, fat: 5, fiber: 0,
  });
}

describe('cloud sync with in-flight meal edits', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T03:15:00Z'));
    sync.mockReset();
    saveCloudSyncConfig({
      ...loadCloudSyncConfig(), enabled: true, passphrase: 'test', lastSyncedRev: 5,
    });
    store().resetToFreshProfile();
    store().startFasting(16);
    store().adjustFastingStart(2);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    vi.useRealTimers();
  });

  it('merges a meal logged during a long pull before acknowledging the remote revision', async () => {
    const remote = { ...snapshot(), dailySteps: { [store().selectedDate]: 250 } };
    const completePull = deferredSync();
    const completeMerge = deferredSync();
    render(<CloudSyncManager />);
    act(logMeal);
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(sync).toHaveBeenCalledTimes(1);

    await act(async () => completePull({ ...outcome(6, 'pulled'), nextState: remote }));
    const request = sync.mock.calls[1][0];
    expect(request).toMatchObject({ mode: 'connect', localDirty: true, config: { lastSyncedRev: 5 } });
    expect(loadCloudSyncConfig().lastSyncedRev).toBe(5);
    expect(request.localState.foodLogs).toHaveLength(1);
    expect(request.localState.fastingSessions[0].endAt).not.toBeNull();

    await act(async () => completeMerge({
      ...outcome(7, 'merged'), nextState: mergeHealthStates(request.localState, remote),
    }));
    expect(store().dailySteps[store().selectedDate]).toBe(250);
    expect(store().foodLogs).toHaveLength(1);
    expect(store().toast?.undo).toBeTypeOf('function');
    expect(loadCloudSyncConfig().lastSyncedRev).toBe(7);
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(sync).toHaveBeenCalledTimes(2);
  });

  it.each(['card', 'header', 'push'])('keeps an undo made during a pending %s sync', async (source) => {
    sync.mockResolvedValueOnce(outcome(5));
    const complete = deferredSync();
    const merge = deferredSync();
    render(<><CloudSyncManager /><CloudSyncCard /></>);
    await act(async () => {});
    act(logMeal);
    const beforeUndo = snapshot();
    if (source === 'card') fireEvent.click(screen.getByRole('button', { name: '现在同步' }));
    else if (source === 'header') act(() => store().triggerCloudSyncNow());
    else await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(sync.mock.calls[1][0].mode).toBe(source === 'push' ? 'push' : 'connect');
    await act(() => vi.advanceTimersByTimeAsync(100));
    act(() => store().toast?.undo?.());

    await act(async () => complete(source === 'push'
      ? outcome(6, 'pushed')
      : { ...outcome(6, 'merged'), nextState: beforeUndo }));
    const request = sync.mock.calls[2][0];
    expect(request).toMatchObject({ mode: 'connect', localDirty: true, config: { lastSyncedRev: 5 } });
    expect(request.localState.foodLogs).toHaveLength(0);
    expect(request.localState.fastingSessions[0].endAt).toBeNull();
    await act(async () => merge({
      ...outcome(7, 'merged'), nextState: mergeHealthStates(request.localState, beforeUndo),
    }));
    expect(store().foodLogs).toHaveLength(0);
    expect(store().fastingSessions[0].endAt).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(sync).toHaveBeenCalledTimes(3);
  });

  it('sends what was logged just before the app was closed', async () => {
    sync.mockResolvedValueOnce(outcome(5));
    const first = render(<CloudSyncManager />);
    await act(async () => {});
    expect(loadCloudSyncConfig().syncedUpdatedAt).toBe(snapshot().updatedAt);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    act(logMeal);
    first.unmount(); // closed inside the 1.8 s wait

    const next = deferredSync();
    render(<CloudSyncManager />);
    // Pulling without this flag took the cloud's copy as it was, and the meal was gone
    expect(sync.mock.calls[1][0]).toMatchObject({ localDirty: true });
    expect(sync.mock.calls[1][0].localState.foodLogs).toHaveLength(1);
    await act(async () => next(outcome(6, 'pushed')));
    expect(loadCloudSyncConfig().syncedUpdatedAt).toBe(snapshot().updatedAt);
  });

  it('uploads at once when the app goes to the background', async () => {
    sync.mockResolvedValue(outcome(5));
    render(<CloudSyncManager />);
    await act(async () => {});
    await act(() => vi.advanceTimersByTimeAsync(1000));
    act(logMeal);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(sync).toHaveBeenCalledTimes(2);
    expect(sync.mock.calls[1][0].mode).toBe('push');
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(sync).toHaveBeenCalledTimes(2);
  });

  it('leaves a change from another window to that window, and sends it only if nobody does', async () => {
    sync.mockResolvedValue(outcome(5));
    render(<CloudSyncManager />);
    await act(async () => {});
    const theirs = { ...snapshot(), dailySteps: { [store().selectedDate]: 900 }, updatedAt: Date.now() + 1 };
    act(() => store().adoptLocalState(theirs));
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(sync).toHaveBeenCalledTimes(1);
    saveCloudSyncConfig({ ...loadCloudSyncConfig(), lastSyncedRev: 6, syncedUpdatedAt: theirs.updatedAt });
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(sync).toHaveBeenCalledTimes(1);

    act(() => store().adoptLocalState({ ...theirs, updatedAt: theirs.updatedAt + 50 }));
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    expect(sync).toHaveBeenCalledTimes(2);
    expect(sync.mock.calls[1][0].mode).toBe('push');
  });

  it('ignores pending results after disconnecting', async () => {
    const complete = deferredSync();
    render(<><CloudSyncManager /><CloudSyncCard /></>);
    fireEvent.click(screen.getByRole('button', { name: '停止同步，忘掉口令' }));
    act(logMeal);
    await act(async () => complete({ ...outcome(6, 'pulled'), nextState: sync.mock.calls[0][0].localState }));
    expect(loadCloudSyncConfig().enabled).toBe(false);
    expect(store().cloudSyncStatus).toBe('off');
    expect(store().foodLogs).toHaveLength(1);
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it('ignores old responses even after reconnecting with the same passphrase', async () => {
    const oldRequest = deferredSync();
    const freshRequest = deferredSync();
    render(<><CloudSyncManager /><CloudSyncCard /></>);
    fireEvent.click(screen.getByRole('button', { name: '停止同步，忘掉口令' }));
    fireEvent.change(screen.getByLabelText('同步口令'), { target: { value: 'test' } });
    fireEvent.click(screen.getByRole('button', { name: '开启同步' }));
    const oldState = { ...snapshot(), dailySteps: { [store().selectedDate]: 250 } };
    await act(async () => oldRequest({ ...outcome(6, 'pulled'), nextState: oldState }));
    expect(store().dailySteps[store().selectedDate]).toBeUndefined();
    expect(sync.mock.calls[1][0]).toMatchObject({ mode: 'connect', config: { lastSyncedRev: 0 } });
    await act(async () => freshRequest(outcome(7)));
    expect(loadCloudSyncConfig().lastSyncedRev).toBe(7);
  });

  it('keeps the latest revision and active vault when toggling remember with unsaved edits', async () => {
    const pull = deferredSync();
    render(<><CloudSyncManager /><CloudSyncCard /></>);
    fireEvent.change(screen.getByLabelText('同步口令'), { target: { value: 'new-password' } });
    await act(async () => pull({ ...outcome(9), updatedAt: '2026-12-22T16:03:00Z' }));
    expect(screen.getByText(/00:03（北京时间）/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(loadCloudSyncConfig()).toMatchObject({ lastSyncedRev: 9, passphrase: 'test', rememberPassphrase: false });
    expect(screen.getByLabelText('同步口令')).toHaveValue('new-password');
  });

  it.each([true, false])('rejects a failed settings write with remember = %s', async (rememberPassphrase) => {
    saveCloudSyncConfig({ ...loadCloudSyncConfig(), rememberPassphrase });
    sync.mockResolvedValueOnce(outcome(5));
    render(<><CloudSyncManager /><CloudSyncCard /></>);
    await act(async () => {});
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === CLOUD_SYNC_CONFIG_KEY) throw new Error('blocked');
      setItem.call(this, key, value);
    });
    fireEvent.change(screen.getByLabelText('同步口令'), { target: { value: 'changed-password' } });
    fireEvent.click(screen.getByRole('button', { name: '现在同步' }));
    expect(store().toast?.message).toContain('未能保存同步配置');
    expect(loadCloudSyncConfig()).toMatchObject({ passphrase: 'test', lastSyncedRev: 5, rememberPassphrase });
    expect(sync).toHaveBeenCalledTimes(1);
  });
});
