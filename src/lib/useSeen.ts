import { useEffect, useState, type RefObject } from 'react';
import { calm } from '@/lib/motion';

/** Turns true the first time something is on screen, and stays true. True from the start where things keep still */
export function useSeen(ref: RefObject<Element | null>, threshold = 0.3): boolean {
  const [seen, setSeen] = useState(() => calm() || typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = ref.current;
    if (seen || !el) return;
    const o = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold });
    o.observe(el);
    return () => o.disconnect();
  }, [seen, ref, threshold]);
  return seen;
}
