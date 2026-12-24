import type { CSSProperties, InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'min' | 'max'> & {
  value: number;
  min: number;
  max: number;
};

/** A range input whose filled part matches the palette in every browser */
export function Slider({ className, value, min, max, style, ...rest }: Props) {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  return (
    <input
      type="range"
      value={value}
      min={min}
      max={max}
      className={cn('lp-range', className)}
      style={{ ...style, '--p': `${pct}%` } as CSSProperties}
      {...rest}
    />
  );
}
