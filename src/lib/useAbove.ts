import { useLayoutEffect, type RefObject } from 'react';

/**
 * Tells an element how much of the page lies above it, as --above, so it can fill what is left
 * of the screen. The head and the notices over it come and go.
 */
export function useAbove(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let last = -1;
    const place = () => {
      const top = Math.round(el.getBoundingClientRect().top + window.scrollY);
      if (top !== last) el.style.setProperty('--above', `${top}px`);
      last = top;
    };
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(place);
    o.observe(document.body);
    return () => o.disconnect();
  }, [ref]);
}
