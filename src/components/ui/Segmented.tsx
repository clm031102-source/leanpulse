import { useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useActiveRect } from '@/lib/motion';

/**
 * A set of choices where one is on. The dark pill slides to the choice instead of jumping,
 * which is what tells the eye that the content below belongs to it.
 */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  className,
  size = 'sm',
}: {
  options: { id: T; label: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
}) {
  const box = useRef<HTMLDivElement>(null);
  const index = options.findIndex((o) => o.id === value);
  const thumb = useActiveRect(box, '[aria-pressed="true"]', `${index}/${options.length}`);

  return (
    <div ref={box} role="group" aria-label={label} className={cn('relative inline-flex rounded-full bg-ink/8 p-1', className)}>
      {thumb && (
        <span
          aria-hidden="true"
          data-instant={!thumb.slide}
          className="lp-thumb absolute bottom-1 left-0 top-1 rounded-full bg-ink"
          style={{ width: thumb.w, transform: `translateX(${thumb.x}px)` }}
        />
      )}
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'relative z-[1] cursor-pointer whitespace-nowrap rounded-full font-medium transition-colors duration-200',
            size === 'md' ? 'px-4 py-2 text-sm' : 'px-3.5 py-1.5 text-xs',
            value === o.id ? 'text-canvas' : 'text-ink-2 hover:text-ink',
            // Until the pill has been measured, the selected option carries its own background
            value === o.id && !thumb && 'bg-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
