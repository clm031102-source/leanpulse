import { useMemo } from 'react';
import { cn } from '@/lib/cn';
import { pieces } from '@/lib/pieces';
import { blocksOf, type Macros } from '@/components/stage/fly';

/** A food as the small stack it will be on the ring */
export function MiniStack({ food, className }: { food: Macros; className?: string }) {
  return (
    <span className={cn('mini-stack', className)} aria-hidden="true">
      {blocksOf(food).map((b) => <i key={b.color} style={{ flexGrow: b.share, background: b.color }} />)}
    </span>
  );
}

/** A headline comes in piece by piece whenever it has something new to say */
export function Headline({ text, className }: { text: string; className?: string }) {
  const parts = useMemo(() => pieces(text), [text]);
  return (
    <p key={text} className={cn('headline font-display text-balance text-ink', className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {parts.map((p, i) => (/^\s+$/.test(p) ? ' ' : <span key={i} className="headline-piece" style={{ animationDelay: `${Math.min(i, 24) * 22}ms` }}>{p}</span>))}
      </span>
    </p>
  );
}
