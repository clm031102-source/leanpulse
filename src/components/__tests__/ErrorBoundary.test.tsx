import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ErrorBoundary } from '@/components/shell/ErrorBoundary';
import { useHealthStore } from '@/store/useHealthStore';

function BoomComponent() {
  throw new Error('Simulated chart crash');
  return null;
}

describe('ErrorBoundary crash-proof data protection', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    useHealthStore.getState().setLocale('zh');
    useHealthStore.getState().resetToFreshProfile();
  });

  const crash = () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<ErrorBoundary><BoomComponent /></ErrorBoundary>);
  };
  /** Presses the save button and returns the text of the file it made */
  const saved = async (button: string) => {
    let blob: Blob | null = null;
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => { blob = b; return 'blob:x'; }, revokeObjectURL: () => {} }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: button })); });
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blob!);
    });
  };

  it('saves a file that can be restored, with the entry logged a moment ago', async () => {
    const { resetToFreshProfile, addWater } = useHealthStore.getState();
    resetToFreshProfile({ name: '小满' });
    addWater('2026-12-20', 321);
    crash();
    const file = await saved('把记录存出来');
    resetToFreshProfile({ name: '别人' });
    expect(useHealthStore.getState().importJsonBackup(file)).toEqual({ ok: true });
    expect(useHealthStore.getState().profile.name).toBe('小满');
    expect(useHealthStore.getState().waterLogs.map((w) => w.amountMl)).toContain(321);
  });

  it('restores a file that the 3.0 error page saved', () => {
    const { resetToFreshProfile, getHealthDataSnapshot } = useHealthStore.getState();
    resetToFreshProfile({ name: '小满' });
    const old = JSON.stringify({ state: getHealthDataSnapshot(), version: 2 });
    resetToFreshProfile({ name: '别人' });
    expect(useHealthStore.getState().importJsonBackup(old)).toEqual({ ok: true });
    expect(useHealthStore.getState().profile.name).toBe('小满');
  });

  it('starts afresh when asked, because a page that failed to load stays failed', () => {
    const reload = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<ErrorBoundary reload={reload}><BoomComponent /></ErrorBoundary>);
    fireEvent.click(screen.getByRole('button', { name: '重新打开' }));
    expect(reload).toHaveBeenCalled();
  });

  it('does not reload while the last records are only in memory', () => {
    const reload = vi.fn();
    let broken = true;
    const Page = () => { if (broken) throw new Error('once'); return <p>好了</p>; };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<ErrorBoundary reload={reload}><Page /></ErrorBoundary>);
    act(() => useHealthStore.setState({ storageProblem: true }));
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: '重新打开' }));
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByText('好了')).toBeInTheDocument();
    act(() => useHealthStore.setState({ storageProblem: false }));
  });

  it('does not say the records are safe while they could not be saved', () => {
    crash();
    expect(document.body.textContent).toContain('你的记录还在这台设备上');
    cleanup();
    act(() => useHealthStore.setState({ storageProblem: true }));
    crash();
    expect(document.body.textContent).not.toContain('你的记录还在这台设备上');
    expect(document.body.textContent).toContain('刚记的还没有存住');
    act(() => useHealthStore.setState({ storageProblem: false }));
  });

  it('speaks English to English readers', () => {
    useHealthStore.getState().setLocale('en');
    crash();
    expect(document.body.textContent).not.toMatch(/[一-鿿]/);
  });

  it('catches runtime errors and offers emergency backup export & recovery', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <BoomComponent />
      </ErrorBoundary>,
    );

    expect(screen.getByText(/这一页出错了/)).toBeInTheDocument();
    expect(screen.getByText(/Simulated chart crash/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /把记录存出来/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /重新打开/ })).toBeInTheDocument();
    spy.mockRestore();
  });
});
