import { useEffect, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { buzz } from '@/lib/buzz';
import { calm, curve } from '@/lib/motion';

/** Pixels that count as meant, or pixels a millisecond */
const FAR = 76;
const FAST = 0.5;
/** Phones go back a page from their edges */
const EDGE = 22;

/**
 * Pushing something aside with a finger turns to the one after it (1) or before it (-1), which
 * slides in from the other side. Its parent gets --pull, -1 to 1, while a finger is on it. Parts
 * that are moved by hand themselves carry data-own-touch.
 */
export function useSwipe(ref: RefObject<HTMLElement | null>, { off = false, tilt = 0.02, onTurn, onPush }: {
  off?: boolean;
  /** Degrees for every pixel it is moved: a plate turns a little, a list does not */
  tilt?: number;
  onTurn: (to: 1 | -1) => void;
  /** Every bit it is moved, in pixels */
  onPush?: (by: number) => void;
}) {
  const now = useRef({ off, onTurn, onPush });
  useEffect(() => { now.current = { off, onTurn, onPush }; });

  useEffect(() => {
    const el = ref.current;
    const frame = el?.parentElement;
    if (!el || !frame) return;
    let from: { id: number; x: number; y: number } | null = null;
    let on = false;
    let dx = 0;
    let speed = 0;
    let last = { x: 0, t: 0 };
    let quietUntil = 0;

    const pull = (f: number) => {
      frame.style.setProperty('--pull', f.toFixed(3));
      const ready = Math.abs(f) >= 1;
      if (ready && !frame.hasAttribute('data-ready')) buzz(6);
      frame.toggleAttribute('data-ready', ready);
    };
    const place = (x: number) => `translateX(${x.toFixed(1)}px) rotate(${(x * tilt).toFixed(2)}deg)`;
    const clear = () => {
      el.style.transform = '';
      pull(0);
    };

    const down = (e: PointerEvent) => {
      if (now.current.off || e.pointerType === 'mouse' || !e.isPrimary) return;
      if (e.clientX < EDGE || e.clientX > window.innerWidth - EDGE) return;
      if ((e.target as Element).closest('[data-own-touch], input, textarea')) return;
      from = { id: e.pointerId, x: e.clientX, y: e.clientY };
      last = { x: e.clientX, t: e.timeStamp };
      on = false;
      dx = speed = 0;
    };
    const move = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      const x = e.clientX - from.x;
      const y = e.clientY - from.y;
      if (!on) {
        // It has to be clear which way the finger is going
        if (Math.abs(y) > 12 && Math.abs(y) > Math.abs(x)) from = null;
        if (Math.abs(x) < 12 || Math.abs(x) < Math.abs(y) * 1.3) return;
        on = true;
        el.setPointerCapture?.(e.pointerId);
      }
      const dt = Math.max(1, e.timeStamp - last.t);
      speed = speed * 0.6 + ((e.clientX - last.x) / dt) * 0.4;
      now.current.onPush?.(e.clientX - last.x);
      last = { x: e.clientX, t: e.timeStamp };
      dx = x;
      if (!calm()) el.style.transform = place(x * 0.9);
      pull(Math.max(-1, Math.min(1, x / FAR)));
    };
    const up = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      from = null;
      if (!on) return;
      on = false;
      quietUntil = e.timeStamp + 400;
      const turned = e.type === 'pointerup' && (Math.abs(dx) >= FAR || (Math.abs(speed) >= FAST && Math.abs(dx) > 40));
      const to = dx < 0 ? 1 : -1;
      if (calm() || !el.animate) {
        clear();
        if (turned) now.current.onTurn(to);
        return;
      }
      const at = el.style.transform || 'none';
      clear();
      if (!turned) {
        el.animate([{ transform: at }, { transform: 'none' }], { duration: 480, easing: curve('soft') });
        return;
      }
      const wide = el.offsetWidth;
      const away = el.animate([{ transform: at, opacity: 1 }, { transform: place(-to * wide * 0.8), opacity: 0 }], { duration: 150, easing: 'ease-in', fill: 'forwards' });
      const arrive = () => {
        flushSync(() => now.current.onTurn(to));
        away.cancel();
        el.animate([{ transform: place(to * wide * 0.62), opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 560, easing: curve('soft') });
      };
      away.finished.then(arrive, () => {});
    };
    // What was pushed was not tapped
    const click = (e: MouseEvent) => {
      if (e.timeStamp >= quietUntil) return;
      e.preventDefault();
      e.stopPropagation();
    };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('click', click, true);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('click', click, true);
    };
  }, [ref, tilt]);
}
