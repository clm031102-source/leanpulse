import React, { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { useLayer } from '@/lib/layers';
import { leave } from '@/lib/leave';
import { calm, curve } from '@/lib/motion';
import { useLocale } from '@/lib/useLocale';

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('lp-card rounded-[20px] p-4 sm:p-5', className)} {...rest}>
      {children}
    </div>
  );
}

/** Title of a panel. Its characters are cut into the display font by scripts/build-fonts.py */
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
  return (
    <Tag className={cn('font-display text-[22px] leading-tight text-ink', className)}>{tr(locale, zh, en)}</Tag>
  );
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: 'emerald' | 'cyan' | 'amber' | 'violet' | 'rose' | 'neutral';
  className?: string;
}) {
  const toneClasses = {
    emerald: 'bg-leaf/16 text-leaf-t',
    cyan: 'bg-water/16 text-water-t',
    amber: 'bg-brine/18 text-brine-t',
    violet: 'bg-carb/16 text-carb-t',
    rose: 'bg-chili/16 text-chili-t',
    neutral: 'bg-ink/8 text-ink-2',
  }[tone];

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
        toneClasses,
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'subtle' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary: 'bg-yolk text-on-yolk font-semibold hover:brightness-[1.06] active:brightness-95',
    secondary: 'bg-ink text-canvas font-medium hover:opacity-90',
    subtle: 'bg-ink/8 text-ink font-medium hover:bg-ink/14',
    ghost: 'text-ink-2 hover:bg-ink/8 hover:text-ink',
    danger: 'bg-chili/14 text-chili-t font-medium hover:bg-chili/22',
  }[variant];

  const sizes = {
    sm: 'h-8 px-3.5 text-xs gap-1.5',
    md: 'h-10 px-4.5 text-sm gap-2',
    lg: 'h-12 px-6 text-base gap-2',
  }[size];

  return (
    <button
      type={type}
      className={cn(
        'press inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full disabled:pointer-events-none disabled:opacity-45',
        variants,
        sizes,
        className,
      )}
      {...props}
    />
  );
}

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
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-ink/10', heightClass, className)}>
      <div
        className={cn('h-full rounded-full transition-[width] duration-700 ease-[var(--ease-soft)]', colorClass)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { id: T; label: React.ReactNode }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  className?: string;
}) {
  const row = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  // One thumb slides from choice to choice
  useLayoutEffect(() => {
    const place = () => {
      const on = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
      const t = thumb.current;
      if (!t) return;
      t.style.opacity = on ? '1' : '0';
      if (!on) return;
      t.style.transition = placed.current ? '' : 'none';
      t.style.width = `${on.offsetWidth}px`;
      t.style.transform = `translateX(${on.offsetLeft}px)`;
      placed.current = on.offsetWidth > 0;
    };
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(place);
    o.observe(row.current!);
    return () => o.disconnect();
  });
  return (
    <div ref={row} role="group" aria-label={label} className={cn('segmented', className)}>
      <span ref={thumb} className="segmented-thumb" aria-hidden="true" />
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'relative cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
            value === o.id ? 'text-canvas' : 'text-ink-2 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const locale = useLocale();
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const pull = useRef<{ y: number; at: number; by: number; speed: number } | null>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useLayer(open, onClose);

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);

  // It goes the way it came
  useLayoutEffect(() => {
    if (!open) return;
    const overlay = overlayRef.current;
    return () => {
      const by = pull.current?.by ?? 0;
      leave(overlay, (copy) => {
        const sheet = copy.firstElementChild as HTMLElement;
        const wide = window.innerWidth >= 640;
        return [
          copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 230, easing: 'ease-in', fill: 'forwards' }),
          sheet?.animate(
            [{ transform: `translateY(${by}px)` }, { transform: wide ? 'translateY(14px) scale(.97)' : 'translateY(100%)' }],
            { duration: 230, easing: 'cubic-bezier(.4, 0, .9, .5)', fill: 'forwards' },
          ),
        ];
      });
    };
  }, [open]);

  /** On a phone the sheet can be pushed back down by its head */
  const grip = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' || window.innerWidth >= 640 || (e.target as Element).closest('button, input')) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      pull.current = { y: e.clientY, at: e.timeStamp, by: 0, speed: 0 };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const p = pull.current;
      if (!p) return;
      const by = Math.max(0, e.clientY - p.y);
      p.speed = (by - p.by) / Math.max(1, e.timeStamp - p.at);
      p.by = by;
      p.at = e.timeStamp;
      panelRef.current!.style.transform = `translateY(${by}px)`;
    },
    onPointerUp: () => {
      const p = pull.current;
      const panel = panelRef.current;
      if (!p || !panel) return;
      if (p.by > 120 || (p.speed > 0.6 && p.by > 24)) return onCloseRef.current();
      pull.current = null;
      panel.style.transform = '';
      if (p.by > 0 && !calm()) panel.animate?.([{ transform: `translateY(${p.by}px)` }, { transform: 'none' }], { duration: 420, easing: curve('soft') });
    },
    onPointerCancel: () => {
      pull.current = null;
      if (panelRef.current) panelRef.current.style.transform = '';
    },
  };

  if (!open) return null;

  return (
    <div
      ref={overlayRef}
      className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-[#170b16]/65 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'sheet-up flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-panel outline-none sm:rounded-[28px]',
          maxWidth,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head flex items-start justify-between gap-3 px-5 pb-3 pt-5" {...grip}>
          <div>
            <h2 id={titleId} className="font-display text-2xl leading-tight text-ink">
              {title}
            </h2>
            {subtitle && <p className="mt-1 text-xs text-ink-2">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr(locale, '关闭', 'Close')}
            className="press -mr-1.5 -mt-1 cursor-pointer rounded-full p-2 text-ink-2 hover:bg-ink/8 hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-1">{children}</div>
      </div>
    </div>
  );
}
