import { toLocalIsoDate } from '@/lib/date';
import { sanitizeProfile } from '@/lib/sanitize';
import { uid } from '../helpers';
import type { ProfileSlice, SliceTools } from '../types';

export function createProfileSlice({ set, say, toast }: SliceTools): ProfileSlice {
  return {
    // Whatever a form sends, the saved profile stays inside the ranges the maths can handle
    updateProfile: (patch) => set((s) => ({ profile: sanitizeProfile({ ...s.profile, ...patch }, s.profile) })),

    applyAdaptiveCalibration: (calibratedTdee, previousTarget, newTarget) =>
      set((s) => ({
        profile: { ...s.profile, calibratedTdee: Math.round(calibratedTdee) },
        checkInHistory: [
          {
            id: uid('chk'),
            date: toLocalIsoDate(),
            observedTdee: Math.round(calibratedTdee),
            previousTarget,
            newTarget,
            accepted: true,
          },
          ...s.checkInHistory,
        ],
        toast: toast(say(`每天的目标改成 ${newTarget} 千卡了`, `Daily target is now ${newTarget} kcal`)),
      })),
  };
}
