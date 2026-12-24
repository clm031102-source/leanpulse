import { useState } from 'react';
import { cn } from '@/lib/cn';

/**
 * Number input that lets you finish typing. The old fields clamped on every keystroke, so
 * clearing "29" to type "31" jumped to a default halfway through.
 */
export function NumberField({
  label, value, onCommit, min, max, step = 1, suffix, placeholder, optional = false, live = false, className,
}: {
  label: string;
  value: number | null;
  onCommit: (v: number | null) => void;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  placeholder?: string;
  optional?: boolean;
  /** Reports each number that is already in range, so a button waiting for it is ready at once */
  live?: boolean;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = value === null ? '' : String(value);
  const commit = () => {
    if (draft === null) return;
    const n = Number(draft);
    if (draft.trim() === '') {
      if (optional) onCommit(null);
    } else if (Number.isFinite(n)) onCommit(Math.min(max, Math.max(min, n)));
    setDraft(null);
  };
  const type = (text: string) => {
    setDraft(text);
    if (!live) return;
    const n = Number(text);
    if (text.trim() === '') {
      if (optional) onCommit(null);
    } else if (n >= min && n <= max) onCommit(n);
  };
  return (
    <label className={cn('block text-xs text-ink-2', className)}>
      {label}
      <span className="lp-field mt-1 flex h-11 items-center rounded-xl border border-line-2 bg-canvas pr-3 focus-within:border-ink">
        <input
          type="number"
          inputMode="decimal"
          step={step}
          value={draft ?? shown}
          placeholder={placeholder}
          onChange={(e) => type(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="no-spinner h-full w-full min-w-0 bg-transparent pl-3 text-base text-ink outline-none"
        />
        {suffix && <span className="shrink-0 text-xs text-ink-3">{suffix}</span>}
      </span>
    </label>
  );
}
