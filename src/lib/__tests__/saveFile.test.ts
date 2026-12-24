import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveFile } from '@/lib/saveFile';

const clicks: { href: string; download: string }[] = [];

/** A phone app: Capacitor with its file and share plugins, as the native side injects them */
function phoneApp(plugins: Record<string, unknown>) {
  vi.stubGlobal('Capacitor', { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: plugins });
}

describe('saving a file for the person', () => {
  beforeEach(() => {
    clicks.length = 0;
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push({ href: this.href, download: this.download });
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete (navigator as { standalone?: boolean }).standalone;
    delete (navigator as { canShare?: unknown }).canShare;
    delete (navigator as { share?: unknown }).share;
  });

  it('downloads in a browser', async () => {
    expect(await saveFile('{}', 'a.json', 'application/json')).toBe('saved');
    expect(clicks).toEqual([{ href: 'blob:x', download: 'a.json' }]);
  });

  it('writes the text and opens the share sheet in the phone app, where a download link does nothing', async () => {
    const writeFile = vi.fn(async () => ({ uri: 'file:///cache/a.json' }));
    const share = vi.fn(async () => ({ activityType: 'com.tencent.mm' }));
    phoneApp({ Filesystem: { writeFile }, Share: { share } });
    expect(await saveFile('{"食物":1}', 'a.json', 'application/json')).toBe('shared');
    expect(writeFile).toHaveBeenCalledWith({ path: 'a.json', data: '{"食物":1}', directory: 'CACHE', encoding: 'utf8' });
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ files: ['file:///cache/a.json'] }));
    expect(clicks).toEqual([]);
  });

  it('sends a picture as base64, because that is what the plugin writes as bytes', async () => {
    const writeFile = vi.fn<(o: { data: string; encoding?: string }) => Promise<{ uri: string }>>().mockResolvedValue({ uri: 'file:///cache/p.png' });
    phoneApp({ Filesystem: { writeFile }, Share: { share: async () => ({}) } });
    expect(await saveFile(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), 'p.png', 'image/png')).toBe('shared');
    expect(writeFile.mock.calls[0][0]).toMatchObject({ path: 'p.png', data: 'AQID', directory: 'CACHE' });
    expect(writeFile.mock.calls[0][0].encoding).toBeUndefined();
  });

  it('says so when the share sheet was closed', async () => {
    phoneApp({ Filesystem: { writeFile: async () => ({ uri: 'file:///x' }) }, Share: { share: async () => { throw new Error('Share canceled'); } } });
    expect(await saveFile('x', 'a.json', 'application/json')).toBe('cancelled');
  });

  it('never claims success when the phone app cannot save', async () => {
    phoneApp({});
    expect(await saveFile('x', 'a.json', 'application/json')).toBe('failed');
    phoneApp({ Filesystem: { writeFile: async () => { throw new Error('No space'); } }, Share: { share: async () => ({}) } });
    expect(await saveFile('x', 'a.json', 'application/json')).toBe('failed');
    expect(clicks).toEqual([]);
  });

  it('uses the share sheet in an iPhone home-screen app, and a download when that is refused', async () => {
    const share = vi.fn<(o: { files: File[] }) => Promise<void>>().mockResolvedValue(undefined);
    Object.assign(navigator, { standalone: true, canShare: () => true, share });
    expect(await saveFile('x', 'a.json', 'application/json')).toBe('shared');
    expect(share.mock.calls[0][0].files[0].name).toBe('a.json');
    share.mockRejectedValueOnce(Object.assign(new Error('no'), { name: 'AbortError' }));
    expect(await saveFile('x', 'a.json', 'application/json')).toBe('cancelled');
    expect(clicks).toEqual([]);
    share.mockRejectedValueOnce(Object.assign(new Error('late'), { name: 'NotAllowedError' }));
    expect(await saveFile('x', 'a.json', 'application/json')).toBe('saved');
    expect(clicks).toHaveLength(1);
  });
});
