import { Suspense } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/components/shell/ErrorBoundary';
import { lazyPart } from '@/lib/lazyPart';

const Loaded = () => <p>loaded</p>;

describe('pages fetched on demand', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('tries a second time when the first fetch fails', async () => {
    let calls = 0;
    const Part = lazyPart(() => (calls++ === 0 ? Promise.reject(new Error('network blip')) : Promise.resolve(Loaded)));
    render(<Suspense fallback="…"><Part /></Suspense>);
    expect(await screen.findByText('loaded', undefined, { timeout: 3000 })).toBeVisible();
    expect(calls).toBe(2);
  });

  it('offline, it says the records are safe instead of taking the whole app down', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    const Part = lazyPart<typeof Loaded>(() => Promise.reject(new Error('Failed to fetch dynamically imported module')));
    render(
      <>
        <p>the rest of the app</p>
        <ErrorBoundary inline>
          <Suspense fallback="…"><Part /></Suspense>
        </ErrorBoundary>
      </>,
    );
    expect(await screen.findByText(/现在没有网络/, undefined, { timeout: 3000 })).toBeVisible();
    expect(screen.getByText('the rest of the app')).toBeVisible();
    expect(reload).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('online, a missing file means a new version: reload once, and only once', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    const gone = () => Promise.reject(new Error('404'));
    const First = lazyPart<typeof Loaded>(gone);
    render(<ErrorBoundary inline><Suspense fallback="…"><First /></Suspense></ErrorBoundary>);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1), { timeout: 3000 });
    cleanup();

    // The reload did not help (the file really is gone): explain, do not reload again
    const Second = lazyPart<typeof Loaded>(gone);
    render(<ErrorBoundary inline><Suspense fallback="…"><Second /></Suspense></ErrorBoundary>);
    expect(await screen.findByText(/这一页出错了/, undefined, { timeout: 3000 })).toBeVisible();
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
