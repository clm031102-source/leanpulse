import { cn } from '@/lib/cn';
import { habitLabel } from '@/lib/labels';
import { useActiveHabits } from '@/lib/useActiveHabits';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';

export function Tick({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
      <path d="M3 8.5l3.2 3.2L13 4.8" className="lp-tick" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The day's habits as chips you tap to tick */
export function HabitChips({ date }: { date: string }) {
  const locale = useLocale();
  const active = useActiveHabits();
  const doneIds = useHealthStore((s) => s.habitCheckIns[date]);
  const toggle = useHealthStore((s) => s.toggleHabitCheckIn);
  return (
    <div className="flex flex-wrap gap-2">
      {active.map((h) => {
        const on = doneIds?.includes(h.id) ?? false;
        return (
          <button
            key={h.id}
            type="button"
            aria-pressed={on}
            title={h.description}
            onClick={() => toggle(date, h.id)}
            className={cn(
              'lp-press inline-flex cursor-pointer items-center gap-1.5 rounded-full py-2 pl-3 pr-4 text-sm',
              on ? 'bg-yolk font-medium text-on-yolk' : 'bg-ink/8 text-ink-2 hover:bg-ink/14 hover:text-ink',
            )}
          >
            {on ? <Tick /> : <span className="h-4 w-4 rounded-full border-[1.5px] border-current opacity-50" />}
            {habitLabel(h, locale)}
          </button>
        );
      })}
    </div>
  );
}
