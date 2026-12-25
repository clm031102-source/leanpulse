import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { useHealthStore } from '@/store/useHealthStore';

const s = useHealthStore.getState;
const guarded = () => (history.state as { leanpulse?: string } | null)?.leanpulse === 'back';
/** The back button of a phone, or a swipe from the edge */
const back = async () => {
  const gone = new Promise((done) => window.addEventListener('popstate', done, { once: true }));
  history.back();
  await act(async () => void (await gone));
};
const dialogs = () => document.querySelectorAll('[role=dialog]').length;

describe('the back button of a phone', () => {
  beforeEach(() => {
    s().loadDemoData();
    act(() => useHealthStore.setState({ activeTab: 'dashboard', newsOpen: false, onboardingOpen: false, quickWeighOpen: false, quickLog: { open: false } }));
    render(<App />);
  });
  afterEach(cleanup);

  it('leaves the app from the first page when nothing is open', () => {
    expect(guarded()).toBe(false);
  });

  it('does not let the browser jump to where the page stood when something was opened', () => {
    expect(history.scrollRestoration).toBe('manual');
  });

  it('closes what is open on the first page', async () => {
    act(() => s().setQuickWeighOpen(true));
    expect(guarded()).toBe(true);
    await back();
    expect(s().quickWeighOpen).toBe(false);
    act(() => s().openQuickLog());
    await back();
    expect(s().quickLog.open).toBe(false);
    expect(guarded()).toBe(false);
  });

  it('closes a window first, then goes to the first page', async () => {
    act(() => s().setActiveTab('trends'));
    act(() => s().setNewsOpen(true));
    await waitFor(() => expect(dialogs()).toBe(1), { timeout: 5000 });
    await back();
    expect(dialogs()).toBe(0);
    expect(s().activeTab).toBe('trends');
    await back();
    expect(s().activeTab).toBe('dashboard');
    expect(guarded()).toBe(false);
  });

  it('is not held up by what was closed in another way', async () => {
    act(() => s().setQuickWeighOpen(true));
    const gone = new Promise((done) => window.addEventListener('popstate', done, { once: true }));
    act(() => s().setQuickWeighOpen(false));
    await act(async () => void (await gone));
    expect(guarded()).toBe(false);
    // And it still works the next time
    act(() => s().setQuickWeighOpen(true));
    expect(guarded()).toBe(true);
    await back();
    expect(s().quickWeighOpen).toBe(false);
  });

  it('goes one step back in the first minute, and out of it from the first', async () => {
    act(() => s().setOnboardingOpen(true));
    await screen.findByRole('button', { name: '下一步' }, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    expect(screen.getByRole('heading', { name: '现在多重？' })).toBeInTheDocument();
    await back();
    expect(screen.getByRole('heading', { name: '先认识一下你' })).toBeInTheDocument();
    await back();
    expect(s().onboardingOpen).toBe(false);
  });

  it('has a key on the keyboard that does the same for what is open on the page', () => {
    act(() => s().setQuickWeighOpen(true));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(s().quickWeighOpen).toBe(false);
  });
});
