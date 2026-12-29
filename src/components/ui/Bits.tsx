import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { useMounted, useTween } from '@/lib/motion';
import { useLocale } from '@/lib/useLocale';

/** A quiet surface that groups related things. Used sparingly: most of a page sits on the canvas. */
export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('rounded-[20px] bg-panel p-4 sm:p-5', className)} {...rest}>
      {children}
    </div>
  );
}

/** Title of a section. Its characters are cut into the display font by scripts/build-fonts.py */
export function PanelTitle({
  zh,
  en,
  className,
  as: Tag = 'h2',
}: {
  zh: string;
  en: string;
  className?: string;
  as?: 'h1' | 'h2' | 'h3';
}) {
  const locale = useLocale();
  return <Tag className={cn('font-display text-[22px] leading-tight text-ink', className)}>{tr(locale, zh, en)}</Tag>;
}

/** Fills from empty the first time it is shown, then follows its value */
export function ProgressBar({
  value,
  max,
  colorClass = 'bg-ink',
  heightClass = 'h-2',
  className,
}: {
  value: number;
  max: number;
  colorClass?: string;
  heightClass?: string;
  className?: string;
}) {
  const ready = useMounted();
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-ink/10', heightClass, className)}>
      <div className={cn('lp-bar-fill h-full rounded-full', colorClass)} style={{ width: `${ready ? pct : 0}%` }} />
    </div>
  );
}

/** A figure that rolls to its new value. Always tabular, so the digits do not shuffle sideways. */
export function Num({
  value,
  format = (v) => Math.round(v).toLocaleString('en-US'),
  className,
  style,
}: {
  value: number;
  format?: (v: number) => string;
  className?: string;
  style?: CSSProperties;
}) {
  const shown = useTween(value);
  return <span className={cn('tabular-nums', className)} style={style}>{format(shown)}</span>;
}

/** A warning the person should read before going on */
export function Caution({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('rounded-2xl bg-brine/16 px-4 py-3 text-sm leading-relaxed text-brine-t', className)}>{children}</p>;
}
