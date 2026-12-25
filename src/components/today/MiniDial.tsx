import { memo } from 'react';
import { polar } from '@/components/stage/geometry';

export interface MiniMeal {
  minutes: number;
  calories: number;
}

/** A whole day as a small mark: yolk level for energy, one ray per meal at its hour */
export const MiniDial = memo(function MiniDial({
  meals,
  fill,
  over = false,
  frozen = false,
  className,
}: {
  meals: MiniMeal[];
  /** Eaten / target */
  fill: number;
  over?: boolean;
  /** Day covered by a rest pass */
  frozen?: boolean;
  className?: string;
}) {
  const C = 24;
  const R = 9.5;
  const f = Math.min(1, Math.max(0, fill));
  if (meals.length === 0) {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <circle
          cx={C}
          cy={C}
          r={frozen ? R : 3}
          fill={frozen ? 'none' : 'var(--line-2)'}
          stroke={frozen ? 'var(--water)' : 'none'}
          strokeWidth={2.4}
          strokeDasharray={frozen ? '3 3' : undefined}
        />
      </svg>
    );
  }
  // Filled part of the yolk as a circular segment, so no clip path per glyph
  const y = C + R - 2 * R * f;
  const half = Math.sqrt(Math.max(0, R * R - (y - C) ** 2));
  const rays = meals
    .map((m) => {
      const a = polar(C, 13.5, m.minutes);
      const b = polar(C, 13.5 + 1.6 + 7.6 * Math.min(1, m.calories / 750), m.minutes);
      return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    })
    .join('');
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx={C} cy={C} r={R} fill="var(--yolk)" fillOpacity={0.26} />
      {f >= 0.995 ? (
        <circle cx={C} cy={C} r={R} fill={over ? 'var(--brine)' : 'var(--yolk)'} />
      ) : (
        f > 0.02 && (
          <path
            d={`M${(C - half).toFixed(2)} ${y.toFixed(2)}A${R} ${R} 0 ${f > 0.5 ? 1 : 0} 0 ${(C + half).toFixed(2)} ${y.toFixed(2)}Z`}
            fill="var(--yolk)"
          />
        )
      )}
      <path d={rays} stroke="var(--ink)" strokeWidth={3.2} strokeLinecap="round" fill="none" />
      {frozen && <circle cx={C} cy={C} r={22} fill="none" stroke="var(--water)" strokeWidth={2} />}
    </svg>
  );
});
