const RELOADED_AT = 'leanpulse-reloaded-at';

/**
 * The server no longer has a file of the version on screen, because a newer one is live. One
 * reload brings it in. The service worker does this too; not every browser window has one.
 */
export async function loadNewVersion(reload: () => void = () => window.location.reload()): Promise<void> {
  try {
    const last = Number(window.sessionStorage.getItem(RELOADED_AT));
    if (Date.now() - last < 60_000) return;
    const page = await fetch('./index.html', { cache: 'no-store' });
    if (!page.ok) return;
    window.sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  } catch {
    // No network, or no storage to guard against reloading over and over
    return;
  }
  reload();
}
