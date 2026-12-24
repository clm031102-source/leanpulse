import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadNewVersion } from '@/lib/newVersion';

describe('a file of this version is gone from the server', () => {
  const reload = vi.fn();
  beforeEach(() => { reload.mockClear(); window.sessionStorage.clear(); });
  afterEach(() => vi.unstubAllGlobals());

  it('loads the new version, but never in a loop', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 200 })));
    await loadNewVersion(reload);
    expect(reload).toHaveBeenCalledTimes(1);
    await loadNewVersion(reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('stays put without a network, because a reload would lose the page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await loadNewVersion(reload);
    expect(reload).not.toHaveBeenCalled();
  });
});
