import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

export function Card({
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('lp-card rounded-2xl p-5 transition-colors', className)}
      {...rest}
    >
      {children}
    </div>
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
    emerald: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border-emerald-500/25',
    cyan: 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/25',
    amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
    violet: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
    rose: 'bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/25',
    neutral: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
  }[tone];

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium',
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
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'subtle' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary:
      'bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400 active:scale-[0.98] shadow-sm shadow-emerald-500/25',
    secondary:
      'bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-medium hover:opacity-90 active:scale-[0.98]',
    subtle:
      'lp-surface-2 text-[var(--text-primary)] hover:border-emerald-500/40 active:scale-[0.98]',
    ghost:
      'text-[var(--text-secondary)] hover:bg-slate-500/10 hover:text-[var(--text-primary)]',
    danger:
      'bg-orange-500/15 text-orange-600 dark:text-orange-300 border border-orange-500/30 hover:bg-orange-500/25',
  }[variant];

  const sizes = {
    sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
    md: 'h-10 px-4 text-sm rounded-xl gap-2',
    lg: 'h-11 px-5 text-sm rounded-xl gap-2',
  }[size];

  return (
    <button
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap transition-all disabled:pointer-events-none disabled:opacity-45',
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
  colorClass = 'bg-emerald-500',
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
    <div
      className={cn(
        'w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800/90',
        heightClass,
        className,
      )}
    >
      <div
        className={cn('h-full rounded-full transition-all duration-500 ease-out', colorClass)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export interface RingLayer {
  progress: number; // 0 to 1+
  color: string;
  trackColor?: string;
  radius: number;
  strokeWidth: number;
}

export function ConcentricRings({
  size = 180,
  layers,
  center,
}: {
  size?: number;
  layers: RingLayer[];
  center?: React.ReactNode;
}) {
  const cx = size / 2;
  const cy = size / 2;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        {layers.map((layer, idx) => {
          const circumference = 2 * Math.PI * layer.radius;
          const clamped = Math.min(1, Math.max(0, layer.progress));
          const dashOffset = circumference * (1 - clamped);
          return (
            <g key={idx}>
              <circle
                cx={cx}
                cy={cy}
                r={layer.radius}
                fill="none"
                stroke={layer.trackColor ?? 'rgba(148,163,184,0.16)'}
                strokeWidth={layer.strokeWidth}
              />
              <circle
                cx={cx}
                cy={cy}
                r={layer.radius}
                fill="none"
                stroke={layer.color}
                strokeWidth={layer.strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset 650ms cubic-bezier(0.22, 1, 0.36, 1)' }}
              />
            </g>
          );
        })}
      </svg>
      {center && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {center}
        </div>
      )}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-lg',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={cn(
          'lp-card flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl',
          maxWidth,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="关闭弹窗"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] transition hover:bg-slate-500/10 hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
