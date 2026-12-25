import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/components/shell/AppShell';
import { useHealthStore } from '@/store/useHealthStore';

const s = useHealthStore.getState;
const alertText = () => document.querySelector('[role=alert]')?.textContent ?? '';
const show = () => {
  render(<AppShell today="2026-12-24"><p /></AppShell>);
  act(() => s().setStorageProblem(true));
};
/** What Chrome does with "block all cookies", and a frame that is not allowed to store anything */
const block = () =>
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('The operation is insecure.', 'SecurityError');
  });

describe('when the records cannot be saved', () => {
  beforeEach(() => {
    s().resetToFreshProfile();
    s().setLocale('zh');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    act(() => {
      s().setStorageProblem(false);
      s().setLocale('zh');
    });
  });

  it('asks for room when the device is full', () => {
    show();
    expect(alertText()).toContain('清出一点空间');
  });

  it('does not ask for room when the browser lets no page save anything', () => {
    block();
    show();
    expect(alertText()).not.toContain('空间');
    expect(alertText()).toContain('这个浏览器不让网页存东西');
    expect(alertText()).toContain('导出备份');
  });

  it('says it in English too', () => {
    act(() => s().setLocale('en'));
    block();
    show();
    expect(alertText()).not.toMatch(/[一-鿿]/);
    expect(alertText()).not.toMatch(/space/);
    expect(alertText()).toMatch(/does not let pages/);
  });

  it('says nothing while everything is saved', () => {
    render(<AppShell today="2026-12-24"><p /></AppShell>);
    expect(document.querySelector('[role=alert]')).toBeNull();
  });
});
