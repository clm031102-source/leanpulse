import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

const VARIANT = {
  primary: 'bg-yolk text-on-yolk font-semibold hover:brightness-[1.06]',
  secondary: 'bg-ink text-canvas font-medium hover:opacity-90',
  subtle: 'bg-ink/8 text-ink font-medium hover:bg-ink/14',
  ghost: 'text-ink-2 hover:bg-ink/8 hover:text-ink',
  danger: 'bg-chili/14 text-chili-t font-medium hover:bg-chili/22',
};

const SIZE = {
  sm: 'h-8 px-3.5 text-xs gap-1.5',
  md: 'h-10 px-4.5 text-sm gap-2',
  lg: 'h-12 px-6 text-base gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANT; size?: keyof typeof SIZE }) {
  return (
    <button
      type={type}
      className={cn(
        'lp-press inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full disabled:pointer-events-none disabled:opacity-45',
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...props}
    />
  );
}

/** A round button that holds one icon. `label` is what a screen reader says. */
export function IconButton({
  label,
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn('lp-press cursor-pointer rounded-full p-2 text-ink-2 hover:bg-ink/8 hover:text-ink disabled:pointer-events-none disabled:opacity-40', className)}
      {...props}
    />
  );
}
