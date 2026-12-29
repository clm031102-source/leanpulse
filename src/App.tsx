import { Suspense, useEffect, useRef } from 'react';
import { useFollowMidnight } from '@/lib/useNow';
import { diffDaysIso } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { lazyPart, warmLazyParts } from '@/lib/lazyPart';
import { useHealthStore, type Sheet } from '@/store/useHealthStore';
import { AppShell } from '@/components/shell/AppShell';
import { CloudSyncManager } from '@/components/shell/CloudSyncManager';
import { ErrorBoundary } from '@/components/shell/ErrorBoundary';
import { ShortcutsSheet } from '@/components/shell/ShortcutsSheet';
import { useShortcuts } from '@/components/shell/useShortcuts';
import { UndoToast } from '@/components/shell/UndoToast';
import { TodayView } from '@/components/today/TodayView';

// Pages other than Today load when first opened
const TrendsView = lazyPart(() => import('@/components/trends/TrendsView').then((m) => m.TrendsView));
const StreakView = lazyPart(() => import('@/components/streak/StreakView').then((m) => m.StreakView));
const AiAssistantView = lazyPart(() => import('@/components/ai/AiAssistantView').then((m) => m.AiAssistantView));
const MeView = lazyPart(() => import('@/components/me/MeView').then((m) => m.MeView));
// Sheets load when first asked for
const LogSheet = lazyPart(() => import('@/components/log/LogSheet').then((m) => m.LogSheet));
const FastingSheet = lazyPart(() => import('@/components/today/FastingSheet').then((m) => m.FastingSheet));
const SetupSheet = lazyPart(() => import('@/components/me/SetupSheet').then((m) => m.SetupSheet));
const AppsSheet = lazyPart(() => import('@/components/me/AppsSheet').then((m) => m.AppsSheet));

/**
 * One sheet at a time, chosen by the store. The last one stays rendered while it slides
 * away, which is why its details are remembered after the store has let go of them.
 */
function SheetHost() {
  const sheet = useHealthStore((s) => s.sheet);
  const close = useHealthStore((s) => s.closeSheet);
  const last = useRef<Sheet | null>(sheet);
  // Counts openings, so a sheet that failed to load gets a fresh try the next time
  const opening = useRef({ count: 0, open: false });
  if (sheet) last.current = sheet;
  if (sheet && !opening.current.open) opening.current.count++;
  opening.current.open = sheet !== null;
  const shown = last.current;
  if (!shown) return null;
  const open = sheet !== null;
  return (
    <ErrorBoundary
      key={opening.current.count}
      silent
      // A sheet that cannot open must not take the page down with it
      onError={() => {
        const s = useHealthStore.getState();
        s.closeSheet();
        s.showToast(tr(s.preferences.locale, '这一页没能打开，检查一下网络再试', 'That could not be opened. Check your connection and try again'));
      }}
    >
      <Suspense fallback={null}>
        {shown.kind === 'log' && <LogSheet key={`${shown.mode}-${shown.mealType}-${shown.minutes}-${shown.text}`} open={open} preset={shown} onClose={close} />}
        {shown.kind === 'fasting' && <FastingSheet open={open} onClose={close} />}
        {shown.kind === 'setup' && <SetupSheet open={open} onClose={close} />}
        {shown.kind === 'apps' && <AppsSheet open={open} onClose={close} />}
        {shown.kind === 'shortcuts' && <ShortcutsSheet open={open} onClose={close} />}
      </Suspense>
    </ErrorBoundary>
  );
}

export function App() {
  // Every page and open sheet moves on at midnight, even when browsing an older date
  const today = useFollowMidnight();
  const activeTab = useHealthStore((s) => s.activeTab);
  const theme = useHealthStore((s) => s.preferences.theme);
  const selectedDate = useHealthStore((s) => s.selectedDate);
  useShortcuts();

  // Fetch the other pages once the first screen has settled
  useEffect(() => {
    if (import.meta.env.MODE === 'test') return;
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 2500));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const id = idle(warmLazyParts, { timeout: 6000 });
    return () => cancel(id);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#1f1120' : '#eff3e6');
  }, [theme]);

  // Which way the day just changed, so the page can arrive from that side
  const previous = useRef(selectedDate);
  const dir = Math.sign(diffDaysIso(previous.current, selectedDate));
  useEffect(() => {
    previous.current = selectedDate;
  }, [selectedDate]);

  return (
    <>
      <AppShell today={today}>
        <ErrorBoundary key={activeTab} inline>
          <Suspense fallback={<div className="h-64" aria-busy="true" />}>
            <div key={activeTab} className="view-in">
              {activeTab === 'today' && (
                <div key={selectedDate} className="day-in" data-dir={dir || undefined}>
                  <TodayView />
                </div>
              )}
              {activeTab === 'trends' && <TrendsView />}
              {activeTab === 'streak' && <StreakView />}
              {activeTab === 'ai' && <AiAssistantView />}
              {activeTab === 'me' && <MeView />}
            </div>
          </Suspense>
        </ErrorBoundary>
      </AppShell>
      <SheetHost />
      <CloudSyncManager />
      <UndoToast />
    </>
  );
}

export default App;
