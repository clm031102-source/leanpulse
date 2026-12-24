import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSaveFile } from '@/lib/useSaveFile';
import { useHealthStore } from '@/store/useHealthStore';

const message = () => useHealthStore.getState().toast?.message ?? null;

function phoneApp(share: () => Promise<unknown>) {
  vi.stubGlobal('Capacitor', {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    Plugins: { Filesystem: { writeFile: async () => ({ uri: 'file:///cache/a' }) }, Share: { share } },
  });
}

describe('what the person is told after saving a file', () => {
  beforeEach(() => {
    useHealthStore.setState((s) => ({ toast: null, preferences: { ...s.preferences, locale: 'zh' } }));
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const save = async (note?: string) => {
    const { result } = renderHook(() => useSaveFile());
    await act(() => result.current('{}', 'a.json', 'application/json', '备份已保存', note));
  };

  it('a browser download is saved', async () => {
    await save();
    expect(message()).toBe('备份已保存');
    await save('口令要记好，丢了就打不开');
    expect(message()).toBe('备份已保存。口令要记好，丢了就打不开');
  });

  it('the share sheet only passes the file on, so that is what it says', async () => {
    phoneApp(async () => ({ activityType: 'com.tencent.mm' }));
    await save();
    expect(message()).toBe('已经交给你选的应用');
    await save('口令要记好，丢了就打不开');
    expect(message()).toBe('已经交给你选的应用。口令要记好，丢了就打不开');
  });

  it('closing the share sheet says nothing, and a failure is never called a success', async () => {
    phoneApp(async () => { throw new Error('Share canceled'); });
    await save();
    expect(message()).toBeNull();
    phoneApp(async () => { throw new Error('No activity'); });
    await save('口令要记好，丢了就打不开');
    expect(message()).toBe('没存成。可以先开多设备同步');
  });
});
