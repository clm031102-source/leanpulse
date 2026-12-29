import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** False where there is nothing to animate for: reduced-motion settings, tests, old browsers */
export function motionOk(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export type PresenceState = 'open' | 'closed';

/**
 * Keeps something mounted long enough to animate out. `state` flips to 'open' one frame
 * after mounting, so CSS transitions on [data-state] have a starting point.
 */
export function usePresence(open: boolean, exitMs = 240): { mounted: boolean; state: PresenceState } {
  const animate = motionOk();
  const [mounted, setMounted] = useState(open);
  const [state, setState] = useState<PresenceState>(open && !animate ? 'open' : 'closed');

  useEffect(() => {
    if (!animate) {
      setMounted(open);
      setState(open ? 'open' : 'closed');
      return;
    }
    if (open) {
      setMounted(true);
      // Two frames: one to paint the closed state, one to start from it
      let second = 0;
      const first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => setState('open'));
      });
      return () => {
        cancelAnimationFrame(first);
        cancelAnimationFrame(second);
      };
    }
    setState('closed');
    const timer = window.setTimeout(() => setMounted(false), exitMs);
    return () => window.clearTimeout(timer);
  }, [open, exitMs, animate]);

  // Without animation, follow `open` in the same render so nothing lingers
  return animate ? { mounted, state } : { mounted: open, state: open ? 'open' : 'closed' };
}

/** A number that rolls to its new value instead of jumping */
export function useTween(target: number, ms = 520): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  const frame = useRef(0);

  useEffect(() => {
    const start = from.current;
    if (start === target || !Number.isFinite(target) || !Number.isFinite(start) || !motionOk()) {
      from.current = target;
      setShown(target);
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const eased = 1 - (1 - p) ** 4;
      const value = start + (target - start) * eased;
      from.current = value;
      setShown(p === 1 ? target : value);
      if (p < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [target, ms]);

  return shown;
}

/** True from the first frame after mounting: lets a bar or ring grow from empty once */
export function useMounted(): boolean {
  const [ready, setReady] = useState(!motionOk());
  useEffect(() => {
    if (ready) return;
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [ready]);
  return ready;
}

/** Runs a state change inside a cross-fade where the browser supports it */
export function withViewTransition(change: () => void): void {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (motionOk() && typeof doc.startViewTransition === 'function') doc.startViewTransition(change);
  else change();
}

export interface ActiveRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** False for the first position, which is placed without sliding */
  slide: boolean;
}

/** Where the selected item sits inside its container, for an indicator that slides to it */
export function useActiveRect(box: RefObject<HTMLElement | null>, selector: string, key: unknown): ActiveRect | null {
  const [rect, setRect] = useState<ActiveRect | null>(null);
  const placed = useRef(false);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      const on = el.querySelector<HTMLElement>(selector);
      if (!on || on.offsetWidth === 0) {
        setRect(null);
        return;
      }
      const next = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight, slide: placed.current };
      placed.current = true;
      setRect((prev) => (prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h ? prev : next));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [box, selector, key]);

  return rect;
}
