import { useEffect, useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Content that folds away. It opens by growing to its own height and closes the same way,
 * so what is below moves instead of jumping. Children are first rendered when opened.
 */
export function Collapse({ open, children, className, id }: { open: boolean; children: ReactNode; className?: string; id?: string }) {
  const [everOpen, setEverOpen] = useState(open);
  const [settled, setSettled] = useState(open);

  useEffect(() => {
    if (open) setEverOpen(true);
    // Overflow stays hidden while moving, then is released so focus rings are not clipped
    setSettled(false);
    if (!open) return;
    const timer = window.setTimeout(() => setSettled(true), 340);
    return () => window.clearTimeout(timer);
  }, [open]);

  return (
    <div id={id} className={cn('lp-collapse', className)} data-open={open} data-settled={settled} inert={!open} aria-hidden={!open}>
      <div>{(open || everOpen) && children}</div>
    </div>
  );
}

/** A line you tap to show what is folded under it */
export function Fold({
  summary,
  children,
  defaultOpen = false,
  className,
  summaryClassName,
}: {
  summary: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  summaryClassName?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className={cn('flex w-full cursor-pointer items-center justify-between gap-3 text-left text-sm text-ink-2 transition-colors hover:text-ink', summaryClassName)}
      >
        <span className="min-w-0">{summary}</span>
        <ChevronDown className="lp-chevron h-4 w-4 shrink-0" />
      </button>
      <Collapse id={id} open={open}>
        {children}
      </Collapse>
    </div>
  );
}
