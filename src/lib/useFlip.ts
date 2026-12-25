import { useLayoutEffect, useRef, type RefObject } from 'react';
import { calm, curve } from '@/lib/motion';

/**
 * When a list changes, the ones that stay slide to their new place and new ones pop in.
 * Children are followed by their `data-flip`.
 */
export function useFlip(box: RefObject<HTMLElement | null>, key: string) {
  const was = useRef<Map<string, DOMRect> | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const left = el.scrollLeft - el.getBoundingClientRect().left;
    const top = el.scrollTop - el.getBoundingClientRect().top;
    const now = new Map<string, DOMRect>();
    const before = was.current;
    for (const item of el.querySelectorAll<HTMLElement>('[data-flip]')) {
      const r = item.getBoundingClientRect();
      const at = new DOMRect(r.left + left, r.top + top, r.width, r.height);
      now.set(item.dataset.flip!, at);
      if (!before || calm() || !item.animate) continue;
      const old = before.get(item.dataset.flip!);
      if (!old) item.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: curve('bouncy') });
      else if (Math.abs(old.left - at.left) + Math.abs(old.top - at.top) > 1) {
        item.animate([{ transform: `translate(${old.left - at.left}px, ${old.top - at.top}px)` }, { transform: 'none' }], { duration: 480, easing: curve('soft') });
      }
    }
    was.current = now;
  }, [box, key]);
}
