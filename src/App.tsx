import { lazy, Suspense, useDeferredValue, useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';
import { useBackButton } from '@/lib/layers';
import { useHealthStore } from '@/store/useHealthStore';
import type { AppTab } from '@/types/health';
import { useFollowMidnight } from '@/lib/useNow';
import { keepCopy } from '@/lib/archive';
import { setSayLocale } from '@/lib/say';
import { AppShell } from '@/components/shell/AppShell';
import { CloudSyncManager } from '@/components/shell/CloudSyncManager';
import { PhotoPicker } from '@/components/shell/PhotoPicker';
import { UndoToast } from '@/components/shell/UndoToast';
import { ShortcutsHandler } from '@/components/modals/ShortcutsHandler';
import { TodayView } from '@/components/today/TodayView';

const views = {
  diary: () => import('@/components/diary/DiaryView').then((m) => ({ default: m.DiaryView })),
  ai: () => import('@/components/ai/AiAssistantView').then((m) => ({ default: m.AiAssistantView })),
  trends: () => import('@/components/trends/TrendsView').then((m) => ({ default: m.TrendsView })),
  habits: () => import('@/components/habits/HabitsView').then((m) => ({ default: m.HabitsView })),
  plan: () => import('@/components/plan/PlanView').then((m) => ({ default: m.PlanView })),
};
const DiaryView = lazy(views.diary);
const AiAssistantView = lazy(views.ai);
const TrendsView = lazy(views.trends);
const HabitsView = lazy(views.habits);
const PlanView = lazy(views.plan);

// Lazy-loaded modals (mounted on demand for lean cold-boot bundle)
const QuickWeighModal = lazy(() =>
  import('@/components/modals/QuickWeighModal').then((m) => ({ default: m.QuickWeighModal })),
);
const QuickLogSheet = lazy(() =>
  import('@/components/modals/QuickLogSheet').then((m) => ({ default: m.QuickLogSheet })),
);
const EntryEditor = lazy(() =>
  import('@/components/modals/EntryEditor').then((m) => ({ default: m.EntryEditor })),
);
const QuickFoodModal = lazy(() =>
  import('@/components/modals/QuickFoodModal').then((m) => ({ default: m.QuickFoodModal })),
);
const IphoneAppGuideModal = lazy(() =>
  import('@/components/modals/IphoneAppGuideModal').then((m) => ({
    default: m.IphoneAppGuideModal,
  })),
);
const WhatsNewModal = lazy(() =>
  import('@/components/modals/WhatsNewModal').then((m) => ({ default: m.WhatsNewModal })),
);
const CommandPalette = lazy(() =>
  import('@/components/shell/CommandPalette').then((m) => ({ default: m.CommandPalette })),
);

/** Pages lie side by side in the order of the menu, and come in from their side */
const ORDER: AppTab[] = ['dashboard', 'diary', 'ai', 'trends', 'habits', 'plan'];

function ViewFallback() {
  return <div className="h-64" aria-busy="true" />;
}

export function App() {
  // Refresh every route and open modal at midnight, even when browsing an older date.
  const today = useFollowMidnight();
  const activeTab = useHealthStore((s) => s.activeTab);
  // The page on show stays until the next one has arrived
  const page = useDeferredValue(activeTab);
  const [from, setFrom] = useState(page);
  const [side, setSide] = useState(0);
  if (from !== page) {
    setFrom(page);
    setSide(Math.sign(ORDER.indexOf(page) - ORDER.indexOf(from)));
  }
  const theme = useHealthStore((s) => s.preferences.theme);
  const locale = useHealthStore((s) => s.preferences.locale);
  setSayLocale(locale);
  const quickWeighOpen = useHealthStore((s) => s.quickWeighOpen);
  const editing = useHealthStore((s) => s.editing !== null);
  const quickFoodMeal = useHealthStore((s) => s.quickFoodMeal);
  const quickLogOpen = useHealthStore((s) => s.quickLog.open);
  const commandPaletteOpen = useHealthStore((s) => s.commandPaletteOpen);
  const iphoneGuideOpen = useHealthStore((s) => s.iphoneGuideOpen);
  const setIphoneGuideOpen = useHealthStore((s) => s.setIphoneGuideOpen);
  const newsOpen = useHealthStore((s) => s.newsOpen);

  // A phone's back button closes what is open, then goes to the first page, then leaves
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  useBackButton(activeTab === 'dashboard' ? null : () => setActiveTab('dashboard'));

  // Before the next frame, so the change can be photographed and unfolded
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#1f1120' : '#eff3e6');
  }, [theme]);

  // Once the first page has settled, fetch the others, so that none of them has to be waited for
  useEffect(() => {
    const t = window.setTimeout(() => {
      for (const load of [views.diary, views.trends, views.habits, views.ai, views.plan]) void load();
    }, 3500);
    return () => window.clearTimeout(t);
  }, []);

  // The first look at each day keeps a copy of how the last one ended
  useEffect(() => {
    void keepCopy(useHealthStore.getState().getHealthDataSnapshot(), 'daily');
  }, [today]);

  return (
    <>
      <AppShell today={today}>
        <Suspense fallback={<ViewFallback />}>
          <div key={page} className="page-in" style={{ '--side': `${side * 34}px` } as CSSProperties}>
            {page === 'dashboard' && <TodayView />}
            {page === 'diary' && <DiaryView />}
            {page === 'ai' && <AiAssistantView />}
            {page === 'trends' && <TrendsView />}
            {page === 'habits' && <HabitsView />}
            {page === 'plan' && <PlanView />}
          </div>
        </Suspense>
      </AppShell>

      <Suspense fallback={null}>
        {/* The first page has these built in */}
        {quickWeighOpen && activeTab !== 'dashboard' && <QuickWeighModal />}
        {quickLogOpen && activeTab !== 'dashboard' && <QuickLogSheet />}
        {editing && <EntryEditor />}
        {quickFoodMeal !== null && <QuickFoodModal />}
        {iphoneGuideOpen && (
          <IphoneAppGuideModal
            open={iphoneGuideOpen}
            onClose={() => setIphoneGuideOpen(false)}
          />
        )}
        {newsOpen && <WhatsNewModal />}
        {commandPaletteOpen && <CommandPalette />}
      </Suspense>

      <PhotoPicker />
      <CloudSyncManager />
      <ShortcutsHandler />
      <UndoToast />
    </>
  );
}

export default App;
