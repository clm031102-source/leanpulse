import { useEffect } from 'react';
import type { AppTab } from '@/types/health';
import { toLocalIsoDate } from '@/lib/date';
import { withViewTransition } from '@/lib/motion';
import { useHealthStore } from '@/store/useHealthStore';

const TABS: AppTab[] = ['today', 'trends', 'streak', 'ai', 'me'];

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return Boolean(el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable));
}

/** Keyboard shortcuts for the desktop. They pause while typing and while a sheet is open. */
export function useShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const s = useHealthStore.getState();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (s.sheet?.kind === 'log') s.closeSheet();
        else s.openLog();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === '?') {
        e.preventDefault();
        if (s.sheet?.kind === 'shortcuts') s.closeSheet();
        else if (!s.sheet) s.openSheet({ kind: 'shortcuts' });
        return;
      }
      // A letter pressed inside an open sheet belongs to that sheet
      if (document.querySelector('[role="dialog"]')) return;

      const key = e.key.toLowerCase();
      const actions: Record<string, () => void> = {
        n: () => s.openLog(),
        f: () => s.openLog({ mode: 'foods' }),
        w: () => s.openLog({ mode: 'weight' }),
        e: () => s.openLog({ mode: 'move' }),
        a: () => s.setActiveTab('ai'),
        t: () => withViewTransition(() => s.toggleTheme()),
        l: () => s.setLocale(s.preferences.locale === 'en' ? 'zh' : 'en'),
        h: () => s.setSelectedDate(toLocalIsoDate()),
        '[': () => s.shiftSelectedDate(-1),
        ']': () => s.shiftSelectedDate(1),
      };
      const tab = TABS[Number(e.key) - 1];
      const run = actions[key] ?? (tab ? () => s.setActiveTab(tab) : undefined);
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
