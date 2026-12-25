import { useSyncExternalStore } from 'react';

/** Whether a media query holds, kept up to date. False where there is no way to tell */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const m = window.matchMedia?.(query);
      m?.addEventListener('change', changed);
      return () => m?.removeEventListener('change', changed);
    },
    () => window.matchMedia?.(query).matches ?? false,
  );
}
