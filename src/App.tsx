import { useEffect } from 'react';
import { useHealthStore } from '@/store/useHealthStore';
import { AppShell } from '@/components/shell/AppShell';
import { CommandPalette } from '@/components/shell/CommandPalette';
import { UndoToast } from '@/components/shell/UndoToast';
import { QuickWeighModal } from '@/components/modals/QuickWeighModal';
import { QuickFoodModal } from '@/components/modals/QuickFoodModal';
import { OnboardingModal } from '@/components/modals/OnboardingModal';
import { DashboardView } from '@/components/dashboard/DashboardView';
import { DiaryView } from '@/components/diary/DiaryView';
import { TrendsView } from '@/components/trends/TrendsView';
import { HabitsView } from '@/components/habits/HabitsView';
import { PlanView } from '@/components/plan/PlanView';

export function App() {
  const activeTab = useHealthStore((s) => s.activeTab);
  const theme = useHealthStore((s) => s.preferences.theme);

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
        {activeTab === 'dashboard' && <DashboardView />}
        {activeTab === 'diary' && <DiaryView />}
        {activeTab === 'trends' && <TrendsView />}
        {activeTab === 'habits' && <HabitsView />}
        {activeTab === 'plan' && <PlanView />}
      </AppShell>
      <QuickWeighModal />
      <QuickFoodModal />
      <OnboardingModal />
      <CommandPalette />
      <UndoToast />
    </>
  );
}

export default App;
