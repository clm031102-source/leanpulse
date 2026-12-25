import { lazy, Suspense, useEffect } from 'react';
import { useHealthStore } from '@/store/useHealthStore';
import { useFollowMidnight } from '@/lib/useNow';
import { keepCopy } from '@/lib/archive';
import { setSayLocale } from '@/lib/say';
import { AppShell } from '@/components/shell/AppShell';
import { CloudSyncManager } from '@/components/shell/CloudSyncManager';
import { UndoToast } from '@/components/shell/UndoToast';
import { ShortcutsHandler } from '@/components/modals/ShortcutsHandler';
import { TodayView } from '@/components/today/TodayView';

// Lazy-loaded route views
const DiaryView = lazy(() =>
  import('@/components/diary/DiaryView').then((m) => ({ default: m.DiaryView })),
);
const AiAssistantView = lazy(() =>
  import('@/components/ai/AiAssistantView').then((m) => ({ default: m.AiAssistantView })),
);
const TrendsView = lazy(() =>
  import('@/components/trends/TrendsView').then((m) => ({ default: m.TrendsView })),
);
const HabitsView = lazy(() =>
  import('@/components/habits/HabitsView').then((m) => ({ default: m.HabitsView })),
);
const PlanView = lazy(() =>
  import('@/components/plan/PlanView').then((m) => ({ default: m.PlanView })),
);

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
const OnboardingModal = lazy(() =>
  import('@/components/modals/OnboardingModal').then((m) => ({ default: m.OnboardingModal })),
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

function ViewFallback() {
  return <div className="h-64" aria-busy="true" />;
}

export function App() {
  // Refresh every route and open modal at midnight, even when browsing an older date.
  const today = useFollowMidnight();
  const activeTab = useHealthStore((s) => s.activeTab);
  const theme = useHealthStore((s) => s.preferences.theme);
  const locale = useHealthStore((s) => s.preferences.locale);
  setSayLocale(locale);
  const quickWeighOpen = useHealthStore((s) => s.quickWeighOpen);
  const editing = useHealthStore((s) => s.editing !== null);
  const quickFoodMeal = useHealthStore((s) => s.quickFoodMeal);
  const quickLogOpen = useHealthStore((s) => s.quickLog.open);
  const onboardingOpen = useHealthStore((s) => s.onboardingOpen);
  const commandPaletteOpen = useHealthStore((s) => s.commandPaletteOpen);
  const iphoneGuideOpen = useHealthStore((s) => s.iphoneGuideOpen);
  const setIphoneGuideOpen = useHealthStore((s) => s.setIphoneGuideOpen);
  const newsOpen = useHealthStore((s) => s.newsOpen);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#1f1120' : '#eff3e6');
  }, [theme]);

  // The first look at each day keeps a copy of how the last one ended
  useEffect(() => {
    void keepCopy(useHealthStore.getState().getHealthDataSnapshot(), 'daily');
  }, [today]);

  return (
    <>
      <AppShell today={today}>
        <Suspense fallback={<ViewFallback />}>
          <div key={activeTab} className="fade-in">
            {activeTab === 'dashboard' && <TodayView />}
            {activeTab === 'diary' && <DiaryView />}
            {activeTab === 'ai' && <AiAssistantView />}
            {activeTab === 'trends' && <TrendsView />}
            {activeTab === 'habits' && <HabitsView />}
            {activeTab === 'plan' && <PlanView />}
          </div>
        </Suspense>
      </AppShell>

      <Suspense fallback={null}>
        {/* The first page has these built in */}
        {quickWeighOpen && activeTab !== 'dashboard' && <QuickWeighModal />}
        {quickLogOpen && activeTab !== 'dashboard' && <QuickLogSheet />}
        {editing && <EntryEditor />}
        {quickFoodMeal !== null && <QuickFoodModal />}
        {onboardingOpen && <OnboardingModal />}
        {iphoneGuideOpen && (
          <IphoneAppGuideModal
            open={iphoneGuideOpen}
            onClose={() => setIphoneGuideOpen(false)}
          />
        )}
        {newsOpen && <WhatsNewModal />}
        {commandPaletteOpen && <CommandPalette />}
      </Suspense>

      <CloudSyncManager />
      <ShortcutsHandler />
      <UndoToast />
    </>
  );
}

export default App;
