import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

type Close = () => void;

/** What lies on top of the page right now, the last one opened last */
const layers: { close: Close }[] = [];
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((w) => w());
const watch = (w: () => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};

/**
 * Announces something that covers the page or takes its place, so that the back button of a phone
 * closes it. `keys` also closes it with Escape, for things that do not listen themselves.
 */
export function useLayer(open: boolean, close: Close, keys = false) {
  const now = useRef(close);
  useEffect(() => { now.current = close; });
  useEffect(() => {
    if (!open) return;
    const layer = { close: () => now.current() };
    layers.push(layer);
    tell();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && layers.at(-1) === layer) layer.close();
    };
    if (keys) window.addEventListener('keydown', onKey);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      tell();
      if (keys) window.removeEventListener('keydown', onKey);
    };
  }, [open, keys]);
}

const GUARD = 'back';
const onGuard = () => (window.history.state as { leanpulse?: string } | null)?.leanpulse === GUARD;

/**
 * Gives the back button something to do before it leaves the app: one extra entry in the history
 * for as long as there is something to go back from. In a frame the history belongs to the page around it.
 */
export function useBackButton(fromPage: Close | null) {
  const open = useSyncExternalStore(watch, () => layers.length, () => 0);
  const needed = open > 0 || fromPage !== null;
  const page = useRef(fromPage);
  useEffect(() => { page.current = fromPage; });
  const [pressed, setPressed] = useState(0);
  // Entries this code takes back itself, which are not presses
  const own = useRef(0);

  useEffect(() => {
    if (window.top !== window.self) return;
    // What was closed a moment ago is gone from the list by now, though not yet from this render
    const still = layers.length > 0 || page.current !== null;
    if (still && !onGuard()) window.history.pushState({ leanpulse: GUARD }, '');
    else if (!still && onGuard()) {
      own.current += 1;
      window.history.back();
    }
  }, [needed, pressed]);

  useEffect(() => {
    if (window.top !== window.self) return;
    // Taking an entry back must not move the page to where it stood when the entry was made
    window.history.scrollRestoration = 'manual';
    const onPop = () => {
      if (own.current > 0) {
        own.current -= 1;
        // Something may have been opened while it was on its way
        setPressed((n) => n + 1);
        return;
      }
      if (onGuard()) return;
      const top = layers.at(-1);
      if (top) top.close();
      else page.current?.();
      setPressed((n) => n + 1);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
}
