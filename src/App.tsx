import { lazy, Suspense, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useHealthStore } from '@/store/useHealthStore';
import { AppShell } from '@/components/shell/AppShell';
import { CommandPalette } from '@/components/shell/CommandPalette';
import { UndoToast } from '@/components/shell/UndoToast';
import { QuickWeighModal } from '@/components/modals/QuickWeighModal';
import { QuickFoodModal } from '@/components/modals/QuickFoodModal';
import { OnboardingModal } from '@/components/modals/OnboardingModal';
import { ShortcutsHandler } from '@/components/modals/ShortcutsHandler';
import { AiScreenshotModal } from '@/components/modals/AiScreenshotModal';
import { IphoneAppGuideModal } from '@/components/modals/IphoneAppGuideModal';
import { DashboardView } from '@/components/dashboard/DashboardView';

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

function ViewFallback() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="lp-card h-52 animate-pulse rounded-2xl lg:col-span-8" />
      <div className="lp-card h-52 animate-pulse rounded-2xl lg:col-span-4" />
      <div className="lp-card h-64 animate-pulse rounded-2xl lg:col-span-12" />
    </div>
  );
}

export function App() {
  const activeTab = useHealthStore((s) => s.activeTab);
  const theme = useHealthStore((s) => s.preferences.theme);
  const aiScreenshotOpen = useHealthStore((s) => s.aiScreenshotOpen);
  const setAiScreenshotOpen = useHealthStore((s) => s.setAiScreenshotOpen);
  const iphoneGuideOpen = useHealthStore((s) => s.iphoneGuideOpen);
  const setIphoneGuideOpen = useHealthStore((s) => s.setIphoneGuideOpen);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  return (
    <>
      <AppShell>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            <Suspense fallback={<ViewFallback />}>
              {activeTab === 'dashboard' && <DashboardView />}
              {activeTab === 'diary' && <DiaryView />}
              {activeTab === 'ai' && <AiAssistantView />}
              {activeTab === 'trends' && <TrendsView />}
              {activeTab === 'habits' && <HabitsView />}
              {activeTab === 'plan' && <PlanView />}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </AppShell>
      <QuickWeighModal />
      <QuickFoodModal />
      <OnboardingModal />
      <AiScreenshotModal
        open={aiScreenshotOpen}
        onClose={() => setAiScreenshotOpen(false)}
      />
      <IphoneAppGuideModal
        open={iphoneGuideOpen}
        onClose={() => setIphoneGuideOpen(false)}
      />
      <CommandPalette />
      <ShortcutsHandler />
      <UndoToast />
    </>
  );
}

export default App;
