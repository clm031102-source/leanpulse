import type { CSSProperties } from 'react';

/**
 * A body weight set in a type weight that follows progress: heavy and wide at the start,
 * light and narrow at the goal. Losing weight visibly lightens the number.
 */
export function weightTypeStyle(progress: number): CSSProperties {
  const p = Math.min(1, Math.max(0, progress));
  const wght = Math.round(900 - 680 * p);
  const wdth = Math.round(125 - 48 * p);
  return {
    fontFamily: "'Lean Figures', sans-serif",
    fontWeight: wght,
    fontStretch: `${wdth}%`,
    fontVariationSettings: `'wght' ${wght}, 'wdth' ${wdth}`,
  };
}
