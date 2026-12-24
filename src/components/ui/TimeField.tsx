import { useState } from 'react';
import { readTyped, toHhMm } from '@/lib/clock';
import { cn } from '@/lib/cn';

/** Always 24-hour. The native control follows the system and shows "08:33 AM" on many phones. */
export function TimeField({
  minutes,
  onCommit,
  label,
  className,
  title,
}: {
  minutes: number | null;
  onCommit: (minutes: number) => void;
  label: string;
  className?: string;
  title?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = minutes === null ? '' : toHhMm(minutes);
  return (
    <input
      type="text"
      inputMode="numeric"
      maxLength={5}
      value={draft ?? shown}
      placeholder="--:--"
      aria-label={label}
      title={title}
      onFocus={(e) => {
        setDraft(shown);
        e.target.select();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const m = draft === null ? null : readTyped(draft);
        if (m !== null && m !== minutes) onCommit(m);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          e.stopPropagation();
          setDraft(null);
        }
      }}
      className={cn('lp-inline bg-transparent outline-none', className)}
    />
  );
}
