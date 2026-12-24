import type { CSSProperties } from 'react';
import type { UserProfile } from '@/types/health';

/** Where a weight lies between their heaviest, 0, and lightest, 1, of start and goal */
export function lightness(goal: Pick<UserProfile, 'startWeightKg' | 'targetWeightKg'>, kg: number): number {
  const heavy = Math.max(goal.startWeightKg, goal.targetWeightKg);
  const span = heavy - Math.min(goal.startWeightKg, goal.targetWeightKg);
  return span < 0.1 ? 0.5 : Math.min(1, Math.max(0, (heavy - kg) / span));
}

/**
 * A body weight set in a type as heavy as itself: heavy and wide at the top, light and narrow
 * at the bottom. The number visibly loses or gains weight along the way.
 */
export function weightTypeStyle(light: number): CSSProperties {
  const p = Math.min(1, Math.max(0, light));
  const wght = Math.round(900 - 680 * p);
  const wdth = Math.round(125 - 48 * p);
  return {
    fontFamily: "'Lean Figures', sans-serif",
    fontWeight: wght,
    fontStretch: `${wdth}%`,
    fontVariationSettings: `'wght' ${wght}, 'wdth' ${wdth}`,
  };
}
