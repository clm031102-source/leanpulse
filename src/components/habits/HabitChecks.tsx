import { useEffect, useMemo, useRef } from 'react';
import confetti from 'canvas-confetti';
import { Check } from 'lucide-react';
import { isAutoHabit } from '@/lib/autoHabits';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { habitLabel, habitNote } from '@/lib/labels';
import { calm } from '@/lib/motion';
import { useCheckIns } from '@/lib/useCheckIns';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { PanelTitle } from '@/components/ui/Primitives';

/** `brief` leaves the ones that tick themselves to a row of dots, so only what takes a hand is a button */
export function HabitChecks({ date, brief = false }: { date: string; brief?: boolean }) {
  const locale = useLocale();
  const habits = useHealthStore((s) => s.habits);
  const profile = useHealthStore((s) => s.profile);
  const toggle = useHealthStore((s) => s.toggleHabitCheckIn);
  const showToast = useHealthStore((s) => s.showToast);
  const { all, auto } = useCheckIns();
  const doneIds = all[date];
  const active = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const done = active.filter((h) => doneIds?.includes(h.id)).length;

  // The last one may be ticked by hand or by something just logged
  const before = useRef({ date, done });
  useEffect(() => {
    const was = before.current;
    before.current = { date, done };
    if (was.date !== date || done <= was.done || done < active.length) return;
    if (calm()) return;
    void confetti({ particleCount: 50, spread: 60, origin: { y: 0.75 }, colors: ['#ffb81f', '#f0664c', '#9a84ee', '#bfd062'] });
  }, [date, done, active.length]);

  if (active.length === 0) return null;

  return (
    <section>
      <div className="flex items-baseline justify-between">
        <PanelTitle zh="小习惯" en="Habits" />
        <span className="flex items-center gap-2.5 text-sm tabular-nums text-ink-3">
          {brief && (
            <span className="flex gap-1.5" aria-hidden="true">
              {active.map((h) => <i key={h.id} className={cn('habit-dot', doneIds?.includes(h.id) && 'is-done')} title={habitLabel(h, locale, profile)} />)}
            </span>
          )}
          <span>{done} / {active.length}</span>
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {active.filter((h) => !brief || !isAutoHabit(h)).map((h) => {
          const on = doneIds?.includes(h.id) ?? false;
          const itself = auto[date]?.includes(h.id) ?? false;
          return (
            <button
              key={h.id}
              type="button"
              aria-pressed={on}
              title={habitNote(h, locale)}
              onClick={() =>
                itself
                  ? showToast(tr(locale, '这个是按记录自动打的勾，改记录它会跟着变', 'Ticked from your log. Change the log and it follows'))
                  : toggle(date, h.id)
              }
              className={cn(
                'press inline-flex cursor-pointer items-center gap-1.5 rounded-full py-2 pl-3 pr-4 text-sm',
                on ? 'bg-yolk font-medium text-on-yolk' : 'bg-ink/8 text-ink-2 hover:bg-ink/14 hover:text-ink',
              )}
            >
              {on ? <Check className="habit-check h-4 w-4 stroke-[2.6]" /> : <span className="h-4 w-4 rounded-full border-[1.5px] border-current opacity-50" />}
              {habitLabel(h, locale, profile)}
            </button>
          );
        })}
      </div>
      {active.some(isAutoHabit) && (
        <p className="mt-2.5 text-xs text-ink-3">
          {brief
            ? tr(locale, `另外 ${active.filter(isAutoHabit).length} 个，记录里够了会自己打勾。`, `The other ${active.filter(isAutoHabit).length} tick themselves once the log says enough.`)
            : tr(locale, '蛋白质、喝水、步数、睡眠这些，记录里够了会自己打勾。', 'Protein, water, steps and sleep tick themselves once the log says enough.')}
        </p>
      )}
    </section>
  );
}
