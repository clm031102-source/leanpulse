import { EXERCISE_PRESETS } from '@/data/exercisePresets';
import { tr } from '@/lib/i18n';
import { MEAL_LABEL } from '@/lib/mealLabels';
import type { NextStep } from '@/lib/nextStep';
import { estimateExerciseBurn } from '@/lib/nutrition';
import type { DayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import type { NextSteps } from '@/lib/useNextSteps';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';

export interface StepAction {
  label: string;
  run: () => void;
}

/** What the buttons under the sentence do: the first one is the point, the others are there if needed */
export function useStepActions(step: NextStep | undefined, data: DayData, next: NextSteps, openIdeas: (meal: MealType) => void): StepAction[] {
  const locale = useLocale();
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const openQuickLog = useHealthStore((s) => s.openQuickLog);
  const addWater = useHealthStore((s) => s.addWater);
  const addExerciseLog = useHealthStore((s) => s.addExerciseLog);
  const applyCalibration = useHealthStore((s) => s.applyAdaptiveCalibration);
  const holdWeight = useHealthStore((s) => s.holdWeight);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const a = step?.action;
  switch (a?.type) {
    case 'weigh':
      return [{ label: tr(locale, '记体重', 'Log weight'), run: () => setQuickWeighOpen(true) }];
    case 'log-meal':
      return [{ label: tr(locale, '记一餐', 'Log a meal'), run: () => openQuickLog({ mealType: a.mealType }) }];
    case 'meal-ideas': {
      const { missed } = a;
      return [
        { label: tr(locale, '看看吃什么', 'See what fits'), run: () => openIdeas(a.mealType) },
        ...(missed
          ? [{ label: tr(locale, `补记${MEAL_LABEL[missed].zh}`, `Add ${MEAL_LABEL[missed].en.toLowerCase()}`), run: () => openQuickLog({ mealType: missed }) }]
          : []),
      ];
    }
    case 'water':
      return [{ label: tr(locale, `喝了 ${a.ml} 毫升`, `Drank ${a.ml} ml`), run: () => addWater(data.date, a.ml) }];
    case 'calibrate':
      return [{
        label: tr(locale, '改成这个目标', 'Use this target'),
        run: () => {
          const c = next.adaptive.weeklyCheckIn;
          if (c) applyCalibration(c.proposedCalibratedTdee, c.currentCalories, c.proposedCalories);
        },
      }];
    case 'hold':
      return [
        { label: tr(locale, '改成保持体重', 'Switch to holding'), run: () => holdWeight(next.adaptive.observedTdee) },
        ...(a.canGoOn ? [{ label: tr(locale, '换个目标', 'Pick another goal'), run: () => setActiveTab('plan') }] : []),
      ];
    case 'walk': {
      const walk = EXERCISE_PRESETS[0];
      return [{
        label: tr(locale, '走了 20 分钟', 'Walked 20 min'),
        run: () => addExerciseLog({
          date: data.date, name: walk.name, category: walk.category, durationMin: 20, met: walk.met,
          caloriesBurned: estimateExerciseBurn(walk.met, data.weightKg, 20),
        }),
      }];
    }
    default:
      return [];
  }
}
