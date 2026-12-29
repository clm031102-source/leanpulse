import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RELOADED_AT = 'leanpulse-reloaded-for-new-version';
/** One automatic reload in this long, so a file that can never be fetched cannot cause a loop */
const RELOAD_EVERY_MS = 10 * 60_000;
const loaders: (() => Promise<unknown>)[] = [];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function mayReload(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(RELOADED_AT)) || 0;
    if (Date.now() - last < RELOAD_EVERY_MS) return false;
    window.sessionStorage.setItem(RELOADED_AT, String(Date.now()));
    return true;
  } catch {
    // Nowhere to remember that a reload happened, so never do one unasked
    return false;
  }
}

/**
 * A page or sheet whose code is fetched when it is first needed.
 *
 * Fetching can fail for two ordinary reasons. A flaky connection: try once more. Or a new
 * version was published and the file this tab asks for no longer exists: reload once to
 * get the new version. Anything else is left for the error boundary to explain.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- React.lazy's own constraint
export function lazyPart<T extends ComponentType<any>>(load: () => Promise<T>): LazyExoticComponent<T> {
  const fetchPart = () => load().catch(() => wait(600).then(load));
  loaders.push(fetchPart);
  return lazy(() =>
    fetchPart().then(
      (component) => ({ default: component }),
      (error: unknown) => {
        if (typeof navigator !== 'undefined' && navigator.onLine !== false && mayReload()) {
          window.location.reload();
          return new Promise<never>(() => undefined);
        }
        throw error;
      },
    ),
  );
}

/**
 * Fetches every lazy part while the app is idle, so the first tap on a page is instant and
 * the whole app keeps working once the connection is gone. Skipped when the person has
 * asked their device to save data.
 */
export function warmLazyParts(): void {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData) return;
  for (const fetchPart of loaders) void fetchPart().catch(() => undefined);
}
