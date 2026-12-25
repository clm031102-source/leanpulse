import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TodayView } from '@/components/today/TodayView';
import { useHealthStore } from '@/store/useHealthStore';

/** Phones take the picture card away from pages in the background */
const { made } = vi.hoisted(() => ({ made: [] as { canvas: HTMLCanvasElement; dispose: () => void }[] }));
vi.mock('../eggGl', () => ({
  EggPainter: class {
    lost = false;
    draw = vi.fn();
    dispose = vi.fn();
    constructor(readonly canvas: HTMLCanvasElement) {
      made.push(this);
    }
  },
}));

const canvas = () => document.querySelector<HTMLCanvasElement>('.stage canvas')!;
const drawnBySvg = () => document.querySelector('[data-level]') !== null;

describe('an egg whose picture card is taken away', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('WebGL2RenderingContext', class {});
    made.length = 0;
    useHealthStore.getState().loadDemoData();
    render(<TodayView />);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('is drawn as a plain picture until it is given back', () => {
    expect(drawnBySvg()).toBe(false);
    const lost = new Event('webglcontextlost', { cancelable: true });
    act(() => void canvas().dispatchEvent(lost));
    // Without this the browser would never give it back
    expect(lost.defaultPrevented).toBe(true);
    expect(drawnBySvg()).toBe(true);
    expect(canvas()).not.toBeVisible();
    fireEvent(canvas(), new Event('webglcontextrestored'));
    expect(drawnBySvg()).toBe(false);
    expect(canvas()).toBeVisible();
    expect(made).toHaveLength(2);
  });

  it('asks for a new one when it is not, but not for ever', () => {
    const first = canvas();
    act(() => void canvas().dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
    act(() => vi.advanceTimersByTime(3000));
    expect(canvas()).not.toBe(first);
    expect(drawnBySvg()).toBe(false);
    for (let i = 0; i < 12; i++) {
      act(() => void canvas().dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
      act(() => vi.advanceTimersByTime(60_000));
    }
    expect(made.length).toBeLessThan(8);
    expect(drawnBySvg()).toBe(true);
  });
});
