import { flushSync } from 'react-dom';
import { calm } from '@/lib/motion';

type Transition = { ready: Promise<void> };

/** Changes the look of the whole page, and lets the new one open up from where it was asked for */
export function reveal(from: Element | null, change: () => void) {
  const doc = document as Document & { startViewTransition?: (run: () => void) => Transition };
  if (calm() || !doc.startViewTransition || !from) return change();
  const box = from.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const root = document.documentElement;
  root.classList.add('is-revealing');
  const t = doc.startViewTransition(() => flushSync(change));
  void t.ready
    .then(
      () =>
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
          { duration: 640, easing: 'cubic-bezier(.4, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' },
        ).finished,
      () => undefined,
    )
    .finally(() => root.classList.remove('is-revealing'));
}
