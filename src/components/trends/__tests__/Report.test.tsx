import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TrendsView } from '@/components/trends/TrendsView';
import { useHealthStore } from '@/store/useHealthStore';

describe('the 30-day report', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    useHealthStore.getState().resetToFreshProfile();
  });

  it('prints from a browser', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    useHealthStore.getState().loadDemoData();
    render(<TrendsView />);
    fireEvent.click(screen.getByRole('button', { name: '30 天报告，可打印' }));
    fireEvent.click(await screen.findByRole('button', { name: '打印或存成 PDF' }));
    expect(print).toHaveBeenCalled();
  });

  it('offers no printing in the phone app, where the button would do nothing', async () => {
    vi.stubGlobal('Capacitor', { isNativePlatform: () => true });
    useHealthStore.getState().loadDemoData();
    render(<TrendsView />);
    fireEvent.click(screen.getByRole('button', { name: '30 天报告' }));
    expect(await screen.findByRole('dialog', { name: '30 天报告' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /打印/ })).toBeNull();
  });
});
