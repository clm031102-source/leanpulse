import { calm } from '@/lib/motion';

/**
 * React takes a closed thing off the page at once. This leaves a lifeless copy behind for the
 * moment it needs to go out of sight.
 */
export function leave(el: HTMLElement | null, how: (copy: HTMLElement) => (Animation | undefined)[]) {
  if (!el || calm() || typeof el.animate !== 'function' || !el.isConnected) return;
  const copy = el.cloneNode(true) as HTMLElement;
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  copy.removeAttribute('id');
  copy.dataset.leaving = '';
  copy.style.pointerEvents = 'none';
  // Its own way in must not play again
  for (const x of [copy, ...copy.querySelectorAll<HTMLElement>('*')]) x.style.animation = 'none';
  document.body.append(copy);
  const done = () => copy.remove();
  const all = how(copy).filter((a): a is Animation => Boolean(a));
  if (all.length === 0) return done();
  void Promise.all(all.map((a) => a.finished)).then(done, done);
}
